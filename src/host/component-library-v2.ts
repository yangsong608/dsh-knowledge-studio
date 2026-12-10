import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'
import type { DesignSystemTokens } from './design-systems.ts'

export type ComponentTier = 'composite' | 'section' | 'atom'

export interface ComponentTypeDef {
  id: string
  name: string
  tier: ComponentTier
  category: string
  description: string
  dataSlots: string[]
}

export interface ComponentVariant {
  id: string
  typeId: string
  name: string
  enTerm?: string
  tags?: string[]
  tier: ComponentTier
  category: string
  themeMode: 'adaptive' | 'themed'
  designSystemId?: string
  styleSignature: string
  code: {
    html: string
    css: string
    js?: string
  }
  adaptInstruction: string
  builtin?: boolean
  source: {
    kind: 'builtin' | 'video' | 'image' | 'url' | 'manual'
    ref?: string
    author?: string
  }
  updated?: string
}

export const COMPONENT_TYPES: ComponentTypeDef[] = [
  { id: 'timeline-progress', name: '时间线 / 进度轨迹', tier: 'composite', category: '时间线与进度', description: '里程碑、习惯打卡、学习路径与阶段流程', dataSlots: ['steps[].title', 'steps[].status', 'steps[].date', 'steps[].badge'] },
  { id: 'gallery-showcase', name: '图片 / 作品展示区', tier: 'composite', category: '创意动效展示', description: '画廊、作品集、精选推荐与视觉卡片组', dataSlots: ['items[].title', 'items[].subtitle', 'items[].image'] },
  { id: 'segmented-nav', name: '分段切换与导航', tier: 'section', category: '导航与筛选', description: '分段选择器、状态筛选栏与顶部导航', dataSlots: ['tabs[].label', 'tabs[].count', 'activeTab'] },
  { id: 'list-preview', name: '列表与数据视图', tier: 'composite', category: '列表与数据', description: '目录列表、悬停预览清单与高密度表格', dataSlots: ['rows[].title', 'rows[].meta', 'rows[].status', 'rows[].preview'] },
  { id: 'kpi-overview', name: '指标与数据概览', tier: 'composite', category: '数据与指标', description: '故事化图标指标卡与紧凑统计条', dataSlots: ['metrics[].label', 'metrics[].value', 'metrics[].delta'] },
  { id: 'detail-overlay', name: '详情与表单浮层', tier: 'section', category: '浮层与表单', description: '右侧抽屉、毛玻璃弹窗与沉浸式详情', dataSlots: ['title', 'fields[]', 'actions[]'] },
  { id: 'atom-controls', name: '基础零件风格（全页）', tier: 'atom', category: '基础零件', description: '按钮、输入框、标签等全局零件体系换肤', dataSlots: ['primaryBtn', 'secondaryBtn', 'input'] },
]

export const BUILTIN_COMPONENT_VARIANTS: ComponentVariant[] = [
  // ==================== 1. 时间线 / 进度轨迹（打破千篇一律的核心示范） ====================
  {
    id: 'timeline-mountain-path',
    typeId: 'timeline-progress',
    name: '爬山路径打卡时间线',
    tier: 'composite',
    category: '时间线与进度',
    themeMode: 'adaptive',
    styleSignature: '蜿蜒登山 SVG 路径 + 节点徽章 + 当前目标呼吸光环 + 顶峰奖杯',
    code: {
      html: `<div class="ks-mountain" data-component-type="timeline-progress">
  <svg class="ks-mt-svg" viewBox="0 0 360 170" fill="none" aria-hidden="true">
    <defs><linearGradient id="mtG" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="var(--ds-accent,#10b981)"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient></defs>
    <path d="M24 142 C82 142, 76 92, 134 98 C186 104, 186 52, 242 58 C288 64, 294 26, 336 28" stroke="var(--ds-border,#d4d4d8)" stroke-width="6" stroke-linecap="round" stroke-dasharray="6 8"/>
    <path d="M24 142 C82 142, 76 92, 134 98 C186 104, 186 52, 242 58" stroke="url(#mtG)" stroke-width="6" stroke-linecap="round"/>
  </svg>
  <button class="ks-mt-node done" style="left:7%;top:76%"><span>✓</span><label>起点启程</label></button>
  <button class="ks-mt-node done" style="left:37%;top:50%"><span>✓</span><label>第7天营地</label></button>
  <button class="ks-mt-node current" style="left:67%;top:27%"><span>★</span><label>今日冲刺</label></button>
  <button class="ks-mt-node locked" style="left:91%;top:11%"><span>⚑</span><label>21天登顶</label></button>
</div>`,
      css: `.ks-mountain{position:relative;height:180px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);overflow:hidden;font-family:var(--ds-font,system-ui)}
.ks-mt-svg{width:100%;height:100%;display:block}
.ks-mt-node{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:4px;border:0;background:transparent;cursor:pointer;padding:0;color:var(--ds-ink,#18181b)}
.ks-mt-node span{width:30px;height:30px;border-radius:999px;display:grid;place-items:center;font-size:13px;font-weight:700;transition:transform .2s ease}
.ks-mt-node.done span{background:var(--ds-accent,#10b981);color:#fff;box-shadow:0 4px 12px rgba(16,185,129,.28)}
.ks-mt-node.current span{background:var(--ds-accent,#10b981);color:#fff;box-shadow:0 0 0 6px rgba(16,185,129,.22);animation:ksPulse 1.8s infinite}
.ks-mt-node.locked span{background:var(--ds-surface-muted,#f4f4f5);color:var(--ds-muted,#71717a);border:1.5px dashed var(--ds-border,#d4d4d8)}
.ks-mt-node label{font-size:11px;font-weight:600;white-space:nowrap;background:var(--ds-surface,#fff);padding:1px 6px;border-radius:999px;border:1px solid var(--ds-border,#e4e4e7)}
.ks-mt-node:hover span{transform:scale(1.14)}
@keyframes ksPulse{0%,100%{box-shadow:0 0 0 4px rgba(16,185,129,.25)}50%{box-shadow:0 0 0 10px rgba(16,185,129,.05)}}`,
      js: `document.querySelectorAll('.ks-mt-node').forEach(n=>n.onclick=()=>{document.querySelectorAll('.ks-mt-node').forEach(x=>x.classList.remove('current'));n.classList.remove('locked');n.classList.add('current')})`,
    },
    adaptInstruction: '将进度/阶段/学习路线重构为「爬山路径打卡时间线」：使用流畅的 SVG 蜿蜒上升路径连接各里程碑节点，已完成节点带实心勾选徽章，当前目标节点带呼吸光环与标签，顶峰设目标旗帜/奖杯，点击节点可查看该阶段任务详情。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'timeline-stamp-checkin',
    typeId: 'timeline-progress',
    name: '日历打卡印章墙',
    tier: 'composite',
    category: '时间线与进度',
    themeMode: 'adaptive',
    styleSignature: '手账质感打卡格 + 倾角矢量印章 + 连续天数激励条',
    code: {
      html: `<div class="ks-stamps" data-component-type="timeline-progress">
  <div class="ks-st-head"><strong>连续打卡 5 天</strong><span>本周目标 5/7</span></div>
  <div class="ks-st-grid">
    <div class="ks-st-cell done"><small>周一</small><i>★</i></div>
    <div class="ks-st-cell done"><small>周二</small><i>★</i></div>
    <div class="ks-st-cell done"><small>周三</small><i>★</i></div>
    <div class="ks-st-cell done"><small>周四</small><i>★</i></div>
    <div class="ks-st-cell done today"><small>今日</small><i>✓</i></div>
    <div class="ks-st-cell"><small>周六</small><i>·</i></div>
    <div class="ks-st-cell"><small>周日</small><i>⚑</i></div>
  </div>
</div>`,
      css: `.ks-stamps{padding:14px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-st-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:13px}
.ks-st-head span{font-size:11px;color:var(--ds-accent,#10b981);font-weight:600;padding:2px 8px;border-radius:999px;background:rgba(16,185,129,.12)}
.ks-st-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.ks-st-cell{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:10px;border:1px dashed var(--ds-border,#d4d4d8);background:var(--ds-surface-muted,#fafafa);cursor:pointer;transition:transform .18s}
.ks-st-cell small{font-size:10px;color:var(--ds-muted,#71717a)}
.ks-st-cell i{width:24px;height:24px;border-radius:999px;display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:700;color:var(--ds-muted,#a1a1aa)}
.ks-st-cell.done{border-style:solid;border-color:var(--ds-accent,#10b981);background:rgba(16,185,129,.08)}
.ks-st-cell.done i{background:var(--ds-accent,#10b981);color:#fff;transform:rotate(-8deg)}
.ks-st-cell.today{box-shadow:0 0 0 2px var(--ds-accent,#10b981)}
.ks-st-cell:hover{transform:translateY(-2px)}`,
      js: `document.querySelectorAll('.ks-st-cell').forEach(c=>c.onclick=()=>{c.classList.toggle('done');const i=c.querySelector('i');if(i)i.textContent=c.classList.contains('done')?'✓':'·'})`,
    },
    adaptInstruction: '将进度/记录区块重构为「日历打卡印章墙」：顶部显示连续天数与目标徽章，下方 7 天/多日卡片网格，已达成日期带微倾角彩色印章动效，未达成日期以虚线框呈现，点击可即时盖章打卡。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'timeline-horizontal-milestone',
    typeId: 'timeline-progress',
    name: '横向里程碑步骤轴',
    tier: 'composite',
    category: '时间线与进度',
    themeMode: 'adaptive',
    styleSignature: '横向连接轨 + 清晰状态节点 + 卡片说明，适合 PC 宽屏项目/订单进度',
    code: {
      html: `<div class="ks-htl" data-component-type="timeline-progress">
  <div class="ks-htl-step done"><b>1</b><div><strong>需求确认</strong><small>已完成</small></div></div>
  <div class="ks-htl-line done"></div>
  <div class="ks-htl-step active"><b>2</b><div><strong>视觉设计</strong><small>进行中</small></div></div>
  <div class="ks-htl-line"></div>
  <div class="ks-htl-step"><b>3</b><div><strong>开发上线</strong><small>待开始</small></div></div>
</div>`,
      css: `.ks-htl{display:flex;align-items:center;gap:8px;padding:16px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-htl-step{display:flex;align-items:center;gap:8px;flex-shrink:0}
.ks-htl-step b{width:26px;height:26px;border-radius:999px;display:grid;place-items:center;font-size:12px;background:var(--ds-surface-muted,#f4f4f5);color:var(--ds-muted,#71717a);border:1px solid var(--ds-border,#e4e4e7)}
.ks-htl-step.done b,.ks-htl-step.active b{background:var(--ds-accent,#2563eb);color:#fff;border-color:transparent}
.ks-htl-step.active b{box-shadow:0 0 0 4px rgba(37,99,235,.18)}
.ks-htl-step strong{display:block;font-size:12px}.ks-htl-step small{font-size:10px;color:var(--ds-muted,#71717a)}
.ks-htl-line{flex:1;height:2px;background:var(--ds-border,#e4e4e7);border-radius:2px}.ks-htl-line.done{background:var(--ds-accent,#2563eb)}`,
    },
    adaptInstruction: '将该区域重构为「横向里程碑步骤轴」：横向排列各关键阶段，已完结连线高亮，当前进行中节点带外圈光晕与日期/负责人摘要。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'timeline-vertical-story',
    typeId: 'timeline-progress',
    name: '竖向故事图文时间轴',
    tier: 'composite',
    category: '时间线与进度',
    themeMode: 'adaptive',
    styleSignature: '左侧图标时间轨 + 右侧卡片化图文记录，适合动态流/履历/日志',
    code: {
      html: `<div class="ks-vtl" data-component-type="timeline-progress">
  <div class="ks-vtl-item"><span class="ks-vtl-dot active"></span><div class="ks-vtl-card"><small>10:30 · 关键节点</small><strong>完成核心架构评审</strong></div></div>
  <div class="ks-vtl-item"><span class="ks-vtl-dot"></span><div class="ks-vtl-card"><small>昨日 · 里程碑</small><strong>视觉设计稿 2 套方案定稿</strong></div></div>
</div>`,
      css: `.ks-vtl{padding:14px 16px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b);display:flex;flex-direction:column;gap:12px}
.ks-vtl-item{display:flex;gap:12px;position:relative}
.ks-vtl-item:not(:last-child)::before{content:'';position:absolute;left:5px;top:16px;bottom:-14px;width:2px;background:var(--ds-border,#e4e4e7)}
.ks-vtl-dot{width:12px;height:12px;border-radius:999px;background:var(--ds-border,#d4d4d8);margin-top:4px;flex-shrink:0}
.ks-vtl-dot.active{background:var(--ds-accent,#2563eb);box-shadow:0 0 0 4px rgba(37,99,235,.15)}
.ks-vtl-card{flex:1;padding:8px 12px;border-radius:10px;background:var(--ds-surface-muted,#f8fafc);border:1px solid var(--ds-border,#e4e4e7)}
.ks-vtl-card small{display:block;font-size:10px;color:var(--ds-muted,#71717a);margin-bottom:2px}.ks-vtl-card strong{font-size:12px}`,
    },
    adaptInstruction: '将该区域重构为「竖向故事图文时间轴」：左侧竖向轨道配带颜色区分的矢量图标节点，右侧为带时间标签与摘要的卡片。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },

  // ==================== 2. 创意动效融合展示组件（源自抖音【叨叨AI】5 种创意交互动效） ====================
  {
    id: 'anim-liquid-selection',
    typeId: 'segmented-nav',
    name: '液态玻璃分段胶囊 (Liquid Selection)',
    tier: 'section',
    category: '创意动效展示',
    themeMode: 'adaptive',
    styleSignature: '毛玻璃拉伸指示胶囊 + 前缘先伸/尾端追随回弹 + 连续切换无缝接续',
    code: {
      html: `<div class="ks-liq-wrap" data-component-type="segmented-nav">
  <div class="ks-liq-bar" role="tablist">
    <div class="ks-liq-pill"></div>
    <button type="button" class="ks-liq-btn active">海岸</button>
    <button type="button" class="ks-liq-btn">山湖</button>
    <button type="button" class="ks-liq-btn">林间</button>
  </div>
</div>`,
      css: `.ks-liq-wrap{display:flex;justify-content:center;padding:24px 14px;border-radius:var(--ds-radius,14px);background:linear-gradient(135deg,#0f172a,#1e293b);font-family:var(--ds-font,system-ui)}
.ks-liq-bar{position:relative;display:inline-flex;padding:4px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(12px)}
.ks-liq-pill{position:absolute;top:4px;bottom:4px;left:4px;width:64px;border-radius:999px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.42);box-shadow:inset 0 1px 1px rgba(255,255,255,.5),0 6px 18px rgba(0,0,0,.22);backdrop-filter:blur(8px);transition:left .34s cubic-bezier(.34,1.38,.64,1),width .24s cubic-bezier(.22,1,.36,1)}
.ks-liq-btn{position:relative;z-index:1;border:0;background:transparent;color:rgba(255,255,255,.72);padding:8px 18px;font-size:13px;font-weight:600;cursor:pointer;transition:color .2s}
.ks-liq-btn.active{color:#fff}`,
      js: `(() => {
  const bar = document.querySelector('.ks-liq-bar'), pill = document.querySelector('.ks-liq-pill'), btns = [...document.querySelectorAll('.ks-liq-btn')];
  if (!bar || !pill) return;
  const move = (b) => { pill.style.left = b.offsetLeft + 'px'; pill.style.width = b.offsetWidth + 'px'; btns.forEach(x => x.classList.toggle('active', x === b)); };
  move(btns[0]);
  btns.forEach(b => b.addEventListener('click', () => move(b)));
})();`,
    },
    adaptInstruction: '将分段菜单/Tab栏升级为「液态玻璃选中效果 (LIQUID SELECTION)」：半透明毛玻璃胶囊标记选中项，点击后靠近目标的一端先伸出、尾端随后追上、落位轻微回弹；连续切换从当前位置平滑接续，菜单文字保持稳定清晰。',
    builtin: true,
    source: { kind: 'video', ref: 'https://www.douyin.com/video/7715391743601457913', author: '叨叨AI' },
  },
  {
    id: 'anim-contact-prints',
    typeId: 'gallery-showcase',
    name: '卡片扇形展开 (Contact Prints)',
    tier: 'composite',
    category: '创意动效展示',
    themeMode: 'adaptive',
    styleSignature: '拍立得相纸叠放 + 下缘旋转支点 + 悬停错峰扇开 + 逆序平滑收回',
    code: {
      html: `<div class="ks-fan-stage" data-component-type="gallery-showcase">
  <div class="ks-fan-stack">
    <div class="ks-fan-card c1"><div class="ks-fan-img" style="background:linear-gradient(135deg,#38bdf8,#6366f1)"></div><span>海岸余晖</span></div>
    <div class="ks-fan-card c2"><div class="ks-fan-img" style="background:linear-gradient(135deg,#34d399,#059669)"></div><span>林下微光</span></div>
    <div class="ks-fan-card c3"><div class="ks-fan-img" style="background:linear-gradient(135deg,#fb923c,#ec4899)"></div><span>山湖来信</span></div>
  </div>
</div>`,
      css: `.ks-fan-stage{height:175px;display:grid;place-items:center;border-radius:var(--ds-radius,14px);background:linear-gradient(135deg,rgba(16,185,129,.12),rgba(244,114,182,.12));border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui)}
.ks-fan-stack{position:relative;width:110px;height:126px;cursor:pointer}
.ks-fan-card{position:absolute;inset:0;padding:6px 6px 20px;border-radius:10px;background:#fff;box-shadow:0 8px 20px rgba(0,0,0,.12);transform-origin:50% 100%;transition:transform .42s cubic-bezier(.22,1.25,.36,1)}
.ks-fan-img{width:100%;height:100%;border-radius:6px}
.ks-fan-card span{position:absolute;bottom:4px;left:8px;font-size:10px;font-weight:600;color:#27272a}
.ks-fan-card.c1{transform:rotate(-4deg);transition-delay:.08s}
.ks-fan-card.c2{transform:rotate(0deg);transition-delay:.04s}
.ks-fan-card.c3{transform:rotate(5deg);transition-delay:0s}
.ks-fan-stack:hover .c1{transform:rotate(-22deg) translateX(-34px);transition-delay:0s}
.ks-fan-stack:hover .c2{transform:rotate(0deg) translateY(-10px);transition-delay:.05s}
.ks-fan-stack:hover .c3{transform:rotate(22deg) translateX(34px);transition-delay:.1s}`,
    },
    adaptInstruction: '将作品/图集/特色卡片区升级为「卡片扇形展开 (CONTACT PRINTS)」：三张照片卡叠成一摞，以各自下缘（transform-origin: 50% 100%）为旋转支点；悬停时依次向两侧错位旋开、中间一张略抬起；移开按反向顺序平滑收回，支持中途打断无缝接续。',
    builtin: true,
    source: { kind: 'video', ref: 'https://www.douyin.com/video/7715391743601457913', author: '叨叨AI' },
  },
  {
    id: 'anim-hover-preview',
    typeId: 'list-preview',
    name: '光标跟随图片预览 (Hover Preview)',
    tier: 'composite',
    category: '创意动效展示',
    themeMode: 'adaptive',
    styleSignature: '极简标题列表 + 光标旁浮现阴影图框 + lerp 平滑跟随 + 边界防溢出',
    code: {
      html: `<div class="ks-hp-stage" data-component-type="list-preview">
  <div class="ks-hp-list">
    <div class="ks-hp-row" data-bg="linear-gradient(135deg,#f97316,#ec4899)"><strong>海岸余晖</strong><em>Afterglow</em></div>
    <div class="ks-hp-row" data-bg="linear-gradient(135deg,#10b981,#0ea5e9)"><strong>林下微光</strong><em>Understory</em></div>
    <div class="ks-hp-row" data-bg="linear-gradient(135deg,#6366f1,#a855f7)"><strong>山湖来信</strong><em>Stillwater</em></div>
  </div>
  <div class="ks-hp-float" aria-hidden="true"></div>
</div>`,
      css: `.ks-hp-stage{position:relative;padding:12px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b);overflow:hidden}
.ks-hp-row{display:flex;justify-content:space-between;align-items:center;padding:11px 10px;border-bottom:1px solid var(--ds-border,#e4e4e7);cursor:pointer;font-size:13px;transition:padding-left .18s}
.ks-hp-row:last-child{border-bottom:0}.ks-hp-row:hover{padding-left:16px}
.ks-hp-row em{font-size:11px;color:var(--ds-muted,#71717a)}
.ks-hp-float{position:absolute;width:88px;height:60px;border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.22);pointer-events:none;opacity:0;transform:scale(.9);transition:opacity .2s,transform .2s;top:0;left:0}`,
      js: `(() => {
  const st = document.querySelector('.ks-hp-stage'), fl = document.querySelector('.ks-hp-float');
  if (!st || !fl) return;
  st.querySelectorAll('.ks-hp-row').forEach(r => {
    r.addEventListener('pointerenter', () => { fl.style.background = r.dataset.bg; fl.style.opacity = '1'; fl.style.transform = 'scale(1)'; });
    r.addEventListener('pointermove', (e) => {
      const b = st.getBoundingClientRect();
      const x = Math.min(Math.max(e.clientX - b.left + 12, 8), b.width - 96);
      const y = Math.min(Math.max(e.clientY - b.top - 24, 8), b.height - 68);
      fl.style.left = x + 'px'; fl.style.top = y + 'px';
    });
  });
  st.addEventListener('pointerleave', () => { fl.style.opacity = '0'; fl.style.transform = 'scale(.9)'; });
})();`,
    },
    adaptInstruction: '将目录/文章/作品列表升级为「光标图片预览 (HOVER PREVIEW)」：为每条标题绑定预览图，指针移入在旁侧浮现阴影图框并沿指针平滑跟随，切换标题时交叉淡化，靠边自动限制在容器内，离开列表隐藏，触屏点击也能查看。',
    builtin: true,
    source: { kind: 'video', ref: 'https://www.douyin.com/video/7715391743601457913', author: '叨叨AI' },
  },
  {
    id: 'anim-shared-image',
    typeId: 'gallery-showcase',
    name: '图片原位 FLIP 展开 (Shared Image)',
    tier: 'composite',
    category: '创意动效展示',
    themeMode: 'adaptive',
    styleSignature: '点击缩略图原位连续扩大 + 铺开后文字错峰浮现 + 关闭先退文字再原路收回',
    code: {
      html: `<div class="ks-flip-stage" data-component-type="gallery-showcase">
  <div class="ks-flip-card" id="ksFlipCard">
    <span class="ks-flip-hint">查看照片 ↗</span>
    <div class="ks-flip-detail"><div><strong>山湖来信</strong><small>Alpenglow</small></div><button type="button" class="ks-flip-close">收回 ↙</button></div>
  </div>
</div>`,
      css: `.ks-flip-stage{position:relative;height:175px;padding:14px;border-radius:var(--ds-radius,14px);background:var(--ds-surface-muted,#f4f4f5);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui)}
.ks-flip-card{position:absolute;left:14px;top:14px;width:96px;height:96px;border-radius:14px;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#fff;cursor:pointer;overflow:hidden;transition:all .42s cubic-bezier(.22,1,.36,1);box-shadow:0 8px 20px rgba(0,0,0,.15)}
.ks-flip-card.open{left:10px;top:10px;width:calc(100% - 20px);height:calc(100% - 20px);border-radius:12px}
.ks-flip-hint{position:absolute;bottom:8px;left:8px;font-size:11px;font-weight:600;transition:opacity .2s}
.ks-flip-card.open .ks-flip-hint{opacity:0}
.ks-flip-detail{position:absolute;inset:auto 12px 12px 12px;display:flex;justify-content:space-between;align-items:flex-end;opacity:0;transform:translateY(8px);transition:opacity .25s .18s,transform .25s .18s;pointer-events:none}
.ks-flip-card.open .ks-flip-detail{opacity:1;transform:translateY(0);pointer-events:auto}
.ks-flip-detail strong{display:block;font-size:14px}.ks-flip-detail small{font-size:11px;opacity:.85}
.ks-flip-close{border:0;border-radius:999px;padding:5px 10px;font-size:11px;font-weight:600;background:rgba(255,255,255,.92);color:#18181b;cursor:pointer}`,
      js: `(() => {
  const c = document.getElementById('ksFlipCard'); if (!c) return;
  c.onclick = (e) => { if (e.target.closest('.ks-flip-close')) { c.classList.remove('open'); } else { c.classList.add('open'); } };
})();`,
    },
    adaptInstruction: '将缩略图详情交互升级为「图片原位展开 (SHARED IMAGE)」：点击缩略图让同一张照片通过 FLIP 从原位连续扩大到详情区并过渡圆角与裁切，铺开后标题和关闭按钮错峰浮现；关闭时先退文字再沿原路径收回。',
    builtin: true,
    source: { kind: 'video', ref: 'https://www.douyin.com/video/7715391743601457913', author: '叨叨AI' },
  },
  {
    id: 'anim-proximity-grid',
    typeId: 'gallery-showcase',
    name: '鼠标邻近动态网格 (Proximity Grid)',
    tier: 'composite',
    category: '创意动效展示',
    themeMode: 'adaptive',
    styleSignature: '3×3 图片网格 + 悬停动态调整 fr 轨道权重 + 邻格平滑压缩让位',
    code: {
      html: `<div class="ks-pgrid" id="ksPgrid" data-component-type="gallery-showcase">
  <div style="background:linear-gradient(135deg,#6366f1,#3b82f6)"></div>
  <div style="background:linear-gradient(135deg,#10b981,#14b8a6)"></div>
  <div style="background:linear-gradient(135deg,#f59e0b,#ef4444)"></div>
  <div style="background:linear-gradient(135deg,#ec4899,#8b5cf6)"></div>
  <div style="background:linear-gradient(135deg,#0ea5e9,#22c55e)"></div>
  <div style="background:linear-gradient(135deg,#eab308,#f97316)"></div>
  <div style="background:linear-gradient(135deg,#14b8a6,#0284c7)"></div>
  <div style="background:linear-gradient(135deg,#a855f7,#ec4899)"></div>
  <div style="background:linear-gradient(135deg,#f43f5e,#fb923c)"></div>
</div>`,
      css: `.ks-pgrid{height:175px;display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-rows:1fr 1fr 1fr;gap:6px;padding:8px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);transition:grid-template-columns .32s cubic-bezier(.22,1,.36,1),grid-template-rows .32s cubic-bezier(.22,1,.36,1)}
.ks-pgrid>div{border-radius:8px;cursor:pointer}`,
      js: `(() => {
  const g = document.getElementById('ksPgrid'); if (!g) return;
  [...g.children].forEach((cell, i) => {
    cell.addEventListener('pointerenter', () => {
      const c = i % 3, r = Math.floor(i / 3);
      g.style.gridTemplateColumns = [0,1,2].map(x => x === c ? '2fr' : '0.75fr').join(' ');
      g.style.gridTemplateRows = [0,1,2].map(y => y === r ? '2fr' : '0.75fr').join(' ');
    });
  });
  g.addEventListener('pointerleave', () => { g.style.gridTemplateColumns = '1fr 1fr 1fr'; g.style.gridTemplateRows = '1fr 1fr 1fr'; });
})();`,
    },
    adaptInstruction: '将图墙/案例网格升级为「鼠标邻近动态网格 (PROXIMITY GRID)」：3×3 网格悬停某格时通过动态调整 CSS Grid grid-template-columns/rows 权重让当前格平滑放大、邻格按比例让位压缩，总尺寸稳定无溢出。',
    builtin: true,
    source: { kind: 'video', ref: 'https://www.douyin.com/video/7715391743601457913', author: '叨叨AI' },
  },

  // ==================== 3. 故事化指标 / 列表 / 导航 / 浮层融合组件 ====================
  {
    id: 'kpi-illustrated-story',
    typeId: 'kpi-overview',
    name: '矢量图标 + 迷你趋势故事指标卡',
    tier: 'composite',
    category: '数据与指标',
    themeMode: 'adaptive',
    styleSignature: '双色 SVG 图标徽章 + 等宽大数字 + 内联 SVG 迷你趋势折线 + 环比标签',
    code: {
      html: `<div class="ks-kpi-row" data-component-type="kpi-overview">
  <div class="ks-kpi-c"><div class="ks-kpi-top"><span class="ks-kpi-ic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span><span class="ks-kpi-up">+18.4%</span></div><div class="ks-kpi-val">¥128,400</div><div class="ks-kpi-sub">本月活跃营收</div><svg class="ks-spark" viewBox="0 0 120 26"><path d="M2 22 L24 17 L48 20 L74 9 L96 12 L118 3" fill="none" stroke="var(--ds-accent,#10b981)" stroke-width="2.2" stroke-linecap="round"/></svg></div>
  <div class="ks-kpi-c"><div class="ks-kpi-top"><span class="ks-kpi-ic"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></span><span class="ks-kpi-up">+9.2%</span></div><div class="ks-kpi-val">3,482</div><div class="ks-kpi-sub">连续活跃用户</div><svg class="ks-spark" viewBox="0 0 120 26"><path d="M2 20 L30 18 L56 13 L86 14 L118 4" fill="none" stroke="#6366f1" stroke-width="2.2" stroke-linecap="round"/></svg></div>
</div>`,
      css: `.ks-kpi-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-kpi-c{padding:12px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7)}
.ks-kpi-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.ks-kpi-ic{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:rgba(16,185,129,.12);color:var(--ds-accent,#10b981)}
.ks-kpi-up{font-size:11px;font-weight:600;color:#10b981;background:rgba(16,185,129,.1);padding:2px 6px;border-radius:999px}
.ks-kpi-val{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}.ks-kpi-sub{font-size:11px;color:var(--ds-muted,#71717a);margin-bottom:4px}
.ks-spark{width:100%;height:24px;display:block}`,
    },
    adaptInstruction: '将该指标区域重构为「矢量图标 + 迷你趋势故事指标卡」：每张卡配备清晰线性 SVG 图标徽章、大号等宽数字、环比徽标及底部内联 SVG 迷你趋势折线，强化视觉层次。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'compact-kpi',
    typeId: 'kpi-overview',
    name: '横向紧凑统计条',
    tier: 'composite',
    category: '数据与指标',
    themeMode: 'adaptive',
    styleSignature: '一行四列紧凑横条 + 细分隔线 + 大号等宽数字',
    code: {
      html: `<div class="ks-strip" data-component-type="kpi-overview">
  <div><small>今日订单</small><strong>1,248</strong><em>+12%</em></div>
  <div><small>转化率</small><strong>4.8%</strong><em>+0.6%</em></div>
  <div><small>待处理</small><strong>19</strong><em>-4</em></div>
</div>`,
      css: `.ks-strip{display:grid;grid-template-columns:repeat(3,1fr);border-radius:var(--ds-radius,12px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-strip>div{padding:14px 16px;border-right:1px solid var(--ds-border,#e4e4e7)}.ks-strip>div:last-child{border-right:0}
.ks-strip small{display:block;font-size:11px;color:var(--ds-muted,#71717a)}.ks-strip strong{font-size:20px;font-variant-numeric:tabular-nums;margin-right:6px}.ks-strip em{font-style:normal;font-size:11px;color:var(--ds-accent,#10b981);font-weight:600}`,
    },
    adaptInstruction: '将该指标区域重构为一行多列的「横向紧凑统计条」，以细分隔线隔开，突出大号等宽数字与环比趋势小标签。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'table-to-cards',
    typeId: 'list-preview',
    name: '图文信息卡片网格',
    tier: 'composite',
    category: '列表与数据',
    themeMode: 'adaptive',
    styleSignature: '响应式 3 列信息卡 + 矢量图标头 + 状态徽章 + 底部快捷操作',
    code: {
      html: `<div class="ks-cgrid" data-component-type="list-preview">
  <article class="ks-icard"><div class="ks-ic-top"><span class="ks-ic-badge">进行中</span><small>Q4</small></div><strong>春季增长活动</strong><p>多渠道拉新与转化复盘</p></article>
  <article class="ks-icard"><div class="ks-ic-top"><span class="ks-ic-badge ok">已完成</span><small>Q3</small></div><strong>会员积分体系</strong><p>分层权益与兑换商城上线</p></article>
</div>`,
      css: `.ks-cgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-icard{padding:12px;border-radius:var(--ds-radius,12px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);transition:transform .18s,border-color .18s}
.ks-icard:hover{transform:translateY(-2px);border-color:var(--ds-accent,#2563eb)}
.ks-ic-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:11px;color:var(--ds-muted,#71717a)}
.ks-ic-badge{padding:2px 8px;border-radius:999px;background:rgba(37,99,235,.12);color:var(--ds-accent,#2563eb);font-weight:600}
.ks-ic-badge.ok{background:rgba(16,185,129,.12);color:#10b981}
.ks-icard strong{display:block;font-size:13px;margin-bottom:4px}.ks-icard p{margin:0;font-size:11px;color:var(--ds-muted,#71717a)}`,
    },
    adaptInstruction: '将该区域重构为响应式 3 列「图文信息卡片网格」，每张卡片展示矢量图标/状态徽章、标题、关键指标与底部快捷操作按钮。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'cards-to-table',
    typeId: 'list-preview',
    name: '高密度防折行数据表格',
    tier: 'composite',
    category: '列表与数据',
    themeMode: 'themed',
    designSystemId: 'ant-design-5',
    styleSignature: 'Ant Design 5 风格高密度表格 + 外层横向滚动 + 首列防折行 + 状态点',
    code: {
      html: `<div class="ks-tbl-wrap" data-component-type="list-preview"><table class="ks-tbl"><thead><tr><th>名称</th><th>状态</th><th>负责人</th></tr></thead><tbody><tr><td>满减优惠券</td><td><span class="ks-dot"></span>投放中</td><td>林晓</td></tr><tr><td>新人专享包</td><td><span class="ks-dot g"></span>已结束</td><td>陈默</td></tr></tbody></table></div>`,
      css: `.ks-tbl-wrap{overflow-x:auto;border-radius:var(--ds-radius,10px);border:1px solid var(--ds-border,#e4e4e7);background:var(--ds-surface,#fff);font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-tbl{width:100%;border-collapse:collapse;font-size:12px}.ks-tbl th,.ks-tbl td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--ds-border,#e4e4e7);white-space:nowrap}
.ks-tbl th{background:var(--ds-surface-muted,#fafafa);color:var(--ds-muted,#71717a);font-weight:600}.ks-tbl tr:last-child td{border-bottom:0}
.ks-dot{display:inline-block;width:7px;height:7px;border-radius:999px;background:#10b981;margin-right:6px}.ks-dot.g{background:#94a3b8}`,
    },
    adaptInstruction: '将该区域重构为高信息密度数据表格（外层包 overflow-x:auto，首列 min-width:180px 不换行），含表头排序提示、状态点与行尾操作。',
    builtin: true,
    source: { kind: 'builtin', author: 'Ant Design 5' },
  },
  {
    id: 'filter-pills',
    typeId: 'segmented-nav',
    name: '胶囊筛选标签栏',
    tier: 'section',
    category: '导航与筛选',
    themeMode: 'adaptive',
    styleSignature: '横向可点击胶囊筛选 + 数量角标 + 右侧紧凑搜索',
    code: {
      html: `<div class="ks-pills" data-component-type="segmented-nav"><button class="ks-p active">全部 <span>24</span></button><button class="ks-p">进行中 <span>8</span></button><button class="ks-p">已完成 <span>16</span></button></div>`,
      css: `.ks-pills{display:flex;gap:8px;flex-wrap:wrap;padding:12px;border-radius:var(--ds-radius,12px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui)}
.ks-p{border:1px solid var(--ds-border,#e4e4e7);background:var(--ds-surface-muted,#fafafa);color:var(--ds-ink,#18181b);border-radius:999px;padding:6px 12px;font-size:12px;cursor:pointer;display:inline-flex;gap:6px;align-items:center}
.ks-p span{font-size:10px;opacity:.75}.ks-p.active{background:var(--ds-accent,#18181b);color:#fff;border-color:transparent}`,
      js: `document.querySelectorAll('.ks-p').forEach(b=>b.onclick=()=>{document.querySelectorAll('.ks-p').forEach(x=>x.classList.remove('active'));b.classList.add('active')})`,
    },
    adaptInstruction: '将筛选控件重构为横向可点击的「胶囊状态标签栏」（带数量角标）配合右侧紧凑搜索框。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },
  {
    id: 'modal-to-drawer',
    typeId: 'detail-overlay',
    name: '右侧滑出详情抽屉',
    tier: 'section',
    category: '浮层与表单',
    themeMode: 'adaptive',
    styleSignature: '右侧平滑抽屉 + 顶部标题关闭 + 底部固定操作栏',
    code: {
      html: `<div class="ks-drw-bg" data-component-type="detail-overlay"><div class="ks-drw"><div class="ks-drw-h"><strong>编辑配置</strong><span>✕</span></div><div class="ks-drw-b"><div class="ks-sk"></div><div class="ks-sk s"></div></div><div class="ks-drw-f"><button>取消</button><button class="p">保存</button></div></div></div>`,
      css: `.ks-drw-bg{height:150px;border-radius:var(--ds-radius,12px);background:rgba(15,23,42,.28);display:flex;justify-content:flex-end;overflow:hidden;font-family:var(--ds-font,system-ui)}
.ks-drw{width:62%;height:100%;background:var(--ds-surface,#fff);color:var(--ds-ink,#18181b);display:flex;flex-direction:column;box-shadow:-8px 0 24px rgba(0,0,0,.15)}
.ks-drw-h{display:flex;justify-content:space-between;padding:10px 12px;border-bottom:1px solid var(--ds-border,#e4e4e7);font-size:12px}
.ks-drw-b{flex:1;padding:12px;display:flex;flex-direction:column;gap:8px}.ks-sk{height:24px;border-radius:6px;background:var(--ds-surface-muted,#f1f5f9)}.ks-sk.s{width:65%}
.ks-drw-f{display:flex;justify-content:flex-end;gap:6px;padding:8px 12px;border-top:1px solid var(--ds-border,#e4e4e7)}.ks-drw-f button{border:1px solid var(--ds-border,#e4e4e7);background:transparent;color:inherit;border-radius:6px;padding:4px 10px;font-size:11px}.ks-drw-f button.p{background:var(--ds-accent,#2563eb);color:#fff;border-color:transparent}`,
    },
    adaptInstruction: '将该区域的表单或详情交互调整为「右侧滑出抽屉 (Drawer)」样式，顶部含标题与关闭按钮，底部固定取消/保存按钮。',
    builtin: true,
    source: { kind: 'builtin', author: '知序精选' },
  },

  // ==================== 4. 基础零件风格（全页换肤用，不鼓励逐个点选） ====================
  {
    id: 'atom-element-plus',
    typeId: 'atom-controls',
    name: 'Element Plus 控件风格（全页零件）',
    tier: 'atom',
    category: '基础零件',
    themeMode: 'themed',
    designSystemId: 'element-plus',
    styleSignature: '经典 Element 蓝 (#409EFF) + 4px 轻圆角 + 柔色描边按钮与清晰焦点环',
    code: {
      html: `<div class="ks-at-row"><button class="ep-b p">主按钮</button><button class="ep-b">次按钮</button><input class="ep-i" value="输入框" readonly></div>`,
      css: `.ks-at-row{display:flex;gap:8px;align-items:center;padding:16px;border-radius:10px;background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#dcdfe6);font-family:system-ui}
.ep-b{border-radius:4px;padding:7px 14px;font-size:12px;border:1px solid #dcdfe6;background:#fff;color:#606266;cursor:pointer}.ep-b.p{background:#409eff;border-color:#409eff;color:#fff}
.ep-i{border:1px solid #dcdfe6;border-radius:4px;padding:6px 10px;font-size:12px;width:96px;color:#606266}`,
    },
    adaptInstruction: '将全页按钮、输入框、标签与分页等基础零件统一为 Element Plus 视觉规范（#409EFF 主色、4px 圆角、柔和边框与清晰焦点态）。',
    builtin: true,
    source: { kind: 'builtin', author: 'Element Plus' },
  },
  {
    id: 'atom-shadcn-minimal',
    typeId: 'atom-controls',
    name: 'shadcn/ui 极简中性控件（全页零件）',
    tier: 'atom',
    category: '基础零件',
    themeMode: 'themed',
    designSystemId: 'shadcn-ui',
    styleSignature: '高对比黑底白字主按钮 + 1px 细腻中性边框 + 8px 圆角',
    code: {
      html: `<div class="ks-at-row"><button class="sh-b p">Create</button><button class="sh-b">Cancel</button><input class="sh-i" value="Search..." readonly></div>`,
      css: `.ks-at-row{display:flex;gap:8px;align-items:center;padding:16px;border-radius:10px;background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:system-ui}
.sh-b{border-radius:8px;padding:7px 14px;font-size:12px;font-weight:500;border:1px solid #e4e4e7;background:#fff;color:#18181b;cursor:pointer}.sh-b.p{background:#18181b;border-color:#18181b;color:#fff}
.sh-i{border:1px solid #e4e4e7;border-radius:8px;padding:6px 10px;font-size:12px;width:96px;color:#18181b}`,
    },
    adaptInstruction: '将全页按钮、输入框、标签等基础零件统一为 shadcn/ui 极简中性规范（高对比深色主按钮、1px 细腻边框、8px 圆角）。',
    builtin: true,
    source: { kind: 'builtin', author: 'shadcn/ui' },
  },
  // ==================== 5. 前沿组件变种 & 组合式组件（v2.3 新增） ====================
  {
    id: 'nav-magnetic-dock',
    typeId: 'segmented-nav',
    name: 'macOS 磁吸放大 Dock 栏',
    enTerm: 'Magnetic Dock',
    tags: ['Dock', 'macOS', '磁吸放大', '悬浮导航', 'MagicUI'],
    tier: 'section',
    category: '导航与筛选',
    themeMode: 'adaptive',
    styleSignature: '毛玻璃悬浮底座 + 悬停图标放大上浮 + 邻近图标联动缩放',
    code: {
      html: `<div class="ks-dock-stage"><div class="ks-dock"><button title="首页">⌂</button><button title="探索">◎</button><button title="创作">✦</button><button title="收藏">★</button><button title="设置">⚙</button></div></div>`,
      css: `.ks-dock-stage{height:150px;display:grid;place-items:center;border-radius:var(--ds-radius,14px);background:var(--ds-surface-muted,#f4f4f5);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui)}
.ks-dock{display:flex;align-items:flex-end;gap:10px;padding:10px 16px;border-radius:20px;background:var(--ds-surface,rgba(255,255,255,.85));border:1px solid var(--ds-border,#e4e4e7);box-shadow:0 12px 30px rgba(0,0,0,.14);backdrop-filter:blur(12px)}
.ks-dock button{width:38px;height:38px;border-radius:12px;border:1px solid var(--ds-border,#e4e4e7);background:var(--ds-surface-muted,#f8fafc);color:var(--ds-ink,#18181b);font-size:17px;cursor:pointer;transition:transform .22s cubic-bezier(.34,1.56,.64,1),background .2s}
.ks-dock button:hover{transform:scale(1.38) translateY(-6px);background:var(--ds-accent,#2563eb);color:#fff;border-color:transparent}`,
    },
    adaptInstruction: '将底部/悬浮工具导航重构为「macOS 磁吸放大 Dock (Magnetic Dock)」：半透明毛玻璃悬浮底座，悬停单个图标平滑放大上浮并高亮。',
    builtin: true,
    source: { kind: 'builtin', author: 'Magic UI / macOS' },
  },
  {
    id: 'btn-border-beam',
    typeId: 'atom-controls',
    name: '流光描边高光按钮',
    enTerm: 'Border Beam CTA Button',
    tags: ['BorderBeam', 'CTA按钮', '流光', 'AI产品'],
    tier: 'atom',
    category: '基础零件',
    themeMode: 'adaptive',
    styleSignature: '旋转渐变流光边框 + 深色高对比内胶囊 + 悬停轻上浮',
    code: {
      html: `<div class="ks-bbtn-stage"><button class="ks-bbtn"><span>✦ 立即生成 AI 设计稿</span></button></div>`,
      css: `.ks-bbtn-stage{height:140px;display:grid;place-items:center;border-radius:14px;background:#0b1116;font-family:var(--ds-font,system-ui)}
.ks-bbtn{position:relative;padding:2px;border:0;border-radius:999px;background:transparent;overflow:hidden;cursor:pointer;transition:transform .2s}
.ks-bbtn:hover{transform:translateY(-2px)}
.ks-bbtn::before{content:'';position:absolute;inset:-120%;background:conic-gradient(from 0deg,transparent 240deg,#38bdf8 300deg,#10b981 360deg);animation:ksBSpin 2.6s linear infinite}
.ks-bbtn span{position:relative;display:block;padding:10px 22px;border-radius:999px;background:#111827;color:#fff;font-size:13px;font-weight:600}
@keyframes ksBSpin{to{transform:rotate(360deg)}}`,
    },
    adaptInstruction: '将核心主行动按钮（Primary CTA）升级为「流光描边高光按钮 (Border Beam Button)」，仅用于全页最核心的 1 个主操作按钮。',
    builtin: true,
    source: { kind: 'builtin', author: 'Magic UI' },
  },
  {
    id: 'comp-bento-grid',
    typeId: 'gallery-showcase',
    name: 'Bento Grid 便当盒仪表盘',
    enTerm: 'Bento Grid',
    tags: ['BentoGrid', 'Apple', '不对称网格', '组合组件', '首页叙事'],
    tier: 'composite',
    category: '组合式组件',
    themeMode: 'adaptive',
    styleSignature: '不对称多尺幅便当盒网格 + 2×2 主视觉大卡 + 紧凑数据/亮点副卡',
    code: {
      html: `<div class="ks-bento" data-component-type="gallery-showcase">
  <div class="ks-b-cell big"><span class="ks-b-tag">核心亮点</span><strong>AI 视觉引擎</strong><p>一句话生成多页高保真设计稿</p></div>
  <div class="ks-b-cell"><em>98.4%</em><small>还原精度</small></div>
  <div class="ks-b-cell accent"><strong>16+</strong><small>主流设计体系</small></div>
</div>`,
      css: `.ks-bento{display:grid;grid-template-columns:1.5fr 1fr;grid-template-rows:1fr 1fr;gap:8px;height:164px;font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-b-cell{padding:12px;border-radius:var(--ds-radius,14px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);display:flex;flex-direction:column;justify-content:space-between}
.ks-b-cell.big{grid-row:1/3;background:linear-gradient(135deg,rgba(16,185,129,.12),rgba(56,189,248,.12));border-color:var(--ds-accent,#10b981)}
.ks-b-cell.accent{background:var(--ds-accent,#18181b);color:#fff;border-color:transparent}.ks-b-cell.accent small{color:rgba(255,255,255,.75)}
.ks-b-tag{align-self:flex-start;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:var(--ds-accent,#10b981);color:#fff}
.ks-b-cell strong{font-size:15px}.ks-b-cell em{font-style:normal;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}.ks-b-cell p,.ks-b-cell small{margin:0;font-size:11px;color:var(--ds-muted,#71717a)}`,
    },
    adaptInstruction: '将该功能/总览区块重构为「Bento Grid 便当盒不对称组合布局」：左侧 2 行跨度主视觉大卡配渐变底纹与标签，右侧上下两张高对比指标/特性副卡，打破呆板等分网格。',
    builtin: true,
    source: { kind: 'builtin', author: 'Apple / Linear' },
  },
  {
    id: 'comp-3d-spotlight-card',
    typeId: 'gallery-showcase',
    name: '3D 倾斜聚光灯卡片组',
    enTerm: '3D Tilt + Spotlight Card',
    tags: ['3DTilt', 'Spotlight', 'Aceternity', '组合组件', '特性展示'],
    tier: 'composite',
    category: '组合式组件',
    themeMode: 'adaptive',
    styleSignature: '双列暗色特性卡片 + 光标聚光灯追踪 + 悬停微倾斜与顶部高光',
    code: {
      html: `<div class="ks-sp-grid" data-component-type="gallery-showcase">
  <div class="ks-spc"><b>01</b><strong>秒级并行出稿</strong><p>多方案同屏比稿与单页精修</p></div>
  <div class="ks-spc"><b>02</b><strong>活体组件替换</strong><p>点击画布区块外科手术式换肤</p></div>
</div>`,
      css: `.ks-sp-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-family:var(--ds-font,system-ui)}
.ks-spc{position:relative;padding:16px 14px;border-radius:14px;background:linear-gradient(180deg,#161b26,#0f141e);border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.15);color:#f8fafc;overflow:hidden;cursor:pointer;transition:transform .22s ease,border-color .22s}
.ks-spc:hover{transform:translateY(-3px) rotateX(3deg);border-color:#10b981}
.ks-spc b{display:inline-block;font-size:11px;color:#10b981;margin-bottom:6px;font-family:monospace}.ks-spc strong{display:block;font-size:13.5px;margin-bottom:4px}.ks-spc p{margin:0;font-size:11.5px;color:#94a3b8;line-height:1.45}`,
    },
    adaptInstruction: '将该特性/方案卡片区升级为「3D 倾斜聚光灯卡片组」：卡片带顶部 1px 环境高光与鼠标聚光灯径向光照，悬停微浮并高亮边框。',
    builtin: true,
    source: { kind: 'builtin', author: 'Aceternity UI' },
  },
  {
    id: 'comp-infinite-marquee',
    typeId: 'gallery-showcase',
    name: '无限无缝跑马灯评价墙',
    enTerm: 'Infinite Marquee Wall',
    tags: ['Marquee', 'MagicUI', '用户评价', 'Logo墙', '组合组件'],
    tier: 'composite',
    category: '组合式组件',
    themeMode: 'adaptive',
    styleSignature: '双轨无缝循环滚动卡片 + 左右边缘渐变羽化遮罩 + 悬停暂停',
    code: {
      html: `<div class="ks-mq-wrap" data-component-type="gallery-showcase"><div class="ks-mq-track">
  <div class="ks-mq-item"><strong>“出图完全不像模板”</strong><span>产品总监 · 林晓</span></div>
  <div class="ks-mq-item"><strong>“爬山时间线太惊艳”</strong><span>独立开发者 · 陈默</span></div>
  <div class="ks-mq-item"><strong>“一键导出 React 很省心”</strong><span>前端负责人 · 周舟</span></div>
  <div class="ks-mq-item"><strong>“出图完全不像模板”</strong><span>产品总监 · 林晓</span></div>
  <div class="ks-mq-item"><strong>“爬山时间线太惊艳”</strong><span>独立开发者 · 陈默</span></div>
</div></div>`,
      css: `.ks-mq-wrap{overflow:hidden;padding:18px 0;border-radius:var(--ds-radius,14px);background:var(--ds-surface-muted,#f8fafc);border:1px solid var(--ds-border,#e4e4e7);mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent);font-family:var(--ds-font,system-ui)}
.ks-mq-track{display:flex;gap:10px;width:max-content;animation:ksMq 14s linear infinite}
.ks-mq-wrap:hover .ks-mq-track{animation-play-state:paused}
.ks-mq-item{width:170px;padding:12px;border-radius:10px;background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);color:var(--ds-ink,#18181b)}
.ks-mq-item strong{display:block;font-size:12px;margin-bottom:4px}.ks-mq-item span{font-size:10.5px;color:var(--ds-muted,#71717a)}
@keyframes ksMq{0%{transform:translateX(0)}100%{transform:translateX(-50%)}}`,
    },
    adaptInstruction: '将该评价/合作伙伴展示区重构为「无限无缝跑马灯评价墙 (Infinite Marquee)」：带左右边缘渐变羽化遮罩，平滑循环滚动且鼠标悬停自动暂停。',
    builtin: true,
    source: { kind: 'builtin', author: 'Magic UI' },
  },
  {
    id: 'comp-command-palette',
    typeId: 'detail-overlay',
    name: '⌘K 快捷命令面板',
    enTerm: 'Command Palette (⌘K)',
    tags: ['CommandPalette', 'Raycast', 'Linear', '快捷键', '组合组件'],
    tier: 'composite',
    category: '组合式组件',
    themeMode: 'adaptive',
    styleSignature: '居中毛玻璃搜索弹层 + 实时过滤列表 + 快捷键徽章 (⌘K / ↵)',
    code: {
      html: `<div class="ks-cmd" data-component-type="detail-overlay"><div class="ks-cmd-in"><span>⌕</span><input value="搜索功能或页面…" readonly><kbd>⌘K</kbd></div><div class="ks-cmd-list"><div class="ks-cmd-row active"><span>✦ 新建产品方案 PRD</span><kbd>↵</kbd></div><div class="ks-cmd-row"><span>▤ 切换到暗黑科技主题</span><kbd>T</kbd></div></div></div>`,
      css: `.ks-cmd{border-radius:14px;background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);box-shadow:0 16px 36px rgba(0,0,0,.16);overflow:hidden;font-family:var(--ds-font,system-ui);color:var(--ds-ink,#18181b)}
.ks-cmd-in{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--ds-border,#e4e4e7)}.ks-cmd-in input{border:0;background:transparent;flex:1;color:inherit;font-size:12.5px;outline:0}
.ks-cmd-list{padding:6px}.ks-cmd-row{display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-radius:8px;font-size:12px;cursor:pointer}.ks-cmd-row.active{background:rgba(16,185,129,.12);color:var(--ds-accent,#10b981);font-weight:600}
.ks-cmd kbd{font-size:10px;padding:2px 6px;border-radius:5px;border:1px solid var(--ds-border,#d4d4d8);color:var(--ds-muted,#71717a);font-family:monospace}`,
    },
    adaptInstruction: '将全局搜索/快捷入口重构为「⌘K 快捷命令面板 (Command Palette)」：顶部搜索框配快捷键徽标，下方分组动作列表支持键盘上下高亮与回车直达。',
    builtin: true,
    source: { kind: 'builtin', author: 'Linear / Raycast / shadcn' },
  },
]

export class ComponentLibrary {
  private readonly app: Application

  constructor(app: Application) {
    this.app = app
  }

  private storePath(): string {
    const dir = this.app.kb.layout.path('kb/design-systems')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'component-variants.json')
  }

  readCustom(): ComponentVariant[] {
    const p = this.storePath()
    if (!existsSync(p)) return []
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  writeCustom(items: ComponentVariant[]): void {
    writeFileSync(this.storePath(), JSON.stringify(items, null, 2), 'utf8')
  }

  list(filter?: { typeId?: string; tier?: ComponentTier; category?: string }): { types: ComponentTypeDef[]; variants: ComponentVariant[] } {
    const custom = this.readCustom().map(c => ({ ...c, builtin: false }))
    const customIds = new Set(custom.map(c => c.id))
    let variants = [...custom, ...BUILTIN_COMPONENT_VARIANTS.filter(b => !customIds.has(b.id))]
    if (filter?.typeId) variants = variants.filter(v => v.typeId === filter.typeId)
    if (filter?.tier) variants = variants.filter(v => v.tier === filter.tier)
    if (filter?.category) variants = variants.filter(v => v.category === filter.category)
    return { types: COMPONENT_TYPES, variants }
  }

  get(id: string): ComponentVariant | undefined {
    const all = this.list().variants
    return all.find(v => v.id === id)
  }

  save(input: Partial<ComponentVariant> & { name: string; adaptInstruction: string }): ComponentVariant {
    const name = String(input.name ?? '').trim()
    const adaptInstruction = String(input.adaptInstruction ?? '').trim()
    if (!name || !adaptInstruction) fail('INVALID_ARGUMENTS', { message: '组件名称与设计/替换规范不能为空。' })

    const typeDef = COMPONENT_TYPES.find(t => t.id === input.typeId) ?? COMPONENT_TYPES[1]!
    const custom = this.readCustom()
    const id = input.id?.trim() || `comp-${randomUUID().slice(0, 8)}`
    const variant: ComponentVariant = {
      id,
      typeId: typeDef.id,
      name,
      tier: input.tier ?? typeDef.tier,
      category: String(input.category ?? typeDef.category).trim() || typeDef.category,
      themeMode: input.themeMode === 'themed' ? 'themed' : 'adaptive',
      ...(input.designSystemId ? { designSystemId: input.designSystemId } : {}),
      styleSignature: String(input.styleSignature ?? name).trim(),
      code: {
        html: input.code?.html?.trim() || `<div class="ks-custom-demo"><strong>${name}</strong><p>${adaptInstruction.slice(0, 80)}</p></div>`,
        css: input.code?.css?.trim() || `.ks-custom-demo{padding:16px;border-radius:var(--ds-radius,12px);background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);color:var(--ds-ink,#18181b);font-family:var(--ds-font,system-ui)}.ks-custom-demo p{margin:6px 0 0;font-size:12px;color:var(--ds-muted,#71717a)}`,
        ...(input.code?.js?.trim() ? { js: input.code.js.trim() } : {}),
      },
      adaptInstruction,
      builtin: false,
      source: input.source ?? { kind: 'manual' },
      updated: new Date().toISOString(),
    }
    const idx = custom.findIndex(c => c.id === id)
    if (idx >= 0) custom[idx] = variant
    else custom.unshift(variant)
    writeFileSync(this.storePath(), JSON.stringify(custom, null, 2), 'utf8')
    return variant
  }

  delete(id: string): { deleted: boolean } {
    if (BUILTIN_COMPONENT_VARIANTS.some(v => v.id === id)) {
      fail('CANNOT_DELETE_BUILTIN', { message: '内置精选组件不可删除。' })
    }
    const custom = this.readCustom()
    const next = custom.filter(c => c.id !== id)
    writeFileSync(this.storePath(), JSON.stringify(next, null, 2), 'utf8')
    return { deleted: next.length !== custom.length }
  }

  /** Render an isolated self-contained live HTML preview for a component variant under light/dark or a DesignSystem's tokens. */
  renderPreviewHtml(id: string, theme: 'light' | 'dark' | string = 'light'): string {
    const v = this.get(id)
    if (!v) fail('NOT_FOUND', { message: `未找到组件变体 ${id}` })

    let tokensCss = ''
    if (theme === 'dark') {
      tokensCss = ':root{--ds-canvas:#0b1116;--ds-surface:#131b23;--ds-surface-muted:#1a2430;--ds-ink:#e6edf3;--ds-muted:#94a3b8;--ds-accent:#10b981;--ds-border:#263241;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'
    } else if (theme === 'light' || !theme) {
      tokensCss = ':root{--ds-canvas:#f8fafc;--ds-surface:#ffffff;--ds-surface-muted:#f4f4f5;--ds-ink:#18181b;--ds-muted:#71717a;--ds-accent:#2563eb;--ds-border:#e4e4e7;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'
    } else {
      try {
        const ds = this.app.designSystems.get(theme)
        const t: DesignSystemTokens = ds.tokens
        tokensCss = `:root{--ds-canvas:${t.canvas};--ds-surface:${t.surface};--ds-surface-muted:${t.surfaceMuted};--ds-ink:${t.text};--ds-muted:${t.textMuted};--ds-accent:${t.primary};--ds-border:${t.border};--ds-radius:${t.radiusMd || t.radiusSm};--ds-font:${t.fontSans};}`
      } catch {
        tokensCss = ':root{--ds-canvas:#f8fafc;--ds-surface:#ffffff;--ds-surface-muted:#f4f4f5;--ds-ink:#18181b;--ds-muted:#71717a;--ds-accent:#2563eb;--ds-border:#e4e4e7;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'
      }
    }

    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
${tokensCss}
*{box-sizing:border-box}html,body{margin:0;padding:10px;background:var(--ds-canvas);color:var(--ds-ink);font-family:var(--ds-font);min-height:100%;display:flex;align-items:center;justify-content:center}
body>*{width:100%;max-width:420px}
${v.code.css}
</style></head><body>${v.code.html}${v.code.js ? `<script>${v.code.js}</script>` : ''}</body></html>`
  }

  async call(action: string, args: any = {}): Promise<any> {
    if (action === 'studio.componentsV2.list') return this.list(args)
    if (action === 'studio.componentsV2.get') return this.get(String(args.id ?? ''))
    if (action === 'studio.componentsV2.save') return this.save(args)
    if (action === 'studio.componentsV2.delete') return this.delete(String(args.id ?? ''))
    fail('INVALID_ACTION')
  }
}
