import {componentThumbnail} from './component-thumbnails.ts'
import {createHash} from 'node:crypto'
import type {ComponentPattern} from './components.ts'
import type {ComponentImplementationContext,ComponentImplementationPart,ComponentStyleId} from './component-impl-types.ts'
import {escapeHTML} from './component-impl-types.ts'
import {basicImplementation} from './component-impl-basic.ts'
import {formImplementation} from './component-impl-form.ts'
import {disclosureImplementation} from './component-impl-disclosure.ts'
import {displayImplementation} from './component-impl-display.ts'

export type {ComponentStyleId} from './component-impl-types.ts'

export interface ComponentStyle {
  id:ComponentStyleId
  name:string
  description:string
  tokens:Record<string,string|number>
}
export interface ComponentVariant {
  styleId:string
  styleName:string
  svg:string
  html:string
  document:string
  implementationHash:string
}

export const componentStyles:readonly ComponentStyle[]=[
  {
    id:'clear',
    name:'清晰办公',
    description:'单栏文档式布局，细边框、紧凑行距和明确的状态文字，适合需求核对、规范阅读与日常办公。',
    tokens:{canvas:'#f4f6f9',surface:'#ffffff',text:'#1f2937',muted:'#5f6b7a',accent:'#2f5f9e',accentText:'#ffffff',border:'#cbd5e1',radius:6,space:16,density:'comfortable',font:'"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif'},
  },
  {
    id:'soft',
    name:'柔和协作',
    description:'卡片化分组与更宽松的留白，大圆角、柔和阴影和胶囊式选项，适合多人评审、访谈和共创场景。',
    tokens:{canvas:'#f7efe8',surface:'#fffaf5',text:'#43362f',muted:'#7d6a5e',accent:'#965039',accentText:'#ffffff',border:'#e7d6c7',radius:20,space:22,density:'airy',font:'"PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif'},
  },
  {
    id:'dark',
    name:'深色专业',
    description:'控制台式高密度网格、直角边框和等宽元数据，状态用明确的描边与灯点表达，适合工程核对与夜间审阅。',
    tokens:{canvas:'#0b1220',surface:'#131e30',text:'#e8f0fa',muted:'#93a5ba',accent:'#54d6c4',accentText:'#0b1220',border:'#2a3d57',radius:2,space:12,density:'compact',font:'"SFMono-Regular",Consolas,"PingFang SC",monospace'},
  },
]

const compositions:Record<ComponentStyleId,string>={clear:'document',soft:'cards',dark:'console'}

function implementation(ctx:ComponentImplementationContext):ComponentImplementationPart {
  const part=basicImplementation(ctx)??formImplementation(ctx)??disclosureImplementation(ctx)??displayImplementation(ctx)
  if(!part)throw new Error('UNKNOWN_COMPONENT_IMPLEMENTATION:'+ctx.id)
  return part
}

function styleCSS(style:ComponentStyle):string {
  const t=style.tokens
  return `:root{
  --canvas:${String(t.canvas)};--surface:${String(t.surface)};--text:${String(t.text)};--muted:${String(t.muted)};
  --accent:${String(t.accent)};--accent-text:${String(t.accentText)};--border:${String(t.border)};--radius:${String(t.radius)}px;--space:${String(t.space)}px;
  --density:${String(t.density)};--font:${String(t.font)};
}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{background:var(--canvas);color:var(--text);font-family:var(--font);font-size:14px;line-height:1.65;padding:24px}
h1,h2,h3,p,ul,ol,fieldset{margin:0}
h1,h2,h3{line-height:1.25}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
a{color:var(--accent)}
[hidden]{display:none!important}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.demo-stage{width:min(100%,760px);margin:0 auto;padding:calc(var(--space) * 2);background:var(--surface)}
.demo-head{display:grid;gap:calc(var(--space) * .55);margin-bottom:calc(var(--space) * 1.4)}
.kicker{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.style-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);border-radius:999px;padding:2px 9px;font-size:11px;color:var(--muted);background:transparent}
.lede{color:var(--muted);max-width:64ch}
.style-note{font-size:12px;color:var(--muted)}
.demo-panel{display:grid;gap:var(--space);min-width:0}
.demo-foot{border-top:1px solid var(--border);margin-top:calc(var(--space) * 1.5);padding-top:var(--space);display:grid;gap:4px;color:var(--muted);font-size:11px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:8px 14px;border:1px solid var(--border);border-radius:var(--radius);background:transparent;color:var(--text);font-size:13px;text-align:center;transition:background .15s,border-color .15s,box-shadow .15s}
.btn:hover{border-color:var(--accent)}
.btn:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.btn.secondary{background:var(--surface)}
.btn.quiet{border-color:transparent;color:var(--muted)}
.btn.danger{background:#a33b3b;border-color:#a33b3b;color:#fff}
.btn:disabled{opacity:.55;cursor:not-allowed}
.button-row,.switch-row,.date-row,.slider-row,.output-row,.counter-row,.progress-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.hint{color:var(--muted);font-size:12px}
.status{min-height:24px;border-left:2px solid var(--accent);padding-left:10px;color:var(--muted);font-size:12px}
.error{color:#a33b3b;font-size:12px;border-left:2px solid #a33b3b;padding-left:10px}
.field{display:grid;gap:6px;min-width:0}
.field label{font-size:12px;font-weight:600;color:var(--text)}
input[type="text"],input[type="date"],select,textarea{width:100%;min-height:38px;padding:8px 10px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);color:var(--text)}
textarea{min-height:96px;resize:vertical}
input[type="file"]{width:100%;min-width:0;max-width:100%}
.file-list,.status{overflow-wrap:anywhere}
input[aria-invalid="true"],textarea[aria-invalid="true"]{border-color:#a33b3b;box-shadow:0 0 0 1px #a33b3b}
input:focus,select:focus,textarea:focus{border-color:var(--accent)}
.field--soft,.field--dark{border:1px solid var(--border);padding:12px}
.field--dark{display:grid;grid-template-columns:132px minmax(0,1fr);gap:10px 14px}
.field--dark .field-label{display:flex;gap:8px;align-items:baseline}
.field--dark .field-control{grid-column:2}
.field--dark .hint{grid-column:2}
.field-index{font-size:10px;color:var(--accent);border:1px solid var(--border);padding:0 4px}
.field-mark{font-size:10px;color:var(--muted)}
.choice-set{border:1px solid var(--border);padding:var(--space);display:grid;gap:10px;min-width:0}
.choice-set legend{padding:0 6px;font-size:12px;font-weight:600}
.option{display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border:1px solid var(--border);cursor:pointer;min-width:0}
.option input{flex:0 0 auto;margin-top:2px;accent-color:var(--accent)}
.option-copy{display:grid;gap:2px;min-width:0}
.option-copy strong{font-size:13px;font-weight:600}
.option-copy small{font-size:11px;color:var(--muted)}
.option:has(input:checked){border-color:var(--accent)}
.option:has(input:checked) .option-copy strong{color:var(--accent)}
.option-all{border-style:dashed}
.status-pill,.state{display:inline-flex;align-items:center;border:1px solid var(--border);padding:0 7px;font-size:11px;color:var(--muted)}
.steps{list-style:none;padding:0;display:grid;gap:4px}
.step{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border:1px solid transparent;border-radius:var(--radius);background:transparent;text-align:left;color:var(--muted)}
.step[aria-current="step"]{border-color:var(--accent);color:var(--text);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.step-index{display:inline-grid;place-items:center;width:22px;height:22px;border:1px solid var(--border);font-size:11px}
.knowledge-card{border:1px solid var(--border);padding:var(--space);display:grid;gap:10px}
.card-kicker{font-size:10px;letter-spacing:.1em;color:var(--muted);text-transform:uppercase}
.card-more{border-top:1px solid var(--border);padding-top:10px;display:grid;gap:6px}
.table-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.table-toolbar select{width:auto;min-width:180px}
table{width:100%;border-collapse:collapse;font-size:13px}
caption{text-align:left;color:var(--muted);font-size:11px;padding-bottom:6px}
th,td{text-align:left;border-bottom:1px solid var(--border);padding:9px 8px;vertical-align:top}
th{font-size:11px;color:var(--muted);font-weight:600}
.state-done{border-color:#4a8a76;color:#2f6f5d}
.state-pending{border-color:#b18245;color:#80551e}
.empty{border:1px dashed var(--border);padding:10px;color:var(--muted);font-size:12px}
dialog{border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);color:var(--text);padding:calc(var(--space) * 1.2);width:min(92vw,480px)}
dialog::backdrop{background:rgb(12 18 30 / .55)}
.dialog-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:var(--space)}
.feedback{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--border);padding:11px 12px;font-size:13px}
.feedback-success{border-color:#4a8a76;color:#2f6f5d;background:color-mix(in srgb,#4a8a76 8%,transparent)}
.feedback-danger{border-color:#a33b3b;color:#8c3030;background:color-mix(in srgb,#a33b3b 8%,transparent)}
.question-card{border:1px solid var(--border);padding:var(--space);display:grid;gap:8px}
.question-card legend{padding:0 6px;font-weight:600}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--border);overflow-x:auto}
[role="tab"]{border:1px solid transparent;border-bottom:none;padding:9px 12px;background:transparent;color:var(--muted)}
[role="tab"][aria-selected="true"]{border-color:var(--border);color:var(--text);background:var(--surface)}
.tab-panel{border:1px solid var(--border);padding:var(--space);display:grid;gap:6px;min-height:110px}
.breadcrumb{display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;font-size:12px;color:var(--muted)}
.breadcrumb li+li::before{content:"/";margin-right:6px;color:var(--border)}
.breadcrumb [aria-current="page"]{color:var(--text);font-weight:600}
.record-list{list-style:none;padding:0;display:grid;gap:4px}
.record-list li{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--border);padding:8px 2px;font-size:13px}
.pager{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.page-btn{min-width:34px;min-height:34px;border:1px solid var(--border);background:transparent;color:var(--text);padding:4px}
.page-btn[aria-current="page"]{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.menu-wrap{position:relative;display:inline-block}
.menu{position:absolute;z-index:10;left:0;top:calc(100% + 6px);min-width:220px;border:1px solid var(--border);background:var(--surface);box-shadow:0 12px 30px rgb(15 23 36 / .18);padding:4px;display:grid}
.menu [role="menuitem"]{text-align:left;border:0;background:transparent;color:var(--text);padding:8px 10px;border-radius:calc(var(--radius) * .5)}
.menu [role="menuitem"]:hover,.menu [role="menuitem"]:focus{background:color-mix(in srgb,var(--accent) 12%,transparent)}
.tooltip-row{position:relative;display:inline-flex;flex-wrap:wrap;gap:8px;align-items:center}
[role="tooltip"]{border:1px solid var(--border);background:var(--surface);padding:7px 9px;font-size:12px;max-width:300px;box-shadow:0 8px 22px rgb(15 23 36 / .15)}
.popover{border:1px solid var(--border);background:var(--surface);color:var(--text);padding:var(--space);width:min(92vw,360px);box-shadow:0 18px 50px rgb(15 23 36 / .24)}
.popover h2{font-size:16px;margin-bottom:8px}
.popover:popover-open{display:grid;gap:8px}
.accordion{display:grid;gap:6px;border-top:1px solid var(--border)}
.accordion details{border-bottom:1px solid var(--border)}
.accordion summary{padding:10px 2px;cursor:pointer;font-weight:600}
.accordion details[open] summary{color:var(--accent)}
.accordion p{padding:0 2px 12px;color:var(--muted)}
.drawer{position:fixed;inset:0 0 0 auto;margin:0;width:min(94vw,420px);max-width:none;height:100%;max-height:none;border-radius:0;border-left:1px solid var(--border);padding:var(--space);display:grid;grid-template-rows:auto auto 1fr auto;gap:var(--space)}
.drawer:not([open]){display:none}
.drawer-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.drawer-foot{display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--border);padding-top:var(--space)}
.switch{display:inline-flex;align-items:center;gap:10px;border:1px solid var(--border);background:transparent;color:var(--text);padding:7px 10px;border-radius:var(--radius)}
.switch-track{display:inline-flex;align-items:center;width:38px;height:20px;padding:2px;border:1px solid var(--border);border-radius:999px;background:color-mix(in srgb,var(--muted) 20%,transparent)}
.switch-thumb{width:14px;height:14px;border-radius:50%;background:var(--muted);transition:transform .15s}
.switch[aria-checked="true"]{border-color:var(--accent)}
.switch[aria-checked="true"] .switch-track{background:color-mix(in srgb,var(--accent) 30%,transparent);border-color:var(--accent)}
.switch[aria-checked="true"] .switch-thumb{transform:translateX(18px);background:var(--accent)}
.combo{position:relative;display:grid;gap:4px}
.combo [role="listbox"]{list-style:none;margin:0;padding:4px;border:1px solid var(--border);background:var(--surface);max-height:220px;overflow:auto}
.combo [role="option"]{display:flex;justify-content:space-between;gap:12px;padding:8px 9px;cursor:pointer;border:1px solid transparent}
.combo [role="option"] small{color:var(--muted);font-size:11px}
.combo [role="option"]:hover,.combo [role="option"][aria-selected="true"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.counter-row{justify-content:space-between}
.counter-row output,.output-row output{font-weight:600;color:var(--accent)}
.slider-row{flex-wrap:nowrap}
.slider-row input[type="range"]{flex:1;accent-color:var(--accent)}
.date-row input[type="date"]{width:auto;flex:1;min-width:150px}
.file-list{list-style:none;padding:0;display:grid;gap:4px;font-size:12px;color:var(--muted)}
.badge-list,.avatar-list{list-style:none;padding:0;display:grid;gap:8px}
.badge-list li{display:flex;align-items:flex-start;gap:10px;font-size:12px;color:var(--muted)}
.badge{display:inline-flex;align-items:center;min-height:22px;padding:0 8px;border:1px solid var(--border);font-size:11px;white-space:nowrap}
.badge-success{border-color:#4a8a76;color:#2f6f5d}
.badge-warning{border-color:#b18245;color:#80551e}
.badge-danger{border-color:#a33b3b;color:#8c3030}
.badge-neutral{border-color:var(--border);color:var(--muted)}
.avatar-list li{display:flex;align-items:center;gap:10px}
.avatar{position:relative;display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;border:1px solid var(--border);background:color-mix(in srgb,var(--accent) 14%,transparent);font-size:12px;font-weight:600;color:var(--accent)}
.avatar-small{width:30px;height:30px;font-size:10px}
.avatar-large{width:52px;height:52px;font-size:14px}
.presence{position:absolute;right:0;bottom:0;width:10px;height:10px;border-radius:50%;border:2px solid var(--surface);background:var(--muted)}
.presence-online{background:#4a8a76}.presence-away{background:#b18245}
.avatar-list strong{display:block;font-size:13px}.avatar-list small{display:block;color:var(--muted);font-size:11px}
.progress-block{display:grid;gap:6px}
.progress-head{justify-content:space-between}
.progress-head strong{color:var(--accent)}
progress{width:100%;height:14px;accent-color:var(--accent)}
.skeleton{display:grid;gap:10px;border:1px solid var(--border);padding:var(--space)}
.skeleton-line{height:12px;background:color-mix(in srgb,var(--muted) 20%,transparent);border-radius:3px}
.skeleton-title{height:22px;width:55%}.skeleton-short{width:72%}
.skeleton-block{height:90px;background:color-mix(in srgb,var(--muted) 13%,transparent);border-radius:4px}
.skeleton-content{border:1px solid var(--border);padding:var(--space)}
.empty-state{border:1px dashed var(--border);padding:calc(var(--space) * 1.5);display:grid;place-items:center;text-align:center;gap:8px}
.empty-mark{font-size:32px;color:var(--accent)}
.tree{list-style:none;padding:0;display:grid;gap:2px}
.tree [role="group"]{list-style:none;padding:0 0 0 22px;display:grid;gap:2px}
.tree [role="treeitem"]{padding:5px 8px;border:1px solid transparent;cursor:pointer;font-size:13px}
.tree [role="treeitem"]:focus-visible{border-color:var(--accent)}
.tree [role="treeitem"][aria-expanded="true"]>.tree-label{color:var(--accent);font-weight:600}
.tree [role="treeitem"]:hover{background:color-mix(in srgb,var(--accent) 8%,transparent)}
${styleSpecificCSS(style)}
@media (max-width:620px){
  body{padding:12px}
  .demo-stage{padding:var(--space)}
  .field--dark{grid-template-columns:1fr}
  .field--dark .field-control,.field--dark .hint{grid-column:1}
  .button-row .btn{flex:1 1 150px}
  .record-list li{align-items:flex-start;flex-direction:column;gap:4px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}}
`
}

function styleSpecificCSS(style:ComponentStyle):string {
  if(style.id==='clear')return `
[data-style="clear"] .demo-stage{border:1px solid var(--border);box-shadow:none;background:linear-gradient(180deg,#fff 0%,#fbfcfe 100%)}
[data-style="clear"] .demo-head{padding-bottom:14px;border-bottom:2px solid var(--text)}
[data-style="clear"] h1{font-size:30px;font-weight:650;letter-spacing:-.02em}
[data-style="clear"] .demo-panel{padding-top:4px}
[data-style="clear"] .option{border-radius:4px;background:#fff}
[data-style="clear"] .option:has(input:checked){box-shadow:inset 3px 0 0 var(--accent)}
[data-style="clear"] .btn{border-radius:4px}
[data-style="clear"] .choice-set{border-radius:4px;background:#fcfdff}
[data-style="clear"] .field--clear label{font-size:12px;letter-spacing:.03em}
[data-style="clear"] .tabs{gap:0}
[data-style="clear"] [role="tab"][aria-selected="true"]{box-shadow:inset 0 2px 0 var(--accent)}
[data-style="clear"] .steps{gap:2px}
[data-style="clear"] .step{border-radius:3px}
[data-style="clear"] .status{border-left-width:3px}
[data-style="clear"] .record-list li{font-size:12px}
[data-style="clear"] .knowledge-card{background:#fff}
[data-style="clear"] .field--clear{background:transparent;border:0;padding:0}
[data-style="clear"] .badge{border-radius:3px}
[data-style="clear"] .avatar{border-radius:8px}
`
  if(style.id==='soft')return `
[data-style="soft"] .demo-stage{border:1px solid var(--border);border-radius:24px;box-shadow:0 26px 70px rgb(107 75 49 / .14);padding:34px;background:linear-gradient(160deg,#fffaf5 0%,#f9f0e8 100%)}
[data-style="soft"] .demo-head{position:relative;padding:22px;border-radius:18px;background:linear-gradient(135deg,#fff3e9,#f6e3d5);overflow:hidden}
[data-style="soft"] .demo-head h1{font-size:34px;font-weight:600;letter-spacing:-.03em}
[data-style="soft"] .soft-dots{display:flex;gap:5px;margin-bottom:8px}
[data-style="soft"] .soft-dots i{width:8px;height:8px;border-radius:50%;background:var(--accent);opacity:.55}
[data-style="soft"] .soft-meta{display:flex;gap:6px;flex-wrap:wrap}
[data-style="soft"] .soft-meta span{border-radius:999px;background:#fff;border:1px solid var(--border);padding:2px 9px;font-size:10px;color:var(--muted)}
[data-style="soft"] .demo-panel{gap:calc(var(--space) * .8)}
[data-style="soft"] .btn{border-radius:999px;padding:8px 16px}
[data-style="soft"] .option{border-radius:16px;background:#fff;padding:12px 14px;border-color:transparent;box-shadow:0 1px 0 rgb(120 90 65 / .08)}
[data-style="soft"] .option:has(input:checked){background:#fff4ec;border-color:var(--accent);box-shadow:0 8px 22px rgb(180 107 79 / .12)}
[data-style="soft"] .choice-set{border:0;border-radius:18px;background:rgb(255 255 255 / .55);padding:18px}
[data-style="soft"] .field--soft{background:#fff;border-radius:16px;padding:12px 14px;border-color:transparent;box-shadow:0 6px 20px rgb(120 90 65 / .08)}
[data-style="soft"] .field--soft .field-label{display:flex;align-items:center;justify-content:space-between;gap:8px}
[data-style="soft"] .field--soft .field-mark{border:1px solid var(--border);border-radius:999px;padding:1px 7px;background:#fff8f2;color:var(--muted);letter-spacing:.04em}
[data-style="soft"] .field--soft label{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}
[data-style="soft"] .status{border-left:0;background:#fff;border-radius:999px;padding:5px 10px;display:inline-block}
[data-style="soft"] .steps{gap:8px}
[data-style="soft"] .step{border-radius:14px;background:#fff}
[data-style="soft"] .step[aria-current="step"]{background:#fff4ec;box-shadow:0 5px 16px rgb(180 107 79 / .13)}
[data-style="soft"] .knowledge-card,[data-style="soft"] .tab-panel,[data-style="soft"] .question-card,[data-style="soft"] .skeleton,[data-style="soft"] .empty-state,[data-style="soft"] .feedback{border-radius:18px;background:#fff;border-color:transparent;box-shadow:0 8px 26px rgb(120 90 65 / .07)}
[data-style="soft"] .feedback-success{background:#edf8f1}
[data-style="soft"] .feedback-danger{background:#fff0ee}
[data-style="soft"] .badge{border-radius:999px;padding:0 10px}
[data-style="soft"] .record-list li{border-bottom-style:dashed}
[data-style="soft"] .pager .btn,[data-style="soft"] .page-btn{border-radius:999px}
[data-style="soft"] .drawer{background:#fffaf5}
[data-style="soft"] .menu{border-radius:14px;padding:6px}
[data-style="soft"] .menu [role="menuitem"]{border-radius:10px}
[data-style="soft"] .avatar-list li{background:#fff;border-radius:16px;padding:8px 10px}
[data-style="soft"] .tree [role="treeitem"]{border-radius:10px}
`
  return `
[data-style="dark"] .demo-stage{border:1px solid var(--border);border-radius:2px;box-shadow:0 0 0 1px #000 inset,0 20px 70px rgb(0 0 0 / .35);padding:24px;background:linear-gradient(135deg,#0f1928 0%,#101a2b 60%,#0c1422 100%)}
[data-style="dark"] .demo-head{border-left:3px solid var(--accent);padding-left:14px}
[data-style="dark"] .demo-head h1{font-size:25px;font-weight:600;letter-spacing:.01em}
[data-style="dark"] .console-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10px;letter-spacing:.12em;color:var(--muted);text-transform:uppercase}
[data-style="dark"] .console-line .prompt{color:var(--accent)}
[data-style="dark"] .console-meta{display:flex;gap:14px;flex-wrap:wrap;border-top:1px dashed var(--border);padding-top:7px;font-size:10px;color:var(--muted);letter-spacing:.08em}
[data-style="dark"] .demo-panel{gap:calc(var(--space) * .7)}
[data-style="dark"] .btn{border-radius:2px;font-family:var(--font);font-size:11px;text-transform:uppercase;letter-spacing:.06em;padding:6px 10px;min-height:32px}
[data-style="dark"] .option{border-radius:2px;background:#0f1928;font-family:var(--font);font-size:12px;padding:7px 9px}
[data-style="dark"] .option:has(input:checked){background:#10283a;border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),inset 0 0 24px rgb(84 214 196 / .06)}
[data-style="dark"] .choice-set{border-radius:2px;background:#0e1726;padding:12px}
[data-style="dark"] .field--dark{border-radius:2px;background:#0e1726;padding:10px 12px}
[data-style="dark"] .field--dark label{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
[data-style="dark"] .status{border-left:2px solid var(--accent);font-family:var(--font);font-size:10px;color:var(--accent);letter-spacing:.02em}
[data-style="dark"] .steps{gap:3px}
[data-style="dark"] .step{border-radius:2px;font-size:11px;padding:6px 8px;background:#0f1928;border-color:var(--border)}
[data-style="dark"] .step[aria-current="step"]{background:#10283a;border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
[data-style="dark"] .knowledge-card,[data-style="dark"] .tab-panel,[data-style="dark"] .question-card,[data-style="dark"] .skeleton,[data-style="dark"] .empty-state,[data-style="dark"] .feedback{border-radius:2px;background:#0e1726;box-shadow:none}
[data-style="dark"] .btn.primary,[data-style="dark"] .page-btn[aria-current="page"]{color:var(--accent-text)}
[data-style="dark"] .badge-success,[data-style="dark"] .state-done{color:#8fe3c9}
[data-style="dark"] .badge-warning,[data-style="dark"] .state-pending{color:#efc78f}
[data-style="dark"] .badge-danger,[data-style="dark"] .error{color:#ffb4b4}
[data-style="dark"] .feedback-success{border-color:#3f8f78;color:#8fe3c9;background:#0e2824}
[data-style="dark"] .feedback-danger{border-color:#9c4b4b;color:#ffb4b4;background:#2a1414}
[data-style="dark"] .badge{border-radius:2px;font-family:var(--font);font-size:10px;letter-spacing:.04em;text-transform:uppercase}
[data-style="dark"] table{font-size:11px}
[data-style="dark"] th,[data-style="dark"] td{padding:6px 7px;font-family:var(--font)}
[data-style="dark"] .record-list li{font-size:11px;padding:6px 2px}
[data-style="dark"] .page-btn{border-radius:2px;min-width:30px;min-height:30px}
[data-style="dark"] .menu{border-radius:2px;background:#101a2b}
[data-style="dark"] .menu [role="menuitem"]{border-radius:0;font-size:11px}
[data-style="dark"] .drawer{background:#0d1625}
[data-style="dark"] .tree [role="treeitem"]{border-radius:0;font-size:11px;padding:4px 6px}
[data-style="dark"] .avatar{border-radius:2px;font-family:var(--font)}
[data-style="dark"] progress{height:10px}
[data-style="dark"] .skeleton-line,[data-style="dark"] .skeleton-block{background:#1b2b40;border-radius:0}
[data-style="dark"] .popover{border-radius:2px;background:#101a2b}
`
}

function header(pattern:ComponentPatternLike,style:ComponentStyle):string {
  const states=pattern.states.join(' / ')
  if(style.id==='clear')return `<header class="demo-head">
  <p class="head-meta"><span class="kicker">内置组件实践 / ${escapeHTML(pattern.id)}</span> <span class="style-chip">${style.name}</span></p>
  <h1 id="demo-title">${escapeHTML(pattern.name)}</h1>
  <p class="lede">${escapeHTML(pattern.description)}</p>
  <p class="style-note">单栏文档 · 舒适密度 · 状态：${escapeHTML(states)}</p>
</header>`
  if(style.id==='soft')return `<header class="demo-head">
  <div class="soft-dots" aria-hidden="true"><i></i><i></i><i></i></div>
  <p class="kicker">协作工作台 · 组件卡 / ${escapeHTML(pattern.id)}</p>
  <h1 id="demo-title">${escapeHTML(pattern.name)}</h1>
  <p class="lede">${escapeHTML(pattern.description)}</p>
  <div class="soft-meta"><span>适合共同审阅</span><span>状态 ${pattern.states.length} 种</span><span>v${pattern.version}</span></div>
</header>`
  return `<header class="demo-head">
  <p class="console-line"><span class="prompt" aria-hidden="true">›</span><span>component / ${escapeHTML(pattern.id)}</span><span class="style-chip">${style.name}</span></p>
  <h1 id="demo-title">${escapeHTML(pattern.name)}</h1>
  <p class="lede">${escapeHTML(pattern.description)}</p>
  <div class="console-meta"><span>MODE console</span><span>STATES ${pattern.states.length}</span><span>DENSITY compact</span><span>v${pattern.version}</span></div>
</header>`
}

type ComponentPatternLike=Pick<ComponentPattern,'id'|'name'|'category'|'description'|'when'|'avoid'|'states'|'metrics'|'rules'|'accessibility'|'version'>

function shell(pattern:ComponentPatternLike,style:ComponentStyle,part:ComponentImplementationPart):string {
  return `<!doctype html>
<html lang="zh-CN" data-component="${escapeHTML(pattern.id)}" data-style="${style.id}" data-composition="${compositions[style.id]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="${style.id==='dark'?'dark':'light'}">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>${escapeHTML(pattern.name)} · ${style.name}｜内置组件实践</title>
<style>${styleCSS(style)}${part.css??''}</style>
</head>
<body>
<main class="demo-stage" data-component="${escapeHTML(pattern.id)}" data-style="${style.id}" data-composition="${compositions[style.id]}">
${header(pattern,style)}
<section class="demo-panel" aria-labelledby="demo-title">
${part.body}
</section>
<footer class="demo-foot">
  <p><span aria-hidden="true">●</span> 本地离线交互样例：不请求网络、不上传文件、不读取宿主页面；不是官方组件库源码。</p>
  <p>来源性质：内置设计实践（${escapeHTML(pattern.category)}），版本 v${pattern.version}；尺寸与状态需结合实际场景验证。</p>
</footer>
</main>
<script>${part.script}</script>
</body>
</html>`
}

function thumbnail(pattern:ComponentPatternLike,style:ComponentStyle):string {
  return componentThumbnail(pattern,style)
}

function variantDocument(pattern:ComponentPatternLike,style:ComponentStyle,variant:Pick<ComponentVariant,'html'|'implementationHash'>):string {
  return `# ${pattern.name} · ${style.name}

来源：本工作台内置设计实践，原创本地实现，非外部组件库原文结论；尺寸与状态为建议值，需结合实际场景验证。固定实现 hash：${variant.implementationHash}。

${pattern.description}

## 适用边界

- 适用：${pattern.when}
- 不适用：${pattern.avoid}
- 交互角色：${style.id==='clear'?'单栏文档式，适合逐项阅读与核对。':style.id==='soft'?'柔和卡片式，适合多人评审与共创。':'控制台式高密度，适合工程核对与夜间审阅。'}

## 样式 tokens

\`\`\`json
${JSON.stringify(style.tokens,null,2)}
\`\`\`

## 状态

${pattern.states.map(state=>'- '+state).join('\n')}

## 尺寸建议

${pattern.metrics.map(metric=>'- '+metric).join('\n')}

## 交互规则

${pattern.rules.map(rule=>'- '+rule).join('\n')}

## 无障碍

${pattern.accessibility}

## 完整实现 HTML

以下 HTML 是当前风格的可下载独立实现，包含离线 CSS 与本组件真实交互脚本；不依赖网络、父页面或同源存储。

\`\`\`html
${variant.html}
\`\`\`
`
}

const cache=new Map<string,ComponentVariant>()

export function componentVariant(pattern:ComponentPatternLike,styleId:string='clear'):ComponentVariant {
  const style=componentStyles.find(item=>item.id===styleId)
  if(!style){
    const error=new Error('UNKNOWN_COMPONENT_STYLE: '+String(styleId)) as Error&{code?:string}
    error.code='UNKNOWN_COMPONENT_STYLE'
    throw error
  }
  const key=[pattern.id,style.id,pattern.version,pattern.name,pattern.category,pattern.description,pattern.when,pattern.avoid,pattern.states.join('|'),pattern.metrics.join('|'),pattern.rules.join('|'),pattern.accessibility].join('\u0001')
  const cached=cache.get(key)
  if(cached)return cached
  const part=implementation({id:pattern.id,name:pattern.name,description:pattern.description,styleId:style.id})
  const html=shell(pattern,style,part)
  const implementationHash=createHash('sha256').update(html).digest('hex')
  const document=variantDocument(pattern,style,{html,implementationHash})
  const variant:ComponentVariant={styleId:style.id,styleName:style.name,svg:thumbnail(pattern,style),html,document,implementationHash}
  cache.set(key,variant)
  return variant
}
