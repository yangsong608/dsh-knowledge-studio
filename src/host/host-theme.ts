/** Follow the embedding host's public theme variables. Never traverse design previews. */
export const hostThemeScript=String.raw`
/* host-theme-bridge */
(()=>{
 if(window.parent===window)return;
 let host;try{host=window.parent.document;if(!host.documentElement)return}catch{return}
 const root=document.documentElement;
 const map={
 '--ws-canvas':'--dsw-alias-bg-base','--ws-nav':'--dsw-specific-sidebar-fill',
 '--ws-surface':'--dsw-alias-bg-layer-1','--ws-subtle':'--dsw-alias-bg-layer-2','--ws-subtle-strong':'--dsw-alias-bg-layer-2',
 '--ws-ink':'--dsw-alias-label-primary','--ws-ink-soft':'--dsw-alias-label-secondary','--ws-muted':'--dsw-alias-label-secondary',
 '--ws-line':'--dsw-alias-border-l1','--ws-line-strong':'--dsw-alias-border-l2',
 '--ws-accent':'--dsw-alias-brand-primary','--ws-accent-ink':'--dsw-alias-brand-primary',
 '--ws-danger':'--dsw-alias-state-error-primary','--ws-warn':'--dsw-alias-state-warn-primary'};
 let pending=0;
 function sync(){pending=0;try{
 const win=window.parent,base=win.getComputedStyle(host.documentElement),body=win.getComputedStyle(host.body||host.documentElement);
 if(!base.getPropertyValue('--dsw-alias-bg-base').trim()&&!body.getPropertyValue('--dsw-alias-bg-base').trim())return;
 root.dataset.hostTheme='true';
 for(const [local,key]of Object.entries(map)){const value=body.getPropertyValue(key).trim()||base.getPropertyValue(key).trim();if(value)root.style.setProperty(local,value);else root.style.removeProperty(local)}
 const accent=body.getPropertyValue('--dsw-alias-brand-primary').trim()||base.getPropertyValue('--dsw-alias-brand-primary').trim();const probe=document.createElement('span');probe.style.color=accent;root.appendChild(probe);const rgb=getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number);probe.remove();if(rgb&&rgb.length>=3){const luminance=rgb.slice(0,3).reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(c/255<=.04045?c/255/12.92:Math.pow((c/255+.055)/1.055,2.4)),0);root.style.setProperty('--host-on-accent',luminance>.179?'#111111':'#ffffff')}
 root.style.colorScheme=base.colorScheme==='normal'?body.colorScheme:base.colorScheme;
 root.style.setProperty('--host-font',body.fontFamily);root.style.setProperty('--host-font-size',body.fontSize);
 }catch{}}
 function schedule(){if(!pending)pending=requestAnimationFrame(sync)}
 const observer=new MutationObserver(schedule);
 const media=window.parent.matchMedia('(prefers-color-scheme: dark)');
 function connect(){observer.observe(host.documentElement,{attributes:true});if(host.body)observer.observe(host.body,{attributes:true});if(host.head)observer.observe(host.head,{subtree:true,childList:true,characterData:true,attributes:true});media.addEventListener('change',schedule);schedule()}
 window.addEventListener('pageshow',connect);connect();
 window.addEventListener('pagehide',()=>{observer.disconnect();media.removeEventListener('change',schedule);if(pending)cancelAnimationFrame(pending);pending=0});
})();
`
export const hostThemeCSS=String.raw`
:root[data-host-theme]{
 --ws-accent-hover:color-mix(in srgb,var(--ws-accent) 85%,var(--ws-ink));
 --ws-accent-soft:color-mix(in srgb,var(--ws-accent) 12%,var(--ws-surface));
 --ws-accent-line:color-mix(in srgb,var(--ws-accent) 35%,var(--ws-line));
 --ws-warn-soft:color-mix(in srgb,var(--ws-warn) 12%,var(--ws-surface));
 --ws-warn-line:color-mix(in srgb,var(--ws-warn) 40%,var(--ws-line));
 --ws-danger-soft:color-mix(in srgb,var(--ws-danger) 12%,var(--ws-surface));
 --ws-danger-line:color-mix(in srgb,var(--ws-danger) 40%,var(--ws-line));
 font-family:var(--host-font),system-ui,sans-serif;font-size:var(--host-font-size,14px);
 color:var(--ws-ink);background:var(--ws-canvas);
}
:root[data-host-theme] body{font-family:var(--host-font),system-ui,sans-serif;font-size:var(--host-font-size,14px);color:var(--ws-ink);background:var(--ws-canvas)}
:root[data-host-theme] :is(input,select,textarea){background:var(--ws-surface);color:var(--ws-ink);border-color:var(--ws-line-strong)}
:root[data-host-theme] :is(dialog,.library-theme-card,.library-example){background:var(--ws-surface);color:var(--ws-ink);border-color:var(--ws-line)}
:root[data-host-theme] .topbar{background:var(--ws-canvas)}
:root[data-host-theme] .sidebar nav button:hover,:root[data-host-theme] .step-tabs button:hover{background:var(--ws-subtle)}
:root[data-host-theme] :is(button,a,input,select,textarea):focus-visible{outline-color:var(--ws-accent)}
`
