import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'
import type { ComponentVariant } from './component-library-v2.ts'
import type { DesignGuideline } from './design-guidelines.ts'
import { buildParadigmSvg, type DesignParadigm } from './design-paradigms.ts'
import type { DesignSystemAsset } from './design-systems.ts'
import type { VisualEffectAsset } from './visual-effects.ts'

export type UnifiedAssetKind =
  | 'theme'
  | 'component-variant'
  | 'composite-component'
  | 'visual-effect'
  | 'guideline'
  | 'paradigm'

export interface UnifiedAsset {
  id: string
  kind: UnifiedAssetKind
  kindLabel: string
  name: string
  enTerm?: string
  category: string
  tags: string[]
  platform: 'web' | 'mobile' | 'all'
  themeMode?: 'adaptive' | 'themed'
  designSystemId?: string
  summary: string
  principles: string[]
  preview: {
    kind: 'live-iframe' | 'svg'
    previewUrl?: string
    svg?: string
  }
  code?: { html: string; css: string; js?: string }
  promptSpec: string
  alwaysOn?: boolean
  builtin: boolean
  source: { kind: string; repo?: string; url?: string; author?: string }
  updated: string
}

const KIND_LABELS: Record<UnifiedAssetKind, string> = {
  theme: 'UI 主题',
  'component-variant': '组件变种',
  'composite-component': '组合组件',
  'visual-effect': '视觉效果',
  guideline: '设计规范与灵感',
  paradigm: '设计范式 / Skill',
}

function buildGuidelineSvg(g: DesignGuideline): string {
  const palette: Record<string, [string, string, string]> = {
    '视觉焦点': ['#0f172a', '#10b981', '#38bdf8'],
    '图标与配图': ['#1e1b4b', '#818cf8', '#34d399'],
    '创意组件': ['#064e3b', '#34d399', '#fbbf24'],
    '交互动效': ['#1e1b4b', '#a855f7', '#ec4899'],
    '排版与色彩': ['#292524', '#f59e0b', '#fb7185'],
    '可用性与认知': ['#0c4a6e', '#38bdf8', '#22d3ee'],
    '移动端体验': ['#3b0764', '#c084fc', '#38bdf8'],
    '前沿趋势': ['#090d16', '#10b981', '#a855f7'],
  }
  const [bg, c1, c2] = palette[g.category] ?? ['#0f172a', '#10b981', '#38bdf8']
  const badge = (g.enTerm || g.category).replace(/[<>&"]/g, '').slice(0, 26)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 132" width="100%" height="132">
  <defs>
    <linearGradient id="g-${g.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}" stop-opacity="0.32"/><stop offset="100%" stop-color="${c2}" stop-opacity="0.16"/></linearGradient>
  </defs>
  <rect width="320" height="132" rx="10" fill="${bg}"/>
  <circle cx="268" cy="24" r="46" fill="${c1}" fill-opacity="0.18"/>
  <circle cx="48" cy="116" r="40" fill="${c2}" fill-opacity="0.16"/>
  <rect x="16" y="16" width="166" height="22" rx="11" fill="url(#g-${g.id})" stroke="${c1}" stroke-opacity="0.45"/>
  <text x="26" y="31" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="10.5" font-weight="600">${badge}</text>
  <rect x="16" y="52" width="196" height="10" rx="5" fill="#f8fafc" fill-opacity="0.85"/>
  <rect x="16" y="70" width="142" height="7" rx="3.5" fill="#94a3b8" fill-opacity="0.55"/>
  <rect x="16" y="86" width="172" height="7" rx="3.5" fill="#94a3b8" fill-opacity="0.4"/>
  <rect x="230" y="48" width="72" height="66" rx="10" fill="url(#g-${g.id})" stroke="${c2}" stroke-opacity="0.45"/>
  <path d="M244 92 L258 76 L270 84 L288 64" fill="none" stroke="${c1}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="288" cy="64" r="4" fill="${c2}"/>
</svg>`
}

function classifyComponentKind(v: ComponentVariant): 'component-variant' | 'composite-component' {
  if (
    v.category === '组合式组件'
    || v.id.startsWith('comp-')
    || v.id.startsWith('kpi-')
    || v.id.startsWith('table-')
    || v.id.startsWith('cards-')
    || ['compact-kpi', 'modal-to-drawer', 'anim-contact-prints', 'anim-hover-preview', 'anim-proximity-grid'].includes(v.id)
  ) {
    return 'composite-component'
  }
  return 'component-variant'
}

function themeToUnified(ds: DesignSystemAsset): UnifiedAsset {
  return {
    id: `theme:${ds.id}`,
    kind: 'theme',
    kindLabel: KIND_LABELS.theme,
    name: ds.name,
    enTerm: ds.id,
    category: ds.platform === 'mobile' ? 'APP 移动主题' : 'PC 桌面主题',
    tags: [...new Set([ds.platform === 'mobile' ? 'APP' : 'PC', ...ds.styleKeywords])],
    platform: ds.platform === 'mobile' ? 'mobile' : 'web',
    themeMode: 'themed',
    designSystemId: ds.id,
    summary: ds.summary,
    principles: [...ds.layoutGuidelines, ...ds.typographyGuidelines],
    preview: { kind: 'svg', svg: ds.previewSvg },
    promptSpec: ds.promptFragment,
    builtin: ds.sourceKind === 'builtin-reference',
    source: { kind: ds.sourceKind, url: ds.sourceRef },
    updated: ds.updated,
  }
}

function componentToUnified(v: ComponentVariant): UnifiedAsset {
  const kind = classifyComponentKind(v)
  const inferredTags = [
    v.category,
    v.themeMode === 'adaptive' ? '自适应主题' : (v.designSystemId || '专属主题'),
    ...(v.tags || []),
    ...(v.enTerm ? [v.enTerm.split(' ')[0]!] : []),
  ]
  return {
    id: v.id,
    kind,
    kindLabel: KIND_LABELS[kind],
    name: v.name,
    enTerm: v.enTerm,
    category: v.category,
    tags: [...new Set(inferredTags.filter(Boolean))],
    platform: 'all',
    themeMode: v.themeMode,
    designSystemId: v.designSystemId,
    summary: v.styleSignature,
    principles: [v.adaptInstruction],
    preview: {
      kind: 'live-iframe',
      previewUrl: `/kb-app/v2-component-preview?id=${encodeURIComponent(v.id)}`,
    },
    code: v.code,
    promptSpec: v.adaptInstruction,
    builtin: Boolean(v.builtin),
    source: v.source,
    updated: v.updated || '2026-12-10',
  }
}

function effectToUnified(fx: VisualEffectAsset): UnifiedAsset {
  return {
    id: fx.id,
    kind: 'visual-effect',
    kindLabel: KIND_LABELS['visual-effect'],
    name: fx.name,
    enTerm: fx.enTerm,
    category: fx.category,
    tags: [...new Set([fx.category, ...fx.tags])],
    platform: 'all',
    themeMode: 'adaptive',
    summary: fx.summary,
    principles: [`适用场景：${fx.useWhen}`, ...fx.principles],
    preview: {
      kind: 'live-iframe',
      previewUrl: `/kb-app/v2-component-preview?id=${encodeURIComponent(fx.id)}`,
    },
    code: fx.code,
    promptSpec: fx.promptSpec,
    builtin: true,
    source: fx.source,
    updated: '2026-12-10',
  }
}

function guidelineToUnified(g: DesignGuideline): UnifiedAsset {
  const tags = [g.category, ...(g.tags || []), ...(g.alwaysOn ? ['常驻法则'] : [])]
  return {
    id: g.id,
    kind: 'guideline',
    kindLabel: KIND_LABELS.guideline,
    name: g.title,
    enTerm: g.enTerm,
    category: g.category,
    tags: [...new Set(tags)],
    platform: g.category === '移动端体验' ? 'mobile' : 'all',
    summary: g.summary,
    principles: g.rules,
    preview: { kind: 'svg', svg: buildGuidelineSvg(g) },
    promptSpec: `${g.title}：${g.summary}\n${g.rules.map(r => `- ${r}`).join('\n')}`,
    alwaysOn: g.alwaysOn,
    builtin: Boolean(g.builtin),
    source: g.source,
    updated: g.updated,
  }
}

function paradigmToUnified(p: DesignParadigm): UnifiedAsset {
  const roleLabel: Record<string, string> = {
    pm: '产品设计 (PM)',
    ui: '视觉范式 (UI)',
    fe: '前端工程 (FE)',
    all: '通用范式',
  }
  const cat = roleLabel[p.role || 'all'] || p.category
  return {
    id: p.id,
    kind: 'paradigm',
    kindLabel: KIND_LABELS.paradigm,
    name: p.name,
    enTerm: p.enTerm,
    category: cat,
    tags: [...new Set(['Skill', cat, ...(p.tags || [])])],
    platform: 'all',
    summary: p.summary,
    principles: p.skillBody.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 6),
    preview: { kind: 'svg', svg: buildParadigmSvg(p) },
    promptSpec: p.skillBody,
    builtin: Boolean(p.builtin),
    source: p.source,
    updated: p.updated,
  }
}

export class UnifiedAssetCatalog {
  private readonly app: Application

  constructor(app: Application) {
    this.app = app
  }

  all(project?: string): UnifiedAsset[] {
    const themes = this.app.designSystems.list(project).map(themeToUnified)
    const comps = this.app.componentLibrary.list().variants.map(componentToUnified)
    const effects = this.app.visualEffects.list().map(effectToUnified)
    const guidelines = this.app.designGuidelines.list().map(guidelineToUnified)
    const paradigms = this.app.designParadigms.list().map(paradigmToUnified)
    return [...comps, ...effects, ...themes, ...guidelines, ...paradigms]
  }

  list(filter: {
    kind?: UnifiedAssetKind | 'all'
    category?: string
    tag?: string
    platform?: 'web' | 'mobile' | 'all'
    query?: string
  } = {}, project?: string) {
    const full = this.all(project)
    const countsByKind: Record<string, number> = {
      all: full.length,
      theme: 0,
      'component-variant': 0,
      'composite-component': 0,
      'visual-effect': 0,
      guideline: 0,
      paradigm: 0,
    }
    for (const item of full) countsByKind[item.kind] = (countsByKind[item.kind] || 0) + 1

    let items = full
    if (filter.kind && filter.kind !== 'all') items = items.filter(i => i.kind === filter.kind)
    if (filter.platform && filter.platform !== 'all') items = items.filter(i => i.platform === filter.platform || i.platform === 'all')

    const categories = [...new Set(items.map(i => i.category))]
    const tagCounts = new Map<string, number>()
    for (const it of items) {
      for (const t of it.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1)
    }
    const tags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 24)
      .map(([tag, count]) => ({ tag, count }))

    if (filter.category && filter.category !== 'all') items = items.filter(i => i.category === filter.category)
    if (filter.tag) items = items.filter(i => i.tags.includes(filter.tag!))
    if (filter.query?.trim()) {
      const q = filter.query.trim().toLowerCase()
      items = items.filter(i =>
        i.name.toLowerCase().includes(q)
        || (i.enTerm || '').toLowerCase().includes(q)
        || i.summary.toLowerCase().includes(q)
        || i.category.toLowerCase().includes(q)
        || i.tags.some(t => t.toLowerCase().includes(q)),
      )
    }

    return {
      total: full.length,
      filteredTotal: items.length,
      countsByKind,
      categories,
      tags,
      items,
    }
  }

  get(id: string, project?: string): UnifiedAsset {
    const found = this.all(project).find(a => a.id === id)
    if (!found) fail('NOT_FOUND', { message: `未找到资产 ${id}` })
    return found
  }

  async call(action: string, args: any = {}, project?: string): Promise<any> {
    if (action === 'studio.assetsCatalog.list') return this.list(args, project)
    if (action === 'studio.assetsCatalog.get') return this.get(String(args.id ?? ''), project)
    fail('INVALID_ACTION')
  }
}
