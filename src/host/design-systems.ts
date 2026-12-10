import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../shared/errors.ts'
import { contentHash } from '../shared/schema.ts'
import type { Application } from './application.ts'
import { fetchPublicDocument } from './webpage.ts'
import { safeId } from './paths.ts'

export interface DesignSystemTokens {
  canvas: string
  surface: string
  surfaceMuted: string
  text: string
  textMuted: string
  primary: string
  primaryForeground: string
  accent: string
  border: string
  danger: string
  success: string
  radiusSm: string
  radiusMd: string
  radiusLg: string
  fontSans: string
  fontMono: string
  spacingBase: string
  shadowCard: string
}

export interface DesignSystemComponentRule {
  name: string
  usage: string
  anatomy: string
  states: string[]
  tailwindHint: string
}

export interface DesignSystemAsset {
  schemaVersion: 1
  id: string
  revision: number
  contentHash: string
  name: string
  sourceKind: 'builtin-reference' | 'screenshot-extracted' | 'url-extracted' | 'custom'
  sourceRef: string
  platform: 'web' | 'mobile' | 'desktop'
  summary: string
  styleKeywords: string[]
  tokens: DesignSystemTokens
  layoutGuidelines: string[]
  typographyGuidelines: string[]
  components: DesignSystemComponentRule[]
  promptFragment: string
  previewSvg: string
  updated: string
}

export interface ComponentSwapPreset {
  id: string
  label: string
  category: string
  instruction: string
  builtin?: boolean
  previewHtml?: string
}

export const COMPONENT_SWAPS: ComponentSwapPreset[] = [
  { id: 'table-to-cards', label: '表格 → 卡片网格', category: '数据展示', instruction: '将该区域的数据表格重构为响应式 3 列信息卡片网格，每张卡片展示标题、关键指标、状态徽章与底部快捷操作按钮。' },
  { id: 'cards-to-table', label: '卡片 → 紧凑数据表格', category: '数据展示', instruction: '将该区域的卡片列表重构为高信息密度数据表格（外层包 overflow-x:auto，首列 min-width:180px 不换行），含表头排序提示、状态徽标与行尾操作。' },
  { id: 'filter-pills', label: '下拉筛选 → 胶囊标签栏', category: '筛选与导航', instruction: '将该区域的下拉筛选控件重构为横向可点击的胶囊状态标签栏（全部/进行中/已完成等带数量角标）配合右侧紧凑搜索框。' },
  { id: 'compact-kpi', label: '指标卡 → 横向紧凑统计条', category: '指标概览', instruction: '将该区域的指标卡片重构为一行四列的紧凑横条统计栏，以分隔线隔开，突出大号等宽数字与环比趋势小标签。' },
  { id: 'modal-to-drawer', label: '弹窗 / 表单 → 右侧滑出抽屉', category: '表单与浮层', instruction: '将该区域的表单或详情交互调整为右侧滑出抽屉（Drawer）样式，顶部含标题与关闭按钮，底部固定取消/保存按钮。' },
  { id: 'nav-minimal', label: '导航栏 → 极简顶栏风格', category: '筛选与导航', instruction: '将该导航区块精简为高度 56px 的极简顶部导航栏，左侧品牌与主标签，右侧搜索图标与用户头像。' },
]

function buildPcPreviewSvg(t: DesignSystemTokens, variant: 'sidebar' | 'topbar' | 'dark-grid' = 'sidebar'): string {
  const dark = variant === 'dark-grid'
  if (variant === 'topbar') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 136" width="240" height="136">
      <rect width="240" height="136" rx="8" fill="${t.canvas}"/>
      <rect x="0" y="0" width="240" height="24" fill="${t.surface}"/>
      <line x1="0" y1="24" x2="240" y2="24" stroke="${t.border}" stroke-width="1"/>
      <rect x="12" y="7" width="28" height="10" rx="3" fill="${t.primary}"/>
      <rect x="48" y="9" width="22" height="6" rx="2" fill="${t.textMuted}" opacity="0.5"/>
      <rect x="76" y="9" width="22" height="6" rx="2" fill="${t.textMuted}" opacity="0.5"/>
      <rect x="192" y="6" width="36" height="12" rx="4" fill="${t.primary}"/>
      <rect x="12" y="34" width="68" height="32" rx="6" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="20" y="42" width="26" height="5" rx="2" fill="${t.textMuted}" opacity="0.5"/>
      <rect x="20" y="51" width="38" height="9" rx="2" fill="${t.text}"/>
      <rect x="86" y="34" width="68" height="32" rx="6" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="94" y="42" width="26" height="5" rx="2" fill="${t.textMuted}" opacity="0.5"/>
      <rect x="94" y="51" width="32" height="9" rx="2" fill="${t.accent}"/>
      <rect x="160" y="34" width="68" height="32" rx="6" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="168" y="42" width="26" height="5" rx="2" fill="${t.textMuted}" opacity="0.5"/>
      <rect x="168" y="51" width="34" height="9" rx="2" fill="${t.success}"/>
      <rect x="12" y="74" width="216" height="52" rx="6" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="20" y="84" width="54" height="6" rx="2" fill="${t.text}"/>
      <rect x="180" y="82" width="38" height="10" rx="4" fill="${t.surfaceMuted}"/>
      <line x1="20" y1="98" x2="220" y2="98" stroke="${t.border}" stroke-width="1"/>
      <rect x="20" y="105" width="90" height="5" rx="2" fill="${t.textMuted}" opacity="0.6"/>
      <rect x="180" y="104" width="34" height="8" rx="4" fill="${t.accent}" opacity="0.25"/>
      <rect x="20" y="116" width="76" height="5" rx="2" fill="${t.textMuted}" opacity="0.4"/>
    </svg>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 136" width="240" height="136">
    <rect width="240" height="136" rx="8" fill="${t.canvas}"/>
    <rect x="0" y="0" width="52" height="136" fill="${dark ? t.surface : t.surfaceMuted}"/>
    <line x1="52" y1="0" x2="52" y2="136" stroke="${t.border}" stroke-width="1"/>
    <rect x="10" y="12" width="16" height="16" rx="4" fill="${t.primary}"/>
    <rect x="30" y="16" width="14" height="6" rx="2" fill="${t.text}" opacity="0.8"/>
    <rect x="8" y="38" width="36" height="10" rx="4" fill="${t.primary}" opacity="${dark ? '0.28' : '0.16'}"/>
    <rect x="14" y="41" width="22" height="4" rx="2" fill="${t.primary}"/>
    <rect x="14" y="56" width="24" height="4" rx="2" fill="${t.textMuted}" opacity="0.5"/>
    <rect x="14" y="68" width="20" height="4" rx="2" fill="${t.textMuted}" opacity="0.5"/>
    <rect x="14" y="80" width="26" height="4" rx="2" fill="${t.textMuted}" opacity="0.5"/>
    <rect x="64" y="12" width="60" height="9" rx="3" fill="${t.text}"/>
    <rect x="188" y="10" width="40" height="14" rx="5" fill="${t.primary}"/>
    <rect x="64" y="32" width="52" height="30" rx="6" fill="${t.surface}" stroke="${t.border}"/>
    <rect x="70" y="39" width="20" height="4" rx="2" fill="${t.textMuted}" opacity="0.6"/>
    <rect x="70" y="47" width="30" height="8" rx="2" fill="${t.text}"/>
    <rect x="122" y="32" width="52" height="30" rx="6" fill="${t.surface}" stroke="${t.border}"/>
    <rect x="128" y="39" width="22" height="4" rx="2" fill="${t.textMuted}" opacity="0.6"/>
    <rect x="128" y="47" width="26" height="8" rx="2" fill="${t.accent}"/>
    <rect x="180" y="32" width="48" height="30" rx="6" fill="${t.surface}" stroke="${t.border}"/>
    <rect x="186" y="39" width="18" height="4" rx="2" fill="${t.textMuted}" opacity="0.6"/>
    <rect x="186" y="47" width="26" height="8" rx="2" fill="${t.success}"/>
    <rect x="64" y="70" width="164" height="56" rx="6" fill="${t.surface}" stroke="${t.border}"/>
    <rect x="72" y="79" width="50" height="5" rx="2" fill="${t.textMuted}" opacity="0.6"/>
    <line x1="72" y1="90" x2="220" y2="90" stroke="${t.border}" stroke-width="1"/>
    <circle cx="78" cy="100" r="4" fill="${t.accent}"/>
    <rect x="88" y="98" width="56" height="5" rx="2" fill="${t.text}" opacity="0.85"/>
    <rect x="184" y="96" width="30" height="8" rx="4" fill="${t.primary}" opacity="0.22"/>
    <circle cx="78" cy="114" r="4" fill="${t.success}"/>
    <rect x="88" y="112" width="48" height="5" rx="2" fill="${t.text}" opacity="0.7"/>
    <rect x="184" y="110" width="30" height="8" rx="4" fill="${t.accent}" opacity="0.22"/>
  </svg>`
}

function buildAppPreviewSvg(t: DesignSystemTokens, layout: 'grouped' | 'cards' | 'feed' = 'grouped'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 136" width="240" height="136">
    <rect width="240" height="136" rx="8" fill="${t.surfaceMuted}"/>
    <rect x="76" y="6" width="88" height="124" rx="14" fill="${t.canvas}" stroke="${t.border}" stroke-width="1.5"/>
    <rect x="106" y="11" width="28" height="4" rx="2" fill="${t.text}" opacity="0.2"/>
    <rect x="84" y="21" width="42" height="7" rx="3" fill="${t.text}"/>
    <circle cx="152" cy="24" r="5" fill="${t.primary}"/>
    ${layout === 'feed' ? `
      <rect x="84" y="34" width="34" height="42" rx="7" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="88" y="38" width="26" height="22" rx="4" fill="${t.accent}" opacity="0.25"/>
      <rect x="88" y="64" width="22" height="4" rx="2" fill="${t.text}"/>
      <rect x="122" y="34" width="34" height="48" rx="7" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="126" y="38" width="26" height="28" rx="4" fill="${t.primary}" opacity="0.28"/>
      <rect x="126" y="70" width="20" height="4" rx="2" fill="${t.text}"/>
      <rect x="84" y="80" width="34" height="26" rx="7" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="122" y="86" width="34" height="20" rx="7" fill="${t.surface}" stroke="${t.border}"/>
    ` : layout === 'cards' ? `
      <rect x="84" y="34" width="72" height="32" rx="9" fill="${t.primary}"/>
      <rect x="90" y="42" width="26" height="4" rx="2" fill="${t.primaryForeground}" opacity="0.75"/>
      <rect x="90" y="50" width="40" height="8" rx="2" fill="${t.primaryForeground}"/>
      <rect x="84" y="72" width="72" height="34" rx="9" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="90" y="80" width="44" height="5" rx="2" fill="${t.text}"/>
      <rect x="90" y="90" width="30" height="4" rx="2" fill="${t.textMuted}" opacity="0.6"/>
      <rect x="134" y="82" width="16" height="10" rx="5" fill="${t.accent}" opacity="0.25"/>
    ` : `
      <rect x="84" y="34" width="72" height="22" rx="8" fill="${t.surface}" stroke="${t.border}"/>
      <rect x="90" y="41" width="36" height="5" rx="2" fill="${t.text}"/>
      <rect x="138" y="40" width="12" height="7" rx="3" fill="${t.primary}"/>
      <rect x="84" y="61" width="72" height="44" rx="9" fill="${t.surface}" stroke="${t.border}"/>
      <circle cx="93" cy="72" r="4" fill="${t.primary}"/>
      <rect x="101" y="70" width="42" height="4" rx="2" fill="${t.text}"/>
      <line x1="90" y1="83" x2="150" y2="83" stroke="${t.border}"/>
      <circle cx="93" cy="94" r="4" fill="${t.accent}"/>
      <rect x="101" y="92" width="36" height="4" rx="2" fill="${t.text}"/>
    `}
    <rect x="78" y="112" width="84" height="16" rx="8" fill="${t.surface}"/>
    <circle cx="96" cy="120" r="3" fill="${t.primary}"/>
    <circle cx="120" cy="120" r="3" fill="${t.textMuted}" opacity="0.45"/>
    <circle cx="144" cy="120" r="3" fill="${t.textMuted}" opacity="0.45"/>
  </svg>`
}

const BUILTIN_SYSTEMS_RAW: Array<Omit<DesignSystemAsset, 'schemaVersion' | 'revision' | 'contentHash' | 'updated' | 'previewSvg'> & { previewVariant?: 'sidebar' | 'topbar' | 'dark-grid' | 'grouped' | 'cards' | 'feed' }> = [
  // ==================== 💻 PC 端（6 套） ====================
  {
    id: 'shadcn-ui',
    name: '清爽现代风 · shadcn/ui',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://ui.shadcn.com (Radix UI + Tailwind CSS)',
    platform: 'web',
    previewVariant: 'sidebar',
    summary: '高对比度中性灰、1px 细边框与克制留白，适合现代 SaaS、AI 工作台与研发控制台。',
    styleKeywords: ['极简中性', '1px 细边框', '高对比度', '现代 SaaS'],
    tokens: {
      canvas: '#ffffff', surface: '#ffffff', surfaceMuted: '#f4f4f5', text: '#09090b', textMuted: '#71717a',
      primary: '#18181b', primaryForeground: '#fafafa', accent: '#2563eb', border: '#e4e4e7', danger: '#ef4444', success: '#16a34a',
      radiusSm: '6px', radiusMd: '8px', radiusLg: '12px',
      fontSans: 'Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif', fontMono: '"JetBrains Mono", ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    },
    layoutGuidelines: ['4px 基准间距，卡片内边距 20px-24px，用 1px 细边框与浅灰背景差区分层级。'],
    typographyGuidelines: ['标题 tracking-tight，正文 14px，指标数字使用 tabular-nums。'],
    components: [
      { name: '主/次按钮', usage: '表单提交与核心操作', anatomy: 'h-9 px-4 rounded-md text-sm font-medium', states: ['default', 'hover', 'disabled'], tailwindHint: 'bg-zinc-900 text-white' },
      { name: '数据表格', usage: '列表检索与批量操作', anatomy: '顶部筛选栏 + 紧凑表头 + 行操作', states: ['default', 'hover', 'empty'], tailwindHint: 'overflow-x-auto w-full text-sm' },
    ],
    promptFragment: '严格遵循 shadcn/ui 设计语言：纯白画布、近黑主文字、1px 锌灰细边框、圆角 8px-12px、克制微阴影与充足留白。',
  },
  {
    id: 'ant-design-5',
    name: '企业蓝中后台 · Ant Design 5',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://ant.design (Ant Design 5.x)',
    platform: 'web',
    previewVariant: 'sidebar',
    summary: '经典企业蓝主色、高信息密度与严谨表单表格规范，适合 ERP、运营后台与审批系统。',
    styleKeywords: ['企业蓝 #1677ff', '高信息密度', 'B 端专业感', '清晰状态标签'],
    tokens: {
      canvas: '#f5f5f5', surface: '#ffffff', surfaceMuted: '#fafafa', text: '#141414', textMuted: '#666666',
      primary: '#1677ff', primaryForeground: '#ffffff', accent: '#0958d9', border: '#d9d9d9', danger: '#ff4d4f', success: '#52c41a',
      radiusSm: '4px', radiusMd: '6px', radiusLg: '8px',
      fontSans: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 1px 3px rgba(0,0,0,0.04)',
    },
    layoutGuidelines: ['浅灰画布承载纯白功能卡片，经典左侧菜单 + 顶部面包屑 + 筛选区 + 表格区。'],
    typographyGuidelines: ['正文 14px，表头加粗，状态用浅底彩色 Tag 区分。'],
    components: [
      { name: '多条件查询栏', usage: 'B 端列表筛选', anatomy: '4 列栅格输入 + 查询/重置按钮', states: ['collapsed', 'expanded'], tailwindHint: 'bg-white rounded-lg p-4' },
    ],
    promptFragment: '严格遵循 Ant Design 5 企业中后台规范：#f5f5f5 浅灰画布 + #ffffff 纯白卡片，主色 #1677ff，严谨对齐与清晰状态标签。',
  },
  {
    id: 'tailwind-linear',
    name: '暗黑科技风 · Linear / Vercel',
    sourceKind: 'builtin-reference',
    sourceRef: 'Linear & Vercel Dark Design System',
    platform: 'web',
    previewVariant: 'dark-grid',
    summary: '深邃石墨黑背景、半透明细腻微光边框与靛蓝高亮，适合 AI 工具、开发者平台与效率应用。',
    styleKeywords: ['深色石墨', '半透明微光边', '靛蓝主色', '现代 AI 质感'],
    tokens: {
      canvas: '#09090b', surface: '#111113', surfaceMuted: '#18181b', text: '#f4f4f5', textMuted: '#a1a1aa',
      primary: '#6366f1', primaryForeground: '#ffffff', accent: '#818cf8', border: 'rgba(255,255,255,0.1)', danger: '#f87171', success: '#4ade80',
      radiusSm: '6px', radiusMd: '10px', radiusLg: '14px',
      fontSans: 'Inter, -apple-system, "PingFang SC", sans-serif', fontMono: '"JetBrains Mono", ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 8px 24px rgba(0,0,0,0.4)',
    },
    layoutGuidelines: ['深色画布配微亮表面与 1px rgba(255,255,255,0.1) 细边框，突出单焦点工作区。'],
    typographyGuidelines: ['高可读浅灰正文，快捷键用 kbd 徽章呈现。'],
    components: [{ name: '命令搜索栏', usage: '全局检索', anatomy: '搜索图标 + ⌘K 徽章', states: ['default', 'open'], tailwindHint: 'bg-zinc-900 border border-white/10' }],
    promptFragment: '严格遵循 Linear/Vercel 暗黑产品美学：#09090b 画布、#111113 卡片、rgba(255,255,255,0.1) 微光细边、#6366f1 靛蓝主色。',
  },
  {
    id: 'stripe-business',
    name: '精致商务风 · Stripe 蓝紫',
    sourceKind: 'builtin-reference',
    sourceRef: 'Stripe Dashboard Design Language',
    platform: 'web',
    previewVariant: 'topbar',
    summary: '冰蓝浅灰画布配深靛蓝文字与 #635bff 品牌紫，柔和层次阴影，适合支付、财务与国际 SaaS。',
    styleKeywords: ['Stripe 靛紫', '柔和弥散阴影', '顶栏清爽布局', '高端商务'],
    tokens: {
      canvas: '#f6f9fc', surface: '#ffffff', surfaceMuted: '#eef2f7', text: '#0a2540', textMuted: '#425466',
      primary: '#635bff', primaryForeground: '#ffffff', accent: '#00d4ff', border: '#e3e8ee', danger: '#df1b41', success: '#00a67d',
      radiusSm: '6px', radiusMd: '10px', radiusLg: '14px',
      fontSans: 'Inter, -apple-system, "PingFang SC", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 6px 18px rgba(10,37,64,0.06)',
    },
    layoutGuidelines: ['顶部清爽导航栏 + 居中最大宽 1240px 内容区，白色卡片配柔和投影。'],
    typographyGuidelines: ['深海蓝主字 #0a2540，数据指标醒目清晰。'],
    components: [{ name: '财务指标卡', usage: '收入/转化看板', anatomy: '标题 + 金额大字 + 绿色增长胶囊', states: ['default'], tailwindHint: 'bg-white rounded-xl shadow-sm p-5' }],
    promptFragment: '遵循 Stripe 精致商务设计语言：#f6f9fc 冰蓝浅灰画布、#0a2540 深海蓝文字、#635bff 品牌紫按钮与柔和弥散卡片阴影。',
  },
  {
    id: 'feishu-warm',
    name: '温暖协作风 · 飞书 / Notion',
    sourceKind: 'builtin-reference',
    sourceRef: 'Feishu & Notion Workspace Style',
    platform: 'web',
    previewVariant: 'sidebar',
    summary: '柔和暖白画布、圆润青蓝强调与轻盈文档感，适合协同办公、知识库、项目管理与 CRM。',
    styleKeywords: ['柔和暖白', '飞书青蓝', '圆润亲和', '轻盈协作'],
    tokens: {
      canvas: '#fbfbfa', surface: '#ffffff', surfaceMuted: '#f3f4f6', text: '#1f2329', textMuted: '#646a73',
      primary: '#3370ff', primaryForeground: '#ffffff', accent: '#00b42a', border: '#dee0e3', danger: '#f54a45', success: '#00b42a',
      radiusSm: '6px', radiusMd: '8px', radiusLg: '12px',
      fontSans: '"PingFang SC", -apple-system, "Microsoft YaHei", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 2px 8px rgba(31,35,41,0.04)',
    },
    layoutGuidelines: ['侧边轻量树形导航 + 宽敞暖白内容区，强调标签、头像与状态胶囊的亲和感。'],
    typographyGuidelines: ['中文阅读优先，行高 1.65，层次柔和不刺眼。'],
    components: [{ name: '看板卡片', usage: '任务/工单流转', anatomy: '标签 + 标题 + 负责人头像 + 截止时间', states: ['default', 'hover'], tailwindHint: 'bg-white rounded-lg border p-3.5' }],
    promptFragment: '遵循飞书/Notion 温暖协作美学：#fbfbfa 暖白画布、#1f2329 柔和深灰字、#3370ff 清亮蓝主色、圆润亲和的协作控件。',
  },
  {
    id: 'datav-analytics',
    name: '深蓝数据看板 · BI 分析风',
    sourceKind: 'builtin-reference',
    sourceRef: 'Modern Dark BI & Observability Style',
    platform: 'web',
    previewVariant: 'dark-grid',
    summary: '深海藏青画布配青绿与琥珀数据强调，专注高密度指标监控、运营大屏与经营分析。',
    styleKeywords: ['深海藏青', '青绿指标高亮', '高密度看板', '数据可视化'],
    tokens: {
      canvas: '#0b1220', surface: '#111c32', surfaceMuted: '#162440', text: '#f1f5f9', textMuted: '#94a3b8',
      primary: '#0ea5e9', primaryForeground: '#ffffff', accent: '#10b981', border: '#1e3252', danger: '#f43f5e', success: '#10b981',
      radiusSm: '6px', radiusMd: '10px', radiusLg: '12px',
      fontSans: 'Inter, "PingFang SC", sans-serif', fontMono: '"JetBrains Mono", monospace',
      spacingBase: '4px', shadowCard: '0 6px 20px rgba(0,0,0,0.35)',
    },
    layoutGuidelines: ['多列等宽数据卡片 + 清晰折线/柱状内联 SVG 图表 + 实时告警状态条。'],
    typographyGuidelines: ['等宽大号数字突出 KPI，青绿/琥珀/玫红严格区分趋势。'],
    components: [{ name: '趋势图卡片', usage: '指标监控', anatomy: '指标名 + 大数字 + 内联 SVG 趋势曲线', states: ['normal', 'alert'], tailwindHint: 'bg-slate-900 border border-slate-800 rounded-xl p-4' }],
    promptFragment: '遵循现代深蓝 BI 数据看板美学：#0b1220 深海藏青画布、#111c32 卡片、#0ea5e9 天蓝主色、#10b981 翠绿增长色，配内联 SVG 趋势图与高可读等宽数字。',
  },

  // ==================== 📱 APP 端（6 套） ====================
  {
    id: 'apple-hig-mobile',
    name: 'iOS 原生清爽 · Apple HIG',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://developer.apple.com/design/human-interface-guidelines',
    platform: 'mobile',
    previewVariant: 'grouped',
    summary: '390px 手机端画框、#f2f2f7 分组浅灰底 + 纯白圆角卡片 + 苹果蓝与毛玻璃底部 TabBar。',
    styleKeywords: ['iOS 原生感', '分组圆角卡', '44px 触控热区', '底部 TabBar'],
    tokens: {
      canvas: '#f2f2f7', surface: '#ffffff', surfaceMuted: '#e5e5ea', text: '#000000', textMuted: '#6c6c70',
      primary: '#007aff', primaryForeground: '#ffffff', accent: '#5856d6', border: 'rgba(60,60,67,0.14)', danger: '#ff3b30', success: '#34c759',
      radiusSm: '8px', radiusMd: '12px', radiusLg: '16px',
      fontSans: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 2px 10px rgba(0,0,0,0.04)',
    },
    layoutGuidelines: ['390px 居中手机画框，左右 16px 边距，可点区域高度 ≥44px，固定底部毛玻璃 TabBar。'],
    typographyGuidelines: ['大标题 28px bold，正文 15px-17px，分组标题 13px muted。'],
    components: [{ name: '底部 TabBar', usage: 'App 一级切换', anatomy: '图标 + 10px 标签', states: ['active', 'inactive'], tailwindHint: 'fixed bottom-0 inset-x-0 bg-white/85 backdrop-blur' }],
    promptFragment: '严格遵循 Apple HIG 移动端规范：390px 手机画框、#f2f2f7 分组画布、#ffffff 圆角 16px 卡片、苹果蓝 #007aff、底部毛玻璃 TabBar。',
  },
  {
    id: 'minimal-mono-app',
    name: '极简黑白轻生活 · Mono App',
    sourceKind: 'builtin-reference',
    sourceRef: 'Modern Minimalist Lifestyle App Style',
    platform: 'mobile',
    previewVariant: 'cards',
    summary: '纯白大留白画布配深黑胶囊主按钮与清晰大字阶，适合记账、待办、阅读与轻工具 App。',
    styleKeywords: ['纯白大留白', '黑白极简', '大圆角胶囊', '轻工具美学'],
    tokens: {
      canvas: '#ffffff', surface: '#f7f7f8', surfaceMuted: '#ececee', text: '#111111', textMuted: '#737373',
      primary: '#111111', primaryForeground: '#ffffff', accent: '#10b981', border: '#e5e5e7', danger: '#ef4444', success: '#10b981',
      radiusSm: '10px', radiusMd: '16px', radiusLg: '22px',
      fontSans: '"PingFang SC", -apple-system, sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 4px 16px rgba(0,0,0,0.04)',
    },
    layoutGuidelines: ['纯白背景配合大圆角浅灰卡片（20px），核心主操作采用悬浮黑色大胶囊按钮。'],
    typographyGuidelines: ['数字金额/标题特大加粗，减少多余装饰线条。'],
    components: [{ name: '悬浮大胶囊按钮', usage: '核心快捷操作如记一笔', anatomy: '全圆角黑底白字 + 居中加号', states: ['default', 'pressed'], tailwindHint: 'rounded-full bg-black text-white px-6 py-3' }],
    promptFragment: '遵循极简黑白轻生活 App 美学：390px 手机画框、纯白大留白画布、#111111 黑色大胶囊主按钮、圆角 16-22px 柔和浅灰卡片。',
  },
  {
    id: 'fresh-social-app',
    name: '清新社交种草 · 小红书风格',
    sourceKind: 'builtin-reference',
    sourceRef: 'Modern Social Discovery Feed Style',
    platform: 'mobile',
    previewVariant: 'feed',
    summary: '清爽浅灰底配双列图文瀑布流卡片与珊瑚红强调，适合社区、内容种草、发现页与本地生活。',
    styleKeywords: ['双列瀑布流', '珊瑚红主色', '图文卡片', '年轻社交感'],
    tokens: {
      canvas: '#f7f8fa', surface: '#ffffff', surfaceMuted: '#f0f1f4', text: '#1f2329', textMuted: '#86909c',
      primary: '#ff2442', primaryForeground: '#ffffff', accent: '#ff6b81', border: '#ebedf0', danger: '#ff2442', success: '#00b578',
      radiusSm: '8px', radiusMd: '12px', radiusLg: '16px',
      fontSans: '"PingFang SC", -apple-system, sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 2px 8px rgba(0,0,0,0.03)',
    },
    layoutGuidelines: ['顶部发现/关注标签栏 + 搜索条 + 双列等宽圆角图文卡片（配点赞数与作者头像）+ 底部红点发布 TabBar。'],
    typographyGuidelines: ['卡片标题两行截断，作者与点赞数 11px 轻量化展示。'],
    components: [{ name: '双列内容卡', usage: '发现流', anatomy: '圆角封面 + 2行标题 + 头像与点赞', states: ['default', 'liked'], tailwindHint: 'bg-white rounded-xl overflow-hidden' }],
    promptFragment: '遵循现代清新社交 App 美学：390px 手机画框、#f7f8fa 浅底、双列图文卡片、珊瑚红 #ff2442 强调与底部带发布按钮的 TabBar。',
  },
  {
    id: 'vibrant-consumer-app',
    name: '活力消费电商 · 暖橙精选风',
    sourceKind: 'builtin-reference',
    sourceRef: 'Modern Consumer & E-commerce App Style',
    platform: 'mobile',
    previewVariant: 'cards',
    summary: '活力暖橙主色配醒目价格/优惠标签与清晰金刚区导航，适合电商、外卖、票务与会员营销 App。',
    styleKeywords: ['活力暖橙', '金刚区入口', '促销优惠标签', '强转化布局'],
    tokens: {
      canvas: '#f6f6f6', surface: '#ffffff', surfaceMuted: '#fff3eb', text: '#1a1a1a', textMuted: '#757575',
      primary: '#ff5500', primaryForeground: '#ffffff', accent: '#ff9500', border: '#ebebeb', danger: '#e53935', success: '#07c160',
      radiusSm: '8px', radiusMd: '12px', radiusLg: '16px',
      fontSans: '"PingFang SC", -apple-system, sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 3px 12px rgba(255,85,0,0.08)',
    },
    layoutGuidelines: ['顶部暖橙渐变搜索区 + 宫格快捷金刚区 + 促销横幅卡 + 商品/服务列表与底部购物车/下单栏。'],
    typographyGuidelines: ['价格与优惠券角标醒目加粗，主按钮全圆角暖橙渐变。'],
    components: [{ name: '优惠券/价格卡', usage: '转化核心', anatomy: '左图右文 + 橙色满减标签 + 立即抢购胶囊', states: ['default', 'soldout'], tailwindHint: 'bg-white rounded-2xl p-3' }],
    promptFragment: '遵循活力消费电商 App 美学：390px 手机画框、暖橙 #ff5500 主色、清晰金刚区图标、醒目优惠标签与强转化底部操作栏。',
  },
  {
    id: 'dark-fintech-app',
    name: '暗黑金融效率 · Dark Pro App',
    sourceKind: 'builtin-reference',
    sourceRef: 'Dark Fintech & Crypto Mobile Style',
    platform: 'mobile',
    previewVariant: 'cards',
    summary: '纯黑深邃画布配翡翠绿涨跌高亮与精致毛玻璃卡片，适合理财、运动健康、AI 助手与极客 App。',
    styleKeywords: ['纯黑质感', '翡翠绿高亮', '精致数据卡', '高端极客'],
    tokens: {
      canvas: '#09090b', surface: '#141418', surfaceMuted: '#1f1f26', text: '#fafafa', textMuted: '#a1a1aa',
      primary: '#10b981', primaryForeground: '#052e16', accent: '#6366f1', border: 'rgba(255,255,255,0.1)', danger: '#f43f5e', success: '#10b981',
      radiusSm: '8px', radiusMd: '14px', radiusLg: '20px',
      fontSans: 'Inter, "PingFang SC", sans-serif', fontMono: '"JetBrains Mono", monospace',
      spacingBase: '4px', shadowCard: '0 8px 24px rgba(0,0,0,0.5)',
    },
    layoutGuidelines: ['390px 暗黑手机画框，顶部资产/核心指标大卡片 + 快捷圆图标操作排 + 深色列表与半透明底部 TabBar。'],
    typographyGuidelines: ['等宽数字大字呈现，涨跌用翡翠绿/玫红清晰对比。'],
    components: [{ name: '暗黑资产卡', usage: '总览数据', anatomy: '总额大字 + 迷你走势线 + 快捷操作圆钮', states: ['default'], tailwindHint: 'bg-zinc-900 border border-white/10 rounded-2xl p-4' }],
    promptFragment: '遵循暗黑高端金融/效率 App 美学：390px 手机画框、#09090b 纯黑底、#141418 卡片、#10b981 翡翠绿主色与细腻半透明边框。',
  },
  {
    id: 'soft-warm-app',
    name: '柔和暖米生活 · 治愈极简风',
    sourceKind: 'builtin-reference',
    sourceRef: 'Warm Editorial & Wellness App Style',
    platform: 'mobile',
    previewVariant: 'grouped',
    summary: '温润米白画布配鼠尾草绿与陶土暖色，视觉松弛治愈，适合健康打卡、日记、教育与冥想 App。',
    styleKeywords: ['温润米白', '鼠尾草绿', '松弛治愈', '柔和圆角'],
    tokens: {
      canvas: '#f7f4ef', surface: '#ffffff', surfaceMuted: '#efeae2', text: '#2c2825', textMuted: '#78716c',
      primary: '#4d7c5b', primaryForeground: '#ffffff', accent: '#c97a53', border: '#e5dfd5', danger: '#dc2626', success: '#4d7c5b',
      radiusSm: '10px', radiusMd: '16px', radiusLg: '22px',
      fontSans: '"PingFang SC", -apple-system, sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 4px 16px rgba(44,40,37,0.05)',
    },
    layoutGuidelines: ['390px 暖米色手机画框，宽大圆角白色卡片，低饱和自然配色与舒适行距。'],
    typographyGuidelines: ['深褐炭黑主字 #2c2825，标题温暖亲切。'],
    components: [{ name: '打卡进度卡', usage: '习惯/健康记录', anatomy: '日期条 + 鼠尾草绿进度环 + 一键打卡钮', states: ['todo', 'done'], tailwindHint: 'bg-white rounded-2xl p-4' }],
    promptFragment: '遵循柔和暖米治愈生活 App 美学：390px 手机画框、#f7f4ef 暖米画布、#4d7c5b 鼠尾草绿主色、#c97a53 陶土暖点缀与大圆角柔和卡片。',
  },
  // === 扩展主流 UI 主题（Element Plus / Arco Design / Apple Liquid Glass / Material 3 Expressive） ===
  {
    id: 'element-plus',
    name: 'Element Plus（Vue 企业中台）',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://element-plus.org/',
    platform: 'web',
    previewVariant: 'sidebar',
    summary: 'Vue 生态标杆中后台体系：经典 Element 蓝 #409EFF、4px 轻圆角、清晰表单校验与高可读数据表格。',
    styleKeywords: ['Element Plus', 'Vue企业中台', '经典蓝', '表单友好'],
    tokens: {
      canvas: '#f5f7fa', surface: '#ffffff', surfaceMuted: '#f0f2f5', text: '#303133', textMuted: '#909399',
      primary: '#409eff', primaryForeground: '#ffffff', accent: '#67c23a', border: '#dcdfe6', danger: '#f56c6c', success: '#67c23a',
      radiusSm: '4px', radiusMd: '6px', radiusLg: '10px',
      fontSans: '"Helvetica Neue", Helvetica, "PingFang SC", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 2px 12px rgba(0,0,0,0.06)',
    },
    layoutGuidelines: ['220px 左侧菜单 + 顶部面包屑 + 白色卡片内容区，表单标签右对齐。'],
    typographyGuidelines: ['14px 清晰正文，主次字色 #303133 / #606266 / #909399 三档分明。'],
    components: [{ name: 'ElButton / ElTable', usage: '企业后台表单与数据表格', anatomy: '4px 圆角 + 柔和边框 + 悬停淡蓝反馈', states: ['default', 'hover', 'disabled'], tailwindHint: 'bg-[#409eff] text-white rounded px-4 py-2' }],
    promptFragment: '遵循 Element Plus 设计规范：#f5f7fa 画布、#409eff 品牌蓝、#dcdfe6 边框、4px 轻圆角与清晰表单/表格交互态。',
  },
  {
    id: 'arco-design',
    name: 'Arco Design（字节高效多维工作台）',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://arco.design/',
    platform: 'web',
    previewVariant: 'topbar',
    summary: '字节跳动企业级设计体系：高饱和科技蓝 #165DFF、干练留白与强数据可视化组件组合，适合多维表格与运营中台。',
    styleKeywords: ['Arco Design', '字节蓝', '高效中台', '多维工作台'],
    tokens: {
      canvas: '#f2f3f5', surface: '#ffffff', surfaceMuted: '#f7f8fa', text: '#1d2129', textMuted: '#86909c',
      primary: '#165dff', primaryForeground: '#ffffff', accent: '#00b42a', border: '#e5e6eb', danger: '#f53f3f', success: '#00b42a',
      radiusSm: '2px', radiusMd: '4px', radiusLg: '8px',
      fontSans: 'Inter, "PingFang SC", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 4px 10px rgba(0,0,0,0.06)',
    },
    layoutGuidelines: ['顶部主导航 + 紧凑筛选区 + 高密度多维表格与右侧抽屉详情。'],
    typographyGuidelines: ['高对比炭黑 #1d2129 与中性灰 #86909c，数字等宽对齐。'],
    components: [{ name: 'Arco Card / Drawer', usage: '运营后台与数据看板', anatomy: '清晰分割线 + 2~4px 干练圆角 + 品牌蓝焦点', states: ['default', 'active'], tailwindHint: 'bg-white border border-[#e5e6eb] rounded' }],
    promptFragment: '遵循 Arco Design 字节企业设计规范：#f2f3f5 画布、#165dff 字节蓝、干练 4px 圆角与高可读多维数据工作台布局。',
  },
  {
    id: 'apple-liquid-glass',
    name: 'Apple Liquid Glass（iOS 26 液态玻璃）',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://developer.apple.com/design/human-interface-guidelines/',
    platform: 'mobile',
    previewVariant: 'cards',
    summary: '前沿空间折射美学：通透液态玻璃悬浮胶囊导航、顶缘微光折射边与背景色动态透出，打造极致现代旗舰 APP 体验。',
    styleKeywords: ['Liquid Glass', 'iOS 26', 'visionOS', '空间折射', '悬浮胶囊'],
    tokens: {
      canvas: '#0b1220', surface: '#162033', surfaceMuted: '#1e293b', text: '#f8fafc', textMuted: '#94a3b8',
      primary: '#38bdf8', primaryForeground: '#0b1220', accent: '#34d399', border: 'rgba(255,255,255,0.22)', danger: '#fb7185', success: '#34d399',
      radiusSm: '14px', radiusMd: '22px', radiusLg: '30px',
      fontSans: '-apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: 'inset 0 1px 1px rgba(255,255,255,0.45), 0 16px 36px rgba(0,0,0,0.35)',
    },
    layoutGuidelines: ['390px 沉浸式暗彩/极光背景画框，底部悬浮液态玻璃胶囊 TabBar，卡片采用大圆角毛玻璃材质。'],
    typographyGuidelines: ['SF Pro Display 清晰字阶，白字高对比与柔和副文。'],
    components: [{ name: 'Liquid Glass TabBar', usage: '旗舰 APP 悬浮底栏与分段器', anatomy: 'backdrop-filter blur(18px) + 顶缘高光边 + 弹性指示胶囊', states: ['default', 'active'], tailwindHint: 'backdrop-blur-xl bg-white/15 border border-white/25 rounded-full' }],
    promptFragment: '遵循 Apple Liquid Glass (iOS 26) 液态玻璃美学：390px 手机画框、有机极光渐变背景、backdrop-filter 液态玻璃浮层、顶缘高光折射边与大圆角悬浮胶囊导航。',
  },
  {
    id: 'material-3-expressive',
    name: 'Material 3 Expressive（灵动几何表现力）',
    sourceKind: 'builtin-reference',
    sourceRef: 'https://m3.material.io/',
    platform: 'mobile',
    previewVariant: 'feed',
    summary: 'Google 最新 Material 3 Expressive 体系：强表现力大标题、丰富几何异形容器、鲜明色彩对比与物理弹簧微动效。',
    styleKeywords: ['Material 3 Expressive', '表现力排版', '几何异形', '弹簧动效'],
    tokens: {
      canvas: '#fef7ff', surface: '#ffffff', surfaceMuted: '#f3edf7', text: '#1d1b20', textMuted: '#49454f',
      primary: '#6750a4', primaryForeground: '#ffffff', accent: '#b58392', border: '#cac4d0', danger: '#b3261e', success: '#2e7d32',
      radiusSm: '12px', radiusMd: '20px', radiusLg: '28px',
      fontSans: 'Roboto, "PingFang SC", sans-serif', fontMono: 'ui-monospace, monospace',
      spacingBase: '4px', shadowCard: '0 6px 20px rgba(103,80,164,0.1)',
    },
    layoutGuidelines: ['390px 手机画框，大胆字号对比 + 胶囊/异形高亮卡片 + 底部悬浮 FAB 与弹性切换。'],
    typographyGuidelines: ['Display 大标题强视觉张力，正文舒适易读。'],
    components: [{ name: 'Expressive Pill Card', usage: '重点推荐与快捷入口', anatomy: '28px 超大圆角 + 动态色底 + 强对比大字号', states: ['default', 'pressed'], tailwindHint: 'bg-[#f3edf7] rounded-[28px] p-5' }],
    promptFragment: '遵循 Google Material 3 Expressive 规范：390px 手机画框、#fef7ff 柔紫画布、#6750a4 品牌紫、28px 超大圆角几何容器与强表现力标题字阶。',
  },
]

function materializeBuiltin(raw: typeof BUILTIN_SYSTEMS_RAW[number]): DesignSystemAsset {
  const { previewVariant, ...rest } = raw
  const previewSvg = rest.platform === 'mobile'
    ? buildAppPreviewSvg(rest.tokens, (previewVariant as 'grouped' | 'cards' | 'feed') || 'grouped')
    : buildPcPreviewSvg(rest.tokens, (previewVariant as 'sidebar' | 'topbar' | 'dark-grid') || 'sidebar')
  const base: any = {
    schemaVersion: 1,
    revision: 1,
    updated: '2026-12-09',
    ...rest,
    previewSvg,
  }
  base.contentHash = contentHash(base)
  return base as DesignSystemAsset
}

export const BUILTIN_DESIGN_SYSTEMS: DesignSystemAsset[] = BUILTIN_SYSTEMS_RAW.map(materializeBuiltin)

function parseJsonObject(raw: string): any {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start < 0 || end <= start) fail('DESIGN_SYSTEM_EXTRACT_INVALID', { message: '模型未返回有效的设计系统 JSON。' })
  try {
    return JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    fail('DESIGN_SYSTEM_EXTRACT_INVALID', { message: '模型返回的设计系统 JSON 格式无效。' })
  }
}

export class DesignSystemRegistry {
  private readonly app: Application

  constructor(app: Application) {
    this.app = app
    app.kb.state.db.exec(`CREATE TABLE IF NOT EXISTS design_systems(
      id TEXT PRIMARY KEY,
      project_id TEXT,
      revision INTEGER NOT NULL,
      asset_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`)
  }

  list(project?: string, platform?: 'web' | 'mobile'): DesignSystemAsset[] {
    const rows = this.app.kb.state.db.prepare(
      'SELECT asset_json FROM design_systems WHERE project_id IS NULL OR project_id = ? ORDER BY updated_at DESC',
    ).all(project ?? null) as Array<{ asset_json: string }>
    const custom = rows.map(r => {
      const parsed = JSON.parse(r.asset_json) as DesignSystemAsset
      if (!parsed.previewSvg) {
        parsed.previewSvg = parsed.platform === 'mobile'
          ? buildAppPreviewSvg(parsed.tokens, 'grouped')
          : buildPcPreviewSvg(parsed.tokens, 'sidebar')
      }
      return parsed
    })
    const customIds = new Set(custom.map(c => c.id))
    const all = [...custom, ...BUILTIN_DESIGN_SYSTEMS.filter(b => !customIds.has(b.id))]
    return platform ? all.filter(s => s.platform === platform) : all
  }

  get(id: string, project?: string): DesignSystemAsset {
    const cleanId = safeId(id)
    const row = this.app.kb.state.db.prepare(
      'SELECT asset_json FROM design_systems WHERE id = ? AND (project_id IS NULL OR project_id = ?)',
    ).get(cleanId, project ?? null) as { asset_json: string } | undefined
    if (row) {
      const parsed = JSON.parse(row.asset_json) as DesignSystemAsset
      if (!parsed.previewSvg) {
        parsed.previewSvg = parsed.platform === 'mobile'
          ? buildAppPreviewSvg(parsed.tokens, 'grouped')
          : buildPcPreviewSvg(parsed.tokens, 'sidebar')
      }
      return parsed
    }
    const builtin = BUILTIN_DESIGN_SYSTEMS.find(b => b.id === cleanId)
    if (builtin) return builtin
    fail('NOT_FOUND', { message: `未找到设计系统 ${cleanId}` })
  }

  save(input: Partial<DesignSystemAsset>, project?: string): DesignSystemAsset {
    const id = input.id ? safeId(input.id) : `ds-${randomUUID().slice(0, 10)}`
    const existingRow = this.app.kb.state.db.prepare('SELECT revision, asset_json FROM design_systems WHERE id = ?').get(id) as { revision: number; asset_json: string } | undefined
    const prev = existingRow ? JSON.parse(existingRow.asset_json) as DesignSystemAsset : BUILTIN_DESIGN_SYSTEMS[0]!
    const revision = (existingRow?.revision ?? 0) + 1
    const updated = new Date().toISOString()
    const platform = input.platform ?? prev.platform ?? 'web'
    const tokens = { ...prev.tokens, ...(input.tokens ?? {}) }
    const previewSvg = input.previewSvg || (platform === 'mobile' ? buildAppPreviewSvg(tokens, 'cards') : buildPcPreviewSvg(tokens, 'sidebar'))
    const merged: any = {
      schemaVersion: 1,
      id,
      revision,
      name: String(input.name ?? prev.name).trim() || id,
      sourceKind: input.sourceKind ?? 'custom',
      sourceRef: String(input.sourceRef ?? prev.sourceRef ?? '用户自定义'),
      platform,
      summary: String(input.summary ?? prev.summary ?? '').trim(),
      styleKeywords: Array.isArray(input.styleKeywords) ? input.styleKeywords.map(String).filter(Boolean).slice(0, 12) : prev.styleKeywords,
      tokens,
      layoutGuidelines: Array.isArray(input.layoutGuidelines) ? input.layoutGuidelines.map(String).filter(Boolean) : prev.layoutGuidelines,
      typographyGuidelines: Array.isArray(input.typographyGuidelines) ? input.typographyGuidelines.map(String).filter(Boolean) : prev.typographyGuidelines,
      components: Array.isArray(input.components) ? input.components : prev.components,
      promptFragment: String(input.promptFragment ?? prev.promptFragment ?? '').trim(),
      previewSvg,
      updated,
    }
    merged.contentHash = contentHash(merged)
    this.app.kb.state.db.prepare(
      'INSERT OR REPLACE INTO design_systems(id, project_id, revision, asset_json, updated_at) VALUES(?,?,?,?,?)',
    ).run(id, project ?? null, revision, JSON.stringify(merged), updated)
    return merged as DesignSystemAsset
  }

  delete(id: string): { deleted: boolean; id: string } {
    const cleanId = safeId(id)
    const res = this.app.kb.state.db.prepare('DELETE FROM design_systems WHERE id = ?').run(cleanId)
    return { deleted: Number(res.changes) > 0, id: cleanId }
  }

  async extract(args: { kind: 'image' | 'url'; image?: string; url?: string; name?: string; platform?: 'web' | 'mobile' | 'desktop'; instruction?: string }, project?: string): Promise<DesignSystemAsset> {
    const schemaHint = [
      '请作为资深设计系统架构师，从参考材料中精准提取设计令牌（Design Tokens）、排版间距规范与核心组件模式。',
      '严格输出 JSON（不要 markdown 代码块外多余说明）：',
      '{',
      '  "name": "设计体系名称",',
      '  "summary": "2-3句精准概括视觉气质与适用产品类型",',
      '  "styleKeywords": ["关键词1","关键词2","关键词3"],',
      '  "tokens": {"canvas":"#fff","surface":"#fff","surfaceMuted":"#f4f4f5","text":"#09090b","textMuted":"#71717a","primary":"#18181b","primaryForeground":"#fff","accent":"#2563eb","border":"#e4e4e7","danger":"#ef4444","success":"#16a34a","radiusSm":"6px","radiusMd":"8px","radiusLg":"12px","fontSans":"Inter, sans-serif","fontMono":"monospace","spacingBase":"4px","shadowCard":"0 1px 2px rgba(0,0,0,0.05)"},',
      '  "layoutGuidelines": ["布局规则1","布局规则2"],',
      '  "typographyGuidelines": ["排版规则1","排版规则2"],',
      '  "components": [{"name":"组件名","usage":"用途","anatomy":"结构","states":["default","hover"],"tailwindHint":"Tailwind 类名参考"}],',
      '  "promptFragment": "一段给 UI 生成模型的高密度设计语言约束提示词"',
      '}',
    ].join('\n')

    let extracted: any
    let sourceRef = ''
    let sourceKind: DesignSystemAsset['sourceKind'] = 'screenshot-extracted'

    if (args.kind === 'image') {
      if (!args.image) fail('IMAGE_REQUIRED', { message: '请上传参考截图。' })
      sourceRef = args.name ? `截图参考：${args.name}` : '用户上传截图'
      const prompt = [schemaHint, args.instruction ? `用户补充关注点：${args.instruction}` : ''].filter(Boolean).join('\n\n')
      const res = await this.app.router.runVision(prompt, [args.image])
      extracted = parseJsonObject(res.text)
    } else if (args.kind === 'url') {
      if (!args.url) fail('URL_REQUIRED', { message: '请填写公开网页或设计文档链接。' })
      sourceKind = 'url-extracted'
      sourceRef = args.url
      const doc = await fetchPublicDocument(args.url)
      const prompt = [
        schemaHint,
        `参考链接：${doc.url}`,
        args.instruction ? `用户补充关注点：${args.instruction}` : '',
        `页面正文与样式线索：\n${(doc.body ?? '').slice(0, 10000)}`,
      ].filter(Boolean).join('\n\n')
      const res = await this.app.router.runText(prompt, { role: 'text' })
      extracted = parseJsonObject(res.text)
    } else {
      fail('INVALID_ARGUMENTS', { message: 'kind 仅支持 image 或 url。' })
    }

    return this.save({
      name: args.name?.trim() || extracted.name || '提取的设计系统',
      sourceKind,
      sourceRef,
      platform: args.platform ?? 'web',
      summary: extracted.summary,
      styleKeywords: extracted.styleKeywords,
      tokens: extracted.tokens,
      layoutGuidelines: extracted.layoutGuidelines,
      typographyGuidelines: extracted.typographyGuidelines,
      components: extracted.components,
      promptFragment: extracted.promptFragment,
    }, project)
  }

  private customSwapsPath(): string {
    const dir = this.app.kb.layout.path('kb/design-systems')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'components.json')
  }

  listSwaps(): ComponentSwapPreset[] {
    const builtins = COMPONENT_SWAPS.map(s => ({ ...s, builtin: true }))
    const p = this.customSwapsPath()
    if (!existsSync(p)) return builtins
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'))
      const custom = Array.isArray(parsed) ? parsed.map((c: any) => ({ ...c, builtin: false })) : []
      return [...builtins, ...custom]
    } catch {
      return builtins
    }
  }

  saveSwap(input: { id?: string; label: string; category?: string; instruction: string; previewHtml?: string }): ComponentSwapPreset {
    const label = String(input.label ?? '').trim()
    const instruction = String(input.instruction ?? '').trim()
    if (!label || !instruction) fail('INVALID_ARGUMENTS', { message: '组件名称与设计/替换规范不能为空。' })
    const p = this.customSwapsPath()
    let custom: ComponentSwapPreset[] = []
    if (existsSync(p)) {
      try { custom = JSON.parse(readFileSync(p, 'utf8')) } catch { custom = [] }
    }
    const id = input.id?.trim() || `comp-${randomUUID().slice(0, 8)}`
    const entry: ComponentSwapPreset = {
      id,
      label,
      category: String(input.category ?? '自定义组件').trim() || '自定义组件',
      instruction,
      builtin: false,
      ...(input.previewHtml ? { previewHtml: String(input.previewHtml) } : {}),
    }
    const idx = custom.findIndex(c => c.id === id)
    if (idx >= 0) custom[idx] = entry
    else custom.push(entry)
    writeFileSync(p, JSON.stringify(custom, null, 2), 'utf8')
    return entry
  }

  deleteSwap(id: string): { deleted: boolean } {
    if (COMPONENT_SWAPS.some(s => s.id === id)) fail('CANNOT_DELETE_BUILTIN', { message: '内置组件预设不可删除。' })
    const p = this.customSwapsPath()
    if (!existsSync(p)) return { deleted: false }
    const custom: ComponentSwapPreset[] = JSON.parse(readFileSync(p, 'utf8'))
    const next = custom.filter(c => c.id !== id)
    writeFileSync(p, JSON.stringify(next, null, 2), 'utf8')
    return { deleted: next.length !== custom.length }
  }

  async call(action: string, args: any = {}, project?: string): Promise<any> {
    if (action === 'studio.designSystems.list') return { systems: this.list(project, args.platform), swaps: this.listSwaps() }
    if (action === 'studio.designSystems.swaps') return { swaps: this.listSwaps() }
    if (action === 'studio.designSystems.saveSwap') return this.saveSwap(args)
    if (action === 'studio.designSystems.deleteSwap') return this.deleteSwap(String(args.id ?? ''))
    if (action === 'studio.designSystems.get') return this.get(args.id, project)
    if (action === 'studio.designSystems.save') return this.save(args, project)
    if (action === 'studio.designSystems.delete') return this.delete(args.id)
    if (action === 'studio.designSystems.extract') return this.extract(args, project)
    fail('INVALID_ACTION')
  }
}
