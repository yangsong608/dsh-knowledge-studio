/**
 * Workbench system layer.
 *
 * Appended after the base, extension, component, revision and polish styles.
 * It is intentionally declarative: no DOM, state or API behaviour lives here.
 * The visual direction is a warm neutral design-tool workspace: graphite text,
 * white working surfaces, grey navigation and one teal action colour.
 */
export const workbenchSystemCSS:string=`
/* ==========================================================================
   1. Tokens and browser surfaces
   ========================================================================== */
:root{
  color-scheme:light;
  font:14px/1.55 "PingFang SC","Noto Sans SC","Helvetica Neue","Microsoft YaHei",system-ui,sans-serif;
  color:#23221f;
  background:#f5f3ef;

  --ws-canvas:#f5f3ef;
  --ws-nav:#efede8;
  --ws-surface:#ffffff;
  --ws-subtle:#faf9f6;
  --ws-subtle-strong:#f3f1ec;
  --ws-ink:#23221f;
  --ws-ink-soft:#4c4942;
  --ws-muted:#66625a;
  --ws-line:#ddd9d0;
  --ws-line-strong:#c6c1b6;
  --ws-accent:#0f6b63;
  --ws-accent-hover:#0a554e;
  --ws-accent-soft:#e8f2ef;
  --ws-accent-line:#bfd9d2;
  --ws-accent-ink:#0b5c55;
  --ws-warn:#7a5219;
  --ws-warn-soft:#fff7e8;
  --ws-warn-line:#d9b77a;
  --ws-danger:#9a323d;
  --ws-danger-soft:#fdf0f1;
  --ws-danger-line:#e4bfc4;
  --ws-nav-width:204px;
  --ws-topbar:56px;
  --ws-radius:8px;
  --ws-ease:cubic-bezier(.2,.65,.3,1);
  --ws-shadow:none;

  /* Legacy aliases keep extension and revision CSS inside the same world. */
  --canvas:var(--ws-canvas);
  --surface:var(--ws-surface);
  --surface-soft:var(--ws-subtle);
  --ink:var(--ws-ink);
  --muted:var(--ws-muted);
  --line:var(--ws-line);
  --line-strong:var(--ws-line-strong);
  --border:var(--ws-line);
  --iris:var(--ws-accent);
  --iris-dark:var(--ws-accent-hover);
  --iris-soft:var(--ws-accent-soft);
  --teal:var(--ws-accent);
  --teal-soft:var(--ws-accent-soft);
  --warn:var(--ws-warn);
  --warn-soft:var(--ws-warn-soft);
  --danger:var(--ws-danger);
  --danger-soft:var(--ws-danger-soft);
  --shadow:var(--ws-shadow);
  --radius:var(--ws-radius);
  --wb-focus-ring:0 0 0 3px rgba(15,107,99,.16);
}
*{box-sizing:border-box}
html{
  background:var(--ws-canvas);
  -webkit-text-size-adjust:100%;
  scrollbar-color:var(--ws-line-strong) transparent;
  scrollbar-width:thin;
}
body{
  margin:0;
  min-height:100vh;
  display:grid;
  grid-template-columns:var(--ws-nav-width) minmax(0,1fr);
  background:var(--ws-canvas);
  color:var(--ws-ink);
  font-size:14px;
  line-height:1.55;
}
::selection{background:rgba(15,107,99,.18);color:var(--ws-ink)}
:where(a){color:var(--ws-accent);text-decoration-thickness:1px;text-underline-offset:2px}
:where(a):hover{color:var(--ws-accent-hover)}
:where(button,input,textarea,select){font:inherit}
button:focus-visible,
a:focus-visible,
input:focus-visible,
textarea:focus-visible,
select:focus-visible,
summary:focus-visible,
[tabindex]:focus-visible{
  outline:2px solid var(--ws-accent);
  outline-offset:2px;
}
input:not([type=checkbox]):not([type=radio]):focus-visible,
select:focus-visible,
textarea:focus-visible{outline-offset:1px}
[hidden]{display:none!important}
img{max-width:100%}
hr{border:0;border-top:1px solid var(--ws-line);margin:24px 0}
p{margin:8px 0;max-width:74ch}
small,.hint,.muted{font-size:12px;line-height:1.6;color:var(--ws-muted)}
h1,h2,h3,h4{color:var(--ws-ink);letter-spacing:-.012em}
h1{font-size:22px;line-height:1.35;font-weight:650;margin:0 0 4px}
h2{font-size:17px;line-height:1.4;font-weight:650;margin:0 0 8px}
h3{font-size:14px;line-height:1.5;font-weight:600;margin:14px 0 6px}
h4{font-size:13px;line-height:1.5;font-weight:600;margin:12px 0 4px}
code,kbd,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
code,kbd{font-size:.9em;background:var(--ws-subtle-strong);border:1px solid var(--ws-line);border-radius:4px;padding:1px 4px}
pre{overflow:auto;padding:12px 14px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
mark{background:#fff0b8;color:var(--ws-ink)}
summary{cursor:pointer;color:var(--ws-ink);font-weight:600}
summary::marker{color:var(--ws-muted)}
table{width:100%;max-width:100%;border-collapse:collapse;font-size:12px}
th,td{padding:8px 10px;text-align:left;vertical-align:top;border-bottom:1px solid var(--ws-line)}
th{font-weight:600;color:var(--ws-ink-soft);background:var(--ws-subtle)}
caption{text-align:left;padding:0 0 6px;color:var(--ws-muted);font-size:12px}

/* ==========================================================================
   2. Shell and navigation
   ========================================================================== */
.sidebar{
  position:sticky;
  top:0;
  align-self:start;
  height:100vh;
  height:100dvh;
  display:flex;
  flex-direction:column;
  align-items:stretch;
  gap:14px;
  min-width:0;
  padding:20px 14px 16px;
  overflow-y:auto;
  border-right:1px solid var(--ws-line);
  background:var(--ws-nav);
  background-image:none;
}
.brand{
  display:flex;
  align-items:center;
  gap:9px;
  padding:2px 7px 8px;
  color:var(--ws-ink);
  text-decoration:none;
}
.brand:hover{color:var(--ws-ink)}
.brand-mark{
  display:grid;
  place-items:center;
  flex:0 0 28px;
  width:28px;
  height:28px;
  border-radius:6px;
  background:var(--ws-ink);
  color:#fff;
  font-size:14px;
  font-weight:700;
  box-shadow:none;
}
.brand-word{display:flex;flex-direction:column;font-size:17px;font-weight:650;letter-spacing:.02em;line-height:1.2}
.brand-word small{margin-top:2px;font-size:10px;font-weight:400;letter-spacing:.02em;color:var(--ws-muted)}
.nav-label{display:none}
.project-picker{
  display:grid;
  gap:4px;
  margin:0 4px 2px;
  color:var(--ws-muted);
  font-size:11px;
  font-weight:500;
  line-height:1.3;
  white-space:normal;
}
.project-picker select{
  width:100%;
  min-height:32px;
  margin:0;
  padding:5px 8px;
  border-color:var(--ws-line);
  background-color:var(--ws-surface);
  font-size:12px;
}
.sidebar nav{display:grid;gap:2px;min-width:0}
.nav-group-label{
  display:block;
  margin:12px 8px 3px;
  color:var(--ws-muted);
  font-size:11px;
  font-weight:600;
  letter-spacing:.06em;
  line-height:1.4;
}
.sidebar nav .nav-group-label:first-of-type{margin-top:2px}
.sidebar nav button{
  display:flex;
  align-items:center;
  gap:8px;
  width:100%;
  min-height:36px;
  padding:7px 9px;
  border:1px solid transparent;
  border-radius:6px;
  background:transparent;
  color:var(--ws-ink-soft);
  font-size:13px;
  font-weight:500;
  text-align:left;
  box-shadow:none;
}
.sidebar nav button:hover{background:rgba(255,255,255,.64);color:var(--ws-ink)}
.sidebar nav button[aria-current]{
  border-color:var(--ws-line);
  background:var(--ws-surface);
  color:var(--ws-ink);
  font-weight:650;
  box-shadow:none;
}
.sidebar nav button[aria-current] .nav-icon{
  border-color:var(--ws-accent-line);
  background:var(--ws-accent-soft);
  color:var(--ws-accent);
}
.nav-icon{
  display:grid;
  place-items:center;
  flex:0 0 20px;
  width:20px;
  height:20px;
  border:1px solid transparent;
  border-radius:4px;
  background:transparent;
  color:var(--ws-muted);
}
.nav-icon svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.aside-bottom{
  margin-top:auto;
  padding:12px 8px 0;
  border-top:1px solid var(--ws-line);
  color:var(--ws-muted);
  font-size:11px;
  line-height:1.6;
}
.aside-bottom p{margin:5px 0;max-width:none}
.aside-bottom a{color:var(--ws-ink-soft);text-decoration-color:var(--ws-line-strong)}
.dot{display:inline-block;width:6px;height:6px;margin-right:5px;border-radius:50%;background:var(--ws-accent)}

main{
  width:100%;
  min-width:0;
  max-width:none;
  margin:0;
  padding:0 clamp(16px,2.4vw,32px);
}
.topbar{
  position:sticky;
  top:0;
  z-index:8;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
  min-height:var(--ws-topbar);
  padding:0;
  border-bottom:1px solid var(--ws-line);
  background:rgba(245,243,239,.97);
  backdrop-filter:none;
}
.topbar>*{min-width:0}
.breadcrumb{
  min-width:0;
  color:var(--ws-muted);
  font-size:12px;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}
.breadcrumb span{margin:0 7px;color:#918c82}
.breadcrumb b{color:var(--ws-ink);font-weight:600}
.project-current{display:flex;align-items:center;gap:8px;min-width:0;max-width:52%;margin-left:auto;font-size:12px;color:var(--ws-muted)}
.project-current strong{
  min-width:0;
  max-width:34vw;
  color:var(--ws-ink);
  font-weight:600;
  overflow-wrap:anywhere;
}
.project-current-label{padding:0;border:0;background:transparent;color:var(--ws-muted);font-size:11px}
.topbar .project-picker{display:flex;align-items:center;gap:8px;margin:0;font-size:12px;white-space:nowrap}
.topbar .project-picker select{width:210px;margin:0}
#notice{
  margin:16px 0 0;
  padding:11px 14px;
  border:1px solid var(--ws-warn-line);
  border-radius:var(--ws-radius);
  background:var(--ws-warn-soft);
  color:var(--ws-warn);
  font-size:13px;
  overflow-wrap:anywhere;
}
#busy{
  position:fixed;
  right:24px;
  bottom:24px;
  top:auto;
  z-index:30;
  padding:5px 9px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-surface);
  color:var(--ws-accent);
  font-size:12px;
  box-shadow:none;
}
#busy:empty{display:none}
footer{display:flex;flex-wrap:wrap;gap:8px;margin:32px 0 24px;color:var(--ws-muted);font-size:12px}

/* ==========================================================================
   3. Page rhythm, surfaces and controls
   ========================================================================== */
.panel-page,
[data-panel=components],
[data-panel=settings]{min-width:0;padding:24px 0 40px}
.page-title{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:16px;
  min-width:0;
  margin:0 0 24px;
}
.page-title>div{min-width:0}
.page-title .eyebrow{display:none}
.page-title h1{font-size:22px;line-height:1.3;font-weight:650;margin:0}
.page-title p{max-width:72ch;margin:4px 0 0;color:var(--ws-muted);font-size:14px;overflow-wrap:anywhere}
.page-title>:is(.pill,button,.actions){flex:0 0 auto;margin-top:3px}
.section-head{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:12px 16px;
  flex-wrap:wrap;
  margin:0 0 14px;
}
.section-head>div{min-width:0;flex:1 1 240px}
.section-head h2{margin-bottom:0;font-size:17px}
.section-head .eyebrow{margin-bottom:2px}
.section-head>:is(.pill,.muted,button,.actions){flex:0 1 auto;min-width:0}
.section-head>.muted{text-align:right;overflow-wrap:anywhere}
.eyebrow{
  margin:0 0 4px;
  color:var(--ws-muted);
  font-size:12px;
  font-weight:500;
  letter-spacing:0;
  line-height:1.4;
  text-transform:none;
}
.surface{
  min-width:0;
  padding:24px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
  box-shadow:none;
}
.surface+.surface{margin-top:16px}
.surface h2{margin-top:0}
.surface h2:first-child,.surface h3:first-child{margin-top:0}
.divider{height:1px;margin:20px 0;background:var(--ws-line)}
.empty{color:var(--ws-muted);line-height:1.7}
.pill{
  display:inline-flex;
  align-items:center;
  gap:5px;
  max-width:100%;
  min-height:24px;
  padding:2px 8px;
  border:1px solid var(--ws-line);
  border-radius:4px;
  background:var(--ws-subtle);
  color:var(--ws-muted);
  font-size:12px;
  line-height:1.5;
  white-space:nowrap;
}
.tag{
  display:inline-flex;
  align-items:center;
  min-height:22px;
  margin:0 5px 3px 0;
  padding:1px 6px;
  border:1px solid var(--ws-line);
  border-radius:4px;
  background:var(--ws-subtle);
  color:var(--ws-ink-soft);
  font-size:11px;
  line-height:1.5;
}
.split{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);gap:24px;align-items:start}
.form-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}
.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:16px 0}
.actions label{margin:0}
.actions .hint{margin:0;flex:1 1 220px}
.inline-field{display:inline-flex;flex-direction:column;gap:4px;margin:0;min-width:140px}
.toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px;margin:0 0 16px}
.toolbar input{flex:2 1 220px;min-width:150px;margin:0}
.toolbar select{flex:1 1 120px;min-width:105px;margin:0}
.pagination{display:flex;align-items:center;justify-content:center;gap:12px;margin:16px 0}
.muted,.hint{color:var(--ws-muted)}
.hint{margin-top:8px;overflow-wrap:anywhere}

label{display:block;min-width:0;margin:13px 0;color:var(--ws-ink-soft);font-size:12px;font-weight:500;line-height:1.5}
input:not([type=checkbox]):not([type=radio]),
textarea,
select{
  display:block;
  width:100%;
  min-height:36px;
  margin-top:5px;
  padding:7px 9px;
  border:1px solid var(--ws-line-strong);
  border-radius:6px;
  background:var(--ws-surface);
  color:var(--ws-ink);
  font-size:13px;
  line-height:1.5;
  transition:border-color .15s var(--ws-ease),box-shadow .15s var(--ws-ease);
}
textarea{min-height:64px;resize:vertical;line-height:1.6}
input::placeholder,textarea::placeholder{color:var(--ws-muted);opacity:1}
input:not([type=checkbox]):not([type=radio]):focus,
textarea:focus,
select:focus{
  border-color:var(--ws-accent);
  box-shadow:var(--wb-focus-ring);
  outline:2px solid var(--ws-accent);
  outline-offset:1px;
}
input[type=checkbox],input[type=radio]{
  display:inline-block;
  flex:0 0 auto;
  width:16px;
  height:16px;
  margin:0;
  accent-color:var(--ws-accent);
  vertical-align:middle;
}
.check-label{display:flex;align-items:flex-start;gap:8px;font-weight:400}
.check-label input{margin-top:3px}
label:has(> input[type=checkbox]),
label:has(> input[type=radio]){display:flex;align-items:flex-start;gap:8px;font-weight:400}
label:has(> input[type=checkbox])>span,
label:has(> input[type=radio])>span{min-width:0;flex:1 1 auto;overflow-wrap:anywhere}
input[type=file]{padding:5px 7px;font-size:12px}

button{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  max-width:100%;
  min-height:34px;
  padding:6px 12px;
  border:1px solid transparent;
  border-radius:6px;
  background:var(--ws-accent);
  color:var(--host-on-accent,#fff);
  font-size:13px;
  font-weight:600;
  line-height:1.4;
  text-align:center;
  white-space:normal;
  cursor:pointer;
  box-shadow:none;
  transition:background-color .14s var(--ws-ease),border-color .14s var(--ws-ease),color .14s var(--ws-ease);
}
button:hover{background:var(--ws-accent-hover);color:var(--host-on-accent,#fff)}
button:disabled{opacity:.55;cursor:not-allowed}
button.secondary{border-color:var(--ws-line-strong);background:var(--ws-surface);color:var(--ws-ink-soft)}
button.secondary:hover{border-color:#aaa59a;background:var(--ws-subtle);color:var(--ws-ink)}
button.quiet{border-color:transparent;background:transparent;color:var(--ws-accent);padding-inline:6px}
button.quiet:hover{background:var(--ws-accent-soft);color:var(--ws-accent-hover)}
button.danger{border-color:var(--ws-danger-line);background:var(--ws-surface);color:var(--ws-danger)}
button.danger:hover{background:var(--ws-danger-soft);color:var(--ws-danger)}
button.link{
  display:inline;
  width:auto;
  min-height:0;
  max-width:none;
  margin:0;
  padding:0;
  border:0;
  border-radius:0;
  background:transparent;
  color:var(--ws-ink);
  font-size:14px;
  font-weight:600;
  line-height:1.5;
  text-align:left;
  white-space:normal;
  box-shadow:none;
}
button.link:hover{background:transparent;color:var(--ws-accent-hover);text-decoration:underline;text-underline-offset:2px}

/* Compact horizontal tabs for collection and settings. */
.workspace-tabs{
  display:flex;
  align-items:stretch;
  gap:2px;
  max-width:100%;
  margin:0 0 20px;
  padding:0;
  border:0;
  border-bottom:1px solid var(--ws-line);
  border-radius:0;
  background:transparent;
  overflow:visible;
}
.workspace-tabs button{
  min-height:38px;
  padding:7px 12px;
  border:0;
  border-bottom:2px solid transparent;
  border-radius:0;
  background:transparent;
  color:var(--ws-muted);
  font-size:13px;
  font-weight:500;
  white-space:nowrap;
  box-shadow:none;
}
.workspace-tabs button:hover{background:var(--ws-subtle);color:var(--ws-ink)}
.workspace-tabs button[aria-selected=true]{
  border-bottom-color:var(--ws-accent);
  background:transparent;
  color:var(--ws-ink);
  font-weight:650;
}
#collect-tabs,#settings-tabs{margin-bottom:24px}

/* ==========================================================================
   4. Collection
   ========================================================================== */
.next-step{
  display:flex;
  align-items:flex-start;
  justify-content:space-between;
  gap:16px;
  margin:0 0 16px;
  padding:12px 16px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-subtle);
  background-image:none;
  box-shadow:none;
}
.next-step>div{min-width:0}
.next-step-label{display:inline-block;margin-bottom:2px;color:var(--ws-accent);font-size:11px;font-weight:650;letter-spacing:.02em;line-height:1.4}
.next-step strong{display:block;margin:0;color:var(--ws-ink);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.next-step p{max-width:none;margin:2px 0 0;color:var(--ws-muted);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.next-step .quiet{align-self:center;flex:0 0 auto}
.collect-layout{
  display:grid;
  grid-template-columns:minmax(0,1fr) minmax(280px,340px);
  gap:24px;
  align-items:start;
  min-width:0;
}
.collection-guide{
  position:sticky;
  top:72px;
  min-width:0;
  padding:24px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-subtle);
}
.collection-guide h2{margin:0 0 10px;font-size:16px}
.collection-guide ol{display:grid;gap:14px;margin:16px 0;padding:0;list-style:none}
.collection-guide li{position:relative;min-width:0;padding-left:28px}
.collection-guide li::before{
  content:attr(data-step);
  position:absolute;
  left:0;
  top:1px;
  display:grid;
  place-items:center;
  width:20px;
  height:20px;
  border:1px solid var(--ws-accent-line);
  border-radius:4px;
  background:var(--ws-accent-soft);
  color:var(--ws-accent-ink);
  font-size:11px;
  font-weight:650;
}
.collection-guide li:nth-child(1)::before{content:"1"}
.collection-guide li:nth-child(2)::before{content:"2"}
.collection-guide li:nth-child(3)::before{content:"3"}
.collection-guide li strong{display:block;font-size:13px;font-weight:600}
.collection-guide li p{margin:1px 0 0;color:var(--ws-muted);font-size:12px;overflow-wrap:anywhere}
.collection-guide button{width:100%;margin-top:2px}
.collect-side{display:grid;gap:16px;min-width:0}
.collect-side .surface+.surface{margin-top:0}
.collect-bottom{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:start;margin-top:24px}
.collect-bottom>.surface+#draft-list{margin-top:0}
[data-collect-panel]{min-width:0}
.source-panel{padding:0;background:var(--ws-surface)}
.source-panel>summary{padding:12px 20px;color:var(--ws-ink);font-size:13px;font-weight:600;list-style-position:inside}
.source-panel[open]>summary{border-bottom:1px solid var(--ws-line);background:var(--ws-subtle)}
.source-panel>:not(summary){margin-right:20px;margin-left:20px}
.source-panel>.section-head{margin-top:16px}
.source-panel> :last-child{margin-bottom:20px}
.source-panel .source-text{margin-top:12px}
.source-text{
  max-height:55vh;
  overflow:auto;
  margin-top:12px;
  padding:12px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-subtle);
  color:var(--ws-ink-soft);
  font:13px/1.8 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  white-space:pre-wrap;
  overflow-wrap:anywhere;
}
.source-text.empty{padding:22px 14px;color:var(--ws-muted);font-family:inherit}
#source-title{margin:14px 0 0;font-size:15px}
.discovery-panel{margin:0}
.discovery-grid{display:grid;grid-template-columns:minmax(0,1.5fr) repeat(3,minmax(94px,.7fr));gap:12px;align-items:end}
.discovery-grid label{margin:0}
.discovery-grid>label> :is(input,select,textarea){margin-top:auto}
.discovery-jobs{margin-top:12px}
.discovery-job{padding:12px 0;border-top:1px solid var(--ws-line)}
.discovery-job:first-child{border-top:0}
.direction-tag{display:inline-block;margin:2px 5px 2px 0;padding:1px 6px;border:1px solid var(--ws-line);border-radius:4px;background:var(--ws-subtle);color:var(--ws-ink-soft);font-size:11px}
.discovery-result{padding:10px 0;border-top:1px solid var(--ws-line)}
.discovery-result:first-child{border-top:0}
.discovery-url{overflow-wrap:anywhere;font-size:12px}
.discovery-repos{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px}
.repo-card{min-width:0;padding:12px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
.repo-card p{margin:3px 0;font-size:12px;overflow-wrap:anywhere}
.step-strip{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.step{padding:1px 7px;border:1px solid var(--ws-line);border-radius:4px;background:var(--ws-subtle);color:var(--ws-muted);font-size:11px}
.step.done{border-color:var(--ws-accent-line);background:var(--ws-accent-soft);color:var(--ws-accent-ink)}
.step.active{border-color:var(--ws-line-strong);background:var(--ws-surface);color:var(--ws-ink)}
.list>article{padding:12px 0;border-bottom:1px solid var(--ws-line)}
.list>article:first-child{padding-top:0}
.list>article:last-child{border-bottom:0}
.list p{margin:4px 0;color:var(--ws-muted);font-size:12px}
.list button.link{margin:2px 0;font-size:13px}
.draft-card{margin-top:12px}
.draft-card .surface{margin-top:8px}

/* ==========================================================================
   5. Knowledge: list + reading area
   ========================================================================== */
.knowledge-grid{
  display:grid;
  grid-template-columns:minmax(220px,280px) minmax(0,1fr);
  gap:24px;
  margin-top:0;
  align-items:start;
}
.knowledge-grid>div{min-width:0}
#cards{min-height:300px;padding:16px}
#card-detail{
  position:sticky;
  top:72px;
  max-height:calc(100dvh - 88px);
  overflow:auto;
  padding:24px;
}
#card-detail h2{margin-top:0;font-size:20px}
.card-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;margin-top:12px}
.card-evidence{min-width:0;padding-left:24px;border-left:1px solid var(--ws-line)}
.card-evidence .source-text{max-height:560px;margin-top:8px}
.card-evidence .hint{margin:3px 0 6px;overflow-wrap:anywhere}
#card-detail .tag{margin-top:0}
#card-detail .pagination{margin-top:12px}
.knowledge-grid #cards button.link{text-align:left;white-space:normal}

/* ==========================================================================
   6. Projects: directory and reading/editing columns
   ========================================================================== */
#project-directory{display:grid;gap:8px;margin:0 0 24px;min-width:0}
#project-directory:empty{display:none}
.project-entry{
  display:grid;
  grid-template-columns:minmax(0,1fr) auto;
  align-items:center;
  gap:16px;
  min-width:0;
  width:100%;
  padding:16px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
  color:var(--ws-ink);
  text-align:left;
  box-shadow:none;
}
button.project-entry{font-weight:400}
.project-entry:hover{border-color:var(--ws-line-strong);background:var(--ws-subtle);color:var(--ws-ink)}
.project-entry[aria-current],.project-entry[data-current=true],.project-entry[data-active=true]{border-color:var(--ws-accent-line);background:var(--ws-accent-soft)}
.project-entry h3,.project-entry strong{display:block;min-width:0;margin:0;color:var(--ws-ink);font-size:14px;font-weight:650;overflow-wrap:anywhere}
.project-entry p,.project-entry small,.project-entry .hint{display:block;margin:3px 0 0;color:var(--ws-muted);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.project-entry> :is(button,.actions,.project-entry-actions){
  display:flex;
  align-items:center;
  gap:8px;
  flex-wrap:wrap;
  justify-self:end;
}
.project-overview-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 12px}
.project-overview-head h2{margin:0 auto 0 0;font-size:17px}
#project-overview{min-width:0}
#project-editor{padding:0;background:var(--ws-surface)}
#project-editor>summary{padding:13px 20px;font-size:13px;font-weight:600;list-style-position:inside}
#project-editor[open]>summary{border-bottom:1px solid var(--ws-line);background:var(--ws-subtle)}
#project-editor> :not(summary){margin-right:20px;margin-left:20px}
#project-editor> :last-child{margin-bottom:20px}
#project-editor .section-head{margin-top:16px}
#project-overview>.surface{padding:24px}
#project-overview .advanced-editor{margin-top:16px;padding:0;background:var(--ws-subtle)}
#project-overview .advanced-editor>summary{padding:12px 16px}
#project-overview .advanced-editor> :not(summary){margin-right:16px;margin-left:16px}
#project-overview .advanced-editor> :last-child{margin-bottom:16px}
#project-assets .empty{min-height:120px}
#capability-state p{margin:4px 0;font-size:12px;overflow-wrap:anywhere}
#project-status{overflow-wrap:anywhere}

/* ==========================================================================
   7. Design workflow
   ========================================================================== */
.design-shell{display:block;min-width:0}
.design-main{width:100%;min-width:0}
#requirement-browser:not([open]){display:none}
#requirement-browser[open]{
  display:grid;
  position:fixed;
  inset:0;
  grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:16px;
  width:min(900px,94vw);
  max-height:88vh;
  margin:auto;
  padding:20px;
  overflow:auto;
  border:1px solid var(--ws-line-strong);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
  box-shadow:0 18px 48px rgba(35,32,26,.18);
}
#requirement-browser::backdrop{background:rgba(35,32,26,.48)}
#requirement-browser .rail-card{margin:0;padding:16px;box-shadow:none}
#requirement-browser .rail-card+.rail-card{margin-top:0}
.requirement-rail{min-width:0}
.rail-card{padding:16px}
.rail-card .eyebrow{margin-bottom:8px;font-size:11px;color:var(--ws-muted)}
.rail-card form{margin:0}
.rail-card form label:first-child{margin-top:0}
.design-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
.design-head>div{min-width:0}
.design-head h2{margin:0;font-size:22px;line-height:1.35;overflow-wrap:anywhere}
.design-head .muted{max-width:280px;font-size:12px;text-align:right;overflow-wrap:anywhere}
.session-management{display:none}
.design-shell.has-session .session-management{display:inline-flex}
.session-list{max-height:240px;overflow:auto;scrollbar-gutter:stable}
.session-item{padding:8px 0!important}
.session-item.active{border-left:1px solid var(--ws-accent);padding-left:9px!important}
.session-item button.link{font-size:13px}
.job-list article{padding:7px 0!important}
.job-list p{font-size:11px}
.step-tabs{
  display:flex;
  align-items:stretch;
  gap:4px;
  max-width:100%;
  margin:0 0 16px;
  padding:4px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-subtle-strong);
  box-shadow:none;
}
.step-tabs button{
  display:flex;
  align-items:center;
  justify-content:flex-start;
  gap:7px;
  flex:1 1 0;
  min-width:0;
  min-height:40px;
  padding:6px 9px;
  border:1px solid transparent;
  border-radius:5px;
  background:transparent;
  color:var(--ws-muted);
  font-size:13px;
  font-weight:500;
  text-align:left;
  box-shadow:none;
}
.step-tabs button:hover{background:rgba(255,255,255,.7);color:var(--ws-ink)}
.step-tabs button[aria-selected=true]{
  border-color:var(--ws-line);
  background:var(--ws-surface);
  color:var(--ws-ink);
  font-weight:650;
  box-shadow:none;
}
.step-index{
  display:grid;
  place-items:center;
  flex:0 0 20px;
  width:20px;
  height:20px;
  border-radius:4px;
  background:#e6e2da;
  color:var(--ws-ink-soft);
  font-size:11px;
  font-weight:650;
}
.step-tabs button[aria-selected=true] .step-index{background:var(--ws-accent-soft);color:var(--ws-accent-ink)}
.step-tabs small{display:block;margin-left:auto;color:var(--ws-muted);font-size:11px;white-space:nowrap}
.step-panel{min-width:0;padding-top:0}
.step-head{margin-bottom:10px}
.step-intro{margin:0 0 14px;color:var(--ws-muted);font-size:13px;overflow-wrap:anywhere}
.stale-warning{
  display:block;
  margin:12px 0;
  padding:11px 14px;
  border:1px solid var(--ws-warn-line);
  border-radius:6px;
  background:var(--ws-warn-soft);
  color:var(--ws-warn);
  font-size:13px;
  line-height:1.6;
  overflow-wrap:anywhere;
}
#questions-guidance{
  margin:10px 0;
  padding:11px 14px;
  border:1px solid var(--ws-accent-line);
  border-radius:6px;
  background:var(--ws-accent-soft);
  color:var(--ws-accent-ink);
}
.question-list{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin:14px 0 16px;align-items:start}
.question-card{
  display:flex;
  flex-direction:column;
  gap:8px;
  min-width:0;
  padding:16px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
  background-image:none;
  box-shadow:none;
}
.question-card[data-answered=true]{border-color:var(--ws-accent-line);background:var(--ws-surface)}
.question-card.needs-review{border-color:var(--ws-warn-line);background:#fffcf5}
.question-card-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;color:var(--ws-muted);font-size:11px;line-height:1.5}
.question-index{display:grid;place-items:center;width:22px;height:22px;border-radius:4px;background:var(--ws-subtle-strong);color:var(--ws-ink-soft);font-size:11px;font-weight:650}
.question-state{margin-left:auto;padding:1px 7px;border:1px solid var(--ws-line);border-radius:4px;background:var(--ws-subtle);color:var(--ws-muted);font-size:11px}
.question-card[data-answered=true] .question-state{border-color:var(--ws-accent-line);background:var(--ws-accent-soft);color:var(--ws-accent-ink)}
.question-text{margin:0;color:var(--ws-ink);font-size:15px;font-weight:600;line-height:1.5;overflow-wrap:anywhere}
.question-reason{margin:0;color:var(--ws-muted);font-size:12px;overflow-wrap:anywhere}
.question-options{display:flex;flex-wrap:wrap;gap:7px;margin:2px 0 0}
.option-chip{
  min-height:33px;
  max-width:100%;
  padding:5px 10px;
  border:1px solid var(--ws-line-strong);
  border-radius:6px;
  background:var(--ws-surface);
  color:var(--ws-ink-soft);
  font-size:13px;
  font-weight:500;
  line-height:1.4;
  white-space:normal;
  box-shadow:none;
}
.option-chip:hover{border-color:var(--ws-accent-line);background:var(--ws-accent-soft);color:var(--ws-ink)}
.option-chip[aria-pressed=true]{border-color:var(--ws-accent);background:var(--ws-accent-soft);color:var(--ws-accent-ink);font-weight:650;box-shadow:none}
.question-answer{margin:2px 0 0;padding:9px 11px;border:1px solid var(--ws-accent-line);border-radius:6px;background:#f4f9f7;color:#254c46;font-size:13px;overflow-wrap:anywhere}
.question-answer b{display:block;margin-bottom:2px;color:var(--ws-accent);font-size:10px;font-weight:650;letter-spacing:.04em;text-transform:uppercase}
.question-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}
.question-actions button{min-height:28px;padding:3px 8px;font-size:11px}
.answer-editor{margin-top:2px}
.answer-editor label{margin:0;font-size:11px}
.answer-editor input{margin-top:4px}
.feedback-box{margin-top:4px;padding:9px 11px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
.feedback-box textarea{min-height:54px;margin-top:4px;font-size:12px}
.feedback-box .hint{margin-top:4px}
.answer-history{margin-top:4px;font-size:12px}
.answer-history summary{color:var(--ws-muted);font-weight:500}
.answer-history ol{margin:6px 0 0;padding-left:18px}
.answer-history li{margin:4px 0;overflow-wrap:anywhere}
.answer-history li.superseded{color:var(--ws-muted);text-decoration:line-through}
.answer-history .history-tag{display:inline-block;margin-left:4px;padding:0 5px;border:1px solid var(--ws-warn-line);border-radius:3px;background:var(--ws-warn-soft);color:var(--ws-warn);font-size:10px;text-decoration:none}
.answered-questions,#answered-questions{margin-top:14px;border:1px solid var(--ws-line);border-radius:var(--ws-radius);background:var(--ws-surface)}
#answered-questions>summary,.answered-questions>summary{padding:11px 14px;color:var(--ws-ink-soft);font-size:13px;font-weight:600;list-style-position:inside}
#answered-questions[open]>summary,.answered-questions[open]>summary{border-bottom:1px solid var(--ws-line);background:var(--ws-subtle)}
#answered-questions .question-list,.answered-questions .question-list{gap:0;margin:0;padding:0 16px}
#answered-questions .question-card,.answered-questions .question-card{border:0;border-bottom:1px solid var(--ws-line);border-radius:0;padding:14px 0;background:transparent}
#answered-questions .question-card:last-child,.answered-questions .question-card:last-child{border-bottom:0}
.compose{
  margin-top:16px;
  padding:16px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-subtle);
  background-image:none;
}
.supplement-label{margin:0}
.compose-actions{margin:12px 0 0}
.compose-actions #submit-answers{min-height:38px;padding-inline:16px}
.directed-tools{margin:9px 0 0;color:var(--ws-muted);font-size:12px}
.directed-tools summary{color:var(--ws-ink-soft);font-weight:500}
.directed-tools .form-row{margin-top:8px}
.history-panel{
  margin-top:16px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
}
.history-panel>summary{padding:11px 14px;color:var(--ws-ink-soft);font-size:13px;font-weight:600;list-style-position:inside}
.history-panel[open]>summary{border-bottom:1px solid var(--ws-line);background:var(--ws-subtle)}
.chat-history{max-height:340px;overflow:auto;padding:12px 14px;background:var(--ws-subtle)}
.chat-history.empty{min-height:96px;color:var(--ws-muted)}
.chat-turn{padding:8px 0;border-bottom:1px solid var(--ws-line)}
.chat-turn:last-child{border-bottom:0}
.chat-turn .chat-role{display:inline-block;margin-right:7px;color:var(--ws-ink-soft);font-size:11px;font-weight:650}
.chat-turn.user .chat-role{color:var(--ws-accent)}
.chat-turn p{margin:3px 0;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.chat-turn.corrected{padding-left:9px;border-left:1px solid var(--ws-warn-line);background:var(--ws-warn-soft)}
.chat-turn .turn-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
.chat-turn .turn-actions button{min-height:26px;padding:2px 7px;font-size:11px}

/* Requirement matrix reads as an editable list, not a card grid. */
.matrix-head{display:none}
.matrix-rows{display:grid;gap:0;margin:8px 0 0;border-top:1px solid var(--ws-line)}
.matrix-row{
  display:grid;
  grid-template-columns:minmax(0,1fr) 128px;
  align-items:start;
  gap:8px 20px;
  min-width:0;
  padding:14px 0;
  border:0;
  border-bottom:1px solid var(--ws-line);
  border-radius:0;
  background:transparent;
  box-shadow:none;
}
.matrix-row.needs-review{padding-right:8px;padding-left:8px;background:var(--ws-warn-soft)}
.matrix-row input,.matrix-row select,.matrix-row textarea{margin:0;font-size:13px}
.matrix-overview{grid-column:1;min-width:0;overflow-wrap:anywhere}
.matrix-overview strong{display:block;font-size:14px;font-weight:600;line-height:1.5}
.matrix-overview p{margin:4px 0 0;color:var(--ws-muted);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.matrix-row>.matrix-status{grid-column:2;grid-row:1;width:128px;max-width:100%}
.matrix-details{grid-column:1/-1;min-width:0}
.matrix-details>summary{color:var(--ws-ink-soft);font-size:12px;font-weight:500}
.matrix-details[open]>summary{margin-bottom:8px}
.matrix-editor-grid{
  display:grid;
  grid-template-columns:minmax(0,1fr) 120px 32px;
  gap:12px;
  margin-top:8px;
  padding:12px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-subtle);
}
.matrix-editor-grid .matrix-dimension{grid-column:1;min-width:0;font-weight:600}
.matrix-editor-grid .matrix-priority{grid-column:2}
.matrix-editor-grid .remove-row{grid-column:3;grid-row:1;min-height:32px;padding:3px 7px;font-size:14px}
.matrix-editor-grid .matrix-field{grid-column:1/-1}
.matrix-row>.stale-warning{grid-column:1/-1;margin:8px 0 0}
.matrix-field{display:block;grid-column:1/-1;margin:0;color:var(--ws-muted);font-size:11px}
.matrix-field textarea{margin-top:3px}
.matrix-row.needs-review .matrix-status{border-color:var(--ws-warn-line);background:var(--ws-warn-soft)}
.matrix-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}
.matrix-actions .inline-field{min-width:132px}
.matrix-action-bar{
  position:sticky;
  bottom:8px;
  z-index:8;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
  margin-top:16px;
  padding:10px 12px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:rgba(255,255,255,.98);
  box-shadow:none;
}
.matrix-action-bar .matrix-actions{margin:0;flex:0 0 auto}
.matrix-action-bar p{margin:0;color:var(--ws-ink-soft);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.requirement-basis{min-width:0}
.requirement-basis .basis-box{margin-top:10px;padding:12px 14px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
.requirement-basis p,.requirement-basis li{font-size:12px;overflow-wrap:anywhere}
.plan-requirements{padding-left:20px}
.plan-requirements li{margin:8px 0}
.basis-box h4{margin:16px 0 6px}
.basis-box details{margin-top:10px}
.basis-box summary{color:var(--ws-ink-soft);font-weight:500}
.generation-plan{margin:16px 0;padding:0;border:1px solid var(--ws-line);border-radius:var(--ws-radius);background:var(--ws-surface)}
.generation-plan>summary{padding:11px 14px;color:var(--ws-ink-soft);font-size:13px;font-weight:600;list-style-position:inside}
.generation-plan[open]>summary{border-bottom:1px solid var(--ws-line);background:var(--ws-subtle)}
.generation-plan>.requirement-basis{padding:12px 14px}
.advanced-editor{margin-top:16px;padding:0;border:1px solid var(--ws-line);border-radius:var(--ws-radius);background:var(--ws-subtle);box-shadow:none}
.advanced-editor>summary{padding:11px 14px;color:var(--ws-ink-soft);font-size:13px;font-weight:600;list-style-position:inside}
.advanced-editor[open]>summary{border-bottom:1px solid var(--ws-line)}
.advanced-editor> :not(summary){margin-right:14px;margin-left:14px}
.advanced-editor> :last-child{margin-bottom:14px}
.questions-editor{margin-top:10px}
.question-edit{margin:8px 0;padding:10px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-surface)}
.question-edit label{margin:0;font-size:11px}
.question-edit textarea{min-height:36px;font-size:12px}
.generate-box{margin-top:12px;padding:14px;border:1px solid var(--ws-accent-line);border-radius:6px;background:var(--ws-accent-soft)}
.task-strip{margin-top:12px}
.task-strip article{margin-top:8px;padding:10px 12px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-surface)}
.task-strip p{font-size:12px}
.direct-design{margin-top:16px}
.direct-design[open]>summary{margin-bottom:0}
.product-detail{margin:16px 0 0;background:var(--ws-subtle)}
.product-section li{margin:4px 0;font-size:12px;overflow-wrap:anywhere}
.product-flow{margin:10px 0;padding-left:12px;border-left:1px solid var(--ws-line)}

/* ==========================================================================
   8. Output browser: package list + preview canvas
   ========================================================================== */
#design-output-library{min-width:0;margin:24px 0}
#generation-plan+.actions,#generation-plan+.generate-box{margin-top:12px}
.output-browser{
  display:grid;
  grid-template-columns:220px minmax(0,1fr);
  min-width:0;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
}
.output-package-list{
  display:flex;
  flex-direction:column;
  gap:2px;
  min-width:0;
  max-height:calc(100dvh - 168px);
  overflow:auto;
  padding:8px;
  border-right:1px solid var(--ws-line);
  background:var(--ws-nav);
}
.output-package{
  display:grid;
  grid-template-columns:22px minmax(0,1fr);
  justify-items:start;
  align-items:start;
  gap:4px 8px;
  width:100%;
  min-height:44px;
  padding:8px 10px;
  border:1px solid transparent;
  border-radius:5px;
  background:transparent;
  color:var(--ws-ink-soft);
  font-size:12px;
  font-weight:500;
  line-height:1.45;
  text-align:left;
  white-space:normal;
  box-shadow:none;
}
.output-package:hover{background:rgba(255,255,255,.7);color:var(--ws-ink)}
.output-package[aria-pressed=true]{border-color:var(--ws-accent-line);background:var(--ws-surface);color:var(--ws-ink);font-weight:650}
.output-package-index{grid-column:1;grid-row:1;color:var(--ws-muted);font-size:10px;font-variant-numeric:tabular-nums;font-weight:500;line-height:1.7}
.output-package>span:not(.output-package-index){grid-column:2;grid-row:1;min-width:0;max-width:100%}
.output-package strong,.output-package b{display:block;max-width:100%;font-size:12px;font-weight:inherit;overflow-wrap:anywhere}
.output-package small,.output-package span{max-width:100%;color:var(--ws-muted);font-size:11px;font-weight:400;line-height:1.45;overflow-wrap:anywhere}
#output-preview{display:flex;flex-direction:column;gap:14px;min-width:0;padding:24px;background:var(--ws-surface)}
#output-preview:empty{display:none}
.output-preview-head{display:flex;align-items:flex-start;justify-content:space-between;gap:3px 12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--ws-line)}
.output-preview-head h2,.output-preview-head h3{flex:1 1 240px;margin:0;font-size:18px;overflow-wrap:anywhere}
.output-preview-head p{flex:1 1 100%;order:3;margin:0;color:var(--ws-muted);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.output-preview-head .pill,.output-preview-head .muted{flex:0 0 auto;order:2}
.output-preview-images{
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));
  gap:16px;
  place-items:center;
  min-width:0;
  padding:16px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-subtle-strong);
}
.output-preview-images figure{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;width:100%;margin:0}
.output-preview-images img{
  display:block;
  width:auto;
  max-width:100%;
  height:auto;
  max-height:600px;
  object-fit:contain;
  border:1px solid var(--ws-line);
  background:var(--ws-surface);
  cursor:zoom-in;
}
.output-preview-images figcaption,.output-preview-images .hint{max-width:100%;color:var(--ws-muted);font-size:11px;text-align:center;overflow-wrap:anywhere}
.output-preview-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--ws-line)}
.output-preview-actions .hint{flex:1 1 220px;margin:0}
.output-trace{margin-top:2px;padding-top:12px;border-top:1px solid var(--ws-line)}
.output-trace>summary{color:var(--ws-muted);font-size:12px;font-weight:500}
.output-trace .output-evidence{margin-bottom:0}
#design-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:16px 0;align-items:start}
#design-gallery.single-candidate{grid-template-columns:minmax(0,1fr)}
#design-gallery>.output-evidence,#design-gallery>button,#design-gallery>p{grid-column:1/-1}
.design-card{overflow:hidden;border:1px solid var(--ws-line);border-radius:var(--ws-radius);background:var(--ws-surface);box-shadow:none}
.design-card img{display:block;width:100%;height:auto;border-bottom:1px solid var(--ws-line);background:var(--ws-subtle);cursor:zoom-in}
.design-card .content{padding:14px}
.design-card h2{margin-bottom:3px;font-size:17px}
.design-card p{font-size:12px}
.design-card .content>.tag{margin-top:2px}
.gallery{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin:16px 0}
.trace{margin:10px 0;color:var(--ws-muted);font-size:11px;overflow-wrap:anywhere}
.spec-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px}
.spec-grid h3{font-size:14px}
.spec-grid p{white-space:pre-wrap;color:var(--ws-ink-soft)}
.comparison-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;margin:16px 0}
.comparison-grid figure{min-width:0;margin:0}
.comparison-grid img{display:block;width:100%;height:auto;border:1px solid var(--ws-line);cursor:zoom-in}
#selected-spec,#implementation{margin:16px 0}
#output-guide{margin:12px 0 16px;padding:16px;background:var(--ws-subtle)}
#output-guide h3{margin-top:0}
#output-guide p{margin:4px 0 10px;color:var(--ws-muted);font-size:13px}
.output-evidence{padding:14px;margin:14px 0;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
.output-evidence-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 20px}
.output-evidence p{margin:3px 0;font-size:12px;overflow-wrap:anywhere}
.drama-doc{max-height:560px;overflow:auto;padding:18px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle);white-space:pre-wrap;overflow-wrap:anywhere}
.drama-plan h3{margin-top:0}
.drama-shots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.drama-shots article{padding:14px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
.drama-video{width:100%;max-height:560px;margin:12px 0;border:1px solid var(--ws-line);border-radius:6px;background:#191917}
.resource-link{overflow-wrap:anywhere}
.video-job{padding:14px 0;border-top:1px solid var(--ws-line)}

/* ==========================================================================
   9. Settings: one focused column, sticky save feedback
   ========================================================================== */
#settings-tabs{max-width:900px}
#settings-form.settings-grid{
  display:grid;
  grid-template-columns:minmax(0,900px);
  gap:16px;
  align-items:start;
  max-width:900px;
}
#settings-form>.surface,#settings-form>[data-settings-panel]{min-width:0;margin:0;padding:24px}
#settings-form .surface+ .surface{margin-top:0}
#settings-form h2{margin-top:0}
#settings-form input,#settings-form select,#settings-form textarea{max-width:100%}
[data-settings-panel]{display:block}
[data-settings-panel]>h2:first-child{margin-top:0}
.settings-wide{grid-column:auto;width:100%}
.settings-save{
  position:sticky;
  bottom:0;
  z-index:5;
  display:flex;
  align-items:center;
  gap:10px;
  flex-wrap:wrap;
  width:100%;
  margin:0;
  padding:12px 14px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:rgba(255,255,255,.98);
  box-shadow:none;
}
.settings-save>span{flex:1 1 240px;min-width:0;color:var(--ws-muted);font-size:12px;overflow-wrap:anywhere}
.settings-save button{flex:0 0 auto}
.settings-routes,.prompt-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.settings-routes .actions,.prompt-grid .actions{margin:8px 0}
.skill-row{display:grid;grid-template-columns:minmax(160px,2fr) minmax(100px,1fr) auto auto;gap:10px;align-items:end;margin-bottom:14px}
.skill-row label{margin:0}
.h3-workflow-list{display:grid;gap:8px;margin-top:4px}
.h3-workflow{padding:12px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle)}
.h3-workflow[data-selected=true]{border-color:var(--ws-accent);background:var(--ws-accent-soft);box-shadow:none}
.h3-workflow h3{margin:0 0 4px;font-size:13px;overflow-wrap:anywhere}
.h3-workflow p,.h3-workflow li{font-size:12px;overflow-wrap:anywhere}
.h3-workflow ul{margin:5px 0 7px;padding-left:18px}

/* ==========================================================================
   10. Component catalogue and UI knowledge
   ========================================================================== */
.component-intro{display:none}
.component-toolbar{
  display:flex;
  align-items:flex-end;
  gap:12px;
  flex-wrap:wrap;
  margin:0 0 16px;
  padding:12px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-subtle);
}
.component-toolbar label{display:grid;gap:5px;margin:0;color:var(--ws-muted);font-size:12px}
.component-toolbar label:first-child{flex:1 1 280px}
.component-toolbar label:not(:first-child){flex:0 1 160px}
.component-toolbar input,.component-toolbar select{width:100%;margin:0}
.component-toolbar>span{padding:0 4px 8px;color:var(--ws-muted);font-size:12px;white-space:nowrap}
.component-library{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px;align-items:start;min-width:0}
.component-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;min-width:0}
.component-tile{
  display:block;
  width:100%;
  overflow:hidden;
  padding:0;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
  color:var(--ws-ink);
  text-align:left;
  box-shadow:none;
}
.component-tile:hover{border-color:var(--ws-line-strong);background:var(--ws-surface);box-shadow:none}
.component-tile[aria-pressed=true]{border-color:var(--ws-accent);box-shadow:none;background:var(--ws-surface)}
.component-tile img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:contain;border-bottom:1px solid var(--ws-line);border-radius:0;background:var(--ws-subtle-strong)}
.component-tile-body{display:block;padding:14px 16px}
.component-tile-body strong{display:block;font-size:15px;font-weight:650}
.component-tile-body small{display:block;margin-top:3px;color:var(--ws-muted);font-size:12px;line-height:1.55}
.component-tile-body>span{display:block;margin-top:9px;color:var(--ws-accent);font-size:11px}
.component-detail{
  position:sticky;
  top:72px;
  min-width:0;
  padding:24px;
  border:1px solid var(--ws-line);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
}
.component-detail h2{margin:4px 0 8px;font-size:22px}
.component-detail h3{margin:20px 0 8px;font-size:13px}
.component-detail p,.component-detail li{color:var(--ws-ink-soft);font-size:13px;line-height:1.75}
.component-detail ul{padding-left:18px}
.component-detail .component-state-list{display:flex;flex-wrap:wrap;gap:6px}
.component-state{padding:2px 7px;border:1px solid var(--ws-line);border-radius:4px;background:var(--ws-subtle);color:var(--ws-ink-soft);font-size:11px}
.component-preview{
  display:flex;
  align-items:center;
  gap:8px;
  flex-wrap:wrap;
  min-height:100px;
  margin:16px 0;
  padding:18px 14px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-subtle-strong);
}
.component-preview>p,.component-preview>label{width:100%;margin:0}
.component-preview button{min-height:32px;padding:5px 10px;font-size:12px}
.component-preview button[aria-pressed=true]{border-color:var(--ws-accent);background:var(--ws-accent-soft);color:var(--ws-accent-ink)}
.component-preview input,.component-preview select{width:100%;background:var(--ws-surface)}
.component-preview table{width:100%;font-size:12px;border-collapse:collapse}
.component-preview td,.component-preview th{padding:7px 8px;border-bottom:1px solid var(--ws-line);text-align:left}
.component-preview output{display:block;width:100%;color:var(--ws-accent);font-size:12px}
.component-downloads{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.component-downloads button{padding:6px 9px;font-size:12px}
.component-adopt{width:100%;margin-top:12px}
.component-provenance{margin:24px 0 0;padding-top:12px;border-top:1px solid var(--ws-line);color:var(--ws-muted);font-size:12px}
.component-empty{grid-column:1/-1;padding:36px;color:var(--ws-muted);text-align:center}
.component-knowledge-image{display:block;max-width:100%;margin:16px 0;border:1px solid var(--ws-line);border-radius:6px}
.ui-resource-tabs{display:flex;gap:2px;margin:0 0 20px;padding:0;border-bottom:1px solid var(--ws-line);overflow:visible}
.ui-resource-tabs button{
  min-height:38px;
  padding:7px 12px;
  border:0;
  border-bottom:2px solid transparent;
  border-radius:0;
  background:transparent;
  color:var(--ws-muted);
  font-size:13px;
  font-weight:500;
  box-shadow:none;
}
.ui-resource-tabs button:hover{background:var(--ws-subtle);color:var(--ws-ink)}
.ui-resource-tabs button[aria-pressed=true]{border-bottom-color:var(--ws-accent);background:transparent;color:var(--ws-ink);font-weight:650}
.ui-system-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.ui-system-heading h2{margin:0}
.ui-system-heading p{margin:6px 0 0;color:var(--ws-muted);font-size:13px}
.ui-knowledge-search{display:grid;gap:6px;max-width:640px;margin:18px 0;color:var(--ws-ink-soft);font-size:12px}
.ui-knowledge-search input{margin:0}
.ui-knowledge-categories{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:20px}
.ui-knowledge-category{
  min-height:28px;
  padding:3px 9px;
  border:1px solid var(--ws-line);
  border-radius:4px;
  background:var(--ws-surface);
  color:var(--ws-ink-soft);
  font-size:12px;
  box-shadow:none;
}
.ui-knowledge-category:hover{border-color:var(--ws-line-strong);background:var(--ws-subtle)}
.ui-knowledge-category[aria-pressed=true]{border-color:var(--ws-accent-line);background:var(--ws-accent-soft);color:var(--ws-accent-ink);font-weight:600}
.ui-knowledge-layout{display:grid;grid-template-columns:minmax(220px,280px) minmax(0,1fr);gap:24px;align-items:start}
#ui-knowledge-entries{max-height:75vh;overflow:auto;padding-right:4px}
.ui-knowledge-entry{
  display:block;
  width:100%;
  margin-bottom:6px;
  padding:9px 11px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-surface);
  color:var(--ws-ink-soft);
  font-size:13px;
  font-weight:500;
  text-align:left;
  white-space:normal;
  box-shadow:none;
}
.ui-knowledge-entry:hover{border-color:var(--ws-line-strong);background:var(--ws-subtle);color:var(--ws-ink)}
.ui-knowledge-entry[aria-pressed=true]{border-color:var(--ws-accent-line);background:var(--ws-accent-soft);color:var(--ws-accent-ink)}
#ui-knowledge-detail{min-width:0;padding:24px;border:1px solid var(--ws-line);border-radius:var(--ws-radius);background:var(--ws-surface)}
#ui-knowledge-detail h2{margin:0;font-size:22px}
#ui-knowledge-detail h3{margin:20px 0 7px;font-size:13px}
#ui-knowledge-detail p{line-height:1.75}
#ui-knowledge-detail blockquote{
  margin:12px 0;
  padding:12px 14px;
  border:1px solid var(--ws-line);
  border-radius:6px;
  background:var(--ws-subtle);
  color:var(--ws-ink-soft);
  overflow-wrap:anywhere;
}
#ui-knowledge-detail a,#ui-knowledge-detail .hint{overflow-wrap:anywhere}
#ui-component-library .component-library{grid-template-columns:minmax(240px,300px) minmax(0,1fr);gap:24px}
#ui-component-library .component-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;max-height:calc(100dvh - 220px);overflow:auto;padding:1px}
#ui-component-library .component-tile{display:grid;grid-template-columns:84px minmax(0,1fr);align-items:center}
#ui-component-library .component-tile img{height:64px;aspect-ratio:auto;border-right:1px solid var(--ws-line);border-bottom:0;object-fit:cover}
#ui-component-library .component-tile-body{padding:8px 10px}
#ui-component-library .component-tile-body strong{font-size:13px}
#ui-component-library .component-tile-body small{margin-top:2px;font-size:11px}
#ui-component-library .component-tile-body>span{margin-top:3px;font-size:11px}
#ui-component-library .component-detail{position:static;max-width:none}
.component-variants{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0}
.component-variant{min-width:0;overflow:hidden;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-surface)}
.component-variant[data-selected=true]{outline:2px solid var(--ws-accent);outline-offset:-1px}
.component-variant>.component-style-choice{width:100%;min-height:38px;padding:6px 10px;border:0;border-radius:0;background:var(--ws-surface);color:var(--ws-ink-soft);font-size:12px;text-align:left}
.component-style-choice[aria-pressed=true]{border-color:transparent;background:var(--ws-accent-soft);color:var(--ws-accent-ink);font-weight:600}
.component-preview-link{display:block;padding:7px 10px;border-top:1px solid var(--ws-line);font-size:12px}
.component-variant>.hint{min-height:46px;padding:0 10px;font-size:11px;line-height:1.55}
.component-variant iframe{display:block;width:100%;height:540px;border:0;border-top:1px solid var(--ws-line);background:var(--ws-surface)}
#component-demo-dialog{max-width:480px;padding:24px;border:1px solid var(--ws-line);border-radius:var(--ws-radius);background:var(--ws-surface);color:var(--ws-ink)}
#component-demo-dialog form{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}

/* ==========================================================================
   11. Revision, evidence, dialogs and status surfaces
   ========================================================================== */
.revision-workspace{margin:20px 0;scroll-margin-top:84px}
.revision-tabs{display:flex;gap:2px;margin:16px 0;border-bottom:1px solid var(--ws-line)}
.revision-tabs button{padding:9px 13px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--ws-muted);box-shadow:none}
.revision-tabs [aria-selected=true]{border-bottom-color:var(--ws-accent);color:var(--ws-ink);font-weight:650}
.revision-layout{display:grid;grid-template-columns:minmax(220px,.9fr) minmax(0,2fr);gap:24px}
.revision-context{min-width:0;padding-right:24px;border-right:1px solid var(--ws-line)}
.revision-history{min-height:140px;max-height:400px;overflow:auto;padding:14px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-subtle);margin-bottom:14px}
.revision-turn{margin:0 0 12px;padding:9px 0;border-bottom:1px solid var(--ws-line);overflow-wrap:anywhere}
.revision-turn:last-child{margin-bottom:0;border:0}
.revision-turn p{margin:5px 0;white-space:pre-wrap}
.revision-turn small{color:var(--ws-muted)}
.revision-compose-actions{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:12px;flex-wrap:wrap}
.revision-compose-actions .hint{flex:1;margin:0}
.revision-impact-intro{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.revision-impact-intro p{color:var(--ws-muted)}
.revision-impact-choice{padding:12px;border:1px solid var(--ws-line);border-radius:6px;background:var(--ws-surface)}
.revision-task-history{margin-top:20px;padding-top:14px;border-top:1px solid var(--ws-line)}
.revision-task-history summary{color:var(--ws-muted);font-weight:500}
.revision-task{padding:12px 0;border-bottom:1px solid var(--ws-line)}
.revision-task p{margin:5px 0;overflow-wrap:anywhere}
.revision-version-text{font-family:inherit;font-size:14px;line-height:1.8;white-space:pre-wrap;overflow-wrap:anywhere}
.revision-product-body{max-width:940px;margin:20px auto;line-height:1.8}
.revision-version-image{display:block;max-width:100%;height:auto;cursor:zoom-in}
.status-failed{color:var(--ws-danger)}
.status-completed{color:var(--ws-accent)}
.status-running,.status-queued{color:var(--ws-warn)}
#design-tasks .status-failed,#source-jobs .status-failed,#discovery-jobs .status-failed,#requirement-jobs .status-failed{font-weight:600}
dialog{
  width:min(96vw,1600px);
  max-height:95vh;
  padding:20px;
  border:1px solid var(--ws-line-strong);
  border-radius:var(--ws-radius);
  background:var(--ws-surface);
  color:var(--ws-ink);
  box-shadow:0 18px 48px rgba(35,32,26,.18);
}
dialog::backdrop{background:rgba(35,32,26,.55)}
dialog img{display:block;width:100%;height:auto;margin-top:12px}
#image-dialog{width:min(96vw,1600px)}
#close-image{align-self:flex-start}

/* ==========================================================================
   12. Responsive composition
   ========================================================================== */
@media(max-width:1280px){
  main{padding-inline:24px}
  .collect-layout{grid-template-columns:minmax(0,1fr) 300px}
  .knowledge-grid{grid-template-columns:minmax(210px,250px) minmax(0,1fr)}
  .matrix-row{grid-template-columns:minmax(0,1fr) 128px 128px 32px}
  .component-library{grid-template-columns:minmax(0,1fr) 320px}
  #ui-component-library .component-library{grid-template-columns:minmax(220px,270px) minmax(0,1fr)}
}
@media(max-width:1120px){
  .collect-layout{grid-template-columns:minmax(0,1fr)}
  .collection-guide{position:static;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:0 24px}
  .collection-guide h2{grid-column:1}
  .collection-guide ol{grid-column:1;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
  .collection-guide button{grid-column:2;grid-row:1/3;align-self:center;width:auto;min-width:150px}
  #requirement-browser[open]{grid-template-columns:minmax(0,1fr)}
  .session-list{max-height:180px}
  .knowledge-grid{grid-template-columns:minmax(0,1fr)}
  #card-detail{position:static;max-height:none;overflow:visible}
  .card-columns{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
  .component-library{grid-template-columns:minmax(0,1fr)}
  .component-detail{position:static}
  .component-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  #ui-component-library .component-library{grid-template-columns:minmax(0,1fr)}
  #ui-component-library .component-grid{grid-template-columns:repeat(3,minmax(0,1fr));max-height:360px}
  #ui-component-library .component-tile{display:block}
  #ui-component-library .component-tile img{height:auto;aspect-ratio:16/9;border-right:0;border-bottom:1px solid var(--ws-line);object-fit:contain}
  #ui-component-library .component-tile-body{padding:10px}
  .component-variants{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:900px){
  .split{grid-template-columns:minmax(0,1fr)}
  .output-browser{grid-template-columns:minmax(0,1fr)}
  .output-package-list{
    flex-direction:row;
    gap:6px;
    max-height:none;
    overflow-x:auto;
    padding:8px;
    border-right:0;
    border-bottom:1px solid var(--ws-line);
  }
  .output-package{flex:0 0 190px;width:190px}
  #output-preview{padding:16px}
  .output-preview-images img{max-height:520px}
  .card-columns{grid-template-columns:minmax(0,1fr)}
  .card-evidence{padding-left:0;border-left:0}
  .settings-routes,.prompt-grid{grid-template-columns:minmax(0,1fr)}
  .revision-layout{grid-template-columns:minmax(0,1fr)}
  .revision-context{padding-right:0;padding-bottom:16px;border-right:0;border-bottom:1px solid var(--ws-line)}
  #ui-knowledge-detail{padding:20px}
  .ui-knowledge-layout{grid-template-columns:minmax(0,1fr)}
  #ui-knowledge-entries{max-height:300px}
}
@media(max-width:860px){
  body{grid-template-columns:minmax(0,1fr)}
  .sidebar{
    position:static;
    height:auto;
    align-items:stretch;
    padding:12px 16px;
    gap:10px;
    border-right:0;
    border-bottom:1px solid var(--ws-line);
    overflow:visible;
  }
  .brand{padding:0 0 4px}
  .brand-word small{display:none}
  .project-picker{margin:0;min-width:0}
  .project-picker select{min-height:32px}
  .sidebar nav{grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
  .nav-group-label,.aside-bottom{display:none}
  .sidebar nav button{justify-content:center;min-height:36px;padding:6px 4px;font-size:12px;text-align:center;gap:5px}
  .nav-icon{display:none}
  main{padding:0 16px}
  .topbar{position:static;min-height:56px;gap:8px;padding:8px 0}
  .breadcrumb{display:block;white-space:normal;overflow:visible;text-overflow:clip}
  .project-current{max-width:52%}
  .project-current strong{max-width:42vw}
  .panel-page,[data-panel=components],[data-panel=settings]{padding-top:20px}
  .page-title{display:block;margin-bottom:20px}
  .page-title>:is(.pill,button,.actions){margin-top:9px}
  .next-step{display:block;padding:12px 14px}
  .next-step .quiet{margin-top:8px}
  .surface{padding:16px}
  .form-row,.discovery-grid,.spec-grid,.comparison-grid,.skill-row{grid-template-columns:minmax(0,1fr)}
  .collection-guide{display:block;padding:16px}
  .collection-guide ol{grid-template-columns:minmax(0,1fr);gap:12px}
  .collection-guide button{width:100%;margin-top:4px}
  .collect-bottom{grid-template-columns:minmax(0,1fr)}
  .design-head .muted{text-align:left}
  .step-tabs button{padding:5px 6px;font-size:12px;gap:5px}
  .step-tabs small{display:none}
  .step-index{flex-basis:18px;width:18px;height:18px;font-size:10px}
  .matrix-row{grid-template-columns:minmax(0,1fr)}
  .matrix-row>.matrix-status{grid-column:1;grid-row:auto;width:128px}
  .matrix-editor-grid{grid-template-columns:minmax(0,1fr);padding:10px}
  .matrix-editor-grid .matrix-dimension,.matrix-editor-grid .matrix-priority,.matrix-editor-grid .remove-row{grid-column:1;grid-row:auto}
  .matrix-action-bar{align-items:stretch;flex-direction:column;gap:8px}
  .matrix-action-bar .matrix-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);width:100%}
  .matrix-action-bar button{width:100%}
  .project-entry{grid-template-columns:minmax(0,1fr)}
  .project-entry> :is(button,.actions,.project-entry-actions){justify-self:start}
  .project-overview-head{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}
  .project-overview-head h2{grid-column:1/-1;margin:0 0 4px}
  .component-toolbar{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}
  .component-toolbar label:first-child,.component-toolbar label:not(:first-child){flex:1 1 auto}
  .component-toolbar>span{padding:0}
  .component-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  #ui-component-library .component-grid{grid-template-columns:repeat(2,minmax(0,1fr));max-height:330px}
  .component-variants{grid-template-columns:minmax(0,1fr)}
  .component-variant iframe{height:460px}
  .ui-resource-tabs{overflow-x:auto}
  .settings-save{position:static}
  .settings-save>span{flex-basis:100%}
  .workspace-tabs{overflow-x:auto;padding-bottom:1px}
  .workspace-tabs button{padding:7px 10px}
  .output-package{flex-basis:170px;width:170px}
  .output-preview-images{grid-template-columns:minmax(0,1fr);padding:10px}
  .output-preview-images img{max-height:460px}
  .output-evidence-grid{grid-template-columns:minmax(0,1fr)}
  .drama-shots{grid-template-columns:minmax(0,1fr)}
  .revision-compose-actions{align-items:stretch;flex-direction:column}
}
@media(max-width:520px){
  .project-current-label{display:none}
  .project-current strong{max-width:46vw}
  .page-title p{font-size:13px}
  .page-title .pill{white-space:normal}
  .toolbar{display:grid;grid-template-columns:minmax(0,1fr)}
  .toolbar input,.toolbar select,.toolbar button{width:100%;min-width:0}
  .step-tabs{gap:2px;padding:3px}
  .step-tabs button{padding:5px 4px;font-size:11px;gap:4px}
  .step-index{flex-basis:17px;width:17px;height:17px}
  .question-card{padding:14px}
  .question-text{font-size:14px}
  .component-grid,#ui-component-library .component-grid{grid-template-columns:minmax(0,1fr)}
  #ui-component-library .component-tile{display:grid;grid-template-columns:84px minmax(0,1fr)}
  #ui-component-library .component-tile img{height:64px;aspect-ratio:auto;border-right:1px solid var(--ws-line);border-bottom:0;object-fit:cover}
  .settings-routes,.prompt-grid{grid-template-columns:minmax(0,1fr)}
  .skill-row{grid-template-columns:minmax(0,1fr)}
  .settings-save button{width:100%}
  .output-package{flex-basis:160px;width:160px}
  .output-preview-head h2,.output-preview-head h3{font-size:16px}
  #design-gallery{grid-template-columns:minmax(0,1fr)}
  .workspace-tabs button{padding:7px 8px;font-size:12px}
  .project-overview-head{grid-template-columns:minmax(0,1fr)}
  .project-overview-head button{width:100%}
  dialog{width:97vw;padding:14px}
}
@media(prefers-reduced-motion:reduce){
  *,*::before,*::after{
    scroll-behavior:auto!important;
    animation-duration:.01ms!important;
    animation-iteration-count:1!important;
    transition-duration:.01ms!important;
  }
}
`
