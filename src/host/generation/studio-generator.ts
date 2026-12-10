import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../../shared/errors.ts'
import type { Application } from '../application.ts'
import { launchPreviewBrowser } from '../browser.ts'
import { COMPONENT_SWAPS } from '../design-systems.ts'
import { Preview } from '../preview.ts'
import { safeId } from '../paths.ts'
import { assembleGenerationContext, type AppliedAssetsTrace, type AssembledReference } from './context-assembler.ts'
import { JobTracker } from './job-tracker.ts'

export type GenerationKind = 'prd' | 'ui-design' | 'prototype'
export type CreationMode = 'lite' | 'standard'
export type TargetPlatform = 'web' | 'mobile'

export interface PageSpec {
  id: string
  name: string
  route: string
  summary: string
  isPrimary?: boolean
}

export interface PageTransition {
  from: string
  to: string
  trigger: string
}

export interface PageDraft {
  pageId: string
  name: string
  html: string
  contentHash: string
  revision: number
  updatedAt: string
}

export interface ScreenshotItem {
  viewport: string
  width: number
  height: number
  file: string
  hash: string
}

export interface UiDesignVariant {
  id: string
  label: string
  designSystemId: string
  designSystemName: string
  rationale: string
  html: string
  contentHash: string
  screenshots: ScreenshotItem[]
}

export interface ClarifyQuestion {
  id: string
  question: string
  options: string[]
  multiSelect: true
  allowCustom: true
}

export interface PrdAuditResult {
  score: number
  summary: string
  paradigmName: string
  auditedAt?: string
  gaps: Array<{ dimension: string; severity: 'high' | 'medium' | 'low'; issue: string; suggestion: string }>
}

export interface GenerationRevision {
  revision: number
  createdAt: string
  instruction: string
  content: string
  contentHash: string
  referencesUsed: AssembledReference[]
  designSystemId: string | null
  appliedAssets?: AppliedAssetsTrace
  audit?: PrdAuditResult
  screenshots?: ScreenshotItem[]
  variants?: UiDesignVariant[]
  failedVariants?: Array<{ designSystemId: string; designSystemName: string; error: string }>
  pageDrafts?: Record<string, PageDraft>
  failedPages?: Array<{ pageId: string; name: string; error: string }>
  reactCode?: string
}

export interface StudioArtifactRecord {
  id: string
  kind: GenerationKind
  mode: CreationMode
  platform: TargetPlatform
  projectId: string | null
  autoCreatedProjectId?: string
  title: string
  goal: string
  sourcePrdId?: string
  sourceUiDesignId?: string
  sourceVariantId?: string
  finalizedVariantId?: string | null
  designSystemId: string | null
  paradigmId?: string | null
  appliedAssets?: AppliedAssetsTrace
  pinnedCardIds: string[]
  pages?: PageSpec[]
  transitions?: PageTransition[]
  currentRevision: number
  revisions: GenerationRevision[]
  createdAt: string
  updatedAt: string
}

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')

function extractHtmlDocument(raw: string): string {
  const trimmed = raw.trim()
  const fenced = /```(?:html)?\s*\n([\s\S]*?)```/i.exec(trimmed)
  const candidate = (fenced ? fenced[1]! : trimmed).trim()
  if (/<!doctype\s+html|<html\b/i.test(candidate)) return candidate
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>交互原型</title>
</head>
<body>
${candidate}
</body>
</html>`
}

function extractCodeFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = /```(?:tsx|typescript|jsx|javascript)?\s*\n([\s\S]*?)```/i.exec(trimmed)
  return (fenced ? fenced[1]! : trimmed).trim()
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const objIdx = cleaned.indexOf('{')
  const arrIdx = cleaned.indexOf('[')
  const idx = arrIdx >= 0 && (objIdx < 0 || arrIdx < objIdx) ? arrIdx : objIdx
  if (idx < 0) return fallback
  const end = idx === arrIdx ? cleaned.lastIndexOf(']') : cleaned.lastIndexOf('}')
  if (end <= idx) return fallback
  try {
    return JSON.parse(cleaned.slice(idx, end + 1)) as T
  } catch {
    return fallback
  }
}

function injectDesignTokensCss(html: string, designSystem: any): string {
  if (!designSystem?.tokens) return html
  const vars = Object.entries(designSystem.tokens)
    .map(([k, v]) => `--ds-${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:${String(v)};`)
    .join('')
  const styleTag = `<style data-design-system="${designSystem.id}">:root{${vars}}*{box-sizing:border-box}body{margin:0;background:var(--ds-canvas,#fff);color:var(--ds-text,#09090b);font-family:var(--ds-font-sans,system-ui,sans-serif);-webkit-font-smoothing:antialiased}table{border-collapse:collapse}th,td{white-space:nowrap}</style>`
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${styleTag}\n</head>`)
  return styleTag + '\n' + html
}

function extractPagesFromPrd(markdown: string, goal: string): { pages: PageSpec[]; transitions: PageTransition[] } {
  const commentMatch = /<!--\s*PAGES_JSON\s*([\s\S]*?)-->/i.exec(markdown)
  if (commentMatch) {
    const parsed = parseJsonSafe<{ pages?: PageSpec[]; transitions?: PageTransition[] }>(commentMatch[1]!, {})
    if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
      const pages: PageSpec[] = parsed.pages.slice(0, 8).map((p, idx) => ({
        id: String(p.id || `page-${idx + 1}`).replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || `page-${idx + 1}`,
        name: String(p.name || `页面 ${idx + 1}`).trim(),
        route: String(p.route || `/page-${idx + 1}`).trim(),
        summary: String(p.summary || '').trim(),
        isPrimary: idx === 0 || Boolean(p.isPrimary),
      }))
      const transitions: PageTransition[] = Array.isArray(parsed.transitions)
        ? parsed.transitions.filter(t => t?.from && t?.to).map(t => ({
            from: String(t.from), to: String(t.to), trigger: String(t.trigger || '点击跳转'),
          }))
        : []
      return { pages, transitions }
    }
  }

  // Fallback: extract from Markdown table under 页面清单 or sensible 3-page default
  const pages: PageSpec[] = []
  const lines = markdown.split('\n')
  let inPagesSec = false
  for (const line of lines) {
    if (/^##\s+.*页面清单/.test(line)) { inPagesSec = true; continue }
    if (inPagesSec && /^##\s+/.test(line)) break
    if (inPagesSec && /^\s*\|.+\|\s*$/.test(line) && !/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(line.trim())) {
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
      if (cells[0] && !/页面名称|模块|页面|名称|路径/.test(cells[0]) && pages.length < 6) {
        const idx = pages.length + 1
        pages.push({
          id: `page-${idx}`,
          name: cells[0].replace(/\*\*/g, '').slice(0, 24),
          route: cells[1]?.startsWith('/') ? cells[1] : `/page-${idx}`,
          summary: (cells[2] || cells[1] || '').replace(/\*\*/g, '').slice(0, 120),
          isPrimary: idx === 1,
        })
      }
    }
  }
  if (!pages.length) {
    pages.push(
      { id: 'home', name: '主工作台 / 首页', route: '/home', summary: goal.slice(0, 80), isPrimary: true },
      { id: 'detail', name: '详情与编辑页', route: '/detail', summary: '查看单条记录详情并进行编辑或状态操作' },
      { id: 'settings', name: '规则与设置页', route: '/settings', summary: '配置基础规则、权限说明与偏好项' },
    )
  }
  const transitions: PageTransition[] = pages.slice(1).map(p => ({
    from: pages[0]!.id,
    to: p.id,
    trigger: `进入${p.name}`,
  }))
  return { pages, transitions }
}

/** Locate an element by `data-section="<id>"` in HTML with balanced nested tags. */
export function replaceDataSection(html: string, sectionId: string, replacementHtml: string): { updated: string; found: boolean; original: string } {
  const esc = sectionId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const openRe = new RegExp(`<([a-z][a-z0-9-]*)\\b[^>]*\\bdata-section\\s*=\\s*["']${esc}["'][^>]*>`, 'i')
  const match = openRe.exec(html)
  if (!match) return { updated: html, found: false, original: '' }

  const tagName = match[1]!.toLowerCase()
  const startIdx = match.index
  const tagRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi')
  tagRe.lastIndex = startIdx
  let depth = 0
  let endIdx = -1
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(html)) !== null) {
    const isClose = m[1] === '/'
    const isSelfClose = m[0].endsWith('/>')
    if (isClose) {
      depth--
      if (depth === 0) { endIdx = m.index + m[0].length; break }
    } else if (!isSelfClose) {
      depth++
    }
  }
  if (endIdx < 0) return { updated: html, found: false, original: '' }
  const original = html.slice(startIdx, endIdx)
  const updated = html.slice(0, startIdx) + replacementHtml + html.slice(endIdx)
  return { updated, found: true, original }
}

export class StudioGeneratorV2 {
  private readonly app: Application
  readonly jobs = new JobTracker()

  constructor(app: Application) {
    this.app = app
    app.kb.state.db.exec(`CREATE TABLE IF NOT EXISTS studio_v2_artifacts(
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      project_id TEXT,
      record_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`)
  }

  list(project?: string, kind?: GenerationKind): StudioArtifactRecord[] {
    const sql = kind
      ? 'SELECT record_json FROM studio_v2_artifacts WHERE (? IS NULL OR project_id IS NULL OR project_id = ?) AND kind = ? ORDER BY updated_at DESC'
      : 'SELECT record_json FROM studio_v2_artifacts WHERE (? IS NULL OR project_id IS NULL OR project_id = ?) ORDER BY updated_at DESC'
    const p = project ?? null
    const rows = (kind
      ? this.app.kb.state.db.prepare(sql).all(p, p, kind)
      : this.app.kb.state.db.prepare(sql).all(p, p)) as Array<{ record_json: string }>
    return rows.map(r => JSON.parse(r.record_json) as StudioArtifactRecord)
  }

  listAll(): StudioArtifactRecord[] {
    const rows = this.app.kb.state.db.prepare('SELECT record_json FROM studio_v2_artifacts ORDER BY updated_at DESC').all() as Array<{ record_json: string }>
    return rows.map(r => JSON.parse(r.record_json) as StudioArtifactRecord)
  }

  get(id: string): StudioArtifactRecord {
    const cleanId = safeId(id)
    const row = this.app.kb.state.db.prepare('SELECT record_json FROM studio_v2_artifacts WHERE id = ?').get(cleanId) as { record_json: string } | undefined
    if (!row) fail('NOT_FOUND', { message: `未找到产物 ${cleanId}` })
    return JSON.parse(row.record_json) as StudioArtifactRecord
  }

  private persist(record: StudioArtifactRecord): StudioArtifactRecord {
    record.updatedAt = new Date().toISOString()
    this.app.kb.state.db.prepare(
      'INSERT OR REPLACE INTO studio_v2_artifacts(id, kind, project_id, record_json, updated_at) VALUES(?,?,?,?,?)',
    ).run(record.id, record.kind, record.projectId, JSON.stringify(record), record.updatedAt)
    return record
  }

  private artifactDir(id: string, revision: number): string {
    const dir = this.app.kb.layout.path(join('kb/v2-artifacts', safeId(id), `r${revision}`))
    mkdirSync(dir, { recursive: true })
    return dir
  }

  /** Auto-create and activate a dedicated project (always on new PRD creation, or when none is selected). */
  private ensureProject(existingProject: string | undefined, title: string, platform: TargetPlatform, forceNew = false): { projectId: string; autoCreatedProjectId?: string } {
    if (existingProject && !forceNew) return { projectId: existingProject }
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'product'
    const id = `proj-${slug}-${randomUUID().slice(0, 4)}`
    try {
      this.app.flow.project('create', {
        id,
        positioning: title.slice(0, 80),
        audience: platform === 'mobile' ? '移动端用户' : '桌面端 / Web 用户',
        constraints: { platform: platform === 'mobile' ? 'mobile' : 'desktop', entries: 5, hard: [], preferences: [] },
      })
      this.app.activateProject(id)
      return { projectId: id, autoCreatedProjectId: id }
    } catch {
      return { projectId: existingProject ?? '' }
    }
  }

  /** Role-safe Skill resolution: never leak PM-only skills into UI/FE, while preserving role:'all' inheritance. */
  private resolveRoleParadigm(role: 'pm' | 'ui' | 'fe', explicitId?: string, upstreamId?: string | null): string | undefined {
    if (explicitId && explicitId.trim()) return explicitId.trim()
    if (upstreamId) {
      const up = this.app.designParadigms.get(upstreamId)
      if (up && (up.role === 'all' || up.role === role)) return up.id
    }
    if (role === 'pm') return 'pm-rigorous-prd'
    return undefined
  }

  /** Role 1 (PM): multi-select, multi-round clarification questions in plain Chinese. */
  async clarifyGoal(input: {
    goal: string
    platform?: TargetPlatform
    pinnedCardIds?: string[]
    paradigmId?: string
    previousQA?: Array<{ question: string; answers: string[] }>
    round?: number
  }, project?: string): Promise<{ round: number; questions: ClarifyQuestion[] }> {
    const goal = String(input.goal ?? '').trim()
    if (!goal) fail('GOAL_REQUIRED', { message: '请先简单写下你的产品想法。' })
    const platform: TargetPlatform = input.platform === 'mobile' ? 'mobile' : 'web'
    const round = Math.max(1, Number(input.round ?? (Array.isArray(input.previousQA) && input.previousQA.length ? 2 : 1)))
    const resolvedParadigmId = this.resolveRoleParadigm('pm', input.paradigmId)

    const assembled = await assembleGenerationContext(this.app, {
      goal,
      role: 'pm',
      project,
      pinnedCardIds: input.pinnedCardIds,
      paradigmId: resolvedParadigmId,
      k: 4,
    })

    const prevBlock = Array.isArray(input.previousQA) && input.previousQA.length
      ? '之前已经问过并由用户回答的内容（本轮追问严禁重复以下问题，请基于这些回答继续深挖关键页面、流程分支、权限或异常细节）：\n' +
        input.previousQA.map((qa, idx) => `${idx + 1}. ${qa.question} -> 已选：${qa.answers.join('、')}`).join('\n')
      : ''

    const prompt = [
      `你是经验丰富的产品顾问，正在帮产品经理通过第 ${round} 轮选择题理清【${platform === 'mobile' ? '手机 APP 端' : '电脑 PC 端'}】产品需求。`,
      '请严格结合下方指定的产品设计 Skill 方法论提出 **3 到 5 个支持多选的高含金量澄清选择题**（直击目标用户、范围边界/Non-Goals、核心流转、异常与权限或留存闭环）。语言通俗易懂，每题提供 3~5 个具体选项。',
      '严格输出 JSON 数组（不要多余文字）：',
      '[{"id":"q1","question":"这个产品需要包含哪些核心页面？（可多选）","options":["首页概览","列表与筛选页","详情与编辑页","个人中心/设置"]}]',
      '',
      `目标平台：${platform === 'mobile' ? 'APP 移动端' : 'PC 电脑端'}`,
      `产品想法：\n${goal}`,
      prevBlock,
      assembled.promptContext ? `\n产品设计 Skill 与参考素材：\n${assembled.promptContext.slice(0, 3500)}` : '',
    ].filter(Boolean).join('\n\n')

    const res = await this.app.router.runText(prompt, { role: 'text' })
    const raw = parseJsonSafe<Array<{ id?: string; question?: string; options?: string[] }>>(res.text, [])
    const questions: ClarifyQuestion[] = raw
      .filter(q => typeof q?.question === 'string' && q.question.trim() && Array.isArray(q.options) && q.options.length >= 2)
      .slice(0, 5)
      .map((q, idx) => ({
        id: `r${round}-${q.id?.trim() || `q${idx + 1}`}`,
        question: q.question!.trim(),
        options: q.options!.map(o => String(o).trim()).filter(Boolean).slice(0, 6),
        multiSelect: true,
        allowCustom: true,
      }))

    if (!questions.length) {
      return {
        round,
        questions: [
          { id: `r${round}-q1`, question: '这一版需要包含哪些主要页面？（可多选）', options: ['主工作台 / 首页', '列表检索与筛选页', '详情与编辑页', '规则与设置页'], multiSelect: true, allowCustom: true },
          { id: `r${round}-q2`, question: '用户最常做哪些核心操作？（可多选）', options: ['搜索与多条件筛选', '新建/编辑表单', '状态审批或流转', '数据统计与导出'], multiSelect: true, allowCustom: true },
          { id: `r${round}-q3`, question: '哪些体验细节对你最重要？（可多选）', options: ['操作极简上手快', '高信息密度一屏看全', '误操作二次确认与权限提示', '支持快捷弹窗/抽屉'], multiSelect: true, allowCustom: true },
        ],
      }
    }
    return { round, questions }
  }

  /** Role 1 (PM): generate Markdown PRD + auto-extract multi-page sitemap & auto-create project. */
  async generatePrd(input: {
    goal: string
    title?: string
    platform?: TargetPlatform
    mode?: CreationMode
    pinnedCardIds?: string[]
    designSystemId?: string
    paradigmId?: string
    jobId?: string
    background?: boolean
    createProject?: boolean
    requirementMatrix?: any[]
    clarifications?: Array<{ question: string; answer?: string; answers?: string[] }>
  }, project?: string): Promise<any> {
    const goal = String(input.goal ?? '').trim()
    if (!goal) fail('GOAL_REQUIRED', { message: '请输入产品目标或需求描述。' })
    const platform: TargetPlatform = input.platform === 'mobile' ? 'mobile' : 'web'
    const resolvedParadigmId = this.resolveRoleParadigm('pm', input.paradigmId)
    const jobId = (input.jobId || input.background) ? this.jobs.start(input.jobId, 'prd', '生成产品方案 (PRD)', [{ id: 'prd', label: 'PRD 文档与页面清单' }]) : undefined

    const run = async (): Promise<StudioArtifactRecord> => {
    try {
      this.jobs.updateItem(jobId, 'prd', { status: 'assembling', stageText: '正在装配产品 Skill 与参考素材…' })
      const assembled = await assembleGenerationContext(this.app, {
        goal,
        role: 'pm',
        project,
        pinnedCardIds: input.pinnedCardIds,
        designSystemId: input.designSystemId,
        paradigmId: resolvedParadigmId,
        requirementMatrix: input.requirementMatrix,
      })
      this.jobs.updateItem(jobId, 'prd', { status: 'generating', stageText: '正在撰写 PRD 与业务流程图…' })

    const clarifyBlock = Array.isArray(input.clarifications) && input.clarifications.length
      ? '## 产品经理已确认的多选澄清要点\n' + input.clarifications
          .map((c, idx) => {
            const ans = Array.isArray(c.answers) ? c.answers.filter(Boolean).join('、') : String(c.answer ?? '').trim()
            return ans ? `${idx + 1}. **${c.question}** → ${ans}` : ''
          })
          .filter(Boolean)
          .join('\n')
      : ''

    const prompt = [
      `你是资深产品总监与信息架构师。请基于用户目标与参考知识，为【${platform === 'mobile' ? '手机 APP 端' : '电脑 PC 端'}】撰写一份高密度中文 Markdown PRD。`,
      '要求：',
      '1. 结合具体业务对象、真实字段和典型场景展开，总字数控制在 2000~3500 字以内以便快速阅读。',
      '2. 必须严格遵循注入的产品设计 Skill 方法论，并包含以下结构：',
      '   - `# <具体产品或模块名称>（PRD）`（第一行 H1 必须直接写具体产品名，严禁写「产品名称与定位」）',
      '   - `## 目标与范围边界（Goals & Non-Goals）`（明确本期目标、目标用户痛点与本期明确不做的事项）',
      '   - `## 核心业务流程图`（使用标准 ` ```mermaid ` `flowchart TD` 代码块，节点简洁清晰）',
      '   - `## 信息架构与页面清单`（用 Markdown 表格列出 3~5 个核心页面：页面名称 | 路径 | 核心任务 | 关键元素）',
      '   - `## 逐页功能与交互细节`（说明每页布局分区、核心交互、异常/空状态与跳转关系）',
      '   - `## 核心信息字段与验收标准`（关键字段、权限边界与可验证 Given/When/Then 场景）',
      '3. 在文档最末尾附带一段隐藏 HTML 注释用于系统解析多页面清单与跳转关系（严格合法 JSON）：',
      '   `<!-- PAGES_JSON {"pages":[{"id":"home","name":"首页","route":"/home","summary":"核心功能说明","isPrimary":true},{"id":"detail","name":"详情页","route":"/detail","summary":"详情说明"}],"transitions":[{"from":"home","to":"detail","trigger":"点击列表项"}]} -->`',
      '',
      `目标平台：${platform === 'mobile' ? 'APP 移动端（390px）' : 'PC 电脑端（1440px）'}`,
      `用户需求目标：\n${goal}`,
      clarifyBlock,
      assembled.promptContext ? `\n${assembled.promptContext}` : '',
    ].filter(Boolean).join('\n\n')

    const res = await this.app.router.runText(prompt, { role: 'text' })
    const rawMarkdown = res.text.trim()
    const { pages, transitions } = extractPagesFromPrd(rawMarkdown, goal)
    const markdown = rawMarkdown.replace(/<!--\s*PAGES_JSON[\s\S]*?-->/gi, '').trim()

    const titleMatch = /^#\s+(.+)$/m.exec(markdown)
    const rawH1 = titleMatch?.[1]?.trim() || ''
    const namedMatch = /产品名称[：:]\s*([^\n]+)/.exec(markdown)
    const title = input.title?.trim() || (rawH1 && !/^产品名称与定位$/.test(rawH1) ? rawH1 : (namedMatch?.[1]?.trim() || goal.slice(0, 32)))

    const { projectId, autoCreatedProjectId } = this.ensureProject(project, title, platform, input.createProject !== false)

    const id = `prd-${randomUUID().slice(0, 10)}`
    const now = new Date().toISOString()
    const dir = this.artifactDir(id, 1)
    writeFileSync(join(dir, 'prd.md'), markdown, 'utf8')

    const record: StudioArtifactRecord = {
      id,
      kind: 'prd',
      mode: input.mode ?? 'lite',
      platform,
      projectId: projectId || null,
      ...(autoCreatedProjectId ? { autoCreatedProjectId } : {}),
      title,
      goal,
      designSystemId: assembled.designSystem?.id ?? null,
      paradigmId: assembled.appliedAssets.paradigm?.id ?? null,
      appliedAssets: assembled.appliedAssets,
      pinnedCardIds: input.pinnedCardIds ?? [],
      pages,
      transitions,
      currentRevision: 1,
      revisions: [{
        revision: 1,
        createdAt: now,
        instruction: goal,
        content: markdown,
        contentHash: sha256(markdown),
        referencesUsed: assembled.referencesUsed,
        designSystemId: assembled.designSystem?.id ?? null,
        appliedAssets: assembled.appliedAssets,
      }],
      createdAt: now,
      updatedAt: now,
    }
    const saved = this.persist(record)
    this.jobs.updateItem(jobId, 'prd', { status: 'done', stageText: 'PRD 已生成' })
    this.jobs.finish(jobId, 'done', `已完成「${title}」`, { record: saved })
    return saved
    } catch (err: any) {
      const msg = err?.details?.message || err?.message || String(err)
      this.jobs.updateItem(jobId, 'prd', { status: 'failed', stageText: '生成失败', error: msg })
      this.jobs.finish(jobId, 'failed', msg)
      throw err
    }
    }
    if (input.background && jobId) {
      void run().catch(() => {})
      return { accepted: true, jobId }
    }
    return run()
  }

  /** Role 1 (PM): audit current PRD against active product design Skill, optionally auto-patching into a new revision (supports background execution + persisted audit). */
  async auditPrd(input: {
    id: string
    paradigmId?: string
    autoApply?: boolean
    gaps?: PrdAuditResult['gaps']
    jobId?: string
    background?: boolean
  }): Promise<{
    accepted?: boolean
    jobId?: string
    audit?: PrdAuditResult
    record?: StudioArtifactRecord
  }> {
    const record = this.get(input.id)
    if (record.kind !== 'prd') fail('INVALID_ARGUMENTS', { message: '只有产品方案 (PRD) 支持按产品 Skill 查漏补缺。' })
    const pid = this.resolveRoleParadigm('pm', input.paradigmId, record.paradigmId)
    const pBlock = this.app.designParadigms.getPromptBlock(pid)
    const paradigmName = pBlock.paradigm?.name || '严谨产品规格与边界控制'

    const title = input.autoApply ? `按「${paradigmName}」补全升级 PRD` : `对照「${paradigmName}」查漏补缺`
    const steps = input.autoApply
      ? [{ id: 'patch', label: '按缺口清单补全并升级 PRD' }]
      : [{ id: 'audit', label: `对照「${paradigmName}」审查缺口` }]
    const jobId = (input.jobId || input.background)
      ? this.jobs.start(input.jobId, 'audit', title, steps, record.id)
      : undefined

    const run = async (): Promise<{ audit: PrdAuditResult; record?: StudioArtifactRecord }> => {
      try {
        const fresh = this.get(input.id)
        const prev = fresh.revisions.at(-1)!
        let audit: PrdAuditResult

        // Reuse existing persisted/passed audit gaps when autoApply is clicked so we don't pay twice!
        if (input.autoApply && (Array.isArray(input.gaps) && input.gaps.length || prev.audit?.gaps?.length)) {
          const reusedGaps = (Array.isArray(input.gaps) && input.gaps.length ? input.gaps : prev.audit!.gaps)
          audit = prev.audit ?? {
            score: 80,
            summary: `沿用已审查出的 ${reusedGaps.length} 项缺口进行补全`,
            paradigmName,
            auditedAt: new Date().toISOString(),
            gaps: reusedGaps,
          }
        } else {
          this.jobs.updateItem(jobId, input.autoApply ? 'patch' : 'audit', { status: 'generating', stageText: `正在对照「${paradigmName}」逐项审查 PRD…` })
          const auditPrompt = [
            `你是资深产品评审专家。请严格对照下方产品设计 Skill「${paradigmName}」，审查这份 PRD 的完整度、逻辑漏洞与遗漏边界（重点检查 Goals/Non-Goals、异常/空状态、权限边界、页面跳转闭环、可测验收标准与风险评估）。`,
            '只输出严格 JSON（不要多余文字）：',
            '{"score":82,"summary":"一句话总体评价","gaps":[{"dimension":"范围边界/异常态/权限/验收标准/业务闭环","severity":"high|medium|low","issue":"具体遗漏或模糊点","suggestion":"可执行的补充建议"}]}',
            pBlock.block,
            `当前 PRD：\n${prev.content.slice(0, 12000)}`,
          ].filter(Boolean).join('\n\n')

          const res = await this.app.router.runText(auditPrompt, { role: 'text' })
          const parsed = parseJsonSafe<any>(res.text, {})
          const gaps = Array.isArray(parsed.gaps) && parsed.gaps.length
            ? parsed.gaps.slice(0, 8).map((g: any) => ({
                dimension: String(g.dimension || '产品完整性'),
                severity: (['high', 'medium', 'low'].includes(String(g.severity)) ? g.severity : 'medium') as 'high' | 'medium' | 'low',
                issue: String(g.issue || '').trim(),
                suggestion: String(g.suggestion || '').trim(),
              })).filter((g: any) => g.issue)
            : [{ dimension: '边界与验收', severity: 'medium' as const, issue: '建议补充异常/空状态与明确 Non-Goals 边界', suggestion: '在对应页面增加空态引导与失败重试说明' }]

          audit = {
            score: Math.min(100, Math.max(40, Number(parsed.score) || 78)),
            summary: String(parsed.summary || `已对照「${paradigmName}」识别出 ${gaps.length} 项可优化缺口。`),
            paradigmName,
            auditedAt: new Date().toISOString(),
            gaps,
          }
          prev.audit = audit
          this.persist(fresh)
        }

        if (!input.autoApply) {
          this.jobs.updateItem(jobId, 'audit', { status: 'done', stageText: `审查完成（${audit.score} 分 · ${audit.gaps.length} 项建议）` })
          this.jobs.finish(jobId, 'done', audit.summary, { audit, record: fresh })
          return { audit, record: fresh }
        }

        this.jobs.updateItem(jobId, 'patch', { status: 'generating', stageText: `正在按 ${audit.gaps.length} 项缺口补全重写 PRD…` })
        const gapLines = audit.gaps.map((g, i) => `${i + 1}. [${g.dimension}] ${g.issue} → 补充：${g.suggestion}`).join('\n')
        const patchPrompt = [
          `你是资深产品总监。请对照产品设计 Skill「${paradigmName}」与下方查漏补缺清单，在不删减原有有效内容的前提下，将缺失的章节、边界条件、异常态与可测验收标准完整补齐，输出升级后的完整中文 Markdown PRD。`,
          '在文档最末尾保留最新的隐藏 `<!-- PAGES_JSON ... -->` 注释。',
          pBlock.block,
          `必须补齐的缺口清单：\n${gapLines}`,
          `原 PRD：\n${prev.content}`,
        ].filter(Boolean).join('\n\n')

        const patchRes = await this.app.router.runText(patchPrompt, { role: 'text' })
        const rawMarkdown = patchRes.text.trim()
        const { pages, transitions } = extractPagesFromPrd(rawMarkdown, fresh.goal)
        const nextContent = rawMarkdown.replace(/<!--\s*PAGES_JSON[\s\S]*?-->/gi, '').trim()
        const nextRev = fresh.currentRevision + 1
        const now = new Date().toISOString()
        const dir = this.artifactDir(fresh.id, nextRev)
        writeFileSync(join(dir, 'prd.md'), nextContent, 'utf8')
        if (pages.length) fresh.pages = pages
        if (transitions.length) fresh.transitions = transitions
        fresh.currentRevision = nextRev
        fresh.revisions.push({
          revision: nextRev,
          createdAt: now,
          instruction: `按「${paradigmName}」查漏补缺自动升级`,
          content: nextContent,
          contentHash: sha256(nextContent),
          referencesUsed: prev.referencesUsed,
          designSystemId: prev.designSystemId,
          appliedAssets: prev.appliedAssets,
        })
        const saved = this.persist(fresh)
        this.jobs.updateItem(jobId, 'patch', { status: 'done', stageText: `已升级至 v${nextRev}` })
        this.jobs.finish(jobId, 'done', `已按「${paradigmName}」补全缺口并升级至 v${nextRev}`, { audit, record: saved })
        return { audit, record: saved }
      } catch (err: any) {
        const msg = err?.details?.message || err?.message || String(err)
        this.jobs.updateItem(jobId, input.autoApply ? 'patch' : 'audit', { status: 'failed', stageText: '执行失败', error: msg })
        this.jobs.finish(jobId, 'failed', msg)
        throw err
      }
    }

    if (input.background && jobId) {
      void run().catch(() => {})
      return { accepted: true, jobId }
    }
    return run()
  }

  /** Update editable page list & transitions on a PRD or UI artifact. */
  updatePages(input: { id: string; pages: PageSpec[]; transitions: PageTransition[] }): StudioArtifactRecord {
    const record = this.get(input.id)
    if (!Array.isArray(input.pages) || !input.pages.length) fail('INVALID_ARGUMENTS', { message: '页面清单至少需要保留 1 个页面。' })
    record.pages = input.pages.slice(0, 12).map((p, idx) => ({
      id: String(p.id || `page-${idx + 1}`).replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || `page-${idx + 1}`,
      name: String(p.name || `页面 ${idx + 1}`).trim(),
      route: String(p.route || `/page-${idx + 1}`).trim(),
      summary: String(p.summary || '').trim(),
      isPrimary: idx === 0 || Boolean(p.isPrimary),
    }))
    record.transitions = Array.isArray(input.transitions)
      ? input.transitions.filter(t => t?.from && t?.to).map(t => ({ from: String(t.from), to: String(t.to), trigger: String(t.trigger || '点击跳转') }))
      : []
    return this.persist(record)
  }

  /** Role 2 (UI Designer) Stage 1: Primary page 1-2 style comparison (PC or APP) + auto-create project. */
  async generateUiDesign(input: {
    goal?: string
    title?: string
    platform?: TargetPlatform
    sourcePrdId?: string
    designSystemIds?: string[]
    componentVariantIds?: string[]
    paradigmId?: string
    jobId?: string
    background?: boolean
    pinnedCardIds?: string[]
    pages?: PageSpec[]
    transitions?: PageTransition[]
    renderScreenshots?: boolean
  }, project?: string): Promise<any> {
    let prdMarkdown = ''
    let goal = String(input.goal ?? '').trim()
    let pinnedCardIds = input.pinnedCardIds ?? []
    let platform: TargetPlatform = input.platform === 'mobile' ? 'mobile' : 'web'
    let pages: PageSpec[] = input.pages ?? []
    let transitions: PageTransition[] = input.transitions ?? []
    let inheritedProject = project
    let upstreamParadigmId: string | null | undefined

    if (input.sourcePrdId) {
      const prd = this.get(input.sourcePrdId)
      prdMarkdown = prd.revisions.at(-1)?.content ?? ''
      if (!goal) goal = prd.goal
      if (!pinnedCardIds.length) pinnedCardIds = prd.pinnedCardIds
      if (!input.platform && prd.platform) platform = prd.platform
      if (!pages.length && prd.pages?.length) pages = prd.pages
      if (!transitions.length && prd.transitions?.length) transitions = prd.transitions
      if (!inheritedProject && prd.projectId) inheritedProject = prd.projectId
      upstreamParadigmId = prd.paradigmId
    }
    const paradigmId = this.resolveRoleParadigm('ui', input.paradigmId, upstreamParadigmId)
    if (!goal && !prdMarkdown) fail('GOAL_REQUIRED', { message: '请输入页面视觉设计目标，或先从产品经理阶段承接一份 PRD。' })
    if (!pages.length) {
      pages = [{ id: 'home', name: '主页面', route: '/home', summary: goal.slice(0, 80), isPrimary: true }]
    }
    const primaryPage = pages.find(p => p.isPrimary) ?? pages[0]!

    const defaultPair = platform === 'mobile' ? ['apple-hig-mobile', 'minimal-mono-app'] : ['shadcn-ui', 'ant-design-5']
    const rawDsIds = Array.isArray(input.designSystemIds) && input.designSystemIds.length
      ? input.designSystemIds.slice(0, 2)
      : defaultPair

    const id = `ui-${randomUUID().slice(0, 10)}`
    const now = new Date().toISOString()
    const dir = this.artifactDir(id, 1)
    const jobId = (input.jobId || input.background)
      ? this.jobs.start(
          input.jobId,
          'ui-design',
          `并行生成 ${rawDsIds.length} 套主页面视觉稿`,
          rawDsIds.map((dsId, i) => {
            const dsName = this.app.designSystems.get(dsId, inheritedProject)?.name || dsId
            return { id: dsId, label: `${rawDsIds.length > 1 ? `方案 ${String.fromCharCode(65 + i)}` : '主方案'} · ${dsName.split('·')[0]!.trim()}` }
          }),
          id,
        )
      : undefined

    const run = async (): Promise<StudioArtifactRecord> => {
    const settled = await Promise.allSettled(rawDsIds.map(async (dsId, i) => {
      const variantId = `v${i + 1}-${dsId.replace(/[^a-z0-9_-]/gi, '').slice(0, 16)}`
      const label = rawDsIds.length > 1 ? `方案 ${String.fromCharCode(65 + i)}` : '主视觉方案'
      const dsMeta = this.app.designSystems.get(dsId, inheritedProject)
      try {
        this.jobs.updateItem(jobId, dsId, { status: 'assembling', stageText: '正在装配视觉范式与组件骨架…' })
        const assembled = await assembleGenerationContext(this.app, {
          goal: goal || '高保真 UI 视觉设计稿',
          role: 'ui',
          project: inheritedProject,
          pinnedCardIds,
          designSystemId: dsId,
          componentVariantIds: input.componentVariantIds,
          paradigmId,
        })
        const ds = assembled.designSystem!
        const isMobile = platform === 'mobile' || ds.platform === 'mobile'

        this.jobs.updateItem(jobId, dsId, { status: 'generating', stageText: `AI 正在绘制「${ds.name.split('·')[0]!.trim()}」HTML/CSS…` })
        const prompt = [
          `你是资深 UI 视觉总监。请为【${isMobile ? '手机 APP 端 (390px)' : '电脑 PC 端 (1440px)'}】产品的主页面「${primaryPage.name}」打造【${label} · ${ds.name}】方向的高保真视觉设计稿（完整单文件 HTML+CSS+可选交互JS）。`,
          '硬性视觉与组件结构规范：',
          '1. 严格应用注入的 `--ds-*` 视觉令牌与常驻专业设计法则，拒绝千篇一律的灰白纯文字模板。',
          '2. **语义区块标注（必须遵守）**：给页面每个主要视觉模块加上 `data-section="<英文id>" data-section-name="<中文名称>" data-component-type="<timeline-progress|gallery-showcase|segmented-nav|list-preview|kpi-overview|detail-overlay>"` 属性，方便用户点选任意区块做融合组件替换或 AI 局部修改。',
          '3. **视觉配图与矢量图标增强**：严禁用零散 Emoji 敷衍替代界面图标；统一使用 1.75px~2px 线性/双色内联 SVG 图标，并为首屏焦点区、核心卡片封面或路径节点绘制精致的主题色内联 SVG 场景插画或渐变视觉底纹（100% 离线不裂图）。',
          '4. **表格与窄视口防重叠**：所有表格外层必须包 `overflow-x: auto`，姓名/标题首列必须设 `min-width: 180px; white-space: nowrap`。',
          isMobile ? '5. 按 390px 手机画框居中呈现，含顶部状态/标题栏与固定底部 TabBar（≥44px 热区）。' : '5. 按现代桌面端布局呈现，层次清晰、无横向溢出。',
          '6. 在 `<head>` 中加入 `<meta name="design-rationale" content="一句话说明设计思路与视觉亮点">`。',
          '7. 只输出完整 HTML 代码，不要额外说明。',
          '',
          `主页面：${primaryPage.name}（${primaryPage.summary}）`,
          pages.length > 1 ? `全站页面清单（可在导航栏体现入口）：${pages.map(p => p.name).join('、')}` : '',
          `总体产品目标：\n${goal}`,
          prdMarkdown ? `\n承接的产品 PRD：\n${prdMarkdown.slice(0, 5000)}` : '',
          assembled.promptContext ? `\n${assembled.promptContext}` : '',
        ].filter(Boolean).join('\n\n')

        const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
        const html = injectDesignTokensCss(extractHtmlDocument(res.text), ds)
        const rationaleMatch = /<meta\s+name=["']design-rationale["']\s+content=["']([^"']+)["']/i.exec(html)
        const rationale = rationaleMatch?.[1]?.trim() || `基于「${ds.name}」构建，突出${ds.styleKeywords.slice(0, 3).join('、')}气质。`

        const vDir = join(dir, variantId)
        mkdirSync(vDir, { recursive: true })
        writeFileSync(join(vDir, 'design.html'), html, 'utf8')
        let screenshots: ScreenshotItem[] = []
        if (input.renderScreenshots !== false) {
          this.jobs.updateItem(jobId, dsId, { status: 'screenshotting', stageText: '正在渲染多视口预览图…' })
          screenshots = await this.captureScreenshots(html, vDir, isMobile, `${variantId}-`)
        }
        this.jobs.updateItem(jobId, dsId, { status: 'done', stageText: '已完成' })
        return {
          referencesUsed: assembled.referencesUsed,
          appliedAssets: assembled.appliedAssets,
          variant: {
            id: variantId,
            label: `${label} · ${ds.name.split('·')[0]!.trim()}`,
            designSystemId: ds.id,
            designSystemName: ds.name,
            rationale,
            html,
            contentHash: sha256(html),
            screenshots,
          } as UiDesignVariant,
        }
      } catch (err: any) {
        const msg = err?.details?.message || err?.message || String(err)
        this.jobs.updateItem(jobId, dsId, { status: 'failed', stageText: '生成失败', error: msg })
        throw { designSystemId: dsId, designSystemName: dsMeta?.name || dsId, error: msg }
      }
    }))

    const built = settled
      .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled')
      .map(r => r.value)
    const failedVariants = settled
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map(r => ({
        designSystemId: String(r.reason?.designSystemId || 'unknown'),
        designSystemName: String(r.reason?.designSystemName || '未知风格'),
        error: String(r.reason?.error || r.reason?.message || r.reason || '生成失败'),
      }))

    if (!built.length) {
      const summary = failedVariants.map(f => `${f.designSystemName}: ${f.error}`).join('；')
      this.jobs.finish(jobId, 'failed', summary)
      fail('UI_GENERATION_FAILED', { message: `所有视觉方案均生成失败：${summary}` })
    }

    const variants = built.map(b => b.variant)
    const referencesUsed = built[0]?.referencesUsed ?? []
    const appliedAssets = built[0]?.appliedAssets
    const first = variants[0]!
    const titleMatch = /<title>([^<]+)<\/title>/i.exec(first.html)
    const title = input.title?.trim() || titleMatch?.[1]?.trim() || `${goal.slice(0, 28)} 视觉稿`
    const { projectId, autoCreatedProjectId } = this.ensureProject(inheritedProject, title, platform)

    const pageDrafts: Record<string, PageDraft> = {
      [primaryPage.id]: {
        pageId: primaryPage.id,
        name: primaryPage.name,
        html: first.html,
        contentHash: first.contentHash,
        revision: 1,
        updatedAt: now,
      },
    }

    const record: StudioArtifactRecord = {
      id,
      kind: 'ui-design',
      mode: 'lite',
      platform,
      projectId: projectId || null,
      ...(autoCreatedProjectId ? { autoCreatedProjectId } : {}),
      title,
      goal,
      sourcePrdId: input.sourcePrdId,
      finalizedVariantId: variants.length === 1 && !failedVariants.length ? first.id : null,
      designSystemId: first.designSystemId,
      paradigmId: appliedAssets?.paradigm?.id ?? null,
      appliedAssets,
      pinnedCardIds,
      pages,
      transitions,
      currentRevision: 1,
      revisions: [{
        revision: 1,
        createdAt: now,
        instruction: goal,
        content: first.html,
        contentHash: first.contentHash,
        referencesUsed,
        designSystemId: first.designSystemId,
        appliedAssets,
        screenshots: first.screenshots,
        variants,
        ...(failedVariants.length ? { failedVariants } : {}),
        pageDrafts,
      }],
      createdAt: now,
      updatedAt: now,
    }
    const saved = this.persist(record)
    this.jobs.finish(
      jobId,
      failedVariants.length ? 'partial' : 'done',
      failedVariants.length ? `成功 ${variants.length} 套，失败 ${failedVariants.length} 套（可单套重试）` : `已生成 ${variants.length} 套方案`,
      { record: saved },
    )
    return saved
    }
    if (input.background && jobId) {
      void run().catch(() => {})
      return { accepted: true, jobId, id }
    }
    return run()
  }

  /** Role 2 (UI Designer): retry a single failed style variant and merge into current revision. */
  async retryUiVariant(input: { id: string; designSystemId: string; jobId?: string; background?: boolean; renderScreenshots?: boolean }, project?: string): Promise<any> {
    const record = this.get(input.id)
    if (record.kind !== 'ui-design') fail('INVALID_ARGUMENTS', { message: '只有 UI 设计稿支持重试失败方案。' })
    const latest = record.revisions.at(-1)!
    const dsId = String(input.designSystemId || '').trim()
    if (!dsId) fail('INVALID_ARGUMENTS', { message: '请指定要重试的视觉风格 ID。' })
    const prdMarkdown = record.sourcePrdId ? (this.get(record.sourcePrdId).revisions.at(-1)?.content ?? '') : ''
    const primaryPage = record.pages?.find(p => p.isPrimary) ?? record.pages?.[0] ?? { id: 'home', name: '主页面', route: '/home', summary: record.goal.slice(0, 80), isPrimary: true }
    const dsMeta = this.app.designSystems.get(dsId, project ?? record.projectId ?? undefined)
    const jobId = (input.jobId || input.background) ? this.jobs.start(input.jobId, 'ui-design', `重试方案 · ${dsMeta.name}`, [{ id: dsId, label: dsMeta.name }], record.id) : undefined

    const run = async (): Promise<StudioArtifactRecord> => {
    try {
      this.jobs.updateItem(jobId, dsId, { status: 'assembling', stageText: '正在装配视觉上下文…' })
      const assembled = await assembleGenerationContext(this.app, {
        goal: record.goal || '高保真 UI 视觉设计稿',
        role: 'ui',
        project: project ?? record.projectId ?? undefined,
        pinnedCardIds: record.pinnedCardIds,
        designSystemId: dsId,
        paradigmId: record.paradigmId ?? undefined,
      })
      const ds = assembled.designSystem!
      const isMobile = record.platform === 'mobile' || ds.platform === 'mobile'
      const variantIdx = (latest.variants?.length ?? 0) + 1
      const variantId = `v${variantIdx}-${dsId.replace(/[^a-z0-9_-]/gi, '').slice(0, 16)}`
      const label = `方案 ${String.fromCharCode(64 + variantIdx)}`

      this.jobs.updateItem(jobId, dsId, { status: 'generating', stageText: `AI 正在重绘「${ds.name.split('·')[0]!.trim()}」…` })
      const prompt = [
        `你是资深 UI 视觉总监。请为【${isMobile ? '手机 APP 端 (390px)' : '电脑 PC 端 (1440px)'}】产品的主页面「${primaryPage.name}」打造【${label} · ${ds.name}】方向的高保真视觉设计稿（完整单文件 HTML+CSS+可选交互JS）。`,
        '严格应用 `--ds-*` 视觉令牌、标注 `data-section` 与 `data-section-name`，在 `<head>` 写 `<meta name="design-rationale" content="...">`，只输出完整 HTML 代码。',
        `主页面：${primaryPage.name}（${primaryPage.summary}）`,
        `总体产品目标：\n${record.goal}`,
        prdMarkdown ? `\n承接的产品 PRD：\n${prdMarkdown.slice(0, 5000)}` : '',
        assembled.promptContext ? `\n${assembled.promptContext}` : '',
      ].filter(Boolean).join('\n\n')

      const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
      const html = injectDesignTokensCss(extractHtmlDocument(res.text), ds)
      const rationaleMatch = /<meta\s+name=["']design-rationale["']\s+content=["']([^"']+)["']/i.exec(html)
      const rationale = rationaleMatch?.[1]?.trim() || `基于「${ds.name}」构建。`
      const dir = this.artifactDir(record.id, record.currentRevision)
      const vDir = join(dir, variantId)
      mkdirSync(vDir, { recursive: true })
      writeFileSync(join(vDir, 'design.html'), html, 'utf8')
      let screenshots: ScreenshotItem[] = []
      if (input.renderScreenshots !== false) {
        this.jobs.updateItem(jobId, dsId, { status: 'screenshotting', stageText: '正在渲染预览图…' })
        screenshots = await this.captureScreenshots(html, vDir, isMobile, `${variantId}-`)
      }
      latest.variants = [...(latest.variants ?? []), {
        id: variantId,
        label: `${label} · ${ds.name.split('·')[0]!.trim()}`,
        designSystemId: ds.id,
        designSystemName: ds.name,
        rationale,
        html,
        contentHash: sha256(html),
        screenshots,
      }]
      latest.failedVariants = (latest.failedVariants ?? []).filter(f => f.designSystemId !== dsId)
      const saved = this.persist(record)
      this.jobs.updateItem(jobId, dsId, { status: 'done', stageText: '重试成功' })
      this.jobs.finish(jobId, 'done', `方案「${ds.name}」已补齐`, { record: saved })
      return saved
    } catch (err: any) {
      const msg = err?.details?.message || err?.message || String(err)
      this.jobs.updateItem(jobId, dsId, { status: 'failed', stageText: '重试失败', error: msg })
      this.jobs.finish(jobId, 'failed', msg)
      throw err
    }
    }
    if (input.background && jobId) {
      void run().catch(() => {})
      return { accepted: true, jobId }
    }
    return run()
  }

  /** Role 2 (UI Designer): finalize primary variant. */
  finalizeUiDesign(input: { id: string; variantId: string }): StudioArtifactRecord {
    const record = this.get(input.id)
    if (record.kind !== 'ui-design') fail('INVALID_ARGUMENTS', { message: '只有 UI 设计稿支持定稿操作。' })
    const latest = record.revisions.at(-1)!
    const target = (latest.variants ?? []).find(v => v.id === input.variantId)
    if (!target) fail('NOT_FOUND', { message: '未找到指定的设计方案。' })
    record.finalizedVariantId = target.id
    record.designSystemId = target.designSystemId
    const primary = record.pages?.find(p => p.isPrimary) ?? record.pages?.[0]
    if (primary) {
      latest.pageDrafts = latest.pageDrafts ?? {}
      latest.pageDrafts[primary.id] = {
        pageId: primary.id, name: primary.name, html: target.html, contentHash: target.contentHash,
        revision: record.currentRevision, updatedAt: new Date().toISOString(),
      }
    }
    return this.persist(record)
  }

  /** Role 2 (UI Designer) Stage 2: generate remaining pages in parallel (concurrency 2) with per-page persist & partial fault tolerance. */
  async generateRemainingPages(input: { id: string; pageIds?: string[]; concurrency?: number; jobId?: string; background?: boolean }, project?: string): Promise<any> {
    const record = this.get(input.id)
    if (record.kind !== 'ui-design') fail('INVALID_ARGUMENTS', { message: '只有 UI 设计稿支持批量生成其余页面。' })
    const latest = record.revisions.at(-1)!
    const chosenId = record.finalizedVariantId || latest.variants?.[0]?.id
    const chosen = latest.variants?.find(v => v.id === chosenId) ?? latest.variants?.[0]
    if (!chosen) fail('NOT_FOUND', { message: '请先生成并选定主页面视觉方案。' })

    const pages = record.pages ?? []
    const existing = latest.pageDrafts ?? {}
    const targets = pages.filter(p => (input.pageIds?.length ? input.pageIds.includes(p.id) : !existing[p.id]))
    if (!targets.length) return record

    const ds = this.app.designSystems.get(chosen.designSystemId, project ?? record.projectId ?? undefined)
    const isMobile = record.platform === 'mobile' || ds.platform === 'mobile'
    const concurrency = Math.min(Math.max(Number(input.concurrency ?? 2), 1), 3)
    const dir = this.artifactDir(record.id, record.currentRevision)
    const jobId = (input.jobId || input.background)
      ? this.jobs.start(input.jobId, 'ui-pages', `并行生成其余 ${targets.length} 个页面（并发 ${concurrency}）`, targets.map(p => ({ id: p.id, label: p.name })), record.id)
      : undefined

    const run = async (): Promise<StudioArtifactRecord> => {
    const failedMap = new Map<string, { pageId: string; name: string; error: string }>()
    for (const prevFail of latest.failedPages ?? []) {
      if (!targets.some(t => t.id === prevFail.pageId)) failedMap.set(prevFail.pageId, prevFail)
    }

    const queue = [...targets]
    let successCount = 0
    const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      while (queue.length) {
        const page = queue.shift()!
        try {
          this.jobs.updateItem(jobId, page.id, { status: 'generating', stageText: `正在生成「${page.name}」…` })
          const relTransitions = (record.transitions ?? []).filter(t => t.from === page.id || t.to === page.id)
          const prompt = [
            `你是资深 UI 视觉设计师。主页面已定稿（采用「${ds.name}」视觉体系），现在请严格沿用主页面的导航结构、配色、圆角、字阶与视觉气质，生成子页面「${page.name}（${page.route}）」的高保真单文件 HTML。`,
            '要求：',
            '1. 给每个主要区块标注 `data-section="<id>" data-section-name="<中文名>"`。',
            '2. 表格必须包 `overflow-x: auto`，首列 `min-width: 180px; white-space: nowrap`。',
            isMobile ? '3. 保持 390px 手机画框与统一底部 TabBar。' : '3. 保持与主页面一致的桌面端导航与布局骨架。',
            '4. 只输出完整 HTML 代码。',
            '',
            `当前子页面：${page.name}（${page.summary}）`,
            relTransitions.length ? `页面跳转关系：${relTransitions.map(t => `${t.from} -> ${t.to} (${t.trigger})`).join('；')}` : '',
            `主页面参考 HTML（复用其设计语言与导航结构）：\n${chosen.html.slice(0, 6000)}`,
          ].filter(Boolean).join('\n\n')

          const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
          const html = injectDesignTokensCss(extractHtmlDocument(res.text), ds)
          writeFileSync(join(dir, `page-${page.id}.html`), html, 'utf8')
          existing[page.id] = {
            pageId: page.id,
            name: page.name,
            html,
            contentHash: sha256(html),
            revision: 1,
            updatedAt: new Date().toISOString(),
          }
          failedMap.delete(page.id)
          successCount++
          latest.pageDrafts = existing
          latest.failedPages = [...failedMap.values()]
          this.persist(record)
          this.jobs.updateItem(jobId, page.id, { status: 'done', stageText: '已完成' })
        } catch (err: any) {
          const msg = err?.details?.message || err?.message || String(err)
          failedMap.set(page.id, { pageId: page.id, name: page.name, error: msg })
          latest.failedPages = [...failedMap.values()]
          this.persist(record)
          this.jobs.updateItem(jobId, page.id, { status: 'failed', stageText: '生成失败', error: msg })
        }
      }
    })
    await Promise.all(workers)
    latest.pageDrafts = existing
    latest.failedPages = [...failedMap.values()]
    const failCount = targets.filter(t => failedMap.has(t.id)).length
    if (successCount === 0 && failCount > 0) {
      const summary = [...failedMap.values()].map(f => `${f.name}: ${f.error}`).join('；')
      this.jobs.finish(jobId, 'failed', summary)
      this.persist(record)
      fail('PAGES_GENERATION_FAILED', { message: `其余页面生成失败：${summary}` })
    }
    const saved = this.persist(record)
    this.jobs.finish(
      jobId,
      failCount > 0 ? 'partial' : 'done',
      failCount > 0 ? `完成 ${successCount} 页，失败 ${failCount} 页（可仅重试失败页）` : `全部 ${successCount} 页已完成`,
      { record: saved },
    )
    return saved
    }
    if (input.background && jobId) {
      void run().catch(() => {})
      return { accepted: true, jobId }
    }
    return run()
  }

  /** Revise a single page independently inside a multi-page UI design. */
  async revisePage(input: { id: string; pageId: string; instruction: string }, project?: string): Promise<StudioArtifactRecord> {
    const instruction = String(input.instruction ?? '').trim()
    if (!instruction) fail('INSTRUCTION_REQUIRED', { message: '请输入该页面的修改意见。' })
    const record = this.get(input.id)
    const latest = record.revisions.at(-1)!
    const draft = latest.pageDrafts?.[input.pageId]
    if (!draft) fail('NOT_FOUND', { message: `未找到页面 ${input.pageId} 的设计稿。` })
    const ds = record.designSystemId ? this.app.designSystems.get(record.designSystemId, project ?? record.projectId ?? undefined) : null

    const prompt = [
      `请针对页面「${draft.name}」按修改意见精准调整，保留 ` + '`data-section`' + ` 区块属性与视觉一致性，输出完整单文件 HTML。`,
      `修改意见：\n${instruction}`,
      `当前页面 HTML：\n${draft.html}`,
    ].join('\n\n')

    const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
    const nextHtml = injectDesignTokensCss(extractHtmlDocument(res.text), ds)
    const nextPageRev = draft.revision + 1
    latest.pageDrafts![input.pageId] = {
      ...draft,
      html: nextHtml,
      contentHash: sha256(nextHtml),
      revision: nextPageRev,
      updatedAt: new Date().toISOString(),
    }
    const dir = this.artifactDir(record.id, record.currentRevision)
    writeFileSync(join(dir, `page-${input.pageId}-r${nextPageRev}.html`), nextHtml, 'utf8')
    return this.persist(record)
  }

  /** Surgical component swap or AI regional edit on a single `data-section` (or page-wide component type). */
  async reviseSection(input: {
    id: string
    pageId?: string
    variantId?: string
    sectionId: string
    sectionName?: string
    mode: 'swap' | 'ai'
    swapPresetId?: string
    componentVariantId?: string
    scope?: 'section' | 'page-type'
    instruction?: string
  }, project?: string): Promise<StudioArtifactRecord> {
    const record = this.get(input.id)
    const latest = record.revisions.at(-1)!

    let currentHtml = latest.content
    let targetType: 'page' | 'variant' | 'proto' = 'proto'
    let targetVariant: UiDesignVariant | undefined
    if (record.kind === 'ui-design') {
      if (input.pageId && latest.pageDrafts?.[input.pageId]) {
        currentHtml = latest.pageDrafts[input.pageId]!.html
        targetType = 'page'
      } else {
        const vid = input.variantId || record.finalizedVariantId || latest.variants?.[0]?.id
        targetVariant = latest.variants?.find(v => v.id === vid) ?? latest.variants?.[0]
        if (!targetVariant) fail('NOT_FOUND')
        currentHtml = targetVariant.html
        targetType = 'variant'
      }
    }

    const compId = input.componentVariantId || input.swapPresetId
    const richVariant = input.mode === 'swap' && compId ? this.app.componentLibrary.get(compId) : undefined
    const legacySwap = input.mode === 'swap' && !richVariant ? this.app.designSystems.listSwaps().find(s => s.id === compId) : undefined
    const editInstruction = input.mode === 'swap'
      ? (richVariant?.adaptInstruction || legacySwap?.instruction || input.instruction || '优化该组件的视觉结构与交互体验')
      : String(input.instruction ?? '').trim()
    if (!editInstruction) fail('INSTRUCTION_REQUIRED', { message: '请选择组件替换样式或输入局部修改指令。' })

    const variantCodeBlock = richVariant ? [
      `目标组件变体：${richVariant.name}（${richVariant.themeMode === 'adaptive' ? '自适应任意主题，请用当前页面 --ds-* 变量融合色调' : richVariant.designSystemId}）`,
      `参考 HTML 骨架：\n\`\`\`html\n${richVariant.code.html}\n\`\`\``,
      `参考 CSS 样式：\n\`\`\`css\n${richVariant.code.css}\n\`\`\``,
      richVariant.code.js ? `参考 JS 动效：\n\`\`\`js\n${richVariant.code.js}\n\`\`\`` : '',
    ].filter(Boolean).join('\n') : ''

    const probe = replaceDataSection(currentHtml, input.sectionId, '__PLACEHOLDER__')
    const ds = record.designSystemId ? this.app.designSystems.get(record.designSystemId, project ?? record.projectId ?? undefined) : null
    let nextHtml: string

    if (input.scope === 'page-type' || !probe.found) {
      const prompt = [
        input.scope === 'page-type'
          ? `你正在执行【全页同类组件统一换肤/替换】。请把页面中所有与「${input.sectionName || input.sectionId}」同类的组件统一升级为目标组件实现，严格保留页面布局与全部业务数据，输出完整单文件 HTML。`
          : `请只修改页面中的「${input.sectionName || input.sectionId}」区域，严格保留页面其他部分不变，输出完整单文件 HTML。`,
        ds ? `当前设计系统：${ds.promptFragment}` : '',
        variantCodeBlock,
        `修改/替换要求：\n${editInstruction}`,
        `当前 HTML：\n${currentHtml}`,
      ].filter(Boolean).join('\n\n')
      const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
      nextHtml = injectDesignTokensCss(extractHtmlDocument(res.text), ds)
    } else {
      const prompt = [
        `你正在执行【局部组件替换/修改】。只需要重写下面这一个 \`data-section="${input.sectionId}"\`（${input.sectionName || input.sectionId}）HTML 片段，保持相同的 \`data-section\`、\`data-section-name\` 属性与页面已有的 CSS 变量风格，保留原片段中的真实业务文案与数据。`,
        '要求：只输出替换后的该单个 HTML 元素片段（可附带局部 `<style>` 与 `<script>`），不要输出整个页面 `<html>/<head>/<body>`。',
        ds ? `当前设计系统：${ds.promptFragment}` : '',
        variantCodeBlock,
        `局部修改/替换要求：\n${editInstruction}`,
        `原局部片段：\n${probe.original}`,
      ].filter(Boolean).join('\n\n')
      const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
      const fragment = extractCodeFence(res.text).replace(/^```html\s*/i, '').replace(/```$/i, '').trim()
      nextHtml = replaceDataSection(currentHtml, input.sectionId, fragment).updated
    }

    const now = new Date().toISOString()
    if (targetType === 'page' && input.pageId) {
      const prevDraft = latest.pageDrafts![input.pageId]!
      latest.pageDrafts![input.pageId] = {
        ...prevDraft, html: nextHtml, contentHash: sha256(nextHtml), revision: prevDraft.revision + 1, updatedAt: now,
      }
      return this.persist(record)
    }

    const nextRev = record.currentRevision + 1
    const dir = this.artifactDir(record.id, nextRev)
    if (targetType === 'variant' && targetVariant) {
      const updatedVariants = (latest.variants ?? []).map(v => v.id === targetVariant!.id ? { ...v, html: nextHtml, contentHash: sha256(nextHtml) } : v)
      const primary = record.pages?.find(p => p.isPrimary) ?? record.pages?.[0]
      const nextDrafts = { ...(latest.pageDrafts ?? {}) }
      if (primary) nextDrafts[primary.id] = { pageId: primary.id, name: primary.name, html: nextHtml, contentHash: sha256(nextHtml), revision: nextRev, updatedAt: now }
      record.currentRevision = nextRev
      record.revisions.push({
        revision: nextRev, createdAt: now, instruction: `[局部:${input.sectionName || input.sectionId}] ${editInstruction}`,
        content: nextHtml, contentHash: sha256(nextHtml), referencesUsed: latest.referencesUsed,
        designSystemId: latest.designSystemId, variants: updatedVariants, pageDrafts: nextDrafts,
      })
      return this.persist(record)
    }

    writeFileSync(join(dir, 'index.html'), nextHtml, 'utf8')
    record.currentRevision = nextRev
    record.revisions.push({
      revision: nextRev, createdAt: now, instruction: `[局部:${input.sectionName || input.sectionId}] ${editInstruction}`,
      content: nextHtml, contentHash: sha256(nextHtml), referencesUsed: latest.referencesUsed,
      designSystemId: latest.designSystemId,
    })
    return this.persist(record)
  }

  /** Role 3 (Frontend Developer): multi-page interactive DEMO inheriting finalized UI + pages + PRD. */
  async generatePrototype(input: {
    goal?: string
    title?: string
    platform?: TargetPlatform
    sourcePrdId?: string
    sourceUiDesignId?: string
    sourceVariantId?: string
    mode?: CreationMode
    pinnedCardIds?: string[]
    designSystemId?: string
    paradigmId?: string
    jobId?: string
    background?: boolean
    requirementMatrix?: any[]
    interactionNotes?: string
    renderScreenshots?: boolean
  }, project?: string): Promise<any> {
    let prdMarkdown = ''
    let uiReferenceHtml = ''
    let uiRationale = ''
    let goal = String(input.goal ?? '').trim()
    let pinnedCardIds = input.pinnedCardIds ?? []
    let designSystemId = input.designSystemId
    let upstreamParadigmId: string | null | undefined
    let resolvedPrdId = input.sourcePrdId
    let platform: TargetPlatform = input.platform === 'mobile' ? 'mobile' : 'web'
    let pages: PageSpec[] = []
    let transitions: PageTransition[] = []
    let pageDraftsSummary = ''
    let inheritedProject = project

    if (input.sourceUiDesignId) {
      const uiRec = this.get(input.sourceUiDesignId)
      const latest = uiRec.revisions.at(-1)!
      const chosenId = input.sourceVariantId || uiRec.finalizedVariantId || latest.variants?.[0]?.id
      const chosen = latest.variants?.find(v => v.id === chosenId) ?? latest.variants?.[0]
      if (chosen) {
        uiReferenceHtml = chosen.html
        uiRationale = chosen.rationale
        if (!designSystemId) designSystemId = chosen.designSystemId
      }
      if (!goal) goal = uiRec.goal
      if (!resolvedPrdId && uiRec.sourcePrdId) resolvedPrdId = uiRec.sourcePrdId
      if (!pinnedCardIds.length) pinnedCardIds = uiRec.pinnedCardIds
      if (!upstreamParadigmId && uiRec.paradigmId) upstreamParadigmId = uiRec.paradigmId
      if (!input.platform && uiRec.platform) platform = uiRec.platform
      if (uiRec.pages?.length) pages = uiRec.pages
      if (uiRec.transitions?.length) transitions = uiRec.transitions
      if (!inheritedProject && uiRec.projectId) inheritedProject = uiRec.projectId
      const drafts = Object.values(latest.pageDrafts ?? {})
      if (drafts.length > 1) {
        pageDraftsSummary = `已定稿多页面清单（必须在单文件原型内用 JS 路由实现页面间真实点击切换）：\n` +
          drafts.map(d => `- ${d.name} (${d.pageId})`).join('\n')
      }
    }

    if (resolvedPrdId) {
      const prd = this.get(resolvedPrdId)
      prdMarkdown = prd.revisions.at(-1)?.content ?? ''
      if (!goal) goal = prd.goal
      if (!pinnedCardIds.length) pinnedCardIds = prd.pinnedCardIds
      if (!designSystemId) designSystemId = prd.designSystemId ?? undefined
      if (!upstreamParadigmId && prd.paradigmId) upstreamParadigmId = prd.paradigmId
      if (!input.platform && prd.platform) platform = prd.platform
      if (!pages.length && prd.pages?.length) pages = prd.pages
      if (!transitions.length && prd.transitions?.length) transitions = prd.transitions
      if (!inheritedProject && prd.projectId) inheritedProject = prd.projectId
    }

    const paradigmId = this.resolveRoleParadigm('fe', input.paradigmId, upstreamParadigmId)

    if (!goal && !prdMarkdown && !uiReferenceHtml) {
      fail('GOAL_REQUIRED', { message: '请输入前端交互需求，或先承接 UI 定稿 / 产品 PRD。' })
    }

    const jobId = (input.jobId || input.background) ? this.jobs.start(input.jobId, 'prototype', '生成可交互前端原型 DEMO', [{ id: 'proto', label: '交互原型 HTML/JS' }]) : undefined
    const run = async (): Promise<StudioArtifactRecord> => {
    try {
      this.jobs.updateItem(jobId, 'proto', { status: 'assembling', stageText: '正在装配前端工程 Skill 与上游定稿…' })
      const assembled = await assembleGenerationContext(this.app, {
        goal: goal || '高保真交互原型',
        role: 'fe',
        project: inheritedProject,
        pinnedCardIds,
        designSystemId: designSystemId ?? (platform === 'mobile' ? 'apple-hig-mobile' : 'shadcn-ui'),
        paradigmId,
        requirementMatrix: input.requirementMatrix,
      })
      this.jobs.updateItem(jobId, 'proto', { status: 'generating', stageText: '正在编写交互逻辑与多页路由…' })

    const isMobile = platform === 'mobile' || assembled.designSystem?.platform === 'mobile'
    const prompt = [
      `你是顶级前端交互工程师。请输出一个【${isMobile ? '手机 APP 端 (390px)' : '电脑 PC 端 (1440px)'}】完整、自包含、所有按钮与多页面跳转都能真实操作的单文件 HTML 交互原型（DEMO）。`,
      '硬性工程与交互标准：',
      uiReferenceHtml
        ? '1. **高保真还原 UI 定稿**：严格沿用下方 UI 定稿的配色、排版、布局结构，并保留主要区块的 `data-section` 和 `data-section-name` 属性。'
        : '1. **现代高保真视觉**：严格使用注入的 `--ds-*` 设计令牌，并给各主要模块标注 `data-section` 与 `data-section-name`。',
      '2. **真实交互与多页跳转**：用原生 JS 实现搜索过滤、状态标签切换、弹窗/抽屉表单校验与增删改；若有多页面清单，必须在页面内用 JS 实现导航菜单与按钮的**真实多页切换与返回**。',
      '3. **表格防重叠**：表格外层包 `overflow-x: auto`，首列 `min-width: 180px; white-space: nowrap`。',
      '4. 内置 6~10 条真实中文 Mock 数据，零外网强依赖，双击离线流畅运行。',
      '5. 只输出完整 HTML 代码，不要额外解释。',
      '',
      `开发目标：\n${goal}`,
      pageDraftsSummary,
      transitions.length ? `页面跳转关系：\n${transitions.map(t => `- ${t.from} -> ${t.to}（${t.trigger}）`).join('\n')}` : '',
      input.interactionNotes?.trim() ? `\n前端补充交互要求：\n${input.interactionNotes.trim()}` : '',
      uiReferenceHtml ? `\n【承接的 UI 视觉定稿】（${uiRationale}）：\n${uiReferenceHtml.slice(0, 10000)}` : '',
      prdMarkdown ? `\n【承接的产品 PRD】：\n${prdMarkdown.slice(0, 6000)}` : '',
      assembled.promptContext ? `\n${assembled.promptContext}` : '',
    ].filter(Boolean).join('\n\n')

    const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
    const html = injectDesignTokensCss(extractHtmlDocument(res.text), assembled.designSystem)
    const titleMatch = /<title>([^<]+)<\/title>/i.exec(html)
    const title = input.title?.trim() || titleMatch?.[1]?.trim() || goal.slice(0, 40) || '可交互原型 DEMO'
    const { projectId, autoCreatedProjectId } = this.ensureProject(inheritedProject, title, platform)

    const id = `proto-${randomUUID().slice(0, 10)}`
    const now = new Date().toISOString()
    const dir = this.artifactDir(id, 1)
    writeFileSync(join(dir, 'index.html'), html, 'utf8')

    let screenshots: ScreenshotItem[] = []
    if (input.renderScreenshots !== false) {
      this.jobs.updateItem(jobId, 'proto', { status: 'screenshotting', stageText: '正在渲染多视口预览图…' })
      screenshots = await this.captureScreenshots(html, dir, isMobile)
    }

    const record: StudioArtifactRecord = {
      id,
      kind: 'prototype',
      mode: input.mode ?? 'lite',
      platform,
      projectId: projectId || null,
      ...(autoCreatedProjectId ? { autoCreatedProjectId } : {}),
      title,
      goal,
      sourcePrdId: resolvedPrdId,
      sourceUiDesignId: input.sourceUiDesignId,
      sourceVariantId: input.sourceVariantId,
      designSystemId: assembled.designSystem?.id ?? null,
      paradigmId: assembled.appliedAssets.paradigm?.id ?? null,
      appliedAssets: assembled.appliedAssets,
      pinnedCardIds,
      pages,
      transitions,
      currentRevision: 1,
      revisions: [{
        revision: 1,
        createdAt: now,
        instruction: goal,
        content: html,
        contentHash: sha256(html),
        referencesUsed: assembled.referencesUsed,
        designSystemId: assembled.designSystem?.id ?? null,
        appliedAssets: assembled.appliedAssets,
        screenshots,
      }],
      createdAt: now,
      updatedAt: now,
    }
    const saved = this.persist(record)
    this.jobs.updateItem(jobId, 'proto', { status: 'done', stageText: '原型已生成' })
    this.jobs.finish(jobId, 'done', `已完成「${title}」`, { record: saved })
    return saved
    } catch (err: any) {
      const msg = err?.details?.message || err?.message || String(err)
      this.jobs.updateItem(jobId, 'proto', { status: 'failed', stageText: '生成失败', error: msg })
      this.jobs.finish(jobId, 'failed', msg)
      throw err
    }
    }
    if (input.background && jobId) {
      void run().catch(() => {})
      return { accepted: true, jobId }
    }
    return run()
  }

  /** Role 3 (Frontend Developer): export clean React + Tailwind TSX component code (cached per revision). */
  async exportReact(input: { id: string; revision?: number }): Promise<{ id: string; revision: number; filename: string; code: string }> {
    const record = this.get(input.id)
    if (record.kind !== 'prototype') fail('INVALID_ARGUMENTS', { message: '只有前端交互原型支持导出 React 代码。' })
    const rev = input.revision ? record.revisions.find(r => r.revision === input.revision) : record.revisions.at(-1)
    if (!rev) fail('NOT_FOUND')

    const filename = `${record.id.replace(/[^a-z0-9]/gi, '')}V${rev.revision}.tsx`
    if (rev.reactCode) return { id: record.id, revision: rev.revision, filename, code: rev.reactCode }

    const prompt = [
      '请将下方完整可交互的单文件 HTML 原型，重构为一份生产级、可直接放入 React + TypeScript + Tailwind CSS 项目的单文件 TSX 组件（`export default function PrototypePage()`）。',
      '只输出完整的 `.tsx` 代码，不要多余说明。',
      '',
      `原 HTML 原型：\n${rev.content.slice(0, 16000)}`,
    ].join('\n\n')

    const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
    const code = extractCodeFence(res.text)
    rev.reactCode = code
    const dir = this.artifactDir(record.id, rev.revision)
    writeFileSync(join(dir, filename), code, 'utf8')
    this.persist(record)
    return { id: record.id, revision: rev.revision, filename, code }
  }

  /** Conversational revision for PRD, UI Design variant, or Frontend Prototype. */
  async revise(input: {
    id: string
    instruction: string
    variantId?: string
    designSystemId?: string
    renderScreenshots?: boolean
  }, project?: string): Promise<StudioArtifactRecord> {
    const instruction = String(input.instruction ?? '').trim()
    if (!instruction) fail('INSTRUCTION_REQUIRED', { message: '请输入修改意见。' })
    const record = this.get(input.id)
    const prev = record.revisions.at(-1)!
    const nextRev = record.currentRevision + 1
    const dsId = input.designSystemId ?? record.designSystemId ?? undefined
    const designSystem = dsId ? this.app.designSystems.get(dsId, project ?? record.projectId ?? undefined) : null

    const now = new Date().toISOString()
    const dir = this.artifactDir(record.id, nextRev)

    const paradigmBlock = this.app.designParadigms.getPromptBlock(record.paradigmId ?? undefined).block

    if (record.kind === 'prd') {
      const prompt = [
        '请根据产品经理的修改意见，在保留原 PRD 有效结构与细节的基础上进行精准修订，输出完整的修订后 Markdown PRD。',
        paradigmBlock,
        `修改意见：\n${instruction}`,
        `当前 PRD（v${prev.revision}）：\n${prev.content}`,
      ].filter(Boolean).join('\n\n')
      const res = await this.app.router.runText(prompt, { role: 'text' })
      const nextContent = res.text.trim()
      writeFileSync(join(dir, 'prd.md'), nextContent, 'utf8')
      record.currentRevision = nextRev
      record.revisions.push({
        revision: nextRev, createdAt: now, instruction, content: nextContent, contentHash: sha256(nextContent),
        referencesUsed: prev.referencesUsed, designSystemId: prev.designSystemId,
      })
      return this.persist(record)
    }

    if (record.kind === 'ui-design') {
      const prevVariants = prev.variants ?? []
      const targetId = input.variantId || record.finalizedVariantId || prevVariants[0]?.id
      const target = prevVariants.find(v => v.id === targetId) ?? prevVariants[0]
      if (!target) fail('NOT_FOUND', { message: '未找到要微调的视觉方案。' })
      const targetDs = this.app.designSystems.get(target.designSystemId, project ?? record.projectId ?? undefined)
      const prompt = [
        '请根据 UI 视觉微调意见，精准调整下方高保真设计稿，保留 `data-section` 属性与其余视觉一致性，输出完整单文件 HTML。',
        `视觉微调意见：\n${instruction}`,
        `当前设计稿（${target.label}）：\n${target.html}`,
      ].join('\n\n')
      const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
      const nextHtml = injectDesignTokensCss(extractHtmlDocument(res.text), targetDs)
      const vDir = join(dir, target.id)
      mkdirSync(vDir, { recursive: true })
      writeFileSync(join(vDir, 'design.html'), nextHtml, 'utf8')
      const screenshots = input.renderScreenshots === false
        ? []
        : await this.captureScreenshots(nextHtml, vDir, record.platform === 'mobile' || targetDs.platform === 'mobile', `${target.id}-`)

      const updatedVariants = prevVariants.map(v => v.id === target.id
        ? { ...v, html: nextHtml, contentHash: sha256(nextHtml), screenshots }
        : v)
      const primary = record.pages?.find(p => p.isPrimary) ?? record.pages?.[0]
      const nextDrafts = { ...(prev.pageDrafts ?? {}) }
      if (primary) nextDrafts[primary.id] = { pageId: primary.id, name: primary.name, html: nextHtml, contentHash: sha256(nextHtml), revision: nextRev, updatedAt: now }

      record.currentRevision = nextRev
      record.revisions.push({
        revision: nextRev, createdAt: now, instruction, content: nextHtml, contentHash: sha256(nextHtml),
        referencesUsed: prev.referencesUsed, designSystemId: target.designSystemId, screenshots, variants: updatedVariants, pageDrafts: nextDrafts,
      })
      return this.persist(record)
    }

    const prompt = [
      '请根据修改意见，对下方高保真 HTML 交互原型进行精准修改，保留 `data-section` 属性与未提及功能，输出完整的单文件 HTML 代码。',
      designSystem ? `当前设计系统约束：${designSystem.promptFragment}` : '',
      `修改意见：\n${instruction}`,
      `当前 HTML（v${prev.revision}）：\n${prev.content}`,
    ].filter(Boolean).join('\n\n')
    const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
    const nextContent = injectDesignTokensCss(extractHtmlDocument(res.text), designSystem)
    writeFileSync(join(dir, 'index.html'), nextContent, 'utf8')
    const screenshots = input.renderScreenshots === false
      ? []
      : await this.captureScreenshots(nextContent, dir, record.platform === 'mobile' || designSystem?.platform === 'mobile')

    record.currentRevision = nextRev
    record.designSystemId = designSystem?.id ?? record.designSystemId
    record.revisions.push({
      revision: nextRev, createdAt: now, instruction, content: nextContent, contentHash: sha256(nextContent),
      referencesUsed: prev.referencesUsed, designSystemId: designSystem?.id ?? prev.designSystemId, screenshots,
    })
    return this.persist(record)
  }

  getScreenshot(id: string, revision: number, file: string, variantId?: string): Buffer {
    const cleanId = safeId(id)
    if (!/^[a-z0-9_-]+\.png$/i.test(file)) fail('NOT_FOUND')
    const p = variantId
      ? this.app.kb.layout.path(join('kb/v2-artifacts', cleanId, `r${revision}`, safeId(variantId), file))
      : this.app.kb.layout.path(join('kb/v2-artifacts', cleanId, `r${revision}`, file))
    if (!existsSync(p)) fail('NOT_FOUND')
    return readFileSync(this.app.kb.layout.guard(p))
  }

  async openPreview(id: string, revision?: number, variantId?: string, pageId?: string): Promise<{ url: string; revision: number }> {
    const record = this.get(id)
    if (!['prototype', 'ui-design'].includes(record.kind)) fail('INVALID_ARGUMENTS', { message: '只有 UI 设计稿或交互原型支持沙盒预览。' })
    const rev = revision ? record.revisions.find(r => r.revision === revision) : record.revisions.at(-1)
    if (!rev) fail('NOT_FOUND')
    const html = (pageId && rev.pageDrafts?.[pageId]?.html)
      || (record.kind === 'ui-design' ? (rev.variants?.find(v => v.id === variantId) ?? rev.variants?.[0])?.html : rev.content)
    if (!html) fail('NOT_FOUND')
    const preview = new Preview()
    const url = await preview.start({ 'index.html': { content: html, type: 'text/html; charset=utf-8' } })
    ;(this.app as any).previews?.add?.(preview)
    return { url, revision: rev.revision }
  }

  private async captureScreenshots(html: string, dir: string, isMobile: boolean, prefix = ''): Promise<ScreenshotItem[]> {
    const viewports = isMobile
      ? [{ name: 'mobile', width: 390, height: 844 }]
      : [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]
    const preview = new Preview()
    let browser: any
    try {
      const url = await preview.start({ 'index.html': { content: html, type: 'text/html; charset=utf-8' } })
      browser = await launchPreviewBrowser()
      const results: ScreenshotItem[] = []
      for (const vp of viewports) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } })
        await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {})
        await page.waitForTimeout(200)
        const file = `${prefix}${vp.name}-${vp.width}x${vp.height}.png`
        const outPath = join(dir, file)
        const buf = await page.screenshot({ path: outPath, fullPage: true })
        await page.close()
        results.push({ viewport: vp.name, width: vp.width, height: vp.height, file, hash: sha256(buf) })
      }
      return results
    } catch {
      return []
    } finally {
      await browser?.close().catch(() => {})
      preview.close()
    }
  }

  async call(action: string, args: any = {}, project?: string): Promise<any> {
    if (action === 'studio.v2.list') return { items: this.list(project, args.kind) }
    if (action === 'studio.v2.get') return this.get(args.id)
    if (action === 'studio.v2.clarify') return this.clarifyGoal(args, project)
    if (action === 'studio.v2.prd') return this.generatePrd(args, project)
    if (action === 'studio.v2.auditPrd') return this.auditPrd(args)
    if (action === 'studio.v2.updatePages') return this.updatePages(args)
    if (action === 'studio.v2.uiDesign') return this.generateUiDesign(args, project)
    if (action === 'studio.v2.retryUiVariant') return this.retryUiVariant(args, project)
    if (action === 'studio.v2.finalizeUi') return this.finalizeUiDesign(args)
    if (action === 'studio.v2.generatePages') return this.generateRemainingPages(args, project)
    if (action === 'studio.v2.revisePage') return this.revisePage(args, project)
    if (action === 'studio.v2.reviseSection') return this.reviseSection(args, project)
    if (action === 'studio.v2.prototype') return this.generatePrototype(args, project)
    if (action === 'studio.v2.exportReact') return this.exportReact(args)
    if (action === 'studio.v2.revise') return this.revise(args, project)
    if (action === 'studio.v2.preview') return this.openPreview(args.id, args.revision, args.variantId, args.pageId)
    if (action === 'studio.v2.jobStatus') {
      return {
        job: args.jobId
          ? this.jobs.get(String(args.jobId))
          : this.jobs.findRunning(args.artifactId ? String(args.artifactId) : undefined, args.kind),
      }
    }
    fail('INVALID_ACTION')
  }
}
