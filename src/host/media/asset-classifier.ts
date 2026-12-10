import { randomUUID } from 'node:crypto'
import { fail } from '../../shared/errors.ts'
import type { Application } from '../application.ts'
import { COMPONENT_TYPES } from '../component-library-v2.ts'
import type { DesignSystemTokens } from '../design-systems.ts'
import { extractStructuredArticle, fetchPublicDocument } from '../webpage.ts'
import { parseShareInput } from './media-downloader.ts'

export type ExtractableAssetKind =
  | 'theme'
  | 'component-variant'
  | 'composite-component'
  | 'visual-effect'
  | 'guideline'

export interface AssetAnalyzeInput {
  sourceKind: 'video' | 'url' | 'text' | 'image'
  inputText?: string
  localVideoPath?: string
  transcript?: string
  imageBase64?: string
  imagesBase64?: string[]
  analysisMode?: 'auto' | 'visual-only' | 'audio-visual'
}

export interface ExtractedAssetDraft {
  draftId: string
  selected: boolean
  kind: ExtractableAssetKind
  name: string
  enTerm: string
  category: string
  tags: string[]
  platform: 'web' | 'mobile' | 'all'
  typeId?: string
  summary: string
  principles: string[]
  promptSpec: string
  code?: { html: string; css: string; js?: string }
  tokens?: Partial<DesignSystemTokens>
  alwaysOn?: boolean
  duplicateMatch?: {
    existingId: string
    existingName: string
    existingKind: string
    reason: string
  }
  resolution: 'create' | 'merge' | 'skip'
}

export interface MultiDimAssetDrafts {
  sourceLabel: string
  sourceUrl?: string
  sourceKind: 'video' | 'url' | 'text' | 'image'
  videoCardId?: string
  summary: string
  drafts: ExtractedAssetDraft[]
}

function parseJsonObjectSafe(raw: string): any {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const s = cleaned.indexOf('{')
  const e = cleaned.lastIndexOf('}')
  if (s < 0 || e <= s) return {}
  try { return JSON.parse(cleaned.slice(s, e + 1)) } catch { return {} }
}

function normTerm(s: string): string {
  return String(s ?? '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '')
}

export class AssetClassifier {
  private readonly app: Application
  private readonly draftCache = new Map<string, ExtractedAssetDraft>()

  constructor(app: Application) {
    this.app = app
  }

  private cacheDraft(d: ExtractedAssetDraft): void {
    this.draftCache.set(d.draftId, d)
    if (this.draftCache.size > 100) {
      const oldest = this.draftCache.keys().next().value
      if (oldest) this.draftCache.delete(oldest)
    }
  }

  private findDuplicate(draft: { name: string; enTerm: string; kind: string }): ExtractedAssetDraft['duplicateMatch'] {
    const existing = [
      ...this.app.assetsCatalog.all().filter(item => item.kind === draft.kind),
      ...this.app.assetsCatalog.all().filter(item => item.kind !== draft.kind),
    ]
    const targetEn = normTerm(draft.enTerm)
    const targetName = normTerm(draft.name)
    for (const item of existing) {
      const exEn = normTerm(item.enTerm || '')
      const exName = normTerm(item.name)
      if (targetEn.length >= 4 && exEn.length >= 4 && (exEn === targetEn || exEn.includes(targetEn) || targetEn.includes(exEn))) {
        return { existingId: item.id, existingName: item.name, existingKind: item.kind, reason: `命中相同专有名词「${item.enTerm || item.name}」` }
      }
      if (targetName.length >= 4 && (exName === targetName || exName.includes(targetName) || targetName.includes(exName))) {
        return { existingId: item.id, existingName: item.name, existingKind: item.kind, reason: `名称与已有资产「${item.name}」高度相似` }
      }
    }
    return undefined
  }

  async analyze(input: AssetAnalyzeInput, project?: string): Promise<MultiDimAssetDrafts> {
    let sourceLabel = '文字素材'
    let sourceUrl = ''
    let rawContent = ''
    let videoCardId: string | undefined

    if (input.sourceKind === 'video') {
      const rawUrl = String(input.inputText ?? '').trim()
      const localPath = String(input.localVideoPath ?? '').trim()
      const transcript = String(input.transcript ?? '').trim()
      if (!rawUrl && !localPath && !transcript) fail('INVALID_INPUT', { message: '请提供抖音/B站链接、本地视频路径或字幕文本。' })

      if (rawUrl) {
        try {
          const parsed = parseShareInput(rawUrl)
          sourceUrl = parsed.url
          sourceLabel = parsed.titleHint || parsed.accountHint || parsed.url
        } catch {
          sourceLabel = rawUrl.slice(0, 48)
        }
      }

      if (transcript && !rawUrl && !localPath) {
        rawContent = transcript
      } else {
        // Stage 1: Reuse full VideoPipelineV2 (share parse -> yt-dlp/Android scrcpy -> subtitle/ASR + smart keyframes Vision -> deep note)
        const vidRes = await this.app.videoPipelineV2.analyze({
          url: rawUrl || undefined,
          localVideoPath: localPath || undefined,
          transcript: transcript || undefined,
          analysisMode: input.analysisMode ?? 'auto',
          domain: 'ui',
          scope: project ? 'project' : 'global',
        }, project)
        videoCardId = vidRes.cardRef.id
        sourceLabel = vidRes.title || sourceLabel
        const timelineText = vidRes.visualNotes
          .map(n => `[${n.timestampSec}s] ${n.screenTitle}: ${n.keyTakeaway} | ${n.uiOrCodeDetails} | ${n.ocrText}`)
          .join('\n')
        rawContent = `视频标题：${vidRes.title}\n摘要：${vidRes.summary}\n视觉时间线：\n${timelineText || transcript}`
      }
    } else if (input.sourceKind === 'url') {
      const url = String(input.inputText ?? '').trim()
      if (!url) fail('INVALID_INPUT', { message: '请输入网页或 GitHub 链接。' })
      const doc = await fetchPublicDocument(url)
      const structured = extractStructuredArticle(doc.body)
      sourceUrl = doc.url
      sourceLabel = structured.title || doc.url
      rawContent = `文章标题：${sourceLabel}\n链接：${doc.url}\n正文与源码块：\n${structured.markdown}`
    } else if (input.sourceKind === 'image') {
      const imgs = (Array.isArray(input.imagesBase64) && input.imagesBase64.length
        ? input.imagesBase64
        : input.imageBase64 ? [input.imageBase64] : []
      ).filter(Boolean).slice(0, 4)
      if (!imgs.length) fail('INVALID_INPUT', { message: '请上传 1~4 张参考设计截图。' })
      sourceLabel = String(input.inputText ?? '').trim() || `参考设计截图 (${imgs.length}张)`
      const vis = await this.app.router.runVision(
        '你是顶级 UI/UX 与前端设计工程师。请深度拆解这组设计截图：1) 整体 UI 主题色板（canvas/surface/text/primary/accent/border hex 值、圆角与字体风格）；2) 画面中值得复用的「组件变种」与「组合式组件」结构；3) 画面中运用的前沿前端「视觉效果」及其英文专有名词（如 Liquid Glass / Bento Grid / Spotlight / Border Beam / 3D Tilt / Noise Grain）；4) 可提炼的设计规范与原则。',
        imgs,
      )
      rawContent = vis.text
    } else {
      rawContent = String(input.inputText ?? '').trim()
      if (!rawContent) fail('INVALID_INPUT', { message: '请输入要整理的文字素材或设计笔记。' })
      sourceLabel = rawContent.split('\n')[0]?.slice(0, 36) || '文字素材'
    }

    const typeHint = COMPONENT_TYPES.map(t => `${t.id}(${t.name})`).join('、')
    const prompt = [
      '你是顶级设计系统架构师。请分析以下素材内容，**依据内容本身自动拆解为 5 维统一设计资产草稿**（没有的维度不要硬凑）：',
      '1. `theme`（整套 UI 主题色板与字体体系，附带 hex tokens）',
      '2. `component-variant`（单个组件的创意变种，如爬山时间线、液态玻璃分段胶囊、磁吸 Dock、流光按钮）',
      '3. `composite-component`（多个零件融合的组合式展示组件，如 Bento Grid、卡片扇形展开、3D 聚光灯卡片、命令面板）',
      '4. `visual-effect`（前沿前端视觉效果，必须给出准确英文专有名词 `enTerm`，如 Border Beam / Liquid Glass / Spotlight / Aurora Mesh / FLIP / Gooey）',
      '5. `guideline`（UI/UX/视觉/排版/动效设计原则与规范）',
      '',
      `组件可用 typeId：${typeHint}`,
      '硬性要求：凡是 `component-variant` / `composite-component` / `visual-effect` 草稿，必须提供**可独立运行、使用 `--ds-surface`/`--ds-ink`/`--ds-accent`/`--ds-border` 自适应变量的真实 HTML + CSS (+ 可选 JS) 示例源码**！',
      '只输出严格 JSON：',
      '{"summary":"一句话总结素材价值","drafts":[{"kind":"theme|component-variant|composite-component|visual-effect|guideline","name":"中文名称","enTerm":"English Proper Noun","category":"分类","tags":["标签1","标签2"],"platform":"web|mobile|all","typeId":"gallery-showcase","summary":"一句话说明","principles":["要点1","要点2"],"promptSpec":"给AI的融合规范","code":{"html":"<div>...</div>","css":".cls{...}","js":""},"tokens":{"canvas":"#fff","surface":"#fff","text":"#18181b","primary":"#2563eb","accent":"#10b981","border":"#e4e4e7"}}]}',
      '',
      `素材来源：${sourceLabel}`,
      `素材内容：\n${rawContent.slice(0, 12000)}`,
    ].join('\n')

    const res = await this.app.router.runText(prompt, { role: 'text' })
    const parsed = parseJsonObjectSafe(res.text)
    const rawList: any[] = Array.isArray(parsed.drafts) ? parsed.drafts : []

    const validKinds = new Set<ExtractableAssetKind>(['theme', 'component-variant', 'composite-component', 'visual-effect', 'guideline'])
    const drafts: ExtractedAssetDraft[] = rawList
      .filter(d => d && d.name)
      .map((d: any) => {
        const kind: ExtractableAssetKind = validKinds.has(d.kind) ? d.kind : 'guideline'
        const name = String(d.name).trim()
        const enTerm = String(d.enTerm || name).trim()
        const needsCode = kind === 'component-variant' || kind === 'composite-component' || kind === 'visual-effect'
        const draft: ExtractedAssetDraft = {
          draftId: `draft-${randomUUID().slice(0, 8)}`,
          selected: true,
          kind,
          name,
          enTerm,
          category: String(d.category || (kind === 'visual-effect' ? '前沿视觉效果' : kind === 'theme' ? '自定义主题' : '创意组件')).trim(),
          tags: Array.isArray(d.tags) && d.tags.length ? d.tags.map(String).slice(0, 6) : [kind],
          platform: d.platform === 'mobile' ? 'mobile' : d.platform === 'web' ? 'web' : 'all',
          ...(d.typeId ? { typeId: String(d.typeId) } : {}),
          summary: String(d.summary || name).trim(),
          principles: Array.isArray(d.principles) && d.principles.length ? d.principles.map(String) : [String(d.summary || name)],
          promptSpec: String(d.promptSpec || d.summary || name).trim(),
          ...(needsCode ? {
            code: {
              html: String(d.code?.html || `<div class="ks-ext"><strong>${name}</strong><p>${String(d.summary || '').slice(0, 60)}</p></div>`),
              css: String(d.code?.css || '.ks-ext{padding:18px;border-radius:var(--ds-radius,12px);background:var(--ds-surface,#fff);color:var(--ds-ink,#18181b);border:1px solid var(--ds-border,#e4e4e7);text-align:center}'),
              ...(d.code?.js ? { js: String(d.code.js) } : {}),
            },
          } : {}),
          ...(kind === 'theme' && d.tokens && typeof d.tokens === 'object' ? { tokens: d.tokens } : {}),
          alwaysOn: false,
          resolution: 'create',
        }
        draft.duplicateMatch = this.findDuplicate(draft)
        this.cacheDraft(draft)
        return draft
      })

    if (!drafts.length) {
      const fallback: ExtractedAssetDraft = {
        draftId: `draft-${randomUUID().slice(0, 8)}`,
        selected: true,
        kind: 'guideline',
        name: sourceLabel,
        enTerm: 'Design Insight',
        category: '创意组件',
        tags: ['采集整理'],
        platform: 'all',
        summary: String(parsed.summary || rawContent.slice(0, 120)),
        principles: [rawContent.slice(0, 240)],
        promptSpec: rawContent.slice(0, 400),
        alwaysOn: false,
        resolution: 'create',
      }
      this.cacheDraft(fallback)
      drafts.push(fallback)
    }

    return {
      sourceLabel,
      ...(sourceUrl ? { sourceUrl } : {}),
      sourceKind: input.sourceKind,
      ...(videoCardId ? { videoCardId } : {}),
      summary: String(parsed.summary || `已从「${sourceLabel}」拆解出 ${drafts.length} 条多维资产草稿`),
      drafts,
    }
  }

  /** Refine a single extracted draft via 1-sentence AI instruction before committing. */
  async refineDraft(input: { draft: ExtractedAssetDraft; instruction: string }): Promise<ExtractedAssetDraft> {
    const instruction = String(input.instruction ?? '').trim()
    if (!instruction) fail('INSTRUCTION_REQUIRED', { message: '请输入该条草稿的微调意见。' })
    const prev = input.draft
    const prompt = [
      '你是前端视觉与设计系统专家。请按用户微调意见优化下面这条资产草稿，保持 JSON 结构完整。',
      '若为组件或视觉效果，请直接输出优化后的可运行 HTML + CSS (+ 可选 JS)，继续使用 --ds-surface / --ds-ink / --ds-accent / --ds-border 自适应变量。',
      '只输出严格 JSON：{"name":"...","enTerm":"...","summary":"...","principles":["..."],"promptSpec":"...","code":{"html":"...","css":"...","js":""}}',
      `微调意见：${instruction}`,
      `当前草稿：${JSON.stringify(prev)}`,
    ].join('\n\n')
    const res = await this.app.router.runText(prompt, { role: 'code', kind: 'coding' })
    const patch = parseJsonObjectSafe(res.text)
    const updated: ExtractedAssetDraft = {
      ...prev,
      name: String(patch.name || prev.name),
      enTerm: String(patch.enTerm || prev.enTerm),
      summary: String(patch.summary || prev.summary),
      principles: Array.isArray(patch.principles) && patch.principles.length ? patch.principles.map(String) : prev.principles,
      promptSpec: String(patch.promptSpec || prev.promptSpec),
      ...(patch.code?.html ? { code: { html: String(patch.code.html), css: String(patch.code.css || prev.code?.css || ''), ...(patch.code.js ? { js: String(patch.code.js) } : {}) } } : {}),
    }
    this.cacheDraft(updated)
    return updated
  }

  /** Isolated CSP HTML preview for any cached draft (supports live interactive JS safely). */
  renderDraftPreviewHtml(draftId: string, theme: 'light' | 'dark' = 'dark'): string {
    const d = this.draftCache.get(draftId)
    if (!d || !d.code) fail('NOT_FOUND', { message: `未找到可预览的草稿 ${draftId}` })
    const tokensCss = theme === 'light'
      ? ':root{--ds-canvas:#f8fafc;--ds-surface:#ffffff;--ds-surface-muted:#f4f4f5;--ds-ink:#18181b;--ds-muted:#71717a;--ds-accent:#2563eb;--ds-border:#e4e4e7;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'
      : ':root{--ds-canvas:#0b1116;--ds-surface:#131b23;--ds-surface-muted:#1a2430;--ds-ink:#e6edf3;--ds-muted:#94a3b8;--ds-accent:#10b981;--ds-border:#263241;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${tokensCss}*{box-sizing:border-box}html,body{margin:0;padding:8px;background:var(--ds-canvas);color:var(--ds-ink);font-family:var(--ds-font);min-height:100%;display:flex;align-items:center;justify-content:center}body>*{width:100%;max-width:420px}${d.code.css || ''}</style></head><body>${d.code.html}${d.code.js ? `<script>${d.code.js}</script>` : ''}</body></html>`
  }

  async commit(input: { drafts: ExtractedAssetDraft[]; sourceKind?: string; sourceUrl?: string; sourceLabel?: string }, project?: string): Promise<{
    savedThemes: number
    savedComponents: number
    savedVisualEffects: number
    savedGuidelines: number
    merged: number
    skipped: number
  }> {
    const srcKind = (input.sourceKind === 'video' || input.sourceKind === 'image' || input.sourceKind === 'url' ? input.sourceKind : 'manual') as 'video' | 'image' | 'url' | 'manual'
    let savedThemes = 0, savedComponents = 0, savedVisualEffects = 0, savedGuidelines = 0, merged = 0, skipped = 0

    for (const d of input.drafts || []) {
      if (!d.selected || d.resolution === 'skip') { skipped++; continue }
      const isMerge = d.resolution === 'merge' && Boolean(d.duplicateMatch?.existingId)
      const targetId = isMerge ? d.duplicateMatch!.existingId.replace(/^theme:/, '') : undefined

      if (d.kind === 'theme') {
        this.app.designSystems.save({
          ...(targetId ? { id: targetId } : {}),
          name: d.name,
          platform: d.platform === 'mobile' ? 'mobile' : 'web',
          summary: d.summary,
          styleKeywords: d.tags,
          ...(d.tokens ? { tokens: d.tokens as any } : {}),
          promptFragment: d.promptSpec,
          sourceKind: srcKind === 'image' ? 'screenshot-extracted' : srcKind === 'url' ? 'url-extracted' : 'custom',
          ...(input.sourceUrl ? { sourceRef: input.sourceUrl } : {}),
        }, project)
        if (isMerge) merged++
        savedThemes++
      } else if (d.kind === 'visual-effect') {
        this.app.visualEffects.save({
          ...(targetId ? { id: targetId } : {}),
          name: d.name,
          enTerm: d.enTerm,
          category: d.category,
          tags: d.tags,
          summary: d.summary,
          principles: d.principles,
          code: d.code,
          promptSpec: d.promptSpec,
          source: { kind: srcKind, ref: input.sourceUrl || input.sourceLabel },
        }, isMerge)
        if (isMerge) merged++
        savedVisualEffects++
      } else if (d.kind === 'component-variant' || d.kind === 'composite-component') {
        const existing = targetId ? this.app.componentLibrary.get(targetId) : undefined
        this.app.componentLibrary.save({
          ...(targetId ? { id: targetId } : {}),
          typeId: d.typeId || existing?.typeId || (d.kind === 'composite-component' ? 'gallery-showcase' : 'segmented-nav'),
          name: d.name,
          enTerm: d.enTerm,
          tags: [...new Set([...(existing?.tags || []), ...(d.tags || [])])],
          category: d.kind === 'composite-component' ? '组合式组件' : d.category,
          tier: d.kind === 'composite-component' ? 'composite' : 'section',
          styleSignature: d.summary,
          adaptInstruction: isMerge && existing ? `${existing.adaptInstruction}\n补充：${d.promptSpec}` : d.promptSpec,
          code: d.code || existing?.code,
          themeMode: 'adaptive',
          source: { kind: srcKind, ref: input.sourceUrl || input.sourceLabel },
        })
        if (isMerge) merged++
        savedComponents++
      } else {
        this.app.designGuidelines.save({
          ...(targetId ? { id: targetId } : {}),
          title: d.name,
          enTerm: d.enTerm,
          tags: d.tags,
          category: d.category as any,
          summary: d.summary,
          rules: d.principles,
          alwaysOn: Boolean(d.alwaysOn),
          source: { kind: srcKind === 'video' ? 'video' : 'manual', url: input.sourceUrl },
        })
        if (isMerge) merged++
        savedGuidelines++
      }
    }

    return { savedThemes, savedComponents, savedVisualEffects, savedGuidelines, merged, skipped }
  }

  async call(action: string, args: any = {}, project?: string): Promise<any> {
    if (action === 'studio.assets.analyze') return this.analyze(args, project)
    if (action === 'studio.assets.refineDraft') return this.refineDraft(args)
    if (action === 'studio.assets.commit') return this.commit(args, project)
    fail('INVALID_ACTION')
  }
}
