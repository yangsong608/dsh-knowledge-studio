import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'

export interface DesignParadigm {
  id: string
  name: string
  enTerm: string
  category: string
  tags: string[]
  summary: string
  skillBody: string
  builtin?: boolean
  source: { kind: 'builtin' | 'local-skill' | 'uploaded-md' | 'manual'; path?: string }
  updated: string
}

export const BUILTIN_PARADIGMS: DesignParadigm[] = [
  {
    id: 'paradigm-editorial-craft',
    name: 'Editorial 高级杂志视觉范式',
    enTerm: 'Editorial Craft & Swiss Grid',
    category: '视觉设计范式',
    tags: ['Editorial', 'SwissGrid', '排版张力', '反模板味'],
    summary: '借鉴瑞士网格与独立画报：用超大字号标语、精准对齐基线、胶片颗粒肌理与克制留白打造极具辨识度的设计师作品级页面。',
    skillBody: [
      '【设计范式：Editorial 高级杂志视觉】',
      '1. 构图纪律：采用非对称网格与大方留白，首屏必须有 1 个极具张力的大字号主标题（紧字距 -0.03em）配等宽英文序号/副标。',
      '2. 材质克制：用 1px 细腻分割线与暖白/深炭高对比建立秩序，可叠加 4% 内联 SVG Noise Grain 肌理，严禁廉价霓虹渐变堆砌。',
      '3. 视觉锚点：关键卡片配定制矢量插画或扇形/原位 FLIP 展开等优雅微交互，禁用系统 Emoji 敷衍图标。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
  {
    id: 'paradigm-linear-dark',
    name: 'Linear / Raycast 暗黑极客范式',
    enTerm: 'Linear Dark Precision',
    category: '视觉设计范式',
    tags: ['Linear', 'Raycast', '暗黑科技', 'Hairline', 'Spotlight'],
    summary: '现代开发者与 AI 工具标杆范式：深邃炭黑画布、1px 顶部环境内高光、鼠标聚光灯追踪、键盘优先与精准等宽数据。',
    skillBody: [
      '【设计范式：Linear / Raycast 暗黑极客】',
      '1. 层次与材质：画布深炭底（#090b10），卡片明度略升 5% 配 1px rgba(255,255,255,0.08) 细边 + inset 0 1px 0 rgba(255,255,255,0.14) 顶部环境内高光。',
      '2. 光效克制：仅在 1~2 个主卖点卡片使用 Spotlight 聚光灯或 Border Beam 流光描边，其余元素保持高信噪比。',
      '3. 效率交互：提供 ⌘K 命令面板入口、等宽数字对齐（tabular-nums）与 200ms 干脆微动效。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
  {
    id: 'paradigm-apple-spatial',
    name: 'Apple Liquid Glass 空间液态范式',
    enTerm: 'Apple Liquid Glass Spatial',
    category: '视觉设计范式',
    tags: ['LiquidGlass', 'iOS26', 'visionOS', '空间层级', '弹簧动效'],
    summary: '源自 iOS 26 / visionOS 的空间折射哲学：底层内容清晰通透，悬浮控制层采用液态玻璃胶囊与物理弹簧微动效。',
    skillBody: [
      '【设计范式：Apple Liquid Glass 空间液态】',
      '1. 前后景分离：底部 TabBar、分段胶囊、浮窗工具条采用 backdrop-filter: blur(18px) saturate(180%) 与顶缘折射高光；正文卡片保持清晰易读。',
      '2. 物理动效：所有切换/展开采用弹簧缓动曲线，支持中途打断平滑接续，移动端所有触控热区 ≥ 44×44px。',
      '3. 视觉呼吸：大圆角（16~28px）配柔和阴影与定制矢量图标，营造轻盈旗舰体验。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
  {
    id: 'paradigm-enterprise-clarity',
    name: 'B2B 效率中台清晰范式',
    enTerm: 'Enterprise Clarity & Density',
    category: '产品与中台范式',
    tags: ['AntDesign', 'ElementPlus', 'B2B', '高密度数据', '抽屉表单'],
    summary: '面向复杂业务与运营后台的专业范式：清晰左侧导航 + 紧凑指标条 + 防折行数据表 + 右侧滑出抽屉，零冗余装饰、极致操作效率。',
    skillBody: [
      '【设计范式：B2B 效率中台清晰】',
      '1. 信息密度：顶部 1 行横向紧凑指标条 + 胶囊状态筛选栏 + 防折行数据表格（外层 overflow-x:auto，首列 min-width:180px）。',
      '2. 渐进式披露：新建/编辑表单优先使用右侧滑出抽屉（Drawer），避免跳转打断当前列表上下文。',
      '3. 状态闭环：任何筛选、批量操作、保存均有清晰状态徽标与即时 Toast 反馈。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
]

export function buildParadigmSvg(p: DesignParadigm): string {
  const badge = (p.enTerm || 'SKILL').replace(/[<>&"]/g, '').slice(0, 26)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 132" width="100%" height="132">
  <defs><linearGradient id="pg-${p.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.35"/><stop offset="100%" stop-color="#10b981" stop-opacity="0.22"/></linearGradient></defs>
  <rect width="320" height="132" rx="10" fill="#0d1321"/>
  <circle cx="272" cy="28" r="44" fill="#6366f1" fill-opacity="0.22"/>
  <circle cx="42" cy="112" r="36" fill="#10b981" fill-opacity="0.18"/>
  <rect x="16" y="16" width="176" height="22" rx="11" fill="url(#pg-${p.id})" stroke="#818cf8" stroke-opacity="0.5"/>
  <text x="26" y="31" fill="#f8fafc" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600">🧭 ${badge}</text>
  <rect x="16" y="52" width="184" height="9" rx="4.5" fill="#f8fafc" fill-opacity="0.88"/>
  <rect x="16" y="69" width="150" height="7" rx="3.5" fill="#94a3b8" fill-opacity="0.55"/>
  <rect x="16" y="84" width="168" height="7" rx="3.5" fill="#94a3b8" fill-opacity="0.4"/>
  <rect x="16" y="99" width="112" height="7" rx="3.5" fill="#10b981" fill-opacity="0.65"/>
  <circle cx="264" cy="78" r="28" fill="url(#pg-${p.id})" stroke="#34d399" stroke-opacity="0.5"/>
  <polygon points="264,58 272,78 264,98 256,78" fill="#34d399" fill-opacity="0.85"/>
</svg>`
}

function parseSkillFrontmatter(md: string): { name?: string; description?: string } {
  const m = /^---\s*\n([\s\S]*?)\n---/.exec(md)
  if (!m) return {}
  const fm = m[1] || ''
  const name = /^name:\s*(.+)$/m.exec(fm)?.[1]?.trim().replace(/^['"]|['"]$/g, '')
  const description = /^description:\s*(.+)$/m.exec(fm)?.[1]?.trim().replace(/^['"]|['"]$/g, '')
  return { name, description }
}

export class DesignParadigmsRegistry {
  private readonly app: Application

  constructor(app: Application) {
    this.app = app
  }

  private storePath(): string {
    const dir = this.app.kb.layout.path('kb/design-systems')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'paradigms.json')
  }

  readCustom(): DesignParadigm[] {
    const p = this.storePath()
    if (!existsSync(p)) return []
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  writeCustom(items: DesignParadigm[]): void {
    writeFileSync(this.storePath(), JSON.stringify(items, null, 2), 'utf8')
  }

  list(): DesignParadigm[] {
    const custom = this.readCustom().map(c => ({ ...c, builtin: false }))
    const customIds = new Set(custom.map(c => c.id))
    return [...custom, ...BUILTIN_PARADIGMS.filter(b => !customIds.has(b.id))]
  }

  get(id: string): DesignParadigm | undefined {
    return this.list().find(p => p.id === id)
  }

  save(input: Partial<DesignParadigm> & { name: string; skillBody?: string; body?: string; sourcePath?: string }): DesignParadigm {
    const name = String(input.name ?? '').trim()
    const skillBody = String(input.skillBody ?? input.body ?? '').trim()
    if (!name || !skillBody) fail('INVALID_ARGUMENTS', { message: '设计范式名称与 Skill 正文不能为空。' })
    const custom = this.readCustom()
    const id = input.id?.trim() || `paradigm-${randomUUID().slice(0, 8)}`
    const rawSource = input.source as any
    const source: DesignParadigm['source'] = typeof rawSource === 'string'
      ? { kind: rawSource === 'skill-md' ? 'skill-md' : 'manual', ...(input.sourcePath ? { path: input.sourcePath } : {}) }
      : (rawSource ?? { kind: 'manual' })
    const entry: DesignParadigm = {
      id,
      name,
      enTerm: String(input.enTerm ?? name).trim(),
      category: String(input.category ?? '自定义范式 / Skill').trim(),
      tags: Array.isArray(input.tags) && input.tags.length ? input.tags.map(String) : ['Skill', '设计范式'],
      summary: String(input.summary ?? skillBody.slice(0, 110)).trim(),
      skillBody: skillBody.slice(0, 12000),
      builtin: false,
      source,
      updated: new Date().toISOString(),
    }
    const idx = custom.findIndex(c => c.id === id)
    if (idx >= 0) custom[idx] = entry
    else custom.unshift(entry)
    this.writeCustom(custom)
    return entry
  }

  delete(id: string): { deleted: boolean } {
    if (BUILTIN_PARADIGMS.some(b => b.id === id) && !this.readCustom().some(c => c.id === id)) {
      fail('CANNOT_DELETE_BUILTIN', { message: '内置精选设计范式不可删除。' })
    }
    const custom = this.readCustom()
    const next = custom.filter(c => c.id !== id)
    this.writeCustom(next)
    return { deleted: next.length !== custom.length }
  }

  /** Read-only discovery of local UI/design SKILL.md files (depth <= 4, file <= 50KB). */
  scanLocal(extraRoots?: string[]): { skills: Array<{ name: string; description: string; path: string; preview: string }> } {
    const roots = [
      ...(Array.isArray(extraRoots) ? extraRoots.filter(Boolean) : []),
      join(homedir(), '.gemini', 'config', 'plugins'),
      join(homedir(), '.gemini', 'config', 'skills'),
    ]
    const found: Array<{ name: string; description: string; path: string; preview: string }> = []
    const designRe = /ui|ux|design|frontend|web|art|3d|visual|motion|layout|theme|component|style|css/i

    const walk = (dir: string, depth: number) => {
      if (depth > 4 || !existsSync(dir) || found.length >= 20) return
      let entries: string[]
      try { entries = readdirSync(dir) } catch { return }
      for (const name of entries) {
        if (name.startsWith('.') || name === 'node_modules') continue
        const full = join(dir, name)
        let st
        try { st = statSync(full) } catch { continue }
        if (st.isDirectory()) {
          walk(full, depth + 1)
        } else if (name === 'SKILL.md' && st.size <= 50_000) {
          try {
            const raw = readFileSync(full, 'utf8')
            const fm = parseSkillFrontmatter(raw)
            const skillName = fm.name || basename(dirname(full))
            const desc = fm.description || ''
            if (designRe.test(`${skillName} ${desc}`)) {
              found.push({
                name: skillName,
                description: desc || raw.slice(0, 120).replace(/\s+/g, ' '),
                path: full,
                preview: raw.slice(0, 8000),
              })
            }
          } catch {}
        }
      }
    }
    for (const r of roots) walk(r, 0)
    return { skills: found }
  }

  getPromptBlock(id?: string): { paradigm: DesignParadigm | null; block: string } {
    if (!id) return { paradigm: null, block: '' }
    const p = this.get(id)
    if (!p) return { paradigm: null, block: '' }
    return {
      paradigm: p,
      block: `【🧭 指定设计范式 / Skill（最高优先级方法论）：${p.name} (${p.enTerm})】\n${p.skillBody}`,
    }
  }

  async call(action: string, args: any = {}): Promise<any> {
    if (action === 'studio.paradigms.list') return { paradigms: this.list() }
    if (action === 'studio.paradigms.save') return this.save(args)
    if (action === 'studio.paradigms.delete') return this.delete(String(args.id ?? ''))
    if (action === 'studio.paradigms.scanLocal') return this.scanLocal(args.extraRoots)
    fail('INVALID_ACTION')
  }
}
