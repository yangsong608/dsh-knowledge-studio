import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'

export type SkillRole = 'pm' | 'ui' | 'fe' | 'all'

export interface DesignParadigm {
  id: string
  role: SkillRole
  name: string
  enTerm: string
  category: string
  tags: string[]
  summary: string
  skillBody: string
  builtin?: boolean
  source: { kind: 'builtin' | 'local-skill' | 'uploaded-md' | 'github' | 'manual'; path?: string; url?: string }
  updated: string
}

export const BUILTIN_PARADIGMS: DesignParadigm[] = [
  // ==================== PM 产品设计 Skills (4 套) ====================
  {
    id: 'pm-rigorous-prd',
    role: 'pm',
    name: '严谨产品规格与边界控制',
    enTerm: 'Rigorous PRD & Non-Goals',
    category: '产品设计 (PM)',
    tags: ['PM', 'PRD', 'Non-Goals', '验收标准', '边界控制'],
    summary: '融合 deanpeters & product-on-purpose 实战规范：强制输出 Goals/Non-Goals、用户故事地图、异常/空状态/权限边界与 Given-When-Then 可测验收标准。',
    skillBody: [
      '【产品设计 Skill：严谨产品规格与边界控制（Rigorous PRD）】',
      '1. 范围与反范围（Scope Control）：必须明确列出「本期目标（Goals）」与「本期明确不做（Non-Goals）」，防止需求蔓延与开发返工。',
      '2. 场景与用户故事：围绕具体角色（Persona）拆解核心任务流，禁止空泛功能堆砌；每个核心页面明确主任务、关键字段与前后跳转触发条件。',
      '3. 边界与异常态：必须覆盖空数据状态、加载/提交失败、权限不足、误操作二次确认与数据校验规则。',
      '4. 可测验收标准：核心功能采用 Given / When / Then 或可量化指标写法，确保 UI 与研发无需脑补即可直接对齐。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin', url: 'https://github.com/deanpeters/Product-Manager-Skills' },
    updated: '2026-12-10',
  },
  {
    id: 'pm-discovery-ost',
    role: 'pm',
    name: '需求发现与价值验证 (OST)',
    enTerm: 'Discovery & Opportunity Tree',
    category: '产品设计 (PM)',
    tags: ['PM', 'Discovery', 'OST', 'JTBD', '四维风险'],
    summary: '源自 phuryn/pm-skills：以 JTBD 任务驱动与机会解决方案树拆解真痛点，系统排查 Marty Cagan 四维产品风险并定义北极星指标。',
    skillBody: [
      '【产品设计 Skill：需求发现与价值验证（Discovery & OST）】',
      '1. 真问题优先（JTBD）：先界定「谁在什么情境下遇到了什么高频痛点、现有替代方案为什么不够好」，拒绝直接跳到堆功能。',
      '2. 机会解决方案树（OST）：从业务目标拆出关键机会点，再给出聚焦的最小可行方案（MVP）并说明取舍理由。',
      '3. 四维风险排查：逐项评估价值风险（用户愿不愿用）、可用性风险（能不能 10 秒看懂）、可行性风险（数据/技术依赖）与商业/合规风险。',
      '4. 衡量指标：给出 1 个核心北极星指标与 2~3 个护栏指标（如完成率、耗时、错误率）。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin', url: 'https://github.com/phuryn/pm-skills' },
    updated: '2026-12-10',
  },
  {
    id: 'pm-enterprise-workflow',
    role: 'pm',
    name: 'B 端复杂后台与工作流建模',
    enTerm: 'Enterprise Workflow & RBAC',
    category: '产品设计 (PM)',
    tags: ['PM', 'B端', '状态机', 'RBAC权限', '审批流'],
    summary: '借鉴 BMAD-METHOD 工程化产研范式：聚焦核心业务对象状态机、RBAC 角色权限矩阵、列表-筛选-详情抽屉-审批闭环与审计留痕。',
    skillBody: [
      '【产品设计 Skill：B 端复杂后台与工作流建模】',
      '1. 对象与状态机：明确核心业务实体（如工单/订单/优惠券/成员）的完整生命周期状态（草稿→待审→生效→终止/驳回）及流转前置条件。',
      '2. 角色权限矩阵：按角色（管理员/运营/审核员/只读）明确查看、新建、编辑、审批、导出、删除的权限边界。',
      '3. 高效中台交互闭环：优先采用「多条件筛选列表 + 右侧滑出详情/编辑抽屉 + 批量操作 + 操作审计日志」的标准化高效结构。',
      '4. 数据字段规格：关键表格与表单列出字段名、类型、必填性、默认值与校验约束。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin', url: 'https://github.com/bmad-code-org/BMAD-METHOD' },
    updated: '2026-12-10',
  },
  {
    id: 'pm-consumer-core-loop',
    role: 'pm',
    name: 'C 端轻应用与高留存体验',
    enTerm: 'Consumer Core Loop & Retention',
    category: '产品设计 (PM)',
    tags: ['PM', 'C端', '移动端', '核心闭环', '留存激励'],
    summary: '专注移动端与轻工具产品：强调首屏 3 秒价值感知、核心动作 3 步完成、零门槛冷启动引导与正向反馈激励闭环。',
    skillBody: [
      '【产品设计 Skill：C 端轻应用与高留存体验】',
      '1. 3 秒价值感知：首屏聚焦 1 个核心视觉焦点与 1 个主行动入口（如「记一笔」「立即打卡」），严禁塞入复杂配置项。',
      '2. 极简核心路径：核心任务控制在 3 步以内完成，表单字段能默认/智能推导的绝不让用户手填。',
      '3. 冷启动与空状态：明确新用户首次进入（0 数据）的引导体验与示例内容，避免空白页劝退。',
      '4. 正向激励与回访钩子：设计可视化进度反馈（连续打卡、月度成就、徽章/图表总结）提升次日留存。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
  // ==================== UI 视觉设计范式 (4 套) ====================
  {
    id: 'paradigm-editorial-craft',
    role: 'ui',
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
    role: 'ui',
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
    role: 'ui',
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
    role: 'ui',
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
  // ==================== FE 前端工程 Skills (2 套) ====================
  {
    id: 'fe-interactive-craft',
    role: 'fe',
    name: '单文件高保真交互工程规范',
    enTerm: 'Single-File Interactive Craft',
    category: '前端工程 (FE)',
    tags: ['FE', '交互原型', '状态管理', '离线自包含'],
    summary: '专注高质量可点击原型 DEMO：状态驱动多页路由、真实搜索筛选与增删改、表单校验、Toast 反馈与零外网依赖离线运行。',
    skillBody: [
      '【前端工程 Skill：单文件高保真交互工程规范】',
      '1. 单一数据源状态机：用集中式 JS state 管理列表数据、筛选条件、当前路由页与弹窗/抽屉开关，所有操作实时重绘 DOM，杜绝死按钮。',
      '2. 真实交互闭环：搜索框实时过滤、状态标签联动、新建/编辑表单校验必填项并即时插入列表、删除带确认提示与 Toast 反馈。',
      '3. 多页面无缝路由：根据页面清单实现导航菜单与详情页的真实点击切换、返回栈与选中态同步。',
      '4. 离线健壮性：零外部 CDN 依赖、表格外层 overflow-x:auto 防挤压、内置 6~10 条真实中文 Mock 数据。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
  {
    id: 'fe-react-production',
    role: 'fe',
    name: 'React + Tailwind 生产级交付',
    enTerm: 'React & Tailwind Production',
    category: '前端工程 (FE)',
    tags: ['FE', 'React', 'TypeScript', 'Tailwind', 'A11y'],
    summary: '面向研发直接落地的组件工程规范：语义化模块拆分、TypeScript 强类型 Props、ARIA 无障碍与键盘导航、--ds-* 令牌映射。',
    skillBody: [
      '【前端工程 Skill：React + Tailwind 生产级交付】',
      '1. 清晰组件边界：按布局壳层、数据表格/卡片、筛选栏、抽屉表单拆分子组件，保留清晰 data-section 语义标注。',
      '2. 可访问性与键盘友好：弹窗/抽屉支持 ESC 关闭、按钮具备明确 aria-label 与 focus-visible 焦点环。',
      '3. 令牌驱动样式：色彩/圆角/边框优先通过 CSS 变量（--ds-*）表达，方便后续一键换肤与暗黑模式适配。',
    ].join('\n'),
    builtin: true,
    source: { kind: 'builtin' },
    updated: '2026-12-10',
  },
]

export function buildParadigmSvg(p: DesignParadigm): string {
  const badge = (p.enTerm || 'SKILL').replace(/[<>&"]/g, '').slice(0, 26)
  const palette: Record<SkillRole, { c1: string; c2: string; tag: string }> = {
    pm: { c1: '#6366f1', c2: '#38bdf8', tag: 'PM 产品' },
    ui: { c1: '#10b981', c2: '#6366f1', tag: 'UI 视觉' },
    fe: { c1: '#f59e0b', c2: '#10b981', tag: 'FE 前端' },
    all: { c1: '#06b6d4', c2: '#818cf8', tag: '通用' },
  }
  const pal = palette[p.role || 'all'] || palette.all
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 132" width="100%" height="132">
  <defs><linearGradient id="pg-${p.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${pal.c1}" stop-opacity="0.38"/><stop offset="100%" stop-color="${pal.c2}" stop-opacity="0.22"/></linearGradient></defs>
  <rect width="320" height="132" rx="10" fill="#0d1321"/>
  <circle cx="272" cy="28" r="44" fill="${pal.c1}" fill-opacity="0.22"/>
  <circle cx="42" cy="112" r="36" fill="${pal.c2}" fill-opacity="0.18"/>
  <rect x="16" y="16" width="186" height="22" rx="11" fill="url(#pg-${p.id})" stroke="${pal.c1}" stroke-opacity="0.55"/>
  <text x="26" y="31" fill="#f8fafc" font-family="ui-monospace,monospace" font-size="10.5" font-weight="600">🧭 ${badge}</text>
  <rect x="236" y="16" width="68" height="20" rx="10" fill="${pal.c1}" fill-opacity="0.22" stroke="${pal.c1}" stroke-opacity="0.5"/>
  <text x="270" y="30" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="9.5" font-weight="600">${pal.tag}</text>
  <rect x="16" y="52" width="184" height="9" rx="4.5" fill="#f8fafc" fill-opacity="0.88"/>
  <rect x="16" y="69" width="150" height="7" rx="3.5" fill="#94a3b8" fill-opacity="0.55"/>
  <rect x="16" y="84" width="168" height="7" rx="3.5" fill="#94a3b8" fill-opacity="0.4"/>
  <rect x="16" y="99" width="112" height="7" rx="3.5" fill="${pal.c1}" fill-opacity="0.72"/>
  <circle cx="264" cy="82" r="26" fill="url(#pg-${p.id})" stroke="${pal.c2}" stroke-opacity="0.5"/>
  <polygon points="264,63 271,82 264,101 257,82" fill="${pal.c2}" fill-opacity="0.88"/>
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

  list(role?: SkillRole): DesignParadigm[] {
    const custom = this.readCustom().map(c => ({ ...c, role: (c.role || 'all') as SkillRole, builtin: false }))
    const customIds = new Set(custom.map(c => c.id))
    const all = [...custom, ...BUILTIN_PARADIGMS.filter(b => !customIds.has(b.id))]
    if (!role || role === 'all') return all
    return all.filter(p => p.role === role || p.role === 'all')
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
    const role: SkillRole = (['pm', 'ui', 'fe', 'all'].includes(String(input.role)) ? input.role : 'all') as SkillRole
    const roleCatMap: Record<SkillRole, string> = {
      pm: '产品设计 (PM)',
      ui: '视觉范式 (UI)',
      fe: '前端工程 (FE)',
      all: '自定义范式 / Skill',
    }
    const rawSource = input.source as any
    const source: DesignParadigm['source'] = typeof rawSource === 'string'
      ? { kind: rawSource === 'skill-md' ? 'local-skill' : (rawSource === 'github' ? 'github' : 'manual'), ...(input.sourcePath ? { path: input.sourcePath } : {}) }
      : (rawSource ?? { kind: 'manual' })
    const entry: DesignParadigm = {
      id,
      role,
      name,
      enTerm: String(input.enTerm ?? name).trim(),
      category: String(input.category ?? roleCatMap[role]).trim(),
      tags: Array.isArray(input.tags) && input.tags.length ? input.tags.map(String) : ['Skill', role.toUpperCase()],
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

  /** Read-only discovery of local PM/UI/FE SKILL.md files (depth <= 4, file <= 50KB). */
  scanLocal(extraRoots?: string[]): { skills: Array<{ name: string; description: string; path: string; preview: string; suggestedRole: SkillRole }> } {
    const roots = [
      ...(Array.isArray(extraRoots) ? extraRoots.filter(Boolean) : []),
      join(homedir(), '.gemini', 'config', 'plugins'),
      join(homedir(), '.gemini', 'config', 'skills'),
    ]
    const found: Array<{ name: string; description: string; path: string; preview: string; suggestedRole: SkillRole }> = []
    const relevantRe = /ui|ux|design|frontend|web|art|3d|visual|motion|layout|theme|component|style|css|product|prd|pm|discovery|bmad|spec|plan|react/i
    const inferRole = (text: string): SkillRole => {
      if (/\b(pm|prd|product|discovery|bmad|spec|brainstorm|story)\b|产品|需求/i.test(text)) return 'pm'
      if (/\b(react|vue|svelte|frontend|typescript|tailwind|code|prototype)\b|前端/i.test(text)) return 'fe'
      if (/\b(ui|ux|design|visual|theme|layout|motion|css|3d)\b|视觉|界面/i.test(text)) return 'ui'
      return 'all'
    }

    const walk = (dir: string, depth: number) => {
      if (depth > 4 || !existsSync(dir) || found.length >= 25) return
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
            if (relevantRe.test(`${skillName} ${desc}`)) {
              found.push({
                name: skillName,
                description: desc || raw.slice(0, 120).replace(/\s+/g, ' '),
                path: full,
                preview: raw.slice(0, 8000),
                suggestedRole: inferRole(`${skillName} ${desc}`),
              })
            }
          } catch {}
        }
      }
    }
    for (const r of roots) walk(r, 0)
    return { skills: found }
  }

  /** Safe GitHub SKILL.md / repo import (strict github.com / raw.githubusercontent.com allowlist, <= 100KB, 15s timeout). */
  async importGithub(rawUrl: string, role: SkillRole = 'pm'): Promise<DesignParadigm> {
    const input = String(rawUrl ?? '').trim()
    if (!input) fail('INVALID_ARGUMENTS', { message: '请输入 GitHub 仓库或 SKILL.md 链接。' })
    let u: URL
    try { u = new URL(input) } catch { fail('INVALID_URL', { message: '请输入合法的 https://github.com/... 链接。' }) }
    if (u.protocol !== 'https:' || !['github.com', 'raw.githubusercontent.com'].includes(u.hostname)) {
      fail('DISALLOWED_HOST', { message: '出于安全限制，仅允许导入 github.com 或 raw.githubusercontent.com 的 HTTPS 链接。' })
    }

    const candidates: string[] = []
    if (u.hostname === 'raw.githubusercontent.com') {
      candidates.push(u.toString())
    } else {
      const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/')
      if (parts.length < 2) fail('INVALID_URL', { message: '请提供具体的 GitHub 仓库或 SKILL.md 路径。' })
      const [owner, repo, mode, branch, ...rest] = parts
      if (mode === 'blob' && branch && rest.length) {
        candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}`)
      } else if (mode === 'tree' && branch && rest.length) {
        candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}/SKILL.md`)
        candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}/README.md`)
      } else {
        for (const br of ['main', 'master']) {
          candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/${br}/SKILL.md`)
          candidates.push(`https://raw.githubusercontent.com/${owner}/${repo}/${br}/README.md`)
        }
      }
    }

    let fetched = ''
    let resolvedUrl = ''
    for (const target of candidates) {
      try {
        const res = await fetch(target, { signal: AbortSignal.timeout(15_000), headers: { 'User-Agent': 'dsh-knowledge-studio/2.5' } })
        if (res.ok) {
          const text = await res.text()
          if (text.length > 100_000) fetched = text.slice(0, 100_000)
          else fetched = text
          resolvedUrl = target
          break
        }
      } catch {}
    }
    if (!fetched.trim()) fail('GITHUB_FETCH_FAILED', { message: `未能从该 GitHub 链接读取 SKILL.md / README.md：${input}` })

    const fm = parseSkillFrontmatter(fetched)
    const h1 = /^#\s+(.+)$/m.exec(fetched)?.[1]?.trim()
    const fallbackName = u.pathname.replace(/^\/+|\/+$/g, '').split('/').slice(0, 2).join('/') || 'GitHub Skill'
    const name = fm.name || h1 || fallbackName
    const summary = fm.description || fetched.replace(/^---[\s\S]*?---/, '').trim().slice(0, 120).replace(/\s+/g, ' ')

    return this.save({
      role,
      name,
      enTerm: name.slice(0, 32),
      summary,
      skillBody: fetched.slice(0, 12000),
      source: { kind: 'github', url: resolvedUrl || input },
    })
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
    if (action === 'studio.paradigms.list') return { paradigms: this.list(args.role) }
    if (action === 'studio.paradigms.save') return this.save(args)
    if (action === 'studio.paradigms.delete') return this.delete(String(args.id ?? ''))
    if (action === 'studio.paradigms.scanLocal') return this.scanLocal(args.extraRoots)
    if (action === 'studio.paradigms.importGithub') return this.importGithub(String(args.url ?? ''), args.role || 'pm')
    fail('INVALID_ACTION')
  }
}
