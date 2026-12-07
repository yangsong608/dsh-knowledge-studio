import {withProductReview} from './fixtures/product-review.ts'
import {fixtureContract} from './fixtures/acceptance.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'
import {contentHash} from '../src/shared/schema.ts'

const tokens={background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
const requirement=(id:string,text:string,acceptance:string)=>{const row={id,dimension:'核心任务',requirement:text,priority:'must',status:'confirmed',needsReview:false,acceptance,origin:'manual',locked:true,sourceTurnIds:[]};return{...row,acceptanceContract:fixtureContract(row)}}

function page(version='A'){return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{margin:32px;font:16px system-ui}main{max-width:1000px}section{margin:16px 0;padding:16px;border:1px solid #ddd}button{background:#2859b8;color:white;padding:12px}</style></head><body><main><h1>知识检索 ${version}</h1><section data-revision-part="hero" data-requirement-id="search"><label for="term">关键词</label><input id="term"><button data-demo-action>检索知识</button><p role="status" data-demo-result hidden>已检索本地知识</p></section><section data-revision-part="results"><h2>结果</h2><p id="results">本地知识结果 ${version}</p></section></main><script>document.querySelector("[data-demo-action]").onclick=()=>{document.querySelector("[data-demo-result]").hidden=false}</script></body></html>`}

function setup(t:any,run:any,options:any={}){
 const root=mkdtempSync(join(tmpdir(),'studio-revisions-')),app=new Application(root,{autoRebuild:false,agent:{run:withProductReview(run)},...options})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 return {root,app}
}
function project(app:Application,id='alpha'){
 return app.flow.project('create',{id,positioning:'知识检索工具',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens})
}
function requirements(app:Application,p:any,id='requirements-alpha',matrix:any[]=[requirement('search','关键词检索知识','输入关键词后展示本地知识')]){
 return app.flow.assets.save('requirements',{id,projectId:p.id,mode:'ui',title:'检索',turns:[],questions:[],matrix,summary:''},0,undefined,p.id)
}
function brief(app:Application,p:any,session:any,outputKind='ui'){
 const matrix=session.matrix
 return app.flow.assets.save('brief',{id:'brief-'+session.id+'-'+outputKind,projectRef:toRef(p),requirementsRef:toRef(session),requirementMatrix:matrix,outputKind,request:'知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
}
async function settle(get:()=>any,timeout=30000){
 const started=Date.now()
 while(true){const value=get();if(!['running','queued'].includes(value.status))return value;if(Date.now()-started>timeout)throw new Error('revision job timeout');await new Promise(r=>setTimeout(r,20))}
}
function job(app:Application,id:string,projectId:string){return app.revisions.listJobs(projectId).find((j:any)=>j.id===id)}

test('UI variants partial revision re-renders selected candidate, preserves unselected candidate bytes and keeps old version readable',async t=>{
 const prompts:string[]=[]
 const run=async(prompt:string)=>{
  prompts.push(prompt)
  if(prompt.startsWith('REVISION_VARIANTS：'))return{taskId:'fixture-ui-revision',sessionId:'fixture-ui-revision-session',text:JSON.stringify({html:page('A').replace('本地知识结果 A','本地知识结果 B')})}
  const version=prompt.includes('direction 2')?'B':'A'
  return{taskId:'fixture-design-'+version,sessionId:'fixture-design-session-'+version,text:JSON.stringify({directions:[{title:'检索台'+version,rationale:'围绕检索任务',tradeoff:'本地样例',html:version==='B'?page('A').replace('max-width:1000px','max-width:1100px;display:grid;grid-template-columns:360px 1fr;gap:48px'):page('A')}]})}
 }
 const {app}=setup(t,run),p=project(app),session=requirements(app,p),b0=await brief(app,p,session),b=app.kb.assets.save('brief',{...b0,count:2},b0.revision,undefined,p.id),set=await app.visual.design(b,p.id)
 assert.equal(set.eligible.length,2)
 const oldRef=toRef(set),candidate=set.eligible[0],unselected=set.eligible[1]
 const oldUnselected=app.visual.asset(set,unselected.id,'default.png',p.id).content
 const adopted=await app.studio('studio.components.adopt',{id:'button'},p.id)
 const started=await app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:oldRef},requirementsRef:toRef(session),message:'只把结果区域改成 B，保留另一个候选',scope:'partial',partIds:['candidate:'+candidate.id+'::region:results']},p.id)
 assert.equal(started.status,'running')
 const done=await settle(()=>job(app,started.id,p.id))
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 assert.equal(done.newRefs.length,1)
 const next=app.flow.assets.read('variants',done.newRefs[0],p.id)
 assert.equal(next.previousRef.contentHash,oldRef.contentHash)
 assert.equal(next.comparisonStatus,'revised-requires-comparison');assert.deepEqual(next.layoutComparisons,[])
 assert.equal(next.eligible.length+next.exploratory.length,2)
 const nextUnselected=[...next.eligible,...next.exploratory].find((c:any)=>c.id===unselected.id)
 assert.ok(nextUnselected,'unselected candidate must be preserved')
 assert.equal(nextUnselected.htmlHash,unselected.htmlHash)
 for(const file of unselected.imageManifest.files)assert.deepEqual(app.visual.asset(next,unselected.id,file.name,p.id).content,app.visual.asset(set,unselected.id,file.name,p.id).content)
 assert.equal(app.visual.asset(next,unselected.id,'default.png',p.id).content.equals(oldUnselected),true,'unselected PNG bytes must be copied unchanged')
 const nextSelected=[...next.eligible,...next.exploratory].find((c:any)=>c.id===candidate.id)
 assert.notEqual(nextSelected.htmlHash,candidate.htmlHash)
 assert.equal(app.visual.asset(next,nextSelected.id,'default.png',p.id).content.length>100,true)
 assert.equal(app.visual.asset(set,candidate.id,'default.png',p.id).content.length>100,true,'old version remains readable')
 assert.equal(done.turns[0].text,'只把结果区域改成 B，保留另一个候选')
 assert.ok(done.taskIds.includes('fixture-ui-revision'))
 assert.equal(prompts.filter(p=>p.startsWith('REVISION_VARIANTS：')).length,1)
 assert.ok(done.revisionRef,'revision history asset must exist')
 assert.ok(done.knowledgeRefs.some((ref:any)=>ref.contentHash===adopted.card.contentHash),'job records the newly adopted fixed knowledge actually used')
 const revision=app.flow.assets.read('revision',done.revisionRef,p.id)
 assert.ok(revision.knowledgeRefs.some((ref:any)=>ref.contentHash===adopted.card.contentHash),'revision record records the newly adopted fixed knowledge actually used')
})

test('DEMO artifact partial revision actually verifies HTML, preserves unselected regions, and rejects global CSS changes without overwriting',async t=>{
 let revisionHTML=page('A').replace('已检索本地知识','已检索本地知识 B')
 const run=async(prompt:string)=>{
  if(prompt.startsWith('REVISION_ARTIFACT：'))return{taskId:'fixture-demo-revision',text:JSON.stringify({html:revisionHTML,summary:'只改检索区域'})}
  if(prompt.startsWith('Implement the selected design'))return{taskId:'fixture-demo-implement',text:JSON.stringify({html:page('A'),summary:'实现'})}
  return{taskId:'fixture-design',text:JSON.stringify({directions:[{title:'检索台',rationale:'围绕检索',tradeoff:'本地样例',html:page('A')}]})}
 }
 const {app}=setup(t,run),p=project(app),session=requirements(app,p),b=await brief(app,p,session),set=await app.visual.design(b,p.id)
 const selected=await app.visual.select({setRef:toRef(set),candidateId:set.eligible[0].id,why:'工程测试选择'},p.id)
 const implemented=await app.visual.implement(selected.spec,p.id)
 const oldRef=toRef(implemented.artifact)
 const adopted=await app.studio('studio.components.adopt',{id:'button'},p.id)
 const started=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:oldRef},requirementsRef:toRef(session),message:'只修改检索区域的结果文案',scope:'partial',partIds:['requirement:search']},p.id)
 const done=await settle(()=>job(app,started.id,p.id))
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 const next=app.flow.assets.read('artifact',done.newRefs[0],p.id)
 assert.equal(next.id,implemented.artifact.id)
 assert.equal(next.revision,2)
 assert.match(app.flow.artifactFiles(next)[next.entryPath]!.content.toString(),/已检索本地知识 B/)
 assert.match(app.flow.artifactFiles(implemented.artifact)[implemented.artifact.entryPath]!.content.toString(),/知识检索 A/,'old artifact revision must stay readable')
 assert.equal(done.preserved.some((x:any)=>x.partId==='requirement:search'),true)
 assert.ok(done.resultReports?.length===1,'real browser verification report must be registered')
 const verify=app.flow.assets.read('verification',done.resultReports[0],p.id)
 assert.equal(verify.artifactRef.contentHash,next.contentHash)
 assert.ok(verify.viewports?.length>0)
 assert.ok(done.knowledgeRefs.some((ref:any)=>ref.contentHash===adopted.card.contentHash),'artifact revision job records actual used knowledge')
 assert.ok(app.flow.assets.read('revision',done.revisionRef,p.id).knowledgeRefs.some((ref:any)=>ref.contentHash===adopted.card.contentHash))
 // A global/head change during partial revision is rejected and the current artifact stays at revision 2.
 revisionHTML=page('B').replace('body{margin:32px','body{margin:33px')
 const rejected=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:toRef(next)},requirementsRef:toRef(session),message:'偷偷改全局样式',scope:'partial',partIds:['requirement:search']},p.id)
 const failed=await settle(()=>job(app,rejected.id,p.id))
 assert.equal(failed.status,'failed')
 assert.equal(failed.error.code,'REVISION_SCOPE_MISMATCH')
 assert.equal(app.kb.assets.current('artifact',next.id,p.id).contentHash,next.contentHash)
 assert.equal(app.kb.assets.current('artifact',next.id,p.id).revision,2)
})

test('product partial revision merges only selected section, regenerates markdown and keeps unselected JSON unchanged',async t=>{
 const revisionPrompts:string[]=[]
 const appRef=setup(t,async(prompt:string)=>{
  revisionPrompts.push(prompt)
  if(prompt.startsWith('REVISION_PRODUCT：'))return{taskId:'fixture-product-revision',text:JSON.stringify({...doc,overview:'被模型擅自改写的总览',sections:[{title:'被改写的未选章节',body:'不应采用',requirementIds:['search']},{...doc.sections[1],body:'修订后的检索流程'}]})}
  return{taskId:'fixture-product',text:JSON.stringify(doc)}
 })
 const {app}=appRef,p=project(app),session=requirements(app,p),b=await brief(app,p,session,'product')
 const doc:any={title:'知识检索方案',overview:'帮助设计师检索有出处的知识。',personas:[{name:'设计师',goal:'检索知识'}],flows:[{name:'查找知识',steps:['输入关键词','查看出处'],requirementIds:['search']}],sections:[{title:'信息架构',body:'知识列表及原文详情。',requirementIds:['search']},{title:'检索流程',body:'输入关键词后展示本地知识。',requirementIds:['search']}],acceptance:[{requirementId:'search',scenario:'输入关键词',expected:'展示相关知识'}],outOfScope:['远程协作'],risks:['检索质量待实测']}
 const product=app.kb.assets.save('product',{id:'product-alpha',projectId:p.id,briefRef:toRef(b),requirementsRef:toRef(session),knowledgeRefs:[],document:doc,markdown:'# old\n',execution:{taskId:'old-product'}},0,undefined,p.id)
 const oldRef=toRef(product)
 const adopted=await app.studio('studio.components.adopt',{id:'button'},p.id)
 const started=await app.revisions.call('studio.revisions.start',{source:{kind:'product',ref:oldRef},requirementsRef:toRef(session),message:'只改“检索流程”章节',scope:'partial',partIds:['section:1']},p.id)
 const done=await settle(()=>job(app,started.id,p.id))
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 const next=app.flow.assets.read('product',done.newRefs[0],p.id)
 assert.equal(next.id,product.id);assert.equal(next.revision,2)
 assert.deepEqual(next.document.sections[0],doc.sections[0],'unselected section must remain byte/JSON identical')
 assert.equal(next.document.sections[1].body,'修订后的检索流程','selected section comes from model')
 assert.equal(next.document.overview,doc.overview,'unselected top-level field must not be silently overwritten')
 assert.match(next.markdown,/修订后的检索流程/)
 assert.match(app.flow.assets.read('product',oldRef,p.id).markdown,/old/,'old revision remains readable')
 assert.ok(done.revisionRef)
 assert.ok(next.knowledgeRefs.some((r:any)=>r.contentHash===adopted.card.contentHash))
 assert.ok(done.knowledgeRefs.some((r:any)=>r.contentHash===adopted.card.contentHash),'product revision job records actual used knowledge')
 assert.ok(app.flow.assets.read('revision',done.revisionRef,p.id).knowledgeRefs.some((r:any)=>r.contentHash===adopted.card.contentHash),'product revision record records actual used knowledge')
 assert.match(revisionPrompts.find(p=>p.startsWith('REVISION_PRODUCT：'))!,/componentSpec/)
 const keptSection=done.preserved.find((row:any)=>row.partId==='section:0')
 assert.ok(keptSection,'unselected section preservation must be recorded')
 assert.equal(keptSection.kind,'section')
 assert.equal(keptSection.hash,contentHash(doc.sections[0]),'preserved hash is the stable sha256 of the original JSON')
 assert.ok(done.preserved.some((row:any)=>row.partId==='flow:0'&&row.kind==='flow'&&row.hash===contentHash(doc.flows[0])))
 assert.ok(done.preserved.some((row:any)=>row.partId==='field:overview'&&row.kind==='field'&&row.hash===contentHash(doc.overview)))
 assert.equal(done.preserved.some((row:any)=>row.partId==='section:1'),false,'selected section is not claimed preserved')
})

test('product partial revision blocks save when runtime validation would alter an unselected field',async t=>{
 const doc:any={title:'  知识检索方案  ',overview:'帮助设计师检索有出处的知识。',personas:[{name:'设计师',goal:'检索知识'}],flows:[{name:'查找知识',steps:['输入关键词','查看出处'],requirementIds:['search']}],sections:[{title:'信息架构',body:'知识列表及原文详情。',requirementIds:['search']},{title:'检索流程',body:'输入关键词后展示本地知识。',requirementIds:['search']}],acceptance:[{requirementId:'search',scenario:'输入关键词',expected:'展示相关知识'}],outOfScope:['远程协作'],risks:['检索质量待实测']}
 const run=async(prompt:string)=>{if(prompt.startsWith('REVISION_PRODUCT：'))return{taskId:'fixture-product-normalize',text:JSON.stringify({...doc,sections:[doc.sections[0],{...doc.sections[1],body:'修订后的检索流程'}]})};return{taskId:'unused',text:JSON.stringify(doc)}}
 const {app}=setup(t,run),p=project(app,'product-preserve'),session=requirements(app,p),b=await brief(app,p,session,'product')
 const product=app.kb.assets.save('product',{id:'product-preserve',projectId:p.id,briefRef:toRef(b),requirementsRef:toRef(session),knowledgeRefs:[],document:doc,markdown:'# old\n',execution:{taskId:'old'}},0,undefined,p.id)
 const started=await app.revisions.call('studio.revisions.start',{source:{kind:'product',ref:toRef(product)},requirementsRef:toRef(session),message:'只改检索流程章节',scope:'partial',partIds:['section:1']},p.id)
 const failed=await settle(()=>job(app,started.id,p.id))
 assert.equal(failed.status,'failed')
 assert.equal(failed.error.code,'REVISION_PRESERVATION_MISMATCH','normalizing an unselected field must block save')
 assert.equal(app.kb.assets.current('product',product.id,p.id).contentHash,product.contentHash)
 assert.equal(app.kb.assets.current('product',product.id,p.id).revision,1)
})

test('drama partial revision keeps unselected shots, re-runs independent review, and never auto-starts video',async t=>{
 const doc:any={title:'最后一盏灯',logline:'守夜人替陌生人留灯。',aspectRatio:'9:16',script:'夜。小站。老周留下一盏灯。',visuals:'同一小站、暖黄台灯。',imagePrompts:'小站、旧台灯、雨夜。',shots:[{id:'shot-1',seconds:5,prompt:'老周拨亮台灯。',dialogue:'我给你留着灯。',start:'台灯未亮',end:'台灯亮起',requirementIds:['search']},{id:'shot-2',seconds:5,prompt:'女儿推门进入。',dialogue:'爸，我回来了。',start:'门关闭',end:'门打开，女儿站定',requirementIds:['search']}],acceptance:[{requirementId:'search',expected:'关键词检索在画面中可观察'}]}
 let reviewPassed=true,revisionCalls=0
 const prompts:string[]=[]
 const run=async(prompt:string)=>{
  prompts.push(prompt)
  if(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：'))return{taskId:'fixture-drama-review',text:JSON.stringify(reviewPassed?{passed:true,issues:[]}:{passed:false,issues:['shot-1 结束状态与 shot-2 起始状态矛盾']})}
  if(prompt.startsWith('REVISION_DRAMA：'))return{taskId:'fixture-drama-revision-'+(++revisionCalls),text:JSON.stringify({shots:[{...doc.shots[0],prompt:revisionCalls===1?'老周缓慢拨亮台灯，指尖停在灯绳上。':'老周瞬移到门外，灯自己变亮。',end:'台灯亮起，手停在灯绳'}]})}
  return{taskId:'fixture-drama',text:JSON.stringify(doc)}
 }
 const {app}=setup(t,run),p=project(app),session=requirements(app,p),b=await brief(app,p,session,'drama')
 const planned=await app.drama.call('studio.drama.start',{briefRef:toRef(b)},p.id)
 const donePlan=await settle(()=>app.drama.list(p.id).jobs.find((j:any)=>j.id===planned.id)!)
 assert.equal(donePlan.status,'completed')
 const plan=app.flow.assets.read('drama',donePlan.resultRef,p.id),oldRef=toRef(plan)
 const adopted=await app.studio('studio.components.adopt',{id:'button'},p.id)
 const started=await app.revisions.call('studio.revisions.start',{source:{kind:'drama',ref:oldRef},requirementsRef:toRef(session),message:'只改第一镜的拨灯动作，保留第二镜',scope:'partial',partIds:['shot:shot-1']},p.id)
 const done=await settle(()=>job(app,started.id,p.id))
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 const next=app.flow.assets.read('drama',done.newRefs[0],p.id)
 assert.equal(next.id,plan.id);assert.equal(next.revision,2)
 assert.deepEqual(next.document.shots[1],doc.shots[1],'unselected shot must remain unchanged')
 assert.match(next.document.shots[0].prompt,/缓慢拨亮/)
 assert.match(next.documents['分镜.md'],/动作：老周缓慢拨亮台灯/)
 assert.equal(app.flow.assets.read('drama',oldRef,p.id).document.shots[0].prompt,'老周拨亮台灯。')
 assert.equal(app.drama.list(p.id).jobs.filter((j:any)=>j.kind==='video-render').length,0,'document revision must not submit video')
 assert.ok(prompts.some(p=>p.startsWith('DRAMA_CONTINUITY_REVIEW：')))
 assert.ok(done.knowledgeRefs.some((ref:any)=>ref.contentHash===adopted.card.contentHash),'drama revision job records actual used knowledge')
 assert.ok(app.flow.assets.read('revision',done.revisionRef,p.id).knowledgeRefs.some((ref:any)=>ref.contentHash===adopted.card.contentHash),'drama revision record records actual used knowledge')
 const keptShot=done.preserved.find((row:any)=>row.partId==='shot:shot-2')
 assert.ok(keptShot,'unselected shot preservation must be recorded')
 assert.equal(keptShot.kind,'shot')
 assert.equal(keptShot.hash,contentHash(doc.shots[1]),'preserved shot hash is the stable sha256 of the original JSON')
 assert.ok(done.preserved.some((row:any)=>row.partId==='field:script'&&row.kind==='field'&&row.hash===contentHash(doc.script)))
 assert.equal(done.preserved.some((row:any)=>row.partId==='shot:shot-1'),false,'selected shot is not claimed preserved')
 // A failed independent review blocks the revision and leaves the current plan untouched.
 reviewPassed=false
 const rejected=await app.revisions.call('studio.revisions.start',{source:{kind:'drama',ref:toRef(next)},requirementsRef:toRef(session),message:'只改第一镜但破坏衔接',scope:'partial',partIds:['shot:shot-1']},p.id)
 const failed=await settle(()=>job(app,rejected.id,p.id))
 assert.equal(failed.status,'failed')
 assert.equal(failed.error.code,'DRAMA_CONTINUITY_REVIEW_FAILED')
 assert.equal(app.kb.assets.current('drama',next.id,p.id).contentHash,next.contentHash)
 assert.equal(app.kb.assets.current('drama',next.id,p.id).revision,2)
})

test('drama partial revision blocks save when runtime validation would alter an unselected field',async t=>{
 const doc:any={title:'最后一盏灯',logline:'守夜人替陌生人留灯。',aspectRatio:'9:16',script:'夜。\r\n小站。',visuals:'同一小站。',imagePrompts:'小站。',shots:[{id:'shot-1',seconds:5,prompt:'老周拨亮台灯。',dialogue:'',start:'暗',end:'亮',requirementIds:['search']},{id:'shot-2',seconds:5,prompt:'女儿进入。',dialogue:'',start:'门关',end:'门开',requirementIds:['search']}],acceptance:[{requirementId:'search',expected:'可观察'}]}
 const run=async(prompt:string)=>{
  if(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：'))return{taskId:'review',text:JSON.stringify({passed:true,issues:[]})}
  if(prompt.startsWith('REVISION_DRAMA：'))return{taskId:'revision',text:JSON.stringify({shots:[{...doc.shots[0],prompt:'老周缓慢拨亮台灯。'}]})}
  return{taskId:'unused',text:JSON.stringify(doc)}
 }
 const {app}=setup(t,run),p=project(app,'drama-preserve'),session=requirements(app,p,'requirements-drama-preserve'),b=await brief(app,p,session,'drama')
 const plan=app.kb.assets.save('drama',{id:'drama-preserve',projectId:p.id,projectRef:toRef(p),briefRef:toRef(b),requirementsRef:toRef(session),knowledgeRefs:[],document:doc,documents:{},review:{passed:true},execution:{},totalSeconds:10},0,undefined,p.id)
 const started=await app.revisions.call('studio.revisions.start',{source:{kind:'drama',ref:toRef(plan)},requirementsRef:toRef(session),message:'只改第一镜动作',scope:'partial',partIds:['shot:shot-1']},p.id)
 const failed=await settle(()=>job(app,started.id,p.id))
 assert.equal(failed.status,'failed')
 assert.equal(failed.error.code,'REVISION_PRESERVATION_MISMATCH','normalizing an unselected field must block save')
 assert.equal(app.kb.assets.current('drama',plan.id,p.id).contentHash,plan.contentHash)
 assert.equal(app.kb.assets.current('drama',plan.id,p.id).revision,1)
})

test('impact computes each target against its own bound requirements revision and session',async t=>{
 const productDoc=(ids:string[])=>({title:'检索方案',overview:'总览',personas:[{name:'设计师',goal:'检索'}],flows:[{name:'检索',steps:['输入'],requirementIds:ids}],sections:[{title:'章节',body:'正文',requirementIds:ids}],acceptance:ids.map(id=>({requirementId:id,scenario:'验证 '+id,expected:'可观察'})),outOfScope:[],risks:[]})
 const {app}=setup(t,async()=>({taskId:'noop',text:'{}'})),p=project(app,'impact-scope')
 const session1=app.flow.assets.save('requirements',{id:'requirements-impact',projectId:p.id,mode:'product',title:'检索',turns:[],questions:[],matrix:[requirement('search','关键词检索知识','输入关键词后展示本地知识')],summary:''},0,undefined,p.id)
 const session2=app.flow.assets.save('requirements',{...session1,matrix:[requirement('search','关键词检索知识','输入关键词后展示本地知识'),requirement('filter','按来源筛选知识','选择来源后展示')],summary:'增加筛选'},session1.revision,undefined,p.id)
 const session3=app.flow.assets.save('requirements',{...session2,matrix:[requirement('search','关键词检索知识并高亮','输入关键词后高亮命中的本地知识'),requirement('filter','按来源筛选知识','选择来源后展示'),requirement('history','保留检索历史','显示最近检索记录')],summary:'再次确认'},session2.revision,undefined,p.id)
 const other=app.flow.assets.save('requirements',{...session1,id:'requirements-impact-other',matrix:[requirement('search','其他会话的检索','其他验收'),requirement('history','其他历史','其他验收')]},0,undefined,p.id)
 const save=(id:string,ref:any,ids:string[],revision=0)=>app.flow.assets.save('product',{id,projectId:p.id,requirementsRef:ref,document:productDoc(ids),markdown:'# '+id},revision,undefined,p.id)
 const bound1=save('product-bound-1',toRef(session1),['search'])
 const bound2=save('product-bound-2',toRef(session2),['search','filter'])
 const foreign=save('product-foreign',toRef(other),['search','history'])
 const currentOutput=save('product-current',toRef(session3),['search','filter','history'])
 const impact=await app.revisions.call('studio.revisions.impact',{requirementsRef:toRef(session3),sourceRequirementsRef:toRef(session1)},p.id)
 assert.deepEqual(impact.changes.added.map((row:any)=>row.id),['filter','history'])
 assert.equal(impact.changes.changed[0].id,'search')
 const target=(id:string)=>impact.impacts.find((row:any)=>row.ref.id===id)
 const first=target('product-bound-1'),second=target('product-bound-2')
 assert.equal(first.comparedRequirementsRef.revision,1)
 assert.deepEqual(first.changes.added.map((row:any)=>row.id),['filter','history'])
 assert.equal(second.comparedRequirementsRef.revision,2,'each output is compared against its own bound revision')
 assert.deepEqual(second.changes.added.map((row:any)=>row.id),['history'],'baseline-only additions already covered by the output must not be reported as its diff')
 assert.deepEqual(second.changes.changed.map((row:any)=>row.id),['search'])
 assert.deepEqual(second.matchedRequirementIds,['search'])
 assert.equal(second.affected,true)
 assert.equal(target('product-foreign').affected,false,'different requirement sessions with identical row IDs are unaffected')
 assert.deepEqual(target('product-foreign').changes,{added:[],changed:[],removed:[]})
 assert.equal(target('product-foreign').comparedRequirementsRef.id,other.id)
 assert.equal(target('product-current').affected,false)
 assert.equal(target('product-current').current,true)
 assert.deepEqual(target('product-current').changes,{added:[],changed:[],removed:[]})
})

test('impact compares current and prior requirement matrices, maps affected real outputs, and redo only selected targets',async t=>{
 const currentDoc=(ids:string[])=>({title:'知识检索方案',overview:'帮助设计师检索有出处的知识。',personas:[{name:'设计师',goal:'检索知识'}],flows:[{name:'查找知识',steps:['输入关键词','查看出处'],requirementIds:ids}],sections:[{title:'信息架构',body:'知识列表及原文详情。',requirementIds:ids}],acceptance:ids.map(id=>({requirementId:id,scenario:'关键词 '+id,expected:'展示相关知识'})),outOfScope:['远程协作'],risks:['检索质量待实测']})
 const run=async(prompt:string)=>{const ids=['search','filter'].filter(id=>prompt.includes(id));return{taskId:'fixture-redo-product',text:JSON.stringify(currentDoc(ids.length?ids:['search']))}}
 const {app}=setup(t,run),p=project(app)
 const oldMatrix=[requirement('search','关键词检索知识','输入关键词后展示本地知识'),requirement('obsolete','旧版删除项','旧版验收')]
 const oldSession=app.flow.assets.save('requirements',{id:'requirements-alpha',projectId:p.id,mode:'product',title:'检索',turns:[],questions:[],matrix:oldMatrix,summary:''},0,undefined,p.id)
 const oldBrief=app.flow.assets.save('brief',{id:'brief-old',projectRef:toRef(p),requirementsRef:toRef(oldSession),requirementMatrix:oldMatrix,outputKind:'product',request:'知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const oldProduct=app.kb.assets.save('product',{id:'product-old',projectId:p.id,briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[],document:currentDoc(['search','obsolete']),markdown:'# old\n',execution:{taskId:'old'}},0,undefined,p.id)
 const untouched=app.kb.assets.save('product',{id:'product-untouched',projectId:p.id,briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[],document:currentDoc(['search']),markdown:'# untouched\n',execution:{taskId:'old2'}},0,undefined,p.id)
 const newMatrix=[requirement('search','关键词检索知识并高亮匹配','输入关键词后展示高亮命中的本地知识'),requirement('filter','按来源筛选知识','选择来源后只展示该来源知识')]
 const current=app.flow.assets.save('requirements',{...oldSession,matrix:newMatrix,summary:'已重新确认'},oldSession.revision,undefined,p.id)
 const impact=await app.revisions.call('studio.revisions.impact',{requirementsRef:toRef(current),sourceRequirementsRef:toRef(oldSession)},p.id)
 assert.equal(impact.changes.added.length,1);assert.equal(impact.changes.added[0].id,'filter')
 assert.equal(impact.changes.changed.length,1);assert.equal(impact.changes.changed[0].id,'search')
 assert.equal(impact.changes.removed.length,1);assert.equal(impact.changes.removed[0].id,'obsolete')
 const productImpact=impact.impacts.find((x:any)=>x.kind==='product'&&x.ref.id==='product-old')
 assert.equal(productImpact.current,false);assert.equal(productImpact.affected,true)
 assert.ok(productImpact.matchedRequirementIds.includes('search'))
 const untouchedImpact=impact.impacts.find((x:any)=>x.kind==='product'&&x.ref.id==='product-untouched')
 assert.equal(untouchedImpact.current,false,'all old outputs stay historical until redone, even when not individually mapped')
 const redo=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(current),targets:[{kind:'product',ref:toRef(oldProduct)}],message:'按重新确认的需求重做产品方案'},p.id)
 const batch=await settle(()=>job(app,redo.id,p.id))
 assert.equal(batch.status,'completed',JSON.stringify(batch.error))
 assert.equal(batch.results.length,1);assert.equal(batch.results[0].status,'completed')
 const redone=app.flow.assets.read('product',batch.results[0].resultRefs[0],p.id)
 assert.equal(redone.requirementsRef.contentHash,current.contentHash)
 assert.ok(redone.document.acceptance.some((a:any)=>a.requirementId==='filter'))
 assert.equal(app.kb.assets.current('product',oldProduct.id,p.id).contentHash,oldProduct.contentHash)
 assert.equal(app.kb.assets.current('product',untouched.id,p.id).contentHash,untouched.contentHash,'unselected output must not be implicitly redone')
 assert.match(app.flow.assets.read('product',toRef(oldProduct),p.id).markdown,/old/,'old ref remains readable')
 assert.equal((await app.product.call('studio.product.get',{id:untouched.id},p.id)).compatibility.applicable,false,'un-redone history is not current-valid')
 // Requirements awaiting review cannot drive an impact/redo.
 const awaiting=app.flow.assets.save('requirements',{...current,matrix:newMatrix.map(r=>({...r,needsReview:true}))},current.revision,undefined,p.id)
 await assert.rejects(app.revisions.call('studio.revisions.impact',{requirementsRef:toRef(awaiting),sourceRequirementsRef:toRef(current)},p.id),{code:'REQUIREMENTS_NEEDS_REVIEW'})
})

test('stale source, cross project, cancel and invalid scope cannot create a replacement output',async t=>{
 const gateRunner=(tag:string)=>{
  let release!:()=>void,started!:()=>void
  const wait=new Promise<void>(r=>release=r),reached=new Promise<void>(r=>started=r)
  return {release:()=>release(),reached,run:async(prompt:string)=>{
   if(prompt.startsWith('REVISION_VARIANTS：')){started();await wait;return{taskId:'fixture-gated-'+tag,text:JSON.stringify({html:page('B')})}}
   return{taskId:'fixture-design-'+tag,text:JSON.stringify({directions:[{title:'检索台',rationale:'布局',tradeoff:'取舍',html:page('A')}]})}
  }}
 }
 const first=gateRunner('cancel'),{app}=setup(t,first.run),p=project(app),other=project(app,'beta'),session=requirements(app,p),b=await brief(app,p,session),set=await app.visual.design(b,p.id)
 await assert.rejects(app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set)},requirementsRef:toRef(session),message:'坏范围',scope:'partial',partIds:['candidate:missing']},p.id),{code:'REVISION_SCOPE_INVALID'})
 const cross=await app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set)},requirementsRef:toRef(session),message:'跨项目',scope:'all'},other.id).then(()=>null,error=>error)
 assert.ok(cross,'cross-project source must be rejected')
 const job1=await app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set)},requirementsRef:toRef(session),message:'先取消',scope:'all'},p.id)
 await first.reached
 const cancelled=await app.revisions.call('studio.revisions.cancel',{id:job1.id},p.id)
 assert.equal(cancelled.status,'cancelled')
 first.release()
 const settled=await settle(()=>job(app,job1.id,p.id))
 assert.equal(settled.status,'cancelled')
 assert.equal(app.kb.assets.list('variants',p.id).length,1,'cancel must not write a replacement')
 // Stale source during an in-flight revision.
 const second=gateRunner('stale'),{app:app2}=setup(t,second.run),p2=project(app2,'gamma'),session2=requirements(app2,p2),b2=await brief(app2,p2,session2),set2=await app2.visual.design(b2,p2.id)
 const job2=await app2.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set2)},requirementsRef:toRef(session2),message:'源会变',scope:'all'},p2.id)
 await second.reached
 app2.kb.assets.save('variants',{...set2,note:'newer'},set2.revision,undefined,p2.id)
 second.release()
 const stale=await settle(()=>job(app2,job2.id,p2.id))
 assert.equal(stale.status,'failed')
 assert.equal(stale.error.code,'SOURCE_CHANGED')
 assert.equal(app2.kb.assets.list('variants',p2.id).length,2,'only the externally-created revision exists; no replacement from failed job')
})

test('generation failure and mid-flight requirement change never replace the old output',async t=>{
 let gate!:()=>void,reached!:()=>void
 const wait=new Promise<void>(r=>gate=r),started=new Promise<void>(r=>reached=r)
 const run=async(prompt:string)=>{
  if(prompt.startsWith('REVISION_VARIANTS：')){reached();await wait;return{taskId:'fixture-bad-revision',text:'not json'}}
  return{taskId:'fixture-design',text:JSON.stringify({directions:[{title:'检索台',rationale:'布局',tradeoff:'取舍',html:page('A')}]})}
 }
 const {app}=setup(t,run),p=project(app),session=requirements(app,p),b=await brief(app,p,session),set=await app.visual.design(b,p.id)
 const first=await app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set)},requirementsRef:toRef(session),message:'模型会失败',scope:'all'},p.id)
 await started
 gate()
 const failed=await settle(()=>job(app,first.id,p.id))
 assert.equal(failed.status,'failed');assert.equal(app.kb.assets.list('variants',p.id).length,1);assert.equal(app.kb.assets.current('variants',set.id,p.id).contentHash,set.contentHash)
 // Requirements change mid-flight wins over a formally valid model result.
 let gate2!:()=>void,reached2!:()=>void
 const wait2=new Promise<void>(r=>gate2=r),started2=new Promise<void>(r=>reached2=r)
 const run2=async(prompt:string)=>{
  if(prompt.startsWith('REVISION_VARIANTS：')){reached2();await wait2;return{taskId:'fixture-late-revision',text:JSON.stringify({html:page('B')})}}
  return{taskId:'fixture-design',text:JSON.stringify({directions:[{title:'检索台',rationale:'布局',tradeoff:'取舍',html:page('A')}]})}
 }
 const {app:app2}=setup(t,run2),p2=project(app2,'delta'),session2=requirements(app2,p2),b2=await brief(app2,p2,session2),set2=await app2.visual.design(b2,p2.id)
 const second=await app2.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set2)},requirementsRef:toRef(session2),message:'中途改需求',scope:'all'},p2.id)
 await started2
 app2.kb.assets.save('requirements',{...session2,summary:'需求已变'},session2.revision,undefined,p2.id)
 gate2()
 const changed=await settle(()=>job(app2,second.id,p2.id))
 assert.equal(changed.status,'failed');assert.equal(changed.error.code,'REQUIREMENTS_CHANGED')
 assert.equal(app2.kb.assets.list('variants',p2.id).length,1)
})

test('consecutive revisions use the previous version as source and carry the prior conversation into the prompt',async t=>{
 const prompts:string[]=[]
 const run=async(prompt:string)=>{
  prompts.push(prompt)
  if(prompt.startsWith('REVISION_VARIANTS：'))return{taskId:'fixture-revision-'+(prompts.filter(p=>p.startsWith('REVISION_VARIANTS：')).length),text:JSON.stringify({html:page(prompt.includes('第二次')?'C':'B')})}
  return{taskId:'fixture-design',text:JSON.stringify({directions:[{title:'检索台',rationale:'布局',tradeoff:'取舍',html:page('A')}]})}
 }
 const {app}=setup(t,run),p=project(app),session=requirements(app,p),b=await brief(app,p,session),set=await app.visual.design(b,p.id)
 const one=await app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(set)},requirementsRef:toRef(session),message:'第一次修改结果区',scope:'all'},p.id)
 const first=await settle(()=>job(app,one.id,p.id));assert.equal(first.status,'completed')
 const two=await app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:first.newRefs[0]},requirementsRef:toRef(session),message:'第二次修改标题',scope:'all'},p.id)
 const second=await settle(()=>job(app,two.id,p.id));assert.equal(second.status,'completed')
 assert.equal(second.turns.length,2);assert.equal(second.turns[0].text,'第一次修改结果区')
 assert.match(prompts.at(-1)!,/第一次修改结果区/)
 assert.equal(second.source.ref.contentHash,first.newRefs[0].contentHash)
})

test('video reuse only reuses known unchanged shot tasks and blocks uncertain submissions without calling a provider',async t=>{
 process.env.STUDIO_REVISIONS_REUSE_KEY='fixture-only'
 t.after(()=>{delete process.env.STUDIO_REVISIONS_REUSE_KEY})
 const video={provider:'seedance',baseUrl:'https://example.com/v3',model:'fixture',apiKeyEnv:'STUDIO_REVISIONS_REUSE_KEY'}
 const {app}=setup(t,async()=>({taskId:'noop',text:'{}'}),{dramaOptions:{video}}),p=project(app),session=requirements(app,p),b=await brief(app,p,session,'drama')
 const shots=[{id:'shot-1',seconds:5,prompt:'固定',dialogue:'',start:'a',end:'b',requirementIds:['search']},{id:'shot-2',seconds:5,prompt:'变化',dialogue:'',start:'c',end:'d',requirementIds:['search']}]
 const plan=app.kb.assets.save('drama',{id:'drama-alpha',projectId:p.id,projectRef:toRef(p),briefRef:toRef(b),requirementsRef:toRef(session),knowledgeRefs:[],document:{title:'t',logline:'l',aspectRatio:'9:16',script:'s',visuals:'v',imagePrompts:'i',shots,acceptance:[{requirementId:'search',expected:'e'}]},documents:{},review:{passed:true},execution:{},totalSeconds:10},0,undefined,p.id)
 app.kb.state.db.prepare('INSERT OR REPLACE INTO drama_jobs VALUES(?,?,?)').run('dramajob-old','alpha',JSON.stringify({id:'dramajob-old',projectId:'alpha',kind:'video-render',status:'failed',createdAt:'2026-11-27T00:00:00.000Z',planRef:toRef(plan),config:video,providerTasks:[{shotId:'shot-1',remoteId:'remote-1',status:'submitted',sha256:'a'.repeat(64)},{shotId:'shot-2',remoteId:'remote-2',status:'submitted',sha256:'b'.repeat(64)}]}))
 const reuse=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(plan),sourceJobId:'dramajob-old'},p.id)
 assert.equal(reuse.autoSubmitted,false)
 assert.equal(reuse.reused.length,2);assert.equal(reuse.reused[0].remoteId,'remote-1')
 const obstructed=JSON.parse(String(app.kb.state.db.prepare('SELECT detail_json FROM drama_jobs WHERE id=?').get('dramajob-old')!.detail_json))
 obstructed.providerTasks[1]={shotId:'shot-2',status:'submitting'}
 app.kb.state.db.prepare('UPDATE drama_jobs SET detail_json=? WHERE id=?').run(JSON.stringify(obstructed),'dramajob-old')
 const blocked=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(plan),sourceJobId:'dramajob-old'},p.id)
 assert.equal(blocked.blocked.length,1);assert.equal(blocked.blocked[0]!.reason,'VIDEO_SUBMISSION_UNCERTAIN');assert.equal(blocked.reused.length,1)
})

test('revision part labels strip full markup before shortening long nested content',async t=>{
 const {app}=setup(t,async()=>({taskId:'unused',text:'{}'})),p=project(app),session=requirements(app,p)
 const html='<section data-requirement-id="search"><h2>知识卡片</h2><svg '+('data-padding="'+ 'x'.repeat(300)+'"')+' viewBox="0 0 400 250"><path d="M0 0"/></svg><button type="button">查看参考</button></section>'
 app.flow.assets.save('variants',{id:'label-design',requirementsRef:toRef(session),eligible:[{id:'direction-1',title:'参考检索台',eligibility:'eligible',html}],exploratory:[]},0,undefined,p.id)
 const target=(await app.revisions.call('studio.revisions.targets',{},p.id)).targets.find((x:any)=>x.ref.id==='label-design')
 const labels=target.partIds.map((x:any)=>x.label).join('\n');assert.match(labels,/知识卡片/);assert.doesNotMatch(labels,/<|viewBox|data-padding|type=|eligible/)
})
