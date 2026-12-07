/**
 * Workbench visual polish add-on.
 *
 * The host appends these two strings after the base workbench CSS/JS plus the
 * extension, revision and component-library blocks. Keep it declarative: no
 * business state, payloads or API calls live here.
 */

export const workbenchPolishCSS:string=`
/* ==========================================================================
   Polish layer: alignment, responsive layout, form hit areas, motion.
   Loaded last, so overrides below deliberately stay low-specificity.
   ========================================================================== */
:root{
  --wb-ease:cubic-bezier(.2,.7,.3,1);
  --wb-focus-ring:0 0 0 3px rgba(112,82,163,.16);
}

/* ---- Shell: keep one content baseline without touching page rhythm ---- */
main{
  max-width:1560px;
  padding-inline:clamp(14px,2.4vw,36px);
}
.topbar{gap:16px}
.topbar > *{min-width:0}
.breadcrumb{overflow:hidden;text-overflow:ellipsis}
.panel-page,
[data-panel=components],
[data-panel=settings]{padding-top:clamp(22px,2.6vw,34px)}
[data-panel=settings] > .section-head{margin-bottom:20px}
.page-title{gap:24px;margin-bottom:20px}
.page-title > div{min-width:0}
.page-title > :is(.pill,button,a,.actions){flex:0 0 auto;margin-top:4px}
.page-title p{overflow-wrap:anywhere}
.next-step > div{min-width:0}
.next-step strong,.next-step p{overflow-wrap:anywhere}
.section-head{
  flex-wrap:wrap;
  align-items:flex-start;
  row-gap:8px;
}
.section-head > div{min-width:0;flex:1 1 240px}
.section-head > :is(.pill,.muted,button,.actions){flex:0 1 auto;min-width:0}
.section-head > .muted{text-align:right;overflow-wrap:anywhere}
.design-head > div{min-width:0}
.design-head .muted{min-width:0;overflow-wrap:anywhere}

/* ---- Forms: one bottom edge for controls, inline check/radio ---- */
label{min-width:0}
input:not([type=checkbox]):not([type=radio]):not([type=hidden]),
select{
  min-height:38px;
  padding-block:7px;
  transition:border-color .16s var(--wb-ease),box-shadow .16s var(--wb-ease);
}
textarea{
  min-height:42px;
  transition:border-color .16s var(--wb-ease),box-shadow .16s var(--wb-ease);
}
input:not([type=checkbox]):not([type=radio]):not([type=hidden]):focus,
select:focus,
textarea:focus{box-shadow:var(--wb-focus-ring)}
input[type=file]{padding-block:7px;font-size:12px}

.form-row,
.discovery-grid{align-items:end}
.form-row > label,
.discovery-grid > label{
  display:flex;
  flex-direction:column;
  justify-content:flex-end;
  gap:6px;
  min-width:0;
  margin:0;
  line-height:1.6;
}
.form-row > label > :is(input,select,textarea),
.discovery-grid > label > :is(input,select,textarea){margin-top:auto}

.actions,
.matrix-actions{align-items:end;row-gap:10px}
.actions > button,
.actions > a,
.matrix-actions > button,
.matrix-actions > label{max-width:100%}
button{max-width:100%;white-space:normal}

/* Checkbox/radio stay inline and left; the global width:100% rule must not win. */
label:has(> input[type=checkbox]),
label:has(> input[type=radio]){
  display:flex;
  align-items:flex-start;
  gap:8px;
  line-height:1.6;
  font-weight:400;
}
label:has(> input[type=checkbox]) > span,
label:has(> input[type=radio]) > span{
  min-width:0;
  flex:1 1 auto;
  overflow-wrap:anywhere;
}
/* Some labels append the input after the wording; keep the control visually first. */
label:has(> input[type=checkbox]) > input[type=checkbox],
label:has(> input[type=radio]) > input[type=radio]{order:-1}
.check-label{align-items:flex-start}
input[type=checkbox],
input[type=radio],
.revision-workspace input[type=checkbox],
.revision-workspace input[type=radio]{
  display:inline-block;
  width:16px;
  height:16px;
  min-width:16px;
  min-height:16px;
  flex:0 0 auto;
  margin:3px 0 0;
  padding:0;
  vertical-align:middle;
  accent-color:var(--iris);
}

/* ---- Surfaces and card rhythm: gap belongs to the grid, not every child ---- */
.surface{
  min-width:0;
  padding:clamp(16px,1.5vw,22px);
}
.rail-card{padding:17px}
:is(.collect-side,.split,.settings-grid,.collect-bottom,.knowledge-grid,.design-shell,.revision-layout) > .surface + .surface{margin-top:0}
:is(.surface,.question-card,.matrix-row,.design-card,.repo-card,.rail-card,.component-detail,.component-tile,.revision-workspace,.settings-grid,.discovery-panel,.collect-layout,.collect-bottom,.knowledge-grid,.design-shell,.revision-layout,.component-library){min-width:0}
:is(dialog,.skill-row,.discovery-grid,.revision-context,.revision-conversation,.revision-parts,.revision-impact-targets,.question-options,.matrix-field,.matrix-actions,.step-panel,.design-main,.requirement-rail,.component-toolbar,.settings-save){min-width:0}
:is(.skill-row,.discovery-grid,.revision-context,.revision-conversation,.revision-parts,.revision-impact-targets,.question-options,.matrix-field,.matrix-actions,.step-panel,.design-main) > *{min-width:0}
:is(.surface,.question-card,.design-card,.repo-card,.component-detail){overflow-wrap:anywhere}
dialog :is(h1,h2,h3,p,li,small,span,label){overflow-wrap:anywhere}
.collect-side{gap:18px}
.gallery{gap:20px}
.question-list{gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
.matrix-rows{gap:12px}
.design-card .content{padding:18px}

:is(.page-title h1,.section-head h2,.design-head h2,.question-text,.question-reason,.option-chip,.product-detail,.revision-turn,.chat-turn p,.source-text,.repo-card p,.component-detail p,.component-tile-body,.component-intro p,.settings-grid h2,.settings-grid h3,.revision-workspace h2,.revision-workspace h3,.matrix-row label,.hint){overflow-wrap:anywhere}
.component-detail{top:88px}

/* Long tables scroll locally instead of widening the page. */
:is(#implementation,.component-preview,.revision-workspace,.product-detail) table{
  display:block;
  max-width:100%;
  overflow-x:auto;
  overscroll-behavior-inline:contain;
}

/* ---- Navigation and step markers ---- */
nav button{
  position:relative;
  justify-content:flex-start;
  text-align:left;
  transition:background-color .18s var(--wb-ease),color .18s var(--wb-ease),box-shadow .18s var(--wb-ease);
}
.sidebar .nav-icon{flex-shrink:0}
nav button::before{
  content:"";
  position:absolute;
  left:0;
  top:50%;
  width:3px;
  height:20px;
  border-radius:0 2px 2px 0;
  background:var(--iris);
  opacity:0;
  transform:translateY(-50%) scaleY(.4);
  transition:opacity .18s var(--wb-ease),transform .2s var(--wb-ease);
  pointer-events:none;
}
nav button[aria-current]::before{opacity:1;transform:translateY(-50%) scaleY(1)}

.step-tabs button{
  position:relative;
  transition:background-color .18s var(--wb-ease),color .18s var(--wb-ease),box-shadow .18s var(--wb-ease);
}
.step-tabs button::after{
  content:"";
  position:absolute;
  left:12px;
  right:12px;
  bottom:4px;
  height:2px;
  border-radius:2px;
  background:var(--iris);
  opacity:0;
  transform:scaleX(.3);
  transform-origin:left center;
  transition:opacity .18s var(--wb-ease),transform .22s var(--wb-ease);
  pointer-events:none;
}
.step-tabs button[aria-selected=true]::after{opacity:1;transform:scaleX(1)}
.step-index{transition:background-color .18s var(--wb-ease),color .18s var(--wb-ease),transform .18s var(--wb-ease)}
.step-tabs button[aria-selected=true] .step-index{transform:translateY(-1px)}

/* ---- Press / option / link feedback ---- */
button{transition:background-color .16s var(--wb-ease),border-color .16s var(--wb-ease),color .16s var(--wb-ease),box-shadow .16s var(--wb-ease),transform .12s var(--wb-ease)}
button:not(:disabled):not(.link):not(.component-tile):active{transform:translateY(1px) scale(.985)}
button:disabled{transform:none}
.option-chip{
  justify-content:flex-start;
  white-space:normal;
  overflow-wrap:anywhere;
  text-align:left;
  max-width:100%;
  transition:background-color .18s var(--wb-ease),border-color .18s var(--wb-ease),color .18s var(--wb-ease),box-shadow .18s var(--wb-ease),transform .16s var(--wb-ease);
}
.option-chip[aria-pressed=true]{transform:translateY(-1px)}
.option-chip[aria-pressed=true]::before{
  content:"";
  display:inline-block;
  width:6px;
  height:6px;
  margin-right:6px;
  border-radius:50%;
  background:#fff;
  box-shadow:0 0 0 2px rgba(255,255,255,.3);
  vertical-align:2px;
}
.question-card{transition:border-color .18s var(--wb-ease),background-color .18s var(--wb-ease),box-shadow .18s var(--wb-ease)}
.question-options{justify-content:flex-start}

/* Checked / selected confirmation is short and user-triggered only. */
.wb-option-ping{animation:wb-option-ping .26s var(--wb-ease)}
.wb-check-ping{animation:wb-check-ping .24s ease-out}
.wb-step-ping{animation:wb-step-ping .3s var(--wb-ease)}
@keyframes wb-option-ping{
  0%{transform:scale(1)}
  45%{transform:scale(.965)}
  100%{transform:scale(1)}
}
@keyframes wb-check-ping{
  0%{box-shadow:0 0 0 0 rgba(112,82,163,.34)}
  100%{box-shadow:0 0 0 7px rgba(112,82,163,0)}
}
@keyframes wb-step-ping{
  0%{transform:scale(.88)}
  55%{transform:scale(1.08)}
  100%{transform:scale(1)}
}

/* ---- Busy indicator ---- */
#busy:not(:empty){
  display:inline-flex;
  align-items:center;
  gap:7px;
  animation:wb-busy-in .18s var(--wb-ease);
}
#busy:not(:empty)::before{
  content:"";
  width:9px;
  height:9px;
  border:2px solid rgba(112,82,163,.24);
  border-right-color:var(--iris);
  border-radius:50%;
  animation:wb-spin .8s linear infinite;
}
@keyframes wb-busy-in{
  from{opacity:0;transform:translateY(-3px)}
  to{opacity:1;transform:translateY(0)}
}
@keyframes wb-spin{to{transform:rotate(360deg)}}

/* ---- Dialogs: fit the viewport, animate once when opened, not on polling ---- */
dialog{
  width:min(94vw,1600px);
  max-width:calc(100vw - 24px);
  max-height:min(92vh,1000px);
  padding:clamp(16px,2vw,24px);
  overflow:auto;
  box-shadow:0 24px 70px rgba(30,24,42,.22);
}
dialog::backdrop{background:rgba(30,24,42,.62)}
dialog[open]{animation:wb-dialog-in .22s var(--wb-ease)}
dialog[open]::backdrop{animation:wb-backdrop-in .22s ease-out}
dialog .section-head{flex-wrap:wrap}
dialog .section-head > button{margin-left:auto}
dialog img{max-width:100%;height:auto}
#image-dialog img{max-height:72vh;width:auto;margin:12px auto 0;object-fit:contain}
@keyframes wb-dialog-in{
  from{opacity:0;transform:translateY(10px) scale(.985)}
  to{opacity:1;transform:translateY(0) scale(1)}
}
@keyframes wb-backdrop-in{
  from{opacity:0}
  to{opacity:1}
}

/* ---- Tablet: horizontal shell, six nav cells, never 5 + 1 ---- */
@media(max-width:900px){
  body{grid-template-columns:minmax(0,1fr)}
  .sidebar{
    position:static;
    height:auto;
    display:grid;
    grid-template-columns:auto minmax(0,1fr);
    align-items:center;
    gap:10px 16px;
    padding:12px clamp(12px,2.2vw,20px);
    border-right:0;
    border-bottom:1px solid var(--line);
  }
  .brand{padding:0}
  .nav-label,.aside-bottom{display:none}
  nav{grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
  nav button{
    justify-content:flex-start;
    text-align:left;
    gap:6px;
    min-height:42px;
    padding:6px 4px;
    font-size:11px;
    white-space:nowrap;
  }
  nav button::before{
    left:8px;
    top:auto;
    bottom:4px;
    width:18px;
    height:3px;
    border-radius:2px;
    transform:scaleX(.4);
  }
  nav button[aria-current]::before{transform:scaleX(1)}
  .nav-icon{width:20px;height:20px}
  .nav-icon svg{width:15px;height:15px}
  .topbar{min-height:64px}
  .page-title{gap:20px}
}

/* ---- Phone: three nav columns x two rows, one-column controls ---- */
@media(max-width:600px){
  .sidebar{grid-template-columns:minmax(0,1fr);gap:8px;padding:10px 12px}
  nav{grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(42px,auto)}
  nav button{min-height:42px;padding:6px 8px;gap:4px;font-size:11px}
  .nav-icon{display:none}
  main{padding-inline:14px}
  .page-title{display:block}
  .page-title > :is(.pill,button,.actions){margin-top:10px}
  .page-title .pill{margin-top:10px}
  .section-head > .muted{text-align:left}
  .form-row,
  .discovery-grid,
  .settings-grid,
  .settings-routes,
  .prompt-grid,
  .skill-row,
  .drama-shots,
  .matrix-row{grid-template-columns:minmax(0,1fr)}
  .matrix-row .matrix-dimension,
  .matrix-row .matrix-priority,
  .matrix-row .matrix-status,
  .matrix-row .remove-row,
  .matrix-row .matrix-field{grid-column:1}
  .matrix-row .remove-row{grid-row:auto;justify-self:start}
  .toolbar{display:grid;grid-template-columns:minmax(0,1fr)}
  .toolbar :is(input,select,button){min-width:0}
  .step-tabs{grid-template-columns:minmax(0,1fr);gap:4px}
  .step-tabs button::after{display:none}
  .step-tabs small{display:none}
  .knowledge-grid{grid-template-columns:minmax(0,1fr)}
  .question-list{grid-template-columns:minmax(0,1fr)}
  .question-card{padding:14px}
  .rail-card{padding:14px}
  .question-options{gap:6px}
  .option-chip{flex:1 1 auto;justify-content:flex-start}
  .actions > button{flex:1 1 auto}
  .pagination{flex-wrap:wrap}
  .settings-save{padding:14px}
  .skill-row{gap:8px}
  .component-toolbar{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
  .component-toolbar > span{padding:0;white-space:normal}
  .component-grid{grid-template-columns:minmax(0,1fr)}
  .revision-tabs button{flex:1 1 0;padding:10px 6px;font-size:12px}
  dialog{max-height:94vh;padding:16px}
  #image-dialog img{max-height:66vh}
}

@media(min-width:1800px){
  main{max-width:1600px}
}

/* Reduced motion: all polish motion is additive, so switch it off wholesale. */
@media(prefers-reduced-motion:reduce){
  body,
  body *,
  body *::before,
  body *::after,
  dialog::backdrop{
    animation:none!important;
    transition:none!important;
    scroll-behavior:auto!important;
  }
}
`

/**
 * Native browser JS. Uses event delegation only: the host's view(),
 * setDesignStep() and refresh() functions are never wrapped or replaced.
 */
export const workbenchPolishScript:string=String.raw`
(()=>{
  const root=document.documentElement;
  root.classList.add('wb-polish');
  const reduce=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
  const canAnimate=()=>!reduce||!reduce.matches;
  let pageAnim=null,stepAnim=null,lastPanel='',lastStep='',scheduled=false;

  function stop(animation){
    if(!animation)return;
    try{animation.cancel()}catch(error){}
  }
  function play(el,offset,duration){
    if(!el||!canAnimate())return null;
    try{
      return el.animate(
        [{opacity:.01,transform:'translateY('+offset+'px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:duration,easing:'cubic-bezier(.2,.7,.3,1)'}
      );
    }catch(error){return null}
  }
  function pageIn(el){
    stop(pageAnim);
    const animation=play(el,7,190);
    pageAnim=animation;
    if(animation)animation.finished.catch(()=>{}).then(()=>{if(pageAnim===animation)pageAnim=null});
  }
  function stepIn(el){
    stop(stepAnim);
    const animation=play(el,5,150);
    stepAnim=animation;
    if(animation)animation.finished.catch(()=>{}).then(()=>{if(stepAnim===animation)stepAnim=null});
  }
  function ping(el,className){
    if(!el||!canAnimate())return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    window.setTimeout(()=>el.classList.remove(className),360);
  }
  function pingStepTab(){
    if(!canAnimate())return;
    const index=document.querySelector('[data-design-step][aria-selected="true"] .step-index');
    ping(index,'wb-step-ping');
  }
  function visiblePanel(){
    return document.querySelector('[data-panel]:not([hidden])');
  }
  function visibleStep(){
    return document.querySelector('[data-step-panel]:not([hidden])');
  }
  function sync(animate){
    const panel=visiblePanel(),step=visibleStep();
    const panelKey=panel&&panel.dataset.panel?panel.dataset.panel:'';
    const stepKey=step&&step.dataset.stepPanel?step.dataset.stepPanel:'';
    const panelChanged=Boolean(panelKey&&panelKey!==lastPanel);
    const stepChanged=Boolean(stepKey&&stepKey!==lastStep);
    if(animate&&canAnimate()){
      /* One transition per click: if the whole panel changed, do not double-fade its step child. */
      if(panelChanged){
        stop(stepAnim);
        stepAnim=null;
        pageIn(panel);
      }else if(stepChanged)stepIn(step);
      if(stepChanged)pingStepTab();
    }
    lastPanel=panelKey;
    lastStep=stepKey;
  }
  function syncSoon(){
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;sync(true)});
  }
  function quietSync(){requestAnimationFrame(()=>sync(false))}

  document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target:null;
    if(!target)return;
    if(target.closest('[data-view],[data-jump],[data-design-step]'))syncSoon();
    const chip=target.closest('.option-chip');
    const card=chip?chip.closest('.question-card'):null;
    const questionId=card&&card.dataset.questionId?card.dataset.questionId:'';
    if(questionId){
      /* The answer chips are re-rendered by the host; mark the new selected chip next frame. */
      requestAnimationFrame(()=>{
        const cards=document.querySelectorAll('.question-card[data-question-id]');
        for(const item of cards){
          if(item.dataset.questionId!==questionId)continue;
          ping(item.querySelector('.option-chip[aria-pressed="true"]'),'wb-option-ping');
          break;
        }
      });
    }
  },true);

  document.addEventListener('change',event=>{
    const input=event.target;
    if(input instanceof HTMLInputElement&&(input.type==='checkbox'||input.type==='radio')){
      ping(input,'wb-check-ping');
    }
  },true);

  window.addEventListener('hashchange',syncSoon);
  window.addEventListener('pageshow',quietSync);

  if(reduce){
    const onReduceChange=()=>{
      if(!reduce.matches)return;
      stop(pageAnim);
      stop(stepAnim);
      pageAnim=null;
      stepAnim=null;
      sync(false);
    };
    if(typeof reduce.addEventListener==='function')reduce.addEventListener('change',onReduceChange);
    else if(typeof reduce.addListener==='function')reduce.addListener(onReduceChange);
  }

  /* Establish the initial panel/step without replaying an entrance animation. */
  quietSync();
})();
`
