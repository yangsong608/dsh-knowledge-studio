import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'

export interface DesignGuideline {
  id: string
  title: string
  enTerm?: string
  tags?: string[]
  roles?: Array<'pm' | 'ui' | 'fe'>
  category: '视觉焦点' | '图标与配图' | '创意组件' | '交互动效' | '排版与色彩' | '可用性与认知' | '移动端体验' | '前沿趋势'
  alwaysOn: boolean
  summary: string
  rules: string[]
  source: {
    kind: 'github-seed' | 'github-discovered' | 'video' | 'manual'
    repo?: string
    url?: string
  }
  builtin?: boolean
  updated: string
}

export const SEED_DESIGN_GUIDELINES: DesignGuideline[] = [
  {
    id: 'guide-visual-hierarchy',
    title: '视觉焦点与层级法则（Visual Hierarchy & Von Restorff）',
    category: '视觉焦点',
    alwaysOn: true,
    summary: '每个屏幕必须有唯一清晰的第一视觉焦点，通过尺寸、对比度、留白与隔离效应引导用户视线（F/Z 扫视路径）。',
    rules: [
      '首屏必须存在 1 个明确的视觉锚点（主标题/核心状态卡片/主行动按钮），其余元素降权退居二线。',
      '主 CTA 按钮采用高对比品牌色，次要操作使用描边或柔和底色，严禁同屏出现多个抢夺焦点的亮色按钮。',
      '通过卡片容器边界（Common Region）与亲密性间距（Proximity）组织信息块，保持充足负空间（留白）降低认知负荷。',
    ],
    source: { kind: 'github-seed', repo: 'jonyablonski/laws-of-ux', url: 'https://github.com/jonyablonski/laws-of-ux' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-svg-icons-visuals',
    title: '矢量图标与场景插画视觉增强规范（拒绝干瘪纯文字）',
    category: '图标与配图',
    alwaysOn: true,
    summary: '严禁用零散 Emoji 敷衍替代界面图标；强制使用统一线性/双色内联 SVG 图标，并为关键卡片、路径节点与首屏配备主题色 SVG 场景插画或视觉封面。',
    rules: [
      '导航项、指标卡、状态徽标、操作按钮统一使用 1.75px~2px 描边的精致内联 SVG 矢量图标，风格与圆角保持一致，不滥用系统 Emoji。',
      '首屏 Hero、空态引导、核心卡片封面、进度里程碑必须配有精致的渐变底纹或主题色定制 SVG 场景插画，强化专业设计师的视觉关注感。',
      '所有视觉图形 100% 离线自包含（内联 SVG / CSS 渐变 / 几何纹理），严禁引用容易裂图的外部随机图片 URL。',
    ],
    source: { kind: 'github-seed', repo: 'lucide-icons/lucide', url: 'https://github.com/lucide-icons/lucide' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-anti-template-creativity',
    title: '拒绝千篇一律：创意组件形态优先法则',
    category: '创意组件',
    alwaysOn: true,
    summary: '不要把所有页面都画成一模一样的灰白表格与平铺盒子，应根据业务场景主动选用更有表现力的融合组件形态。',
    rules: [
      '遇到习惯打卡、学习成长、任务阶段等进度场景，优先采用「爬山路径打卡时间线」或「日历印章墙」，而非枯燥的纯文字进度条。',
      '遇到作品集、精选推荐、内容画廊场景，优先选用「卡片扇形展开」「鼠标邻近动态网格」「图片原位 FLIP 展开」或「光标跟随预览列表」。',
      '分段切换/Tab 导航可采用「液态玻璃分段胶囊」等带物理弹性反馈的精致控件，提升产品高级感。',
    ],
    source: { kind: 'github-seed', repo: 'alexpate/awesome-design-systems', url: 'https://github.com/alexpate/awesome-design-systems' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-microinteractions-motion',
    title: '物理微交互与动效连贯性法则（Doherty Threshold）',
    category: '交互动效',
    alwaysOn: false,
    summary: '微交互必须兼顾 150-300ms 瞬时响应与自然物理曲线（弹簧/ease-out），展开与退场遵循逆序原则，快速打断需从当前位置接续。',
    rules: [
      '按钮/卡片悬停与状态切换控制在 150-300ms 内，使用 cubic-bezier(0.22, 1, 0.36, 1) 或轻回弹曲线，避免生硬 linear。',
      '展开详情时「先容器/图片展开，再文字与按钮错峰浮现」；关闭时严格逆序「先退文字，再原路收回容器」。',
      '所有悬停动效必须为触屏端提供点击降级，且尊重 prefers-reduced-motion。',
    ],
    source: { kind: 'github-seed', repo: 'nextlevelbuilder/ui-ux-pro-max-skill', url: 'https://github.com/topics/microinteractions' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-typography-contrast',
    title: '模块化字阶排版与色彩对比度规范（WCAG AA）',
    category: '排版与色彩',
    alwaysOn: false,
    summary: '严格控制字号层级与行高韵律，正文对比度 ≥ 4.5:1，数据数字强制启用等宽对齐（tabular-nums）。',
    rules: [
      '严格区分 H1/H2/正文/辅助说明 4 级字阶，中文正文行高 1.5~1.65，每行宽度控制在 45~75 字符以内。',
      '所有金额、统计数字、百分比强制使用 font-variant-numeric: tabular-nums 防止跳动与错位。',
      '语义状态色（成功绿/警告橙/错误红）必须配合图标或文字标签共同表达，不单靠颜色传递信息。',
    ],
    source: { kind: 'github-seed', repo: 'bradtraversy/design-resources-for-developers', url: 'https://github.com/bradtraversy/design-resources-for-developers' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-cognitive-load',
    title: '认知负荷控制与渐进式披露（Hick & Miller Law）',
    category: '可用性与认知',
    alwaysOn: false,
    summary: '减少单屏决策项，复杂筛选与高级配置采用渐进式披露（折叠抽屉/步骤引导），避免用户面对密密麻麻的表单产生焦虑。',
    rules: [
      '单组导航或操作按钮不超过 5~7 项，高频主操作外露，低频高级选项收进折叠区或右侧抽屉。',
      '表格外层必须包裹 overflow-x: auto 且首列设置 min-width: 180px 与 white-space: nowrap，杜绝窄屏文字竖排挤压。',
    ],
    source: { kind: 'github-seed', repo: 'jonyablonski/laws-of-ux', url: 'https://github.com/jonyablonski/laws-of-ux' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-mobile-thumb-zone',
    title: '移动端单手热区与触控体验规范（Apple HIG & Fitts Law）',
    category: '移动端体验',
    alwaysOn: false,
    summary: 'APP 界面核心操作与底部 TabBar 落在拇指自然可达区，可点击热区 ≥ 44×44px，信息卡片采用柔和圆角与清晰呼吸感。',
    rules: [
      'APP 主导航固定底部 TabBar（3~5 项带线性图标），主操作按钮置于下半屏易触达区域。',
      '所有按钮、列表项与开关最小触控高度 ≥ 44px，相邻可点击元素间距 ≥ 8px 防止误触。',
    ],
    source: { kind: 'github-seed', repo: 'material-components/material-web', url: 'https://github.com/material-components/material-web' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-empty-feedback-loop',
    title: '情感化空态与即时反馈闭环规范',
    category: '可用性与认知',
    alwaysOn: false,
    summary: '任何操作（筛选、打卡、提交、保存）都要有即时视觉反馈（Toast/微动效/状态变化），空态提供清晰插画与下一步引导按钮。',
    rules: [
      '列表为空或无搜索结果时展示居中 SVG 轻插画 + 一句话大白话提示 + 主引导按钮，避免大片空白。',
      '提交/删除/切换状态立即给轻量 Toast 或卡片状态动效反馈，让用户明确感知系统状态。',
    ],
    source: { kind: 'github-seed', repo: 'ant-design/ant-design', url: 'https://github.com/ant-design/ant-design' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  // === 2025-2026 前沿设计灵感与趋势规范（v2.3 新增） ===
  {
    id: 'guide-bento-grid-storytelling',
    title: 'Bento Grid 便当盒不对称叙事布局规范',
    enTerm: 'Bento Grid Storytelling',
    tags: ['BentoGrid', '布局趋势', 'Apple', 'SaaS首页'],
    category: '前沿趋势',
    alwaysOn: false,
    summary: '用大小错落的便当盒网格替代千篇一律的三等分卡片，把最重要卖点放在 2×2 视觉大格，用微图表/实景卡片讲故事。',
    rules: [
      '通过 12 列/6 列 CSS Grid 制造主次尺幅对比（如左侧 2×2 大格 + 右侧两个 1×1 副格），消除视觉单调。',
      '每张便当格保持统一大圆角（16~24px）与一致间距（12~16px），内部只聚焦 1 个核心信息点。',
    ],
    source: { kind: 'github-seed', repo: 'magicuidesign/magicui', url: 'https://github.com/magicuidesign/magicui' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-liquid-glass-depth',
    title: 'Liquid Glass 空间层级与液态玻璃设计规范',
    enTerm: 'Liquid Glass & Spatial Depth',
    tags: ['LiquidGlass', 'iOS26', 'visionOS', '毛玻璃', '空间层级'],
    category: '前沿趋势',
    alwaysOn: false,
    summary: '悬浮导航与核心浮层采用带折射高光边的液态玻璃材质，与底层滚动内容拉开清晰的前后空间层级。',
    rules: [
      '液态玻璃仅用于「悬浮控制层」（底部 TabBar、分段胶囊、浮窗工具条），正文内容区保持高对比实色底。',
      '始终搭配 1px 半透明顶缘高光（inset 0 1px 1px rgba(255,255,255,0.5)）与 backdrop-filter: blur(18px) saturate(180%)。',
    ],
    source: { kind: 'github-seed', repo: 'apple/human-interface-guidelines', url: 'https://developer.apple.com/design/human-interface-guidelines/' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-material-expressive',
    title: 'Material 3 Expressive 形状对比与弹簧动效规范',
    enTerm: 'Material 3 Expressive',
    tags: ['Material3', 'Expressive', '弹簧动效', '移动端'],
    category: '前沿趋势',
    alwaysOn: false,
    summary: '通过更大胆的标题字阶、丰富的圆角/胶囊几何对比与弹簧物理反馈，让应用摆脱冰冷工具感、充满品牌性格。',
    rules: [
      '用形状区分功能：主操作用全胶囊（999px），内容卡片用 20~28px 大圆角，辅助标签用轻圆角。',
      '状态切换采用弹簧物理曲线，给点击、勾选、展开带来有生命力的微回弹反馈。',
    ],
    source: { kind: 'github-seed', repo: 'material-components/material-web', url: 'https://m3.material.io/' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-swiss-editorial-grid',
    title: '瑞士网格与高辨识度动态排版美学',
    enTerm: 'Swiss Editorial & Kinetic Type',
    tags: ['SwissGrid', 'Editorial', '排版美学', '作品集'],
    category: '排版与色彩',
    alwaysOn: false,
    summary: '借鉴瑞士平面设计传统：用超大字号标语、精准对齐基线、克制的 1px 细分割线与留白建立杂志级高级感。',
    rules: [
      '首屏标题可采用紧字距（letter-spacing: -0.03em）大字号配小号等宽序号/英文副标，形成强杂志张力。',
      '用 1px 细线与留白划分信息区，减少冗余阴影与花哨渐变边框。',
    ],
    source: { kind: 'github-seed', repo: 'bradtraversy/design-resources-for-developers', url: 'https://github.com/bradtraversy/design-resources-for-developers' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-gamified-habit-loop',
    title: '游戏化成长路径与打卡激励闭环规范',
    enTerm: 'Gamified Progression Loop',
    tags: ['Gamification', '爬山时间线', '打卡', '留存激励'],
    category: '创意组件',
    alwaysOn: false,
    summary: '将枯燥的完成百分比转化为具象的「登山营地 / 印章收集 / 连续火焰」视觉激励，显著提升 C 端留存与愉悦感。',
    rules: [
      '长期目标拆分为 3~5 个可见阶段营地节点，当前目标节点给呼吸光环，达成即刻盖章/点亮徽章。',
      '明确展示「连续天数 + 距下一里程碑还差几步」，强化正向反馈闭环。',
    ],
    source: { kind: 'github-seed', repo: 'alexpate/awesome-design-systems', url: 'https://github.com/alexpate/awesome-design-systems' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
  {
    id: 'guide-vibe-anti-slop',
    title: '前沿高质感前端细节与反 AI 模板味清单',
    enTerm: 'Anti-Slop Frontend Craft',
    tags: ['AntiSlop', 'Aceternity', 'MagicUI', '视觉打磨'],
    category: '前沿趋势',
    alwaysOn: false,
    summary: '拒绝千篇一律的紫蓝渐变大字 + 三列灰盒模板：用 Hairline 内高光、Spotlight 追踪、精准数据与克制动效打造手作级产品质感。',
    rules: [
      '暗黑界面优先采用 1px 极细外框 + 顶部 1px 环境内高光，严禁刺眼纯白粗边框。',
      '同一页面最多使用 1 种高光视觉特效（如 Border Beam 或 Spotlight）聚焦主卖点，切忌满屏炫技。',
    ],
    source: { kind: 'github-seed', repo: 'aceternity/ui', url: 'https://ui.aceternity.com/' },
    builtin: true,
    updated: '2026-12-10T00:00:00.000Z',
  },
]

export class DesignGuidelinesRegistry {
  private readonly app: Application

  constructor(app: Application) {
    this.app = app
  }

  private storePath(): string {
    const dir = this.app.kb.layout.path('kb/design-systems')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'guidelines.json')
  }

  private readStore(): { overrides: Record<string, Partial<DesignGuideline>>; custom: DesignGuideline[] } {
    const p = this.storePath()
    if (!existsSync(p)) return { overrides: {}, custom: [] }
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'))
      return {
        overrides: parsed?.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
        custom: Array.isArray(parsed?.custom) ? parsed.custom : [],
      }
    } catch {
      return { overrides: {}, custom: [] }
    }
  }

  private writeStore(data: { overrides: Record<string, Partial<DesignGuideline>>; custom: DesignGuideline[] }): void {
    writeFileSync(this.storePath(), JSON.stringify(data, null, 2), 'utf8')
  }

  list(): DesignGuideline[] {
    const { overrides, custom } = this.readStore()
    const seeds = SEED_DESIGN_GUIDELINES.map(s => ({ ...s, ...(overrides[s.id] ?? {}), builtin: true }))
    return [...seeds, ...custom.map(c => ({ ...c, builtin: false }))]
  }

  toggleAlwaysOn(id: string, alwaysOn: boolean): DesignGuideline {
    const store = this.readStore()
    const seed = SEED_DESIGN_GUIDELINES.find(s => s.id === id)
    if (seed) {
      store.overrides[id] = { ...(store.overrides[id] ?? {}), alwaysOn: Boolean(alwaysOn), updated: new Date().toISOString() }
      this.writeStore(store)
      return { ...seed, ...store.overrides[id], builtin: true }
    }
    const idx = store.custom.findIndex(c => c.id === id)
    if (idx < 0) fail('NOT_FOUND', { message: `未找到设计规范 ${id}` })
    store.custom[idx] = { ...store.custom[idx]!, alwaysOn: Boolean(alwaysOn), updated: new Date().toISOString() }
    this.writeStore(store)
    return store.custom[idx]!
  }

  save(input: Partial<DesignGuideline> & { title: string; summary: string }): DesignGuideline {
    const title = String(input.title ?? '').trim()
    const summary = String(input.summary ?? '').trim()
    if (!title || !summary) fail('INVALID_ARGUMENTS', { message: '规范标题与核心摘要不能为空。' })
    const store = this.readStore()
    const id = input.id?.trim() || `guide-${randomUUID().slice(0, 8)}`
    const rules = Array.isArray(input.rules) && input.rules.length
      ? input.rules.map(r => String(r).trim()).filter(Boolean)
      : [summary]
    const entry: DesignGuideline = {
      id,
      title,
      category: (input.category as DesignGuideline['category']) || '视觉焦点',
      alwaysOn: Boolean(input.alwaysOn),
      summary,
      rules,
      source: input.source ?? { kind: 'manual' },
      builtin: false,
      updated: new Date().toISOString(),
    }
    const idx = store.custom.findIndex(c => c.id === id)
    if (idx >= 0) store.custom[idx] = entry
    else store.custom.unshift(entry)
    this.writeStore(store)
    return entry
  }

  delete(id: string): { deleted: boolean } {
    if (SEED_DESIGN_GUIDELINES.some(s => s.id === id)) {
      fail('CANNOT_DELETE_BUILTIN', { message: '内置精选规范不可删除，可关闭其「⭐ 常驻生效」开关。' })
    }
    const store = this.readStore()
    const next = store.custom.filter(c => c.id !== id)
    store.custom = next
    this.writeStore(store)
    return { deleted: true }
  }

  /** Build the L1 Always-On Design Principles block filtered by role (visual guidelines default to ui/fe only). */
  getAlwaysOnPromptBlock(role?: 'pm' | 'ui' | 'fe'): { ids: string[]; block: string } {
    const active = this.list().filter(g => {
      if (!g.alwaysOn) return false
      if (!role) return true
      const allowed = g.roles && g.roles.length ? g.roles : ['ui', 'fe']
      return allowed.includes(role)
    })
    if (!active.length) return { ids: [], block: '' }
    const lines = [
      '【⭐ 常驻专业设计法则（必须严格遵守，拒绝千篇一律模板味）】',
      ...active.map((g, i) => [
        `${i + 1}. ${g.title}：${g.summary}`,
        ...g.rules.map(r => `   - ${r}`),
      ].join('\n')),
    ]
    return { ids: active.map(g => g.id), block: lines.join('\n') }
  }

  /** Search GitHub public repositories for UI/UX/visual design guidelines. */
  async discoverGithub(query: string): Promise<{ repos: Array<{ fullName: string; description: string; stars: number; url: string; topics: string[] }> }> {
    const q = String(query ?? '').trim() || 'ui ux visual design guidelines principles'
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=8`
    const res = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'dsh-knowledge-studio/2.2' },
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) fail('GITHUB_SEARCH_FAILED', { message: `GitHub 搜索失败（HTTP ${res.status}），请稍后重试。` })
    const data = await res.json() as { items?: any[] }
    const repos = (data.items || []).map((r: any) => ({
      fullName: String(r.full_name || ''),
      description: String(r.description || '暂无简介'),
      stars: Number(r.stargazers_count || 0),
      url: String(r.html_url || ''),
      topics: Array.isArray(r.topics) ? r.topics.slice(0, 5) : [],
    })).filter(r => r.fullName)
    return { repos }
  }

  /** Fetch a GitHub repo README and synthesize a structured DesignGuideline entry via LLM. */
  async ingestGithubRepo(fullName: string, alwaysOn = false): Promise<DesignGuideline> {
    const clean = String(fullName ?? '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '')
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(clean)) {
      fail('INVALID_ARGUMENTS', { message: '请提供有效的 GitHub 仓库名，如 owner/repo。' })
    }
    let readmeText = ''
    for (const branch of ['main', 'master']) {
      try {
        const r = await fetch(`https://raw.githubusercontent.com/${clean}/${branch}/README.md`, { signal: AbortSignal.timeout(10000) })
        if (r.ok) { readmeText = (await r.text()).slice(0, 12000); break }
      } catch {}
    }
    if (!readmeText) {
      const metaRes = await fetch(`https://api.github.com/repos/${clean}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'dsh-knowledge-studio/2.2' }, signal: AbortSignal.timeout(10000) })
      if (metaRes.ok) {
        const meta = await metaRes.json() as any
        readmeText = `${meta.full_name}\n${meta.description || ''}\nTopics: ${(meta.topics || []).join(', ')}`
      }
    }
    if (!readmeText) fail('GITHUB_FETCH_FAILED', { message: `未能读取仓库 ${clean} 的 README 内容。` })

    const prompt = [
      '你是资深 UI/UX 设计总监。请从以下 GitHub 开源设计仓库内容中，提炼出可直接指导 AI 画 UI/交互的中文设计规范条目。',
      '只输出严格 JSON（不要解释文字）：',
      '{"title":"中文规范标题","category":"视觉焦点|图标与配图|创意组件|交互动效|排版与色彩|可用性与认知|移动端体验","summary":"一句核心原则摘要","rules":["可执行规则1","可执行规则2","可执行规则3","可执行规则4"]}',
      '',
      `仓库：${clean}`,
      `内容：\n${readmeText}`,
    ].join('\n')

    const res = await this.app.router.runText(prompt, { role: 'text' })
    let parsed: any = {}
    try {
      const cleaned = res.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
      const s = cleaned.indexOf('{'), e = cleaned.lastIndexOf('}')
      if (s >= 0 && e > s) parsed = JSON.parse(cleaned.slice(s, e + 1))
    } catch {}

    return this.save({
      title: parsed.title || `${clean} 设计规范`,
      category: parsed.category || '视觉焦点',
      alwaysOn,
      summary: parsed.summary || `提炼自 GitHub 仓库 ${clean} 的 UI/UX 设计实践。`,
      rules: Array.isArray(parsed.rules) && parsed.rules.length ? parsed.rules : [`参考 ${clean} 的设计原则与组件规范。`],
      source: { kind: 'github-discovered', repo: clean, url: `https://github.com/${clean}` },
    })
  }

  async call(action: string, args: any = {}): Promise<any> {
    if (action === 'studio.guidelines.list') return { guidelines: this.list() }
    if (action === 'studio.guidelines.save') return this.save(args)
    if (action === 'studio.guidelines.toggle') return this.toggleAlwaysOn(String(args.id ?? ''), Boolean(args.alwaysOn))
    if (action === 'studio.guidelines.delete') return this.delete(String(args.id ?? ''))
    if (action === 'studio.guidelines.discoverGithub') return this.discoverGithub(String(args.query ?? ''))
    if (action === 'studio.guidelines.ingestGithub') return this.ingestGithubRepo(String(args.fullName ?? ''), Boolean(args.alwaysOn))
    fail('INVALID_ACTION')
  }
}
