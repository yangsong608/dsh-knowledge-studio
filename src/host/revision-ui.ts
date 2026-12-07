export const revisionHTML = `
<section id="revision-workspace" class="surface revision-workspace" aria-labelledby="revision-heading">
  <div class="section-head"><div><h2 id="revision-heading">继续完善成果</h2><p class="muted">说出哪里需要调整，保留每次修改与原版本。</p></div><button type="button" id="revision-refresh" class="secondary">刷新成果</button></div>
  <div class="revision-tabs" role="tablist" aria-label="修改方式">
    <button type="button" id="revision-edit-tab" role="tab" aria-selected="true" aria-controls="revision-edit-panel">对话修改成果</button>
    <button type="button" id="revision-redo-tab" role="tab" aria-selected="false" aria-controls="revision-redo-panel">需求修复后重做</button>
  </div>
  <section id="revision-edit-panel" role="tabpanel" aria-labelledby="revision-edit-tab">
    <div class="revision-layout">
      <div class="revision-context">
        <label>这次修改哪个成果<select id="revision-target"><option value="">选择已有成果</option></select></label>
        <p id="revision-source-note" class="hint">生成首个成果后，可以在这里继续对话修改。</p>
        <div id="revision-knowledge-basis" class="revision-knowledge-basis"></div>
        <fieldset class="revision-scope"><legend>修改范围</legend><label><input type="radio" name="revision-scope" value="partial" checked>只修改选中部分</label><label><input type="radio" name="revision-scope" value="all">重新整理全部</label></fieldset>
        <div id="revision-parts" class="revision-parts"></div>
        <p id="revision-scope-note" class="hint">未选内容会保留；有关联影响时会提示复核。</p>
        <button type="button" id="revision-fix-requirements" class="secondary">要改变需求？先修复需求</button>
      </div>
      <div class="revision-conversation">
        <div id="revision-history" class="revision-history" role="log" aria-live="polite" aria-label="成果修改对话"><p class="muted">选择成果后，写下这次想调整的地方。</p></div>
        <form id="revision-form"><label for="revision-message">这次怎么改</label><textarea id="revision-message" rows="4" maxlength="8000" placeholder="例如：保留现有布局，只把说明写得更易懂；或只修改第二个镜头的动作。" required></textarea><div class="revision-compose-actions"><span id="revision-state" role="status" class="hint"></span><button type="submit" id="revision-send">发送修改意见</button></div></form>
      </div>
    </div>
  </section>
  <section id="revision-redo-panel" role="tabpanel" aria-labelledby="revision-redo-tab" hidden>
    <div class="revision-impact-intro"><div><h3>先修复需求，再选择重做范围</h3><p>已确认需求也可以调整。保存并重新确认后，检查哪些成果需要更新。</p></div><button type="button" id="revision-impact-check" class="secondary">检查当前需求的影响</button></div>
    <p id="revision-impact-state" role="status" class="hint">先在“核对需求”完成修复与确认。</p>
    <div id="revision-impact-changes"></div><div id="revision-impact-targets" class="revision-impact-targets"></div>
    <label>补充本次重做的要求<textarea id="revision-redo-message" rows="2" maxlength="8000" placeholder="可补充希望保留的内容，以及这次修复的重点。"></textarea></label>
    <div class="actions"><button type="button" id="revision-impact-all" class="secondary">选中全部受影响成果</button><button type="button" id="revision-impact-none" class="secondary">清空选择</button><button type="button" id="revision-redo-submit">重做所选成果</button></div>
    <p class="hint">未选择重做的受影响成果仍保留为历史版本。短剧创作文档的修改不会自动提交视频。</p>
  </section>
  <details class="revision-task-history"><summary>修改任务与版本记录</summary><div id="revision-jobs"></div></details>
</section>`

/** Global viewer: it must not inherit a collapsed editor's hidden state. */
export const revisionOutputDialogHTML = `<dialog id="revision-output-dialog" aria-labelledby="revision-output-title"><div class="section-head"><h2 id="revision-output-title">成果版本</h2><button type="button" id="revision-output-close" class="secondary">关闭版本查看</button></div><div id="revision-output-body"></div></dialog>`

export const revisionCSS = `
.revision-version-text{white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;font-size:14px;line-height:1.8}#revision-output-dialog{width:min(96vw,1100px);max-height:92vh}.revision-product-body{max-width:940px;margin:24px auto;line-height:1.8}.revision-version-image{cursor:zoom-in;display:block;max-width:100%;height:auto}.revision-workspace{margin:24px 0;scroll-margin-top:90px}.revision-workspace .section-head p{margin:5px 0 0}.revision-tabs{display:flex;gap:6px;border-bottom:1px solid var(--line);margin:20px 0}.revision-tabs button{background:transparent;color:var(--muted);box-shadow:none;border:0;border-radius:0;padding:12px 16px;border-bottom:3px solid transparent}.revision-tabs [aria-selected=true]{color:var(--iris);border-bottom-color:var(--iris);font-weight:650}.revision-layout{display:grid;grid-template-columns:minmax(220px,1fr) minmax(0,2fr);gap:24px}.revision-context{border-right:1px solid var(--line);padding-right:24px;min-width:0}.revision-scope{border:0;padding:0;margin:20px 0 12px}.revision-scope legend{font-size:13px;font-weight:650;margin-bottom:10px}.revision-scope label,.revision-part,.revision-impact-choice{display:flex;align-items:flex-start;gap:9px;margin:9px 0;font-weight:400}.revision-workspace input[type=checkbox],.revision-workspace input[type=radio]{width:auto;flex:none;accent-color:var(--iris);margin-top:4px}.revision-parts{max-height:280px;overflow:auto;padding:0 4px}.revision-part span,.revision-impact-choice span{min-width:0;overflow-wrap:anywhere}.revision-part small,.revision-impact-choice small{display:block;color:var(--muted);font-size:12px;margin-top:4px}.revision-conversation{min-width:0}.revision-history{min-height:140px;max-height:400px;overflow:auto;padding:16px;background:var(--surface-soft);border-radius:10px;margin-bottom:16px}.revision-turn{margin:0 0 14px;padding:10px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}.revision-turn:last-child{border:0;margin-bottom:0}.revision-turn p{white-space:pre-wrap;margin:6px 0}.revision-turn small{color:var(--muted)}.revision-compose-actions{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:12px}.revision-compose-actions .hint{flex:1}.revision-impact-intro{display:flex;gap:20px;align-items:center;justify-content:space-between}.revision-impact-intro p{color:var(--muted)}.revision-impact-targets{margin:16px 0}.revision-impact-choice{padding:14px;border:1px solid var(--line);border-radius:8px}.revision-task-history{border-top:1px solid var(--line);margin-top:24px;padding-top:16px}.revision-task-history summary{cursor:pointer;color:var(--muted)}.revision-task{padding:14px 0;border-bottom:1px solid var(--line)}.revision-task p{margin:6px 0;overflow-wrap:anywhere}.revision-workspace [hidden]{display:none!important}@media(max-width:850px){.revision-layout{grid-template-columns:1fr}.revision-context{border-right:0;border-bottom:1px solid var(--line);padding-right:0;padding-bottom:18px}.revision-impact-intro{align-items:flex-start;flex-direction:column}.revision-compose-actions{align-items:stretch;flex-direction:column}.revision-tabs button{padding:10px;font-size:13px}}
`

export const revisionScript = String.raw`
let revisionTargets=[],revisionJobs=[],revisionImpact,revisionProjectId='',revisionSelected='',revisionBusy=false,revisionEpoch=0;
const revisionDrafts=new Map();
function revisionKey(t){return [t.kind,t.ref?.id,t.ref?.revision,t.candidateId||''].join(':')}
function revisionLabel(t){return ({variants:'UI 设计',ui:'UI 设计',product:'产品方案',artifact:'DEMO 页面',demo:'DEMO 页面',drama:'短剧计划',video:'短剧视频'}[t.kind]||t.kind)+' · '+(t.label||t.title||t.ref?.id||'成果').replace(/^(?:UI 设计包 |DEMO 设计包 |DEMO 实现 |产品方案 |短剧计划 )/,'')+' · '+(t.version?.label||('v'+(t.ref?.revision||1)))+(t.isCurrent===false?' · 历史':t.compatibility?.applicable===false?' · 需求已变':'')}
function revisionSource(t){return {kind:t.kind,ref:t.ref,...(t.candidateId?{candidateId:t.candidateId}:{})}}
function revisionPartName(p){return (p.label||p.title||p.id).replace(/^字段 /,'')}
function revisionParts(t){return t?.partIds||t?.parts||[]}
function revisionResults(j){return j.resultRefs||j.newRefs||(j.resultRef?[j.resultRef]:[])}
function revisionUserText(j){return j.turns?.filter(t=>t.role==='user').at(-1)?.text||j.request||j.input?.message||j.instruction||''}
function revisionTarget(){return revisionTargets.find(t=>revisionKey(t)===revisionSelected)}
function revisionDraft(){const key=revisionProjectId+'|'+revisionSelected;if(!revisionDrafts.has(key))revisionDrafts.set(key,{message:'',scope:'partial',parts:[]});return revisionDrafts.get(key)}
function revisionError(error){return error.message||({REVISION_SCOPE_MISMATCH:'模型改动了未选择的部分，本次结果未替换原成果。可缩小意见范围后重试，或明确选择全部。',REVISION_NO_CHANGE:'这次没有产生所选部分的实际变化，请补充更具体的修改意见。',REQUIREMENTS_CHANGED:'执行期间需求已变化，请重新确认并检查重做范围。',STALE_SOURCE:'原成果已有新版本，请刷新后选择新版本继续修改。',DRAMA_CONTINUITY_REVIEW_FAILED:'局部修改引起了关联矛盾，请查看问题并扩大需要同步修订的范围。'}[error.code]||error.code)}
function revisionStatus(text){$('revision-state').textContent=text||''}
function revisionCurrentRequirements(target){
 if(!requirementSession)throw Error('请先打开此成果对应的需求会话。');
 if(target?.requirementsRef&&requirementSession.id!==target.requirementsRef.id)throw Error('请先切换到此成果对应的需求会话。');
 if(matrixDirty)throw Error('需求还有未保存的修改，请先保存并重新确认。');
 const rows=requirementSession.matrix||[];
 const must=rows.filter(r=>r.priority==='must');if(!rows.length||rows.some(r=>r.needsReview)||!must.length||must.some(r=>r.status!=='confirmed'||!r.acceptance?.trim()))throw Error('请先核对并确认当前需求，再修改或重做成果。');
 return requirementRef();
}
async function refreshRevisions(){
 const owner=project?.id||'',epoch=++revisionEpoch;
 if(owner!==revisionProjectId){$('revision-output-dialog').close();$('revision-output-body').replaceChildren();revisionProjectId=owner;revisionSelected='';revisionImpact=undefined;revisionTargets=[];revisionJobs=[];renderRevisionTargets();renderRevisionHistory();$('revision-impact-targets').replaceChildren();$('revision-impact-changes').replaceChildren();$('revision-impact-state').textContent='先在“核对需求”完成修复与确认。';}
 if(!owner){renderRevisionTargets();renderRevisionHistory();return}
 const [targetsResult,jobsResult]=await Promise.all([api('studio.revisions.targets'),api('studio.revisions.list')]);
 if(epoch!==revisionEpoch||owner!==project?.id)return;
 const previousTarget=revisionTarget();revisionTargets=targetsResult.targets||[];revisionJobs=jobsResult.jobs||[];
 if(previousTarget){const completed=[...revisionJobs].filter(j=>j.status==='completed'&&j.source?.ref?.id===previousTarget.ref.id&&j.source?.ref?.contentHash===previousTarget.ref.contentHash).at(-1);const next=revisionTargets.find(t=>revisionResults(completed||{}).some(r=>r.id===t.ref.id&&r.contentHash===t.ref.contentHash));if(next&&revisionKey(next)!==revisionSelected){const draft=revisionDraft();revisionSelected=revisionKey(next);const nextDraft=revisionDraft();nextDraft.scope=draft.scope;nextDraft.parts=draft.parts.filter(id=>revisionParts(next).some(p=>p.id===id))}}
 renderRevisionTargets();renderRevisionHistory();
}
let outputSelection='',outputProject='',outputPreviewRequest=0;
function renderDesignOutputLibrary(){
 const box=$('design-output-library');if(!box)return;
 const designs=revisionTargets.filter(t=>t.kind==='variants');
 if(outputProject!==project?.id){outputProject=project?.id||'';outputSelection='';box.dataset.signature='';outputPreviewRequest++}
 const signature=JSON.stringify(designs.map(t=>[revisionKey(t),t.label,t.isCurrent,t.compatibility]));
 if(box.dataset.signature===signature&&box.childElementCount)return;
 box.dataset.signature=signature;box.replaceChildren();
 if(designs.length&&$('generation-plan'))$('generation-plan').before(box);
 if(!designs.length){node('div','生成的 UI 方案会出现在这里。每个批次都可单独查看。',box,'empty');return}
 const head=node('div',undefined,box,'section-head');node('h3','全部设计方案 · '+designs.length+' 个设计包',head);node('span','选择左侧方案查看',head,'muted');
 const browser=node('div',undefined,box,'output-browser'),list=node('div',undefined,browser,'output-package-list');list.setAttribute('aria-label','选择设计方案');
 const preview=node('section',undefined,browser);preview.id='output-preview';preview.setAttribute('aria-live','polite');
 if(!designs.some(t=>revisionKey(t)===outputSelection))outputSelection=revisionKey(designs[0]);
 designs.forEach((t,index)=>{
  const historical=t.isCurrent===false||t.compatibility?.applicable===false;
  const b=button('',list,()=>showOutputPackage(t),'output-package');b.dataset.outputKey=revisionKey(t);b.setAttribute('aria-pressed',String(revisionKey(t)===outputSelection));
  node('span',String(index+1).padStart(2,'0'),b,'output-package-index');const label=node('span',undefined,b);node('strong',t.label||t.title||'设计方案',label);node('small',(historical?'历史方案':'当前版本')+' · v'+t.ref.revision,label);
 });
 void showOutputPackage(designs.find(t=>revisionKey(t)===outputSelection)).catch(e=>{if(e.code!=='CONTEXT_CHANGED')note(e.message)});
}
async function showOutputPackage(target){
 if(!target||!project)return;
 outputSelection=revisionKey(target);const request=++outputPreviewRequest,owner=project.id,box=$('output-preview');
 document.querySelectorAll('[data-output-key]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.outputKey===outputSelection)));
 box.replaceChildren();node('p','正在读取此方案…',box,'hint');
 try{
  const detail=await api('studio.revisions.output',{source:revisionSource(target)});
  if(request!==outputPreviewRequest||owner!==project?.id||!box.isConnected)return;
  box.replaceChildren();const asset=detail.asset,head=node('div',undefined,box,'output-preview-head');node('h3',target.label||target.title||'设计方案',head);
  node('p',detail.compatibility?.applicable===false?'历史需求下的方案 · 保留供比较，不能作为本次确认结果':detail.isCurrent===false?'历史版本 · 只读查看':'当前版本 · 请检查后再采用',head,'hint');
  const images=node('div',undefined,box,'output-preview-images');let count=0;
  for(const c of [...(asset.eligible||[]),...(asset.exploratory||[])]){
   const file=(c.imageManifest?.files||[]).find(f=>f.name==='default.png')||(c.imageManifest?.files||[]).find(f=>f.name.endsWith('.png'));if(!file)continue;count++;
   const figure=node('figure',undefined,images),img=node('img',undefined,figure);img.src=assetURL(detail.ref,c.id,file.name);img.alt=c.title||'设计预览';img.onclick=()=>openImage(img.src,img.alt);node('figcaption',c.title||'方案 '+count,figure);
   img.onerror=()=>{img.remove();node('p','预览图无法读取，请打开详情检查此版本。',figure,'stale-warning')};
  }
  if(!count)node('p','此记录没有可读取的设计图，请打开详情查看。',images,'empty');
  const actions=node('div',undefined,box,'output-preview-actions');button('放大与查看详情',actions,()=>openRevisionOutput(revisionSource(target)));
  if(target.isCurrent!==false&&target.compatibility?.applicable!==false)button('对话修改此方案',actions,()=>openRevision('variants',target.ref.id));
  const trace=node('details',undefined,box,'output-trace');node('summary','查看此方案的验证状态',trace);renderEvidence(detail.evidence,trace);
 }catch(e){if(request!==outputPreviewRequest||owner!==project?.id)return;box.replaceChildren();node('p','方案读取失败：'+e.message,box,'stale-warning');button('重新读取',box,()=>showOutputPackage(target));}
}

function renderRevisionTargets(){
 renderDesignOutputLibrary();
 const select=$('revision-target'),focused=document.activeElement===select;
 const previous=select.value;select.replaceChildren(new Option(revisionTargets.length?'选择要继续修改的成果':'还没有可修改的成果',''));
 for(const t of revisionTargets)select.add(new Option(revisionLabel(t),revisionKey(t)));
 if(!revisionTargets.some(t=>revisionKey(t)===revisionSelected))revisionSelected='';
 select.value=revisionSelected;
 if(previous!==select.value||!focused)renderRevisionContext();
 $('revision-send').disabled=revisionBusy||!revisionSelected||!project||revisionTarget()?.isCurrent===false||revisionTarget()?.compatibility?.applicable===false;
}
function renderRevisionContext(){
 const t=revisionTarget(),d=revisionDraft(),parts=$('revision-parts');
 if(document.activeElement!==$('revision-message'))$('revision-message').value=d.message;
 for(const radio of document.querySelectorAll('input[name=revision-scope]'))radio.checked=radio.value===d.scope;
 $('revision-source-note').textContent=t?'原成果 '+(t.version?.label||('v'+t.ref.revision))+'；需求 v'+(t.requirementsRef?.revision||'未绑定')+'；'+(t.isCurrent===false?'这是历史成果，请选择当前成果继续修改。':'')+(t.compatibility?.applicable===false?'需求已变化；重新确认后请切换到“需求修复后重做”。':'本次将保留原成果及其需求依据。'):'生成首个成果后，可以在这里继续对话修改。';
 const basis=$('revision-knowledge-basis');basis.replaceChildren();if(t){node('small','当前项目采用 '+(project.refs||[]).length+' 条知识；执行时固定实际采用版本。',basis);(project.refs||[]).forEach((ref,index)=>button('查看采用知识 '+(index+1)+' · v'+ref.revision,basis,async()=>{view('knowledge');await showCard(ref)},'link'))}
 const all=d.scope==='all';parts.hidden=all;
 const signature=JSON.stringify([revisionSelected,revisionParts(t)]);if(parts.dataset.signature!==signature){parts.dataset.signature=signature;parts.replaceChildren();for(const part of revisionParts(t)){const label=node('label',undefined,parts,'revision-part'),input=node('input',undefined,label);input.type='checkbox';input.value=part.id;input.checked=d.parts.includes(part.id);input.setAttribute('aria-label',revisionPartName(part));const span=node('span',revisionPartName(part),label);if(part.description)node('small',part.description,span);input.onchange=()=>{d.parts=[...parts.querySelectorAll('input:checked')].map(i=>i.value)}}}else{for(const input of parts.querySelectorAll('input'))input.checked=d.parts.includes(input.value)}
 $('revision-scope-note').textContent=all?'将依据本次反馈重新整理此成果，原版本继续保留。':(revisionParts(t)).length?'只修改勾选部分；未选内容保留，关联矛盾会提示复核。':'当前成果没有可安全定位的部分，请选择“重新整理全部”。';
}
function renderRevisionHistory(){
 const history=$('revision-history'),tasksBox=$('revision-jobs'),t=revisionTarget();history.replaceChildren();tasksBox.replaceChildren();
 const shownTurns=new Set();const matching=revisionJobs.filter(j=>!t||j.source?.ref?.id===t.ref.id||revisionResults(j).some(r=>r.id===t.ref.id)||j.source?.candidateId&&j.source.candidateId===t.candidateId);
 for(const j of [...matching].sort((a,b)=>String(a.createdAt||a.created||'').localeCompare(String(b.createdAt||b.created||'')))){
  const row=node('article',undefined,history,'revision-turn');for(const turn of j.turns||[{role:'user',text:revisionUserText(j)}]){const key=JSON.stringify([turn.role,turn.at,turn.text]);if(shownTurns.has(key))continue;shownTurns.add(key);node('b',turn.role==='user'?'你的修改意见':'修改反馈',row);node('p',turn.text||'',row)}node('small',(j.scope==='partial'?'部分修改':'全部整理')+' · '+(stages[j.status]||j.status),row);node('p',j.messageText||j.error?.details?.message||j.error?.message||j.error?.code||'',row);for(const ref of revisionResults(j)){const result=revisionTargets.find(t=>t.ref.id===ref.id&&t.ref.contentHash===ref.contentHash);node('small',result?'成果 '+(result.version?.label||'v'+ref.revision)+'，原版本保留':'已生成新版本，原版本保留',row)}
 }
 if(!matching.length)node('p',t?'写下具体反馈，下一版会以此成果为基础继续修改。':'选择成果后，写下这次想调整的地方。',history,'muted');
 for(const j of [...revisionJobs].reverse()){
  const row=node('article',undefined,tasksBox,'revision-task');node('b',(stages[j.status]||j.status)+' · '+(j.source?.kind||'成果修改'),row);node('p',revisionUserText(j)||j.message||'',row);if(j.error?.code)node('p',revisionError(j.error),row,'stale-warning');for(const issue of j.error?.details?.issues||[])node('p',issue,row,'stale-warning');if(j.error?.details?.suggestedPartIds?.length)node('p','建议同时检查：'+j.error.details.suggestedPartIds.map(id=>revisionParts(t).find(p=>p.id===id)?.label||id).join('、'),row,'hint');if(j.preserved?.length)node('p','已核对并保留 '+j.preserved.length+' 个未修改部分。',row,'hint');for(const warning of j.warnings||[])node('p',typeof warning==='string'?warning:warning.message||warning.code,row,'hint');
  if(['failed','cancelled','interrupted','stale'].includes(j.status)&&j.source)button('带着原意见继续修改',row,async()=>{await openRevision(j.source.kind,j.source.ref.id,j.source.candidateId);const draft=revisionDraft();draft.message=revisionUserText(j);draft.scope=j.scope||'partial';draft.parts=(j.partIds||[]).filter(id=>revisionParts(revisionTarget()).some(p=>p.id===id));renderRevisionContext();$('revision-message').value=draft.message;$('revision-message').focus()},'secondary');
  const redoPending=Boolean(j.failed?.length||(j.results||[]).some(result=>result.status!=='completed'))
  if(j.mode==='redo'&&(['failed','cancelled','interrupted'].includes(j.status)||(j.status==='completed'&&redoPending)))button('重试未完成的重做项',row,async()=>{await api('studio.revisions.retry',{id:j.id});await refreshRevisions()},'secondary')
  if(j.retryOf)node('p','仅重试上一批次未完成项；此前完成结果保留，未全量重跑。',row,'hint');
  if(j.knowledgeRefs?.length){const knowledge=node('details',undefined,row);node('summary','本次实际采用的知识（'+j.knowledgeRefs.length+'）',knowledge);j.knowledgeRefs.forEach((ref,index)=>button('知识 '+(index+1)+' · v'+ref.revision,knowledge,async()=>{view('knowledge');await showCard(ref)},'link'))}
  for(const failed of j.failed||[])node('p','重做未完成：'+(failed.kind||'成果')+' · '+revisionError(failed.error||{}),row,'stale-warning');
  if(['running','queued'].includes(j.status))button('取消修改',row,async()=>{await api('studio.revisions.cancel',{id:j.id});await refreshRevisions()},'secondary');
  if(j.source)button('查看修改前的成果',row,()=>openRevisionOutput(j.source),'secondary');
  for(const result of j.results||[]){if(result.target)button('查看重做前的成果',row,()=>openRevisionOutput(result.target),'secondary');for(const ref of result.resultRefs||[])button('查看重做后的成果',row,()=>openRevisionOutput({kind:result.target.kind,ref}),'secondary')}
  if(!j.results?.length)for(const ref of revisionResults(j))button('查看修改后的成果',row,()=>openRevisionResult(j,ref),'secondary');
 }
}
async function openRevisionResult(job,ref){
 const kind=job.resultKind||job.targetKind||job.source?.kind;
 if(['variants','artifact','product','drama'].includes(kind))await openRevisionOutput({kind,ref});
}
async function openRevisionOutput(source){
 const owner=project.id,detail=await api('studio.revisions.output',{source:{kind:source.kind,ref:source.ref}});if(project?.id!==owner)return;
 const asset=detail.asset,box=$('revision-output-body');box.replaceChildren();$('revision-output-title').textContent=({variants:'UI 设计',artifact:'DEMO 页面',product:'产品方案',drama:'短剧计划'}[detail.kind]||'成果')+' · '+(detail.version?.label||('v'+detail.ref.revision));
 node('p',(detail.isCurrent?'此成果的最新版本':'此成果的历史版本')+' · 只读查看；采用的需求 v'+(asset.requirementsRef?.revision||'—')+'。',box,'hint');
 if(detail.compatibility?.applicable===false)node('p','此版本绑定的需求已变化，保留供对照。',box,'stale-warning');
 renderEvidence(detail.evidence,box);
 if(detail.kind==='product'){const documentBox=node('div',undefined,box,'revision-product-body');node('h3',asset.document?.title||asset.id,documentBox);renderProductBody(asset,documentBox);button('下载此版本方案',box,()=>downloadText((asset.document?.title||asset.id)+'-v'+detail.ref.revision+'.md',asset.markdown||''),'secondary')}
 if(detail.kind==='drama'){node('h3',asset.document?.title||asset.id,box);for(const [name,text]of Object.entries(asset.documents||{})){const d=node('details',undefined,box);d.open=true;node('summary',name,d);node('pre',text,d,'revision-version-text');button('下载 '+name,d,()=>downloadText(name,text),'secondary')}}
 if(detail.kind==='variants'){for(const c of [...(asset.eligible||[]),...(asset.exploratory||[])]){node('h3',c.title||c.id,box);const file=(c.imageManifest?.files||[]).find(f=>f.name==='default.png')||(c.imageManifest?.files||[]).find(f=>f.name.endsWith('.png'));if(file){const img=node('img',undefined,box,'revision-version-image');img.src=assetURL(detail.ref,c.id,file.name);img.alt=(c.title||c.id)+' · '+(detail.version?.label||('v'+detail.ref.revision));img.onclick=()=>openImage(img.src,img.alt);img.onerror=()=>{img.remove();node('p','此版本的图片无法读取，请检查文件完整性。',box,'stale-warning')}}}}
 if(detail.kind==='artifact')button('打开此版本 DEMO',box,async()=>{const result=await api('preview',{kind:'artifact',ref:detail.ref});window.open(result.url,'_blank','noopener,noreferrer')},'secondary');
 $('revision-output-dialog').showModal();
}
$('revision-output-close').onclick=()=>$('revision-output-dialog').close();
function setRevisionTab(tab){for(const key of ['edit','redo']){$('revision-'+key+'-tab').setAttribute('aria-selected',String(tab===key));$('revision-'+key+'-panel').hidden=tab!==key}}
async function openRevision(kind,id,candidateId){
 $('revision-tools').open=true;
 view('design');setDesignStep('output',false);await refreshRevisions();
 const t=revisionTargets.find(x=>x.kind===kind&&x.ref.id===id);
 if(t){revisionSelected=revisionKey(t);if(candidateId&&revisionParts(t).some(p=>p.id==='candidate:'+candidateId)){revisionDraft().parts=['candidate:'+candidateId];revisionDraft().scope='partial'}$('revision-target').value=revisionSelected;renderRevisionContext();renderRevisionHistory();setRevisionTab('edit');if(t.requirementsRef?.id&&t.requirementsRef.id!==requirementSession?.id&&!matrixDirty)await loadRequirement(t.requirementsRef.id)}
 $('revision-workspace').scrollIntoView({block:'start'});if(t)$('revision-message').focus();
}
$('open-revision-workspace').onclick=run(async()=>{$('revision-tools').open=true;await refreshRevisions();setRevisionTab('edit');$('revision-workspace').scrollIntoView({block:'start'})});
$('open-revision-impact').onclick=()=>{$('revision-tools').open=true;setRevisionTab('redo');$('revision-workspace').scrollIntoView({block:'start'})};
$('revision-refresh').onclick=run(refreshRevisions);
$('revision-target').onchange=run(async()=>{revisionSelected=$('revision-target').value;renderRevisionContext();renderRevisionHistory();const t=revisionTarget();if(t?.requirementsRef?.id&&t.requirementsRef.id!==requirementSession?.id&&!matrixDirty)await loadRequirement(t.requirementsRef.id);$('revision-send').disabled=revisionBusy||!t||t.isCurrent===false||t.compatibility?.applicable===false});
$('revision-message').oninput=()=>revisionDraft().message=$('revision-message').value;
for(const radio of document.querySelectorAll('input[name=revision-scope]'))radio.onchange=()=>{revisionDraft().scope=radio.value;renderRevisionContext()};
$('revision-edit-tab').onclick=()=>setRevisionTab('edit');$('revision-redo-tab').onclick=()=>setRevisionTab('redo');
$('revision-fix-requirements').onclick=()=>{setDesignStep('matrix');note('可直接编辑已确认需求，或返回问答纠正历史回答；保存、重新确认后再检查重做范围。')};
$('revision-form').onsubmit=run(async()=>{
 if(revisionBusy)return;const t=revisionTarget();if(!t)throw Error('请先选择要修改的成果。');const d=revisionDraft(),message=$('revision-message').value.trim();if(!message)throw Error('请写下这次需要调整的地方。');if(d.scope==='partial'&&!d.parts.length)throw Error('请勾选要修改的部分，或选择重新整理全部。');
 if(t.isCurrent===false)throw Error('这是历史成果，请刷新后选择当前成果继续修改。');if(t.compatibility?.applicable===false)throw Error('此成果的需求已变化，请使用“需求修复后重做”检查影响并选择成果。');const requirementsRef=revisionCurrentRequirements(t),owner=project.id,key=revisionSelected;revisionBusy=true;$('revision-send').disabled=true;revisionStatus('正在提交修改意见…');
 try{await api('studio.revisions.start',{source:revisionSource(t),requirementsRef,message,scope:d.scope,...(d.scope==='partial'?{partIds:d.parts}: {})});d.message='';if(project?.id===owner&&revisionSelected===key)$('revision-message').value='';revisionStatus('已提交，完成后可查看新成果；原版本保留。');await refreshRevisions();await refresh()}finally{revisionBusy=false;renderRevisionTargets()}
});
$('revision-impact-check').onclick=run(async()=>{
 const requirementsRef=revisionCurrentRequirements(),owner=project.id;$('revision-impact-state').textContent='正在检查需求变更与成果引用…';const source=revisionTarget()?.requirementsRef;const prior=source?.id===requirementsRef.id&&source.contentHash!==requirementsRef.contentHash?source:revisionTargets.map(t=>t.requirementsRef).filter(r=>r?.id===requirementsRef.id&&r.revision<requirementsRef.revision).sort((a,b)=>a.revision-b.revision)[0];const result=await api('studio.revisions.impact',{requirementsRef,...(prior?{sourceRequirementsRef:prior}:{})});if(owner!==project?.id)return;revisionImpact=result;
 const changes=$('revision-impact-changes'),targetsBox=$('revision-impact-targets');changes.replaceChildren();targetsBox.replaceChildren();
 const changed=Array.isArray(result.changes)?result.changes:Object.entries(result.changes||{}).flatMap(([kind,rows])=>rows.map(r=>({...r,kind})));for(const change of changed)node('p',(change.id||change.requirementId||'需求')+' · '+({added:'新增',removed:'删除',changed:'修改'}[change.kind||change.type]||change.kind||change.type||'变化'),changes,'hint');
 const affected=(result.impacts||result.targets||[]).filter(t=>t.affected!==false&&t.canRedo!==false);revisionImpact.selectedTargets=affected;
 for(const t of affected){const label=node('label',undefined,targetsBox,'revision-impact-choice'),input=node('input',undefined,label);input.type='checkbox';input.value=revisionKey(t);input.checked=true;const span=node('span',revisionLabel(t),label);node('small',t.reason||(t.reasons||[]).join('；')||'此成果需要依据当前需求重新核对',span)}
 $('revision-impact-state').textContent=affected.length?'发现 '+affected.length+' 个受影响成果；可选择部分或全部重做。':'当前需求没有发现需要重做的成果。';
});
$('revision-impact-all').onclick=()=>{for(const c of document.querySelectorAll('#revision-impact-targets input'))c.checked=true};$('revision-impact-none').onclick=()=>{for(const c of document.querySelectorAll('#revision-impact-targets input'))c.checked=false};
$('revision-redo-submit').onclick=run(async()=>{
 if(revisionBusy)return;const requirementsRef=revisionCurrentRequirements();if(!revisionImpact)throw Error('请先检查需求变更影响。');if(revisionImpact.requirementsRef&&revisionImpact.requirementsRef.contentHash!==requirementsRef.contentHash)throw Error('需求又有更新，请重新检查影响。');
 const selected=new Set([...document.querySelectorAll('#revision-impact-targets input:checked')].map(c=>c.value)),targets=(revisionImpact.selectedTargets||[]).filter(t=>selected.has(revisionKey(t)));if(!targets.length){$('revision-impact-state').textContent='请至少选择一个需要重做的成果。';return}
 const message=$('revision-redo-message').value.trim()||'请依据修复后重新确认的当前需求重做此成果，保留仍符合需求的内容。';revisionBusy=true;$('revision-redo-submit').disabled=true;
 try{await api('studio.revisions.redo',{requirementsRef,message,targets:targets.map(revisionSource)});$('revision-impact-state').textContent='已提交 '+targets.length+' 个成果的重做任务；可在版本记录中查看每项结果。未选成果仍保留为历史。';await refreshRevisions();await refresh()}finally{revisionBusy=false;$('revision-redo-submit').disabled=false}
});
`
