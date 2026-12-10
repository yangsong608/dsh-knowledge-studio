import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../shared/errors.ts'
import type { Application } from './application.ts'
import type { DesignSystemTokens } from './design-systems.ts'

export interface VisualEffectAsset {
  id: string
  name: string
  enTerm: string
  category: string
  tags: string[]
  summary: string
  useWhen: string
  principles: string[]
  code: {
    html: string
    css: string
    js?: string
  }
  promptSpec: string
  builtin?: boolean
  source: { kind: 'builtin' | 'video' | 'image' | 'url' | 'manual'; author?: string; url?: string; ref?: string }
  updated?: string
}

export const BUILTIN_VISUAL_EFFECTS: VisualEffectAsset[] = [
  {
    id: 'fx-liquid-glass',
    name: '液态玻璃折射',
    enTerm: 'Liquid Glass / Neo-Glassmorphism',
    category: '材质与景深',
    tags: ['LiquidGlass', 'Glassmorphism', 'iOS26', 'visionOS', '毛玻璃', '浮层'],
    summary: '超越传统毛玻璃的高级半透明材质：结合 backdrop-filter 模糊、顶缘锐利高光描边（Rim Highlight）与柔和内折射阴影，呈现果冻般通透悬浮感。',
    useWhen: '悬浮导航栏、分段切换胶囊、音乐/媒体播放浮层、沉浸式卡片叠加层',
    principles: [
      '使用 backdrop-filter: blur(18px) saturate(180%) 增强背后色彩通透度',
      '通过 inset 0 1px 1px rgba(255,255,255,0.55) 模拟玻璃顶缘折射高光',
      '半透明底色保持在 rgba(255,255,255,0.14~0.24)，确保前景文字 WCAG 对比度清晰',
    ],
    code: {
      html: `<div class="fx-lg-bg"><div class="fx-lg-orb a"></div><div class="fx-lg-orb b"></div><div class="fx-lg-card"><strong>Liquid Glass</strong><p>折射高光 · 空间悬浮层级</p></div></div>`,
      css: `.fx-lg-bg{position:relative;height:168px;border-radius:14px;background:#0b1120;overflow:hidden;display:grid;place-items:center;font-family:var(--ds-font,system-ui)}
.fx-lg-orb{position:absolute;border-radius:999px;filter:blur(26px);opacity:.85}
.fx-lg-orb.a{width:110px;height:110px;background:#10b981;top:-15px;left:18%}
.fx-lg-orb.b{width:120px;height:120px;background:#6366f1;bottom:-25px;right:15%}
.fx-lg-card{position:relative;z-index:1;padding:18px 26px;border-radius:18px;background:linear-gradient(135deg,rgba(255,255,255,.22),rgba(255,255,255,.07));border:1px solid rgba(255,255,255,.32);backdrop-filter:blur(16px) saturate(180%);box-shadow:inset 0 1px 1px rgba(255,255,255,.6),0 16px 36px rgba(0,0,0,.35);color:#fff;text-align:center}
.fx-lg-card strong{display:block;font-size:15px;letter-spacing:.3px}.fx-lg-card p{margin:4px 0 0;font-size:11.5px;opacity:.85}`,
    },
    promptSpec: '应用「Liquid Glass（液态玻璃）」材质效果：使用 backdrop-filter: blur(18px) saturate(180%)、1px 半透明白边、inset 顶缘高光与柔和外投影，使悬浮导航或核心卡片在渐变/图片背景上呈现通透空间层次。',
    source: { kind: 'builtin', author: 'Apple HIG / visionOS' },
  },
  {
    id: 'fx-border-beam',
    name: '流光旋转描边',
    enTerm: 'Border Beam / Conic Shimmer',
    category: '光效与描边',
    tags: ['BorderBeam', 'MagicUI', 'Aceternity', 'SaaS', '定价卡', 'AI焦点'],
    summary: '一道渐变光束沿卡片或按钮外边缘持续平滑环绕游走，极具未来感与高级焦点牵引力。',
    useWhen: '主推定价方案卡、AI 输入框高亮、核心功能展示卡片、高转化 CTA 按钮',
    principles: [
      '底层用旋转的 conic-gradient 生成光束，上层用 1.5px 内缩遮罩露出精准描边',
      '光束周期控制在 3~5 秒 linear 匀速旋转，避免过快造成视觉疲劳',
      '单屏仅对 1~2 个核心焦点元素启用，遵循 Von Restorff 隔离效应',
    ],
    code: {
      html: `<div class="fx-bb-stage"><div class="fx-bb-box"><div class="fx-bb-inner"><span>✦ PRO FEATURE</span><strong>Border Beam 流光描边</strong></div></div></div>`,
      css: `.fx-bb-stage{height:168px;display:grid;place-items:center;border-radius:14px;background:#090d16;font-family:var(--ds-font,system-ui)}
.fx-bb-box{position:relative;padding:2px;border-radius:16px;overflow:hidden;width:240px}
.fx-bb-box::before{content:'';position:absolute;inset:-80%;background:conic-gradient(from 0deg,transparent 0deg,transparent 270deg,#38bdf8 310deg,#a855f7 340deg,#10b981 360deg);animation:fxSpin 3.4s linear infinite}
.fx-bb-inner{position:relative;background:#0f172a;border-radius:14px;padding:22px 18px;text-align:center;color:#f8fafc}
.fx-bb-inner span{display:inline-block;font-size:10px;letter-spacing:1.2px;color:#38bdf8;margin-bottom:6px;font-weight:700}
.fx-bb-inner strong{display:block;font-size:14px}
@keyframes fxSpin{to{transform:rotate(360deg)}}`,
    },
    promptSpec: '应用「Border Beam（流光旋转描边）」效果：在核心卡片/按钮外层使用旋转 conic-gradient 伪元素配合 1.5px 内缩实色内层，形成持续流畅游走的渐变光束边框。',
    source: { kind: 'builtin', author: 'Magic UI / Aceternity UI' },
  },
  {
    id: 'fx-spotlight',
    name: '鼠标聚光灯追踪',
    enTerm: 'Spotlight / Radial Glow Tracking',
    category: '光效与描边',
    tags: ['Spotlight', 'Linear', 'Vercel', '交互光晕', '暗黑科技'],
    summary: '鼠标在卡片或网格上移动时，一束柔和的径向聚光灯实时跟随光标照亮卡片表面与细边框，带来细腻的实体触感。',
    useWhen: 'Bento Grid 特性卡片、暗黑模式 SaaS 功能矩阵、开发者工具工作台',
    principles: [
      '监听 pointermove 写入 CSS 变量 --mx / --my，用 radial-gradient(220px circle at var(--mx) var(--my), ...) 零重排渲染',
      '聚光灯透明度克制在 0.14~0.22，避免遮挡文字对比度',
      '离开容器时平滑淡出 opacity 至 0',
    ],
    code: {
      html: `<div class="fx-sp-card" id="fxSp"><strong>Spotlight 聚光灯</strong><p>移动鼠标照亮表面与边框</p></div>`,
      css: `.fx-sp-card{position:relative;height:168px;border-radius:14px;background:#0f172a;border:1px solid rgba(255,255,255,.1);display:flex;flex-direction:column;justify-content:center;align-items:center;color:#f8fafc;overflow:hidden;cursor:pointer;font-family:var(--ds-font,system-ui)}
.fx-sp-card::before{content:'';position:absolute;inset:0;background:radial-gradient(200px circle at var(--mx,50%) var(--my,50%),rgba(16,185,129,.28),transparent 70%);opacity:var(--op,1);transition:opacity .25s;pointer-events:none}
.fx-sp-card strong{position:relative;font-size:15px}.fx-sp-card p{position:relative;margin:6px 0 0;font-size:12px;color:#94a3b8}`,
      js: `(() => { const c = document.getElementById('fxSp'); if (!c) return; c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); c.style.setProperty('--op', '1'); }); c.addEventListener('pointerleave', () => c.style.setProperty('--op', '0.4')); })();`,
    },
    promptSpec: '应用「Spotlight（鼠标聚光灯追踪）」效果：通过 pointermove 动态更新 --mx/--my 变量，在卡片表面叠加 radial-gradient 聚光灯层，实现随光标移动的实时柔和光照反馈。',
    source: { kind: 'builtin', author: 'Linear / Aceternity UI' },
  },
  {
    id: 'fx-aurora-mesh',
    name: '极光流体网格渐变',
    enTerm: 'Aurora Mesh Gradient',
    category: '氛围背景',
    tags: ['Aurora', 'MeshGradient', '极光背景', '首屏Hero', 'AI产品'],
    summary: '多组低饱和高融合度光斑缓慢呼吸漂移，营造如北极光般有生命力的有机背景氛围，彻底告别死板纯色底。',
    useWhen: '产品首屏 Hero、AI 对话欢迎页、登录/引导页背景、品牌视觉封面',
    principles: [
      '使用 2~3 个大尺寸径向光斑 + 高斯模糊（blur 40px+），通过 8~14s 缓慢 translate/scale 动画循环',
      '动画仅操作 transform/opacity 保证 GPU 合成 60fps 零卡顿',
      '与前端文字区保持足够明度差，可叠加 4% 噪点防色带断层',
    ],
    code: {
      html: `<div class="fx-au-wrap"><div class="fx-au-blob b1"></div><div class="fx-au-blob b2"></div><div class="fx-au-blob b3"></div><div class="fx-au-txt"><strong>Aurora Mesh</strong><span>有机呼吸极光背景</span></div></div>`,
      css: `.fx-au-wrap{position:relative;height:168px;border-radius:14px;background:#070b14;overflow:hidden;display:grid;place-items:center;font-family:var(--ds-font,system-ui)}
.fx-au-blob{position:absolute;border-radius:999px;filter:blur(34px);opacity:.72;animation:fxFloat 7s ease-in-out infinite alternate}
.fx-au-blob.b1{width:170px;height:120px;background:#0ea5e9;top:-20px;left:-10%}
.fx-au-blob.b2{width:160px;height:130px;background:#8b5cf6;bottom:-30px;right:-5%;animation-delay:-2.5s}
.fx-au-blob.b3{width:130px;height:110px;background:#10b981;top:30%;left:42%;animation-delay:-4s}
.fx-au-txt{position:relative;z-index:1;text-align:center;color:#fff}.fx-au-txt strong{display:block;font-size:16px}.fx-au-txt span{font-size:11.5px;opacity:.85}
@keyframes fxFloat{0%{transform:translate(0,0) scale(1)}100%{transform:translate(22px,-16px) scale(1.16)}}`,
    },
    promptSpec: '应用「Aurora Mesh Gradient（极光流体网格渐变）」氛围背景：在暗色或浅色底上放置 3 组大半径高模糊度彩色光斑，配 8~12 秒柔和呼吸漂移动画，增强首屏高级感。',
    source: { kind: 'builtin', author: 'Aceternity UI / Stripe' },
  },
  {
    id: 'fx-3d-tilt-glare',
    name: '3D 透视倾斜与反光层',
    enTerm: '3D Perspective Tilt + Glare',
    category: '空间与物理',
    tags: ['3DTilt', 'Glare', '卡片交互', '会员卡', '作品集'],
    summary: '鼠标悬停时卡片随指针坐标产生细腻的 3D 透视旋转（rotateX/rotateY），并伴随一道斜向高光反光层掠过，如同实体金属/黑胶卡片。',
    useWhen: '会员/徽章权益卡、作品集主视觉卡、硬件/金融产品展示卡片',
    principles: [
      '父容器设 perspective: 800px，最大倾斜角克制在 ±10deg 以内防止文字畸变',
      '反光层用线性渐变叠加 mix-blend-mode: overlay，随光标角度偏移',
      '移出时用 cubic-bezier(0.22, 1, 0.36, 1) 平滑回正',
    ],
    code: {
      html: `<div class="fx-tilt-stage"><div class="fx-tilt-card" id="fxTilt"><div class="fx-tilt-glare"></div><span>BLACK CARD</span><strong>3D Tilt + Glare</strong><small>悬停体验物理倾斜反光</small></div></div>`,
      css: `.fx-tilt-stage{height:168px;display:grid;place-items:center;perspective:700px;background:var(--ds-canvas,#f8fafc);border-radius:14px;font-family:var(--ds-font,system-ui)}
.fx-tilt-card{position:relative;width:230px;height:126px;padding:16px;border-radius:14px;background:linear-gradient(135deg,#18181b,#27272a 55%,#0f172a);color:#fff;overflow:hidden;box-shadow:0 14px 30px rgba(0,0,0,.28);transition:transform .18s ease-out;cursor:pointer;display:flex;flex-direction:column;justify-content:space-between}
.fx-tilt-glare{position:absolute;inset:0;background:linear-gradient(115deg,transparent 25%,rgba(255,255,255,.22) 50%,transparent 75%);opacity:0;transition:opacity .2s;pointer-events:none}
.fx-tilt-card:hover .fx-tilt-glare{opacity:1}
.fx-tilt-card span{font-size:10px;letter-spacing:1.4px;color:#38bdf8;font-weight:700}.fx-tilt-card strong{font-size:15px}.fx-tilt-card small{font-size:11px;opacity:.72}`,
      js: `(() => { const c = document.getElementById('fxTilt'); if (!c) return; c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); const rx = ((e.clientY - r.top) / r.height - 0.5) * -18; const ry = ((e.clientX - r.left) / r.width - 0.5) * 18; c.style.transform = \`rotateX(\${rx}deg) rotateY(\${ry}deg)\`; }); c.addEventListener('pointerleave', () => { c.style.transform = 'rotateX(0) rotateY(0)'; }); })();`,
    },
    promptSpec: '应用「3D Perspective Tilt + Glare（3D 透视倾斜与反光层）」：父容器设 perspective，监听 pointermove 动态计算 ±10deg 内的 rotateX/rotateY 并联动斜向高光层，赋予卡片实体质感。',
    source: { kind: 'builtin', author: 'Apple / Aceternity UI' },
  },
  {
    id: 'fx-text-shimmer',
    name: '文字流光扫光',
    enTerm: 'Text Shimmer & Gradient Reveal',
    category: '文字与排版',
    tags: ['TextShimmer', 'Typography', 'AI思考态', '标题高光', 'MagicUI'],
    summary: '柔和的高光渐变带从文字表面平滑扫过，既可用于高奢感首屏主标题，也是 AI 思考中/生成中状态的最佳视觉表达。',
    useWhen: '首屏 Slogan 关键词、AI 推理/思考状态提示、新功能发布角标',
    principles: [
      '使用 background-clip: text + -webkit-text-fill-color: transparent 配 220% 宽线性渐变',
      '通过 background-position 位移动画实现丝滑扫光，零 DOM 重排',
    ],
    code: {
      html: `<div class="fx-ts-box"><span class="fx-ts-pill">✦ AI 正在深度思考…</span><h2 class="fx-ts-h">Text Shimmer 流光排版</h2></div>`,
      css: `.fx-ts-box{height:168px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:10px;border-radius:14px;background:#0b1116;font-family:var(--ds-font,system-ui)}
.fx-ts-pill{font-size:12px;padding:4px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:linear-gradient(90deg,#94a3b8 0%,#ffffff 50%,#94a3b8 100%);background-size:220% 100%;-webkit-background-clip:text;-webkit-text-fill-color:transparent;animation:fxShim 2.4s linear infinite}
.fx-ts-h{margin:0;font-size:20px;font-weight:800;background:linear-gradient(90deg,#38bdf8 0%,#e2e8f0 45%,#10b981 100%);background-size:220% 100%;-webkit-background-clip:text;-webkit-text-fill-color:transparent;animation:fxShim 3.2s linear infinite}
@keyframes fxShim{0%{background-position:120% 0}100%{background-position:-120% 0}}`,
    },
    promptSpec: '应用「Text Shimmer（文字流光扫光）」效果：用 background-clip: text 搭配 220% 宽线性渐变和 background-position 扫光动画，增强主标题或 AI 思考状态的高级感。',
    source: { kind: 'builtin', author: 'Magic UI / Vercel' },
  },
  {
    id: 'fx-noise-grain',
    name: '胶片噪点磨砂肌理',
    enTerm: 'Noise Grain & Frosted Texture',
    category: '材质与景深',
    tags: ['NoiseGrain', 'Texture', '纸感', '胶片质感', 'Editorial'],
    summary: '通过轻量内联 SVG feTurbulence 噪点滤镜在渐变或纯色背景上叠加 4%~6% 胶片颗粒感，瞬间消除电子屏幕塑料感与渐变色带。',
    useWhen: '温暖人文内容站、独立设计作品集、深色质感封面、纸感卡片背景',
    principles: [
      '使用 SVG data-URI fractalNoise 铺满伪元素，100% 离线零外部图片请求',
      '透明度控制在 0.04~0.08 配合 mix-blend-mode: overlay，细腻不脏画面',
    ],
    code: {
      html: `<div class="fx-ng-box"><div class="fx-ng-grain"></div><strong>Noise Grain 胶片肌理</strong><p>SVG feTurbulence 离线颗粒质感</p></div>`,
      css: `.fx-ng-box{position:relative;height:168px;border-radius:14px;background:linear-gradient(135deg,#f5efe6,#e6d5c3);color:#292524;display:flex;flex-direction:column;justify-content:center;align-items:center;overflow:hidden;font-family:Georgia,serif}
.fx-ng-grain{position:absolute;inset:0;opacity:.35;pointer-events:none;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E")}
.fx-ng-box strong{position:relative;font-size:17px}.fx-ng-box p{position:relative;margin:4px 0 0;font-size:12px;opacity:.75;font-family:system-ui}`,
    },
    promptSpec: '应用「Noise Grain（胶片噪点磨砂肌理）」：通过内联 SVG feTurbulence data-URI 在背景或卡片表面叠加 4%~8% 细颗粒纹理，提升画面触感并消除渐变断层。',
    source: { kind: 'builtin', author: 'Editorial Craft' },
  },
  {
    id: 'fx-gooey-metaball',
    name: 'SVG 粘滞液态融合',
    enTerm: 'Gooey Filter / Metaball',
    category: '空间与物理',
    tags: ['Gooey', 'Metaball', 'SVG滤镜', '液态融合', '微交互'],
    summary: '利用 SVG feGaussianBlur + feColorMatrix alpha 阈值锐化，让靠近的两个圆点或菜单项产生如水银/液滴般的真实粘滞拉丝融合动效。',
    useWhen: '悬浮快捷操作球展开、加载动画、语音助手波形球、创意 Tab 指示器',
    principles: [
      '定义内联 SVG filter：feGaussianBlur(stdDeviation=8) 后接 feColorMatrix 放大 alpha 对比度',
      '仅作用于纯色图标/圆点层，避免直接套在细文字上导致字形糊化',
    ],
    code: {
      html: `<div class="fx-goo-wrap"><svg width="0" height="0" style="position:absolute"><defs><filter id="ksGoo"><feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b"/><feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/></filter></defs></svg><div class="fx-goo-stage"><span class="fx-goo-dot d1"></span><span class="fx-goo-dot d2"></span></div><small>Gooey Metaball 液态融合</small></div>`,
      css: `.fx-goo-wrap{height:168px;border-radius:14px;background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);display:flex;flex-direction:column;justify-content:center;align-items:center;gap:8px;font-family:var(--ds-font,system-ui);color:var(--ds-muted,#71717a)}
.fx-goo-stage{width:160px;height:70px;position:relative;filter:url(#ksGoo)}
.fx-goo-dot{position:absolute;top:17px;width:36px;height:36px;border-radius:999px;background:var(--ds-accent,#10b981)}
.fx-goo-dot.d1{left:36px;animation:gooL 2.4s ease-in-out infinite alternate}
.fx-goo-dot.d2{right:36px;animation:gooR 2.4s ease-in-out infinite alternate}
@keyframes gooL{to{transform:translateX(26px)}}@keyframes gooR{to{transform:translateX(-26px)}}`,
    },
    promptSpec: '应用「Gooey Filter / Metaball（SVG 粘滞液态融合）」：使用内联 SVG feGaussianBlur + feColorMatrix 滤镜，让悬浮操作球或加载圆点在靠近/分离时产生水银般的粘滞拉丝动效。',
    source: { kind: 'builtin', author: 'Codrops / Creative Motion' },
  },
  {
    id: 'fx-magnetic-pull',
    name: '磁吸弹性引力交互',
    enTerm: 'Magnetic Pull Physics',
    category: '空间与物理',
    tags: ['MagneticPull', '微交互', '按钮动效', '物理弹性'],
    summary: '光标靠近按钮或图标时，元素像被磁铁吸引一样向光标方向产生 4~10px 的柔和位移，离开时以弹性曲线回弹归位。',
    useWhen: '品牌主 CTA 按钮、导航图标、悬浮操作按钮、创意作品集入口',
    principles: [
      '位移系数控制在 pointerOffset * 0.25（最大 ≤ 10px），克制不失控',
      '离开时采用 cubic-bezier(0.34, 1.56, 0.64, 1) 轻弹簧回弹归位',
    ],
    code: {
      html: `<div class="fx-mag-stage"><button type="button" class="fx-mag-btn" id="fxMag">✦ Magnetic Pull 靠近试试</button></div>`,
      css: `.fx-mag-stage{height:168px;display:grid;place-items:center;border-radius:14px;background:var(--ds-surface,#fff);border:1px solid var(--ds-border,#e4e4e7);font-family:var(--ds-font,system-ui)}
.fx-mag-btn{border:0;border-radius:999px;padding:12px 24px;font-size:13px;font-weight:600;background:var(--ds-accent,#18181b);color:#fff;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.18);transition:transform .35s cubic-bezier(.34,1.56,.64,1)}`,
      js: `(() => { const b = document.getElementById('fxMag'); if (!b) return; b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); const dx = (e.clientX - r.left - r.width / 2) * 0.35; const dy = (e.clientY - r.top - r.height / 2) * 0.35; b.style.transition = 'transform 60ms linear'; b.style.transform = \`translate(\${dx}px,\${dy}px)\`; }); b.addEventListener('pointerleave', () => { b.style.transition = 'transform .4s cubic-bezier(.34,1.56,.64,1)'; b.style.transform = 'translate(0,0)'; }); })();`,
    },
    promptSpec: '应用「Magnetic Pull（磁吸弹性引力交互）」：监听按钮 pointermove 计算中心偏移的 0.25~0.35 倍做柔和跟随位移，pointerleave 时用弹簧曲线回弹归位。',
    source: { kind: 'builtin', author: 'Creative Frontend' },
  },
  {
    id: 'fx-hairline-elevation',
    name: '内高光微浮层边框',
    enTerm: 'Hairline Inner-Highlight Elevation',
    category: '材质与景深',
    tags: ['Hairline', 'Linear', '暗黑质感', '卡片层次', '微浮层'],
    summary: '暗黑模式下不用廉价粗白边，而是用极细外框 + 顶部 1px 渐变内高光（模拟顶部环境光源）打造 Linear / Raycast 级别的精致工业质感。',
    useWhen: '暗黑模式中后台卡片、AI 工具面板、代码/数据容器、专业桌面端界面',
    principles: [
      '暗黑卡片背景比画布高 4%~6% 明度，外框用 rgba(255,255,255,0.08)',
      '顶部叠加 inset 0 1px 0 rgba(255,255,255,0.14) 模拟顶部柔光反射',
    ],
    code: {
      html: `<div class="fx-hl-bg"><div class="fx-hl-card"><span class="fx-hl-dot"></span><div><strong>Hairline Elevation</strong><small>顶部 1px 环境光内高光 · Linear 质感</small></div></div></div>`,
      css: `.fx-hl-bg{height:168px;display:grid;place-items:center;border-radius:14px;background:#090b10;font-family:var(--ds-font,system-ui)}
.fx-hl-card{display:flex;align-items:center;gap:12px;padding:18px 22px;border-radius:14px;background:linear-gradient(180deg,#161b26,#11151e);border:1px solid rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 14px 28px rgba(0,0,0,.45);color:#f1f5f9}
.fx-hl-dot{width:10px;height:10px;border-radius:999px;background:#10b981;box-shadow:0 0 12px #10b981}
.fx-hl-card strong{display:block;font-size:14px}.fx-hl-card small{font-size:11.5px;color:#94a3b8}`,
    },
    promptSpec: '应用「Hairline Inner-Highlight Elevation（内高光微浮层边框）」：卡片采用 1px rgba(255,255,255,0.08) 极细边框 + inset 0 1px 0 rgba(255,255,255,0.15) 顶部环境光反射，塑造精致暗黑工业质感。',
    source: { kind: 'builtin', author: 'Linear / Raycast' },
  },
]

export class VisualEffectsRegistry {
  private readonly app?: Application

  constructor(app?: Application) {
    this.app = app
  }

  private storePath(): string | null {
    if (!this.app) return null
    const dir = this.app.kb.layout.path('kb/design-systems')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'visual-effects.json')
  }

  readCustom(): VisualEffectAsset[] {
    const p = this.storePath()
    if (!p || !existsSync(p)) return []
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  writeCustom(items: VisualEffectAsset[]): void {
    const p = this.storePath()
    if (!p) return
    writeFileSync(p, JSON.stringify(items, null, 2), 'utf8')
  }

  list(): VisualEffectAsset[] {
    const custom = this.readCustom().map(c => ({ ...c, builtin: false }))
    const customIds = new Set(custom.map(c => c.id))
    return [
      ...custom,
      ...BUILTIN_VISUAL_EFFECTS.filter(b => !customIds.has(b.id)).map(b => ({ ...b, builtin: true })),
    ]
  }

  get(id: string): VisualEffectAsset | undefined {
    return this.list().find(e => e.id === id)
  }

  save(input: Partial<VisualEffectAsset> & { name: string; promptSpec: string }, merge = false): VisualEffectAsset {
    const name = String(input.name ?? '').trim()
    const promptSpec = String(input.promptSpec ?? '').trim()
    if (!name || !promptSpec) fail('INVALID_ARGUMENTS', { message: '视觉效果名称与规范不能为空。' })
    const custom = this.readCustom()
    const id = input.id?.trim() || `fx-${randomUUID().slice(0, 8)}`
    const existing = this.get(id)
    const entry: VisualEffectAsset = merge && existing
      ? {
          ...existing,
          name: name || existing.name,
          enTerm: String(input.enTerm ?? existing.enTerm).trim(),
          category: String(input.category ?? existing.category).trim(),
          tags: [...new Set([...(existing.tags || []), ...(input.tags || [])])],
          summary: String(input.summary ?? existing.summary).trim(),
          useWhen: String(input.useWhen ?? existing.useWhen).trim(),
          principles: [...new Set([...(existing.principles || []), ...(input.principles || [])])],
          code: input.code?.html ? input.code : existing.code,
          promptSpec: `${existing.promptSpec}\n补充：${promptSpec}`,
          builtin: false,
          source: input.source ?? existing.source,
          updated: new Date().toISOString(),
        }
      : {
          id,
          name,
          enTerm: String(input.enTerm ?? name).trim(),
          category: String(input.category ?? '前沿视觉效果').trim(),
          tags: Array.isArray(input.tags) && input.tags.length ? input.tags.map(String) : ['视觉效果'],
          summary: String(input.summary ?? promptSpec.slice(0, 100)).trim(),
          useWhen: String(input.useWhen ?? '核心视觉焦点区与交互亮点').trim(),
          principles: Array.isArray(input.principles) && input.principles.length ? input.principles.map(String) : [promptSpec],
          code: input.code?.html
            ? input.code
            : { html: `<div class="fx-c"><strong>${name}</strong></div>`, css: '.fx-c{padding:24px;border-radius:14px;background:var(--ds-surface,#131b23);color:var(--ds-ink,#e6edf3);text-align:center}' },
          promptSpec,
          builtin: false,
          source: input.source ?? { kind: 'manual' },
          updated: new Date().toISOString(),
        }
    const idx = custom.findIndex(c => c.id === id)
    if (idx >= 0) custom[idx] = entry
    else custom.unshift(entry)
    this.writeCustom(custom)
    return entry
  }

  delete(id: string): { deleted: boolean } {
    const custom = this.readCustom()
    if (!custom.some(c => c.id === id)) {
      fail('CANNOT_DELETE_BUILTIN', { message: '内置精选视觉效果不可删除。' })
    }
    const next = custom.filter(c => c.id !== id)
    this.writeCustom(next)
    return { deleted: next.length !== custom.length }
  }

  async call(action: string, args: any = {}): Promise<any> {
    if (action === 'studio.visualEffects.list') return { effects: this.list() }
    if (action === 'studio.visualEffects.save') return this.save(args, Boolean(args.merge))
    if (action === 'studio.visualEffects.delete') return this.delete(String(args.id ?? ''))
    fail('INVALID_ACTION')
  }

  renderPreviewHtml(id: string, theme: 'light' | 'dark' | string = 'dark', tokens?: DesignSystemTokens): string {
    const fx = this.get(id)
    if (!fx) return ''
    const tokensCss = tokens
      ? `:root{--ds-canvas:${tokens.canvas};--ds-surface:${tokens.surface};--ds-surface-muted:${tokens.surfaceMuted};--ds-ink:${tokens.text};--ds-muted:${tokens.textMuted};--ds-accent:${tokens.primary};--ds-border:${tokens.border};--ds-radius:${tokens.radiusMd || tokens.radiusSm};--ds-font:${tokens.fontSans};}`
      : theme === 'light'
        ? ':root{--ds-canvas:#f8fafc;--ds-surface:#ffffff;--ds-surface-muted:#f4f4f5;--ds-ink:#18181b;--ds-muted:#71717a;--ds-accent:#2563eb;--ds-border:#e4e4e7;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'
        : ':root{--ds-canvas:#0b1116;--ds-surface:#131b23;--ds-surface-muted:#1a2430;--ds-ink:#e6edf3;--ds-muted:#94a3b8;--ds-accent:#10b981;--ds-border:#263241;--ds-radius:12px;--ds-font:system-ui,-apple-system,sans-serif;}'

    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
${tokensCss}
*{box-sizing:border-box}html,body{margin:0;padding:8px;background:var(--ds-canvas);color:var(--ds-ink);font-family:var(--ds-font);min-height:100%;display:flex;align-items:center;justify-content:center}
body>*{width:100%;max-width:420px}
${fx.code.css}
</style></head><body>${fx.code.html}${fx.code.js ? `<script>${fx.code.js}</script>` : ''}</body></html>`
  }
}
