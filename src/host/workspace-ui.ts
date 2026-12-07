/** Task navigation only. Panels keep their original controls and unsaved values. */
export const workspaceCSS=String.raw`
.design-shell,.design-shell.has-session{display:block}
#requirement-browser:not([open]){display:none}
#requirement-browser[open]{display:grid;position:fixed;inset:0;top:0;grid-template-columns:minmax(0,1fr) minmax(0,1fr);width:min(820px,94vw);max-height:88vh;gap:24px;margin:auto}
.session-management,.design-shell.has-session .session-management{display:inline-flex}
.matrix-row{grid-template-columns:minmax(0,1fr) 128px;align-items:start;gap:8px 20px;padding:16px 0}
.matrix-overview{grid-column:1;min-width:0;overflow-wrap:anywhere}
.matrix-overview strong{font-size:14px;font-weight:550}
.matrix-overview p{margin:5px 0;font-size:12px}
.matrix-row>.matrix-status{grid-column:2;grid-row:1}
.matrix-details{grid-column:1/-1;min-width:0}
.matrix-details>summary{font-size:12px;color:var(--iris);cursor:pointer}
.matrix-editor-grid{display:grid;grid-template-columns:minmax(0,1fr) 120px 32px;gap:12px;padding:16px;background:var(--surface-soft);margin-top:10px}
.matrix-editor-grid .matrix-dimension{grid-column:1}
.matrix-editor-grid .matrix-priority{grid-column:2}
.matrix-editor-grid .remove-row{grid-column:3;grid-row:1}
.matrix-editor-grid .matrix-field{grid-column:1/-1}
.answered-questions{grid-column:1/-1;min-width:0;padding:14px 0;border-top:1px solid var(--line)}
.answered-questions>summary{cursor:pointer;color:var(--muted)}
.question-complete{padding:20px 0}
.generation-plan{margin-bottom:14px;border-bottom:1px solid var(--line);padding-bottom:12px}
.generation-plan>summary{cursor:pointer;color:var(--muted)}
#design-inspection{margin-top:20px}
.output-preview-images figure{margin:0;min-width:0;text-align:center}
.output-preview-images figcaption{font-size:12px;color:var(--muted);padding:8px}
.output-package strong,.output-package small{display:block;overflow-wrap:anywhere}
.output-package small{margin-top:6px;color:var(--muted);font-size:12px}
.output-package-index{font-variant-numeric:tabular-nums;color:var(--muted)}
.output-trace{border-top:1px solid var(--line);padding-top:14px;margin-top:14px}
#project-editor{grid-column:1/-1}
#project-overview{display:flex;flex-direction:column}
#project-overview>.surface{width:100%}
#project-overview>#project-editor:not([open]){display:none}
.project-overview-head{display:flex;align-items:center;gap:12px;margin:24px 0 12px}
.project-overview-head h2{margin:0;flex:1}
#notice{position:sticky;top:60px;z-index:10}
.knowledge-edit{margin-top:18px;padding-top:12px;border-top:1px solid var(--line)}
.knowledge-edit>summary{cursor:pointer;color:var(--iris)}
#revision-tools{margin-top:20px;padding-top:16px;border-top:1px solid var(--line)}
#revision-tools>summary{cursor:pointer;color:var(--muted)}
@media(min-width:960px) and (max-width:1120px){
 .knowledge-grid{grid-template-columns:220px minmax(0,1fr)}
 #cards{max-height:70vh;overflow:auto}
 .card-columns{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:959px){#cards{max-height:280px;overflow:auto}}
@media(max-width:600px){
 #requirement-browser[open]{grid-template-columns:minmax(0,1fr)}
 .matrix-row{grid-template-columns:minmax(0,1fr)}
 .matrix-row>.matrix-status{grid-column:1;grid-row:auto;width:128px}
 .matrix-editor-grid{grid-template-columns:minmax(0,1fr);padding:12px}
 .matrix-editor-grid .matrix-dimension,.matrix-editor-grid .matrix-priority,.matrix-editor-grid .remove-row{grid-column:1;grid-row:auto}
 .project-overview-head{flex-wrap:wrap}
}
@media(prefers-reduced-motion:reduce){body *,body *::before,body *::after{transition:none!important;animation:none!important}}
`;
export const workspaceScript=String.raw`
function setupWorkspaceTabs(group,attribute,activate){
 const buttons=[...document.querySelectorAll(group+' ['+attribute+']')];
 buttons.forEach((b,index)=>{
  b.onclick=()=>activate(b.getAttribute(attribute));
  b.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(index+1)%buttons.length;else if(e.key==='ArrowLeft')next=(index-1+buttons.length)%buttons.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=buttons.length-1;else return;e.preventDefault();buttons[next].click();buttons[next].focus()};
 });
}
function setCollectTab(name){
 if(!['add','discover','records'].includes(name))name='add';
 document.querySelectorAll('[data-collect-panel]').forEach(e=>e.hidden=e.dataset.collectPanel!==name);
 document.querySelectorAll('#collect-tabs [data-collect-tab]').forEach(e=>{const active=e.dataset.collectTab===name;e.setAttribute('aria-selected',String(active));e.tabIndex=active?0:-1});
}
function setSettingsTab(name){
 document.querySelectorAll('[data-settings-panel]').forEach(e=>e.hidden=e.dataset.settingsPanel!==name);
 document.querySelectorAll('[data-settings-tab]').forEach(e=>{const active=e.dataset.settingsTab===name;e.setAttribute('aria-selected',String(active));e.tabIndex=active?0:-1});
}
function renderProjectDirectory(){
 const box=$('project-directory');if(!box)return;
 const signature=JSON.stringify([project?.id,projects.map(p=>[p.id,p.revision,p.status])]);if(box.dataset.signature===signature)return;
 box.dataset.signature=signature;box.replaceChildren();
 for(const p of projects){
  const row=node('article',undefined,box,'project-entry');row.dataset.current=String(p.id===project?.id);
  const info=node('div',undefined,row);node('h3',p.positioning,info);node('p',p.audience+' · '+(p.refs||[]).length+' 条采用知识 · '+({active:'进行中',archived:'已归档',deleted:'回收站'}[p.status]||p.status),info,'muted');
  button(p.id===project?.id?'继续设计':'打开项目',row,async()=>{if(p.id!==project?.id){resetContext();await api('project.activate',{id:p.id});project=p;await refresh()}view('design')},'secondary');
 }
 if(!projects.length){node('h3','创建第一个项目',box);node('p','项目会把采用的知识、需求和设计成果放在一起。',box);button('新建项目',box,()=>$('new-project').click())}
 $('edit-project').disabled=!project;
}
setupWorkspaceTabs('#collect-tabs','data-collect-tab',setCollectTab);
setupWorkspaceTabs('#settings-tabs','data-settings-tab',setSettingsTab);
document.querySelectorAll('.collection-guide [data-collect-tab]').forEach(e=>e.onclick=()=>setCollectTab(e.dataset.collectTab));
$('edit-project').onclick=()=>{$('project-editor').open=true;$('project-editor').scrollIntoView({block:'nearest'});$('positioning').focus({preventScroll:true})};
setCollectTab('add');setSettingsTab('text');
`;
