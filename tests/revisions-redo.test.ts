import {acceptanceHash} from '../src/host/acceptance.ts'
import {withProductReview} from './fixtures/product-review.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {getEventListeners} from 'node:events'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'
import {contentHash} from '../src/shared/schema.ts'
import {textHash} from '../src/host/source.ts'

const tokens={background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
const requirement=(id:string,text:string,acceptance:string)=>({id,dimension:'核心任务',requirement:text,priority:'must',status:'confirmed',needsReview:false,acceptance,origin:'manual',locked:true,sourceTurnIds:[]})
const productDoc=(ids:string[])=>({title:'知识检索方案',overview:'帮助设计师检索有出处的知识。',personas:[{name:'设计师',goal:'检索知识'}],flows:[{name:'查找知识',steps:['输入关键词','查看出处'],requirementIds:ids}],sections:[{title:'信息架构',body:'知识列表及原文详情。',requirementIds:ids}],acceptance:ids.map(id=>({requirementId:id,scenario:'验证 '+id,expected:'展示相关知识'})),outOfScope:['远程协作'],risks:['检索质量待实测']})
const page=(version:string)=>`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{margin:32px;font:16px system-ui}</style></head><body><main><h1>知识检索 ${version}</h1><section data-revision-part="hero" data-requirement-id="search">关键词检索</section><section data-revision-part="results" data-requirement-id="filter">来源筛选 ${version}</section><label>关键词<input></label><button data-demo-action>检索</button><p role="status" data-demo-result hidden>已检索</p><label>来源<select><option value="all">全部</option><option value="local">本地</option></select></label><ul><li>本地知识</li><li id="remote">远程知识</li></ul></main><script>document.querySelector("button").onclick=()=>document.querySelector("[role=status]").hidden=false;document.querySelector("select").onchange=e=>document.querySelector("#remote").hidden=e.target.value==="local"</script></body></html>`

function setup(t:any,run:any){
 const root=mkdtempSync(join(tmpdir(),'studio-redo-')),app=new Application(root,{autoRebuild:false,agent:{run:withProductReview(run)}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'alpha',positioning:'知识检索工具',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens})
 const oldMatrix=[requirement('search','关键词检索知识','输入关键词后展示本地知识')]
 const oldSession=app.flow.assets.save('requirements',{id:'requirements-alpha',projectId:p.id,mode:'product',title:'检索',turns:[],questions:[],matrix:oldMatrix,summary:''},0,undefined,p.id)
 return{root,app,p,oldMatrix,oldSession}
}
async function settle(get:()=>any,timeout=30000){const started=Date.now();while(true){const value=get();if(value&&!['running','queued'].includes(value.status))return value;if(Date.now()-started>timeout)throw Error('redo timeout');await new Promise(r=>setTimeout(r,20))}}
function job(app:Application,id:string,projectId='alpha'){return app.revisions.listJobs(projectId).find((j:any)=>j.id===id)}

test('product redo sends the old output, current matrix and the user message into generation and preserves lineage',async t=>{
 const prompts:string[]=[]
 const run=async(prompt:string)=>{prompts.push(prompt);return{taskId:'product-redo-task',sessionId:'product-redo-session',text:JSON.stringify(productDoc(prompt.includes('filter')?['search','filter']:['search']))}}
 const {app,p,oldSession}=setup(t,run)
 const oldBrief=app.flow.assets.save('brief',{id:'brief-old',projectRef:toRef(p),requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,outputKind:'product',request:'知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const knowledge={id:'card-old',revision:1,contentHash:'a'.repeat(64)}
 const oldProduct=app.kb.assets.save('product',{id:'product-old',projectId:p.id,briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[knowledge],document:{...productDoc(['search']),overview:'OLD-PRODUCT-MARKER'},markdown:'# old\n',execution:{taskId:'old-product-task'}},0,undefined,p.id)
 const current=app.flow.assets.save('requirements',{...oldSession,matrix:[requirement('search','关键词检索并高亮','输入后高亮命中'),requirement('filter','按来源筛选知识','选择来源后只展示该来源')],summary:'需求已纠正'},oldSession.revision,undefined,p.id)
 const batch=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(current),targets:[{kind:'product',ref:toRef(oldProduct)}],message:'保留原信息架构，补上来源筛选'},p.id)
 const done=await settle(()=>job(app,batch.id))
 assert.equal(done.status,'completed',JSON.stringify(done.failed??done.error))
 const generation=prompts.find(prompt=>prompt.includes('产品设计师'))!
 assert.ok(generation,'product generation prompt missing')
 assert.match(generation,/OLD-PRODUCT-MARKER/)
 assert.match(generation,/"filter"/)
 assert.match(generation,/保留原信息架构，补上来源筛选/)
 assert.match(generation,/old-product-task/)
 const next=app.flow.assets.read('product',done.results[0].resultRefs[0],p.id)
 assert.equal(next.requirementsRef.contentHash,current.contentHash)
 assert.equal(next.previousRef.contentHash,oldProduct.contentHash)
 assert.equal(next.lineage.message,'保留原信息架构，补上来源筛选')
 assert.ok(next.lineage.previousTaskIds.includes('old-product-task'))
 assert.ok(next.knowledgeRefs.some((ref:any)=>ref.id==='card-old'))
 assert.ok(next.document.acceptance.some((row:any)=>row.requirementId==='filter'))
 assert.match(app.flow.assets.read('product',toRef(oldProduct),p.id).markdown,/old/)
})

test('drama redo receives the old plan and current matrix, and preserves the prior plan relation',async t=>{
 const prompts:string[]=[]
 const doc=(ids:string[])=>({title:'最后一盏灯',logline:'守夜人替陌生人留灯。',aspectRatio:'9:16',script:'夜。小站。老周留下一盏灯。',visuals:'同一小站、暖黄台灯。',imagePrompts:'小站、旧台灯、雨夜。',shots:[{id:'shot-1',seconds:5,prompt:ids.includes('filter')?'老周拨亮台灯并展示来源筛选。':'老周拨亮台灯。',dialogue:'我给你留着灯。',start:'台灯未亮',end:'台灯亮起',requirementIds:ids}],acceptance:ids.map(id=>({requirementId:id,expected:'可在成片检查 '+id}))})
 const run=async(prompt:string)=>{prompts.push(prompt);if(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：'))return{taskId:'drama-review',text:JSON.stringify({passed:true,issues:[]})};return{taskId:'drama-redo-task',text:JSON.stringify(doc(prompt.includes('filter')?['search','filter']:['search']))}}
 const {app,p,oldSession}=setup(t,run)
 const oldBrief=app.flow.assets.save('brief',{id:'brief-drama-old',projectRef:toRef(p),requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,outputKind:'drama',request:'短剧',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const oldPlan=app.kb.assets.save('drama',{id:'drama-old',projectId:p.id,projectRef:toRef(p),briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[],document:{...doc(['search']),script:'OLD-DRAMA-MARKER'},documents:{},review:{passed:true},execution:{taskId:'old-drama-task'},totalSeconds:5},0,undefined,p.id)
 const current=app.flow.assets.save('requirements',{...oldSession,mode:'drama',matrix:[requirement('search','关键词检索并高亮','输入后高亮命中'),requirement('filter','按来源筛选知识','选择来源后只展示该来源')],summary:'需求已纠正'},oldSession.revision,undefined,p.id)
 const batch=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(current),targets:[{kind:'drama',ref:toRef(oldPlan)}],message:'保留第一镜，补来源筛选动作'},p.id)
 const done=await settle(()=>job(app,batch.id))
 assert.equal(done.status,'completed',JSON.stringify(done.failed??done.error))
 const generation=prompts.find(prompt=>prompt.includes('短剧编剧'))!
 assert.match(generation,/OLD-DRAMA-MARKER/);assert.match(generation,/"filter"/);assert.match(generation,/保留第一镜，补来源筛选动作/)
 const next=app.flow.assets.read('drama',done.results[0].resultRefs[0],p.id)
 assert.equal(next.requirementsRef.contentHash,current.contentHash)
 assert.equal(next.previousRef.contentHash,oldPlan.contentHash)
 assert.ok(next.lineage.previousTaskIds.includes('old-drama-task'))
 assert.equal(next.review.passed,true)
})

test('DEMO redo follows the old spec and never auto-selects a new design; it rebinds current requirements and coverage',async t=>{
 const prompts:string[]=[]
 const run=async(prompt:string)=>{prompts.push(prompt);return{taskId:'demo-redo-task',text:JSON.stringify({html:page('B'),summary:'保留旧设计，补来源筛选'})}}
 const {root,app,p,oldSession}=setup(t,run)
 const candidate:any={id:'direction-1',title:'检索台',rationale:'旧选择依据',tradeoff:'本地样例',html:page('A'),htmlHash:textHash(page('A')),designSourceRef:{path:'design/images/set-old/direction-1/design.html',hash:textHash(page('A'))},imageManifest:{viewport:{width:1440,height:960},files:[]},eligibility:'eligible'}
 const set=app.kb.assets.save('variants',{id:'set-old',projectId:p.id,requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,eligible:[candidate],exploratory:[],criteria:[],viewports:[]},0,undefined,p.id)
 const selection=app.kb.assets.save('selection',{id:'selection-old',projectId:p.id,projectRef:toRef(p),variantSetRef:toRef(set),variantId:'direction-1',selectionMode:'human',why:'用户已选此设计'},0,undefined,p.id)
 const spec=app.kb.assets.save('spec',{id:'spec-old',projectId:p.id,projectRef:toRef(p),selectionRef:toRef(selection),designSetRef:toRef(set),candidateId:'direction-1',designSourceHash:candidate.htmlHash,requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,outputKind:'demo',projectTokensHash:contentHash(tokens),resolvedTokens:tokens,criteria:[{id:'overflow',kind:'no_overflow',mandatory:true}],viewports:[{width:1440,height:960}],matrixRefs:[],sourceRefs:[{id:'card-old',revision:1,contentHash:'a'.repeat(64)}],sections:{layout:{description:'旧布局'}},readableSections:{layout:'旧布局'}},0,undefined,p.id)
 const entryPath='ui/artifact-old/v1/index.html',oldHtml=page('A'),path=join(root,'projects',p.id,entryPath)
 mkdirSync(join(root,'projects',p.id,'ui/artifact-old/v1'),{recursive:true});writeFileSync(path,oldHtml)
 const artifact=app.kb.assets.save('artifact',{id:'artifact-old',projectId:p.id,specRef:toRef(spec),entryPath,resources:[{path:entryPath,hash:textHash(oldHtml)}]},0,undefined,p.id)
 const current=app.flow.assets.save('requirements',{...oldSession,mode:'demo',matrix:[requirement('search','关键词检索','输入后展示'),requirement('filter','按来源筛选','选择来源后过滤')].map(row=>({...row,acceptanceContract:{version:1,approved:true,requirementHash:acceptanceHash(row),cases:[row.id==='search'?{id:'result',name:'检索结果',given:[{kind:'hidden',target:{by:'role',role:'status',name:''}}],steps:[{action:'fill',target:{by:'label',name:'关键词'},value:'知识'},{action:'click',target:{by:'role',role:'button',name:'检索'}}],assertions:[{kind:'visible',target:{by:'role',role:'status',name:''}}]}:{id:'filter',name:'本地筛选',given:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:2}],steps:[{action:'select',target:{by:'label',name:'来源'},value:'local'}],assertions:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:1},{kind:'visible',target:{by:'text',name:'本地知识'}},{kind:'hidden',target:{by:'text',name:'远程知识'}}]}]}})),summary:'需求已纠正'},oldSession.revision,undefined,p.id)
 let designed=0,selected=0
 ;(app.visual as any).design=async()=>{designed++;throw Error('must not design')}
 ;(app.visual as any).select=async()=>{selected++;throw Error('must not select')}
 ;(app.flow as any).verify=async(input:any)=>app.flow.assets.save('verification',{id:'verify-redo-'+Date.now(),projectId:p.id,artifactRef:input.artifactRef,specRef:input.specRef,viewports:[{width:1440,height:960}],items:[],stages:{browser:'completed'},overall:'passed'},0,undefined,p.id)
 const batch=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(current),targets:[{kind:'artifact',ref:toRef(artifact)}],message:'保留旧设计，只补筛选和当前需求'},p.id)
 const done=await settle(()=>job(app,batch.id))
 assert.equal(done.status,'completed',JSON.stringify(done.failed??done.error))
 assert.equal(designed,0,'redo must not generate a new design');assert.equal(selected,0,'redo must not auto-select a new design')
 const generation=prompts.find(prompt=>prompt.includes('DEMO页面重做器'))!
 assert.match(generation,/旧选择依据|旧布局/);assert.match(generation,/"filter"/);assert.match(generation,/保留旧设计，只补筛选和当前需求/)
 const next=app.flow.assets.read('artifact',done.results[0].resultRefs[0],p.id),nextSpec=app.flow.assets.read('spec',done.results[0].specRef,p.id)
 assert.equal(next.revision,2);assert.equal(nextSpec.revision,2)
 assert.equal(nextSpec.requirementsRef.contentHash,current.contentHash)
 assert.equal(nextSpec.previousSpecRef.contentHash,spec.contentHash)
 assert.equal(nextSpec.selectionRef.contentHash,selection.contentHash,'old selection basis must be preserved')
 assert.ok(nextSpec.coverage.some((row:any)=>row.requirementId==='filter'))
 assert.ok(nextSpec.criteria.some((row:any)=>row.kind==='acceptance_case'&&row.requirementId==='filter'))
 assert.match(readFileSync(path,'utf8'),/知识检索 A/,'old artifact remains readable')
 assert.equal(app.flow.assets.current('project',p.id).decisions.at(-1).specRef.contentHash,nextSpec.contentHash)
})

test('variants redo passes prior candidate HTML, message and task IDs into the new design context',async t=>{
 const {app,p,oldSession}=setup(t,async()=>({taskId:'noop',text:'{}'}))
 const candidate={id:'direction-1',title:'旧候选',html:'<html><body>OLD-VARIANT-MARKER</body></html>',htmlHash:'b'.repeat(64),eligibility:'eligible',imageManifest:{files:[]}}
 const set=app.kb.assets.save('variants',{id:'set-old',projectId:p.id,requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,eligible:[candidate],exploratory:[],criteria:[],viewports:[],execution:{taskId:'old-variant-task',tasks:[{taskId:'old-variant-task-2'}]}},0,undefined,p.id)
 const current=app.flow.assets.save('requirements',{...oldSession,matrix:[requirement('search','关键词检索并高亮','输入后高亮')],summary:'需求已纠正'},oldSession.revision,undefined,p.id)
 const brief=app.experience.briefFromRequirements(toRef(current),p.id,'ui',1)
 let captured:any
 ;(app.visual as any).design=async(_brief:any,_project:string,options:any)=>{captured=options;return{id:'set-new',revision:1,contentHash:'c'.repeat(64),eligible:[],exploratory:[],execution:{taskId:'new-variant-task',tasks:[{taskId:'new-variant-task'}]}}}
 const result=await app.visual.redoVariants(set,brief,p.id,'保留旧候选并补高亮',{signal:new AbortController().signal})
 assert.match(captured.redoContext.candidates[0].html,/OLD-VARIANT-MARKER/)
 assert.equal(captured.redoContext.message,'保留旧候选并补高亮')
 assert.ok(captured.lineage.previousTaskIds.includes('old-variant-task'))
 assert.ok(captured.lineage.previousTaskIds.includes('old-variant-task-2'))
 assert.deepEqual(result.taskIds,['new-variant-task'])
})

test('batch cancel cancels registered delegated jobs, retry uses redo instead of start(source:null), and waitFor cleans abort listeners',async t=>{
 const {app,p,oldSession}=setup(t,async()=>({taskId:'noop',text:'{}'}))
 const oldBrief=app.flow.assets.save('brief',{id:'brief-cancel',projectRef:toRef(p),requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,outputKind:'product',request:'知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const oldProduct=app.kb.assets.save('product',{id:'product-cancel',projectId:p.id,briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[],document:productDoc(['search']),markdown:'# old\n',execution:{taskId:'old-task'}},0,undefined,p.id)
 const current=app.flow.assets.save('requirements',{...oldSession,matrix:[requirement('search','关键词检索并高亮','输入后高亮')],summary:'需求已纠正'},oldSession.revision,undefined,p.id)
 const calls:string[]=[],subId='productjob-delegated'
 ;(app.product as any).call=async(action:string,args:any)=>{calls.push(action);if(action==='studio.product.start')return{id:subId,kind:'product',projectId:p.id,status:'running',briefRef:args.briefRef,createdAt:new Date().toISOString()};if(action==='studio.product.cancel'){calls.push('cancelled:'+args.id);return{id:subId,status:'cancelled'}};throw Error(action)}
 ;(app.product as any).list=()=>({products:[],jobs:[{id:subId,kind:'product',projectId:p.id,status:'running',createdAt:new Date().toISOString()}]})
 const batch=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(current),targets:[{kind:'product',ref:toRef(oldProduct)}],message:'重做'},p.id)
 const started=Date.now()
 while(!(job(app,batch.id)?.delegatedTaskIds??[]).includes(subId)){if(Date.now()-started>3000)throw Error('delegated id not registered');await new Promise(r=>setTimeout(r,10))}
 const cancelled=await app.revisions.call('studio.revisions.cancel',{id:batch.id},p.id)
 assert.equal(cancelled.status,'cancelled')
 const settled=await settle(()=>job(app,batch.id))
 assert.equal(settled.status,'cancelled')
 assert.ok(calls.includes('studio.product.cancel'),'delegated product job must be cancelled');assert.ok(calls.includes('cancelled:'+subId))
 // Retry a batch record must not call start(source:null).
 const retried=await app.revisions.call('studio.revisions.retry',{id:batch.id},p.id)
 assert.equal(retried.mode,'redo');assert.equal(retried.status,'running')
 await app.revisions.call('studio.revisions.cancel',{id:retried.id},p.id);await settle(()=>job(app,retried.id))
 // waitFor removes its abort listener when a poll resolves normally.
 const controller=new AbortController()
 const result=await (app.revisions as any).waitFor(()=>({status:'completed'}),controller.signal,2000)
 assert.equal(result.status,'completed')
 assert.equal(getEventListeners(controller.signal,'abort').length,0,'waitFor must not leak abort listeners')
})


test('retry of a partially completed redo reruns only failed or unexecuted targets and records retry lineage',async t=>{
 const {app,p,oldSession}=setup(t,async()=>({taskId:'unused',text:'{}'}))
 const oldBrief=app.flow.assets.save('brief',{id:'brief-retry',projectRef:toRef(p),requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,outputKind:'product',request:'知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const saveProduct=(id:string)=>app.kb.assets.save('product',{id,projectId:p.id,briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[],document:productDoc(['search']),markdown:'# '+id,execution:{taskId:'old-'+id}},0,undefined,p.id)
 const first=saveProduct('product-first'),second=saveProduct('product-second')
 const starts:string[]=[],jobs=new Map<string,any>()
 ;(app.product as any).call=async(action:string,args:any)=>{
  if(action!=='studio.product.start')throw Error(action)
  const target=args.previousRef.id,attempt=starts.filter(id=>id===target).length+1
  starts.push(target)
  const id='productjob-'+target+'-'+attempt,job={id,kind:'product',projectId:p.id,status:'running',briefRef:args.briefRef,createdAt:new Date().toISOString()}
  jobs.set(id,job)
  queueMicrotask(()=>{
   if(target==='product-second'&&attempt===1)jobs.set(id,{...job,status:'failed',error:{code:'PRODUCT_REDO_FAILED'},message:'故意失败'})
   else jobs.set(id,{...job,status:'completed',resultRef:{id:'product-'+target+'-'+attempt,revision:1,contentHash:'c'.repeat(64)}})
  })
  return job
 }
 ;(app.product as any).list=()=>({products:[],jobs:[...jobs.values()]})
 const batch=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(oldSession),targets:[{kind:'product',ref:toRef(first)},{kind:'product',ref:toRef(second)}],message:'重做两项'},p.id)
 const done=await settle(()=>job(app,batch.id))
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 assert.equal(done.results.length,2);assert.equal(done.failed.length,1)
 assert.deepEqual(starts,['product-first','product-second'])
 const retried=await app.revisions.call('studio.revisions.retry',{id:batch.id},p.id)
 assert.equal(retried.mode,'redo');assert.equal(retried.retryOf,batch.id)
 assert.deepEqual(retried.targets.map((row:any)=>row.ref.id),['product-second'],'already completed targets must not be regenerated')
 assert.equal(retried.previousResults.length,2,'new job records the prior batch results as its basis')
 assert.match(retried.messageText,/未完成|未重跑/)
 await settle(()=>job(app,retried.id))
 assert.deepEqual(starts,['product-first','product-second','product-second'])
})

test('cancelling a redo after its first target completed leaves only unexecuted targets for retry',async t=>{
 const {app,p,oldSession}=setup(t,async()=>({taskId:'unused',text:'{}'}))
 const oldBrief=app.flow.assets.save('brief',{id:'brief-cancel-retry',projectRef:toRef(p),requirementsRef:toRef(oldSession),requirementMatrix:oldSession.matrix,outputKind:'product',request:'知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const saveProduct=(id:string)=>app.kb.assets.save('product',{id,projectId:p.id,briefRef:toRef(oldBrief),requirementsRef:toRef(oldSession),knowledgeRefs:[],document:productDoc(['search']),markdown:'# '+id,execution:{taskId:'old-'+id}},0,undefined,p.id)
 const first=saveProduct('product-cancel-first'),second=saveProduct('product-cancel-second')
 const starts:string[]=[],jobs=new Map<string,any>();let reachedSecond!:()=>void
 const secondStarted=new Promise<void>(resolve=>{reachedSecond=resolve})
 ;(app.product as any).call=async(action:string,args:any)=>{
  if(action!=='studio.product.start')throw Error(action)
  const target=args.previousRef.id,attempt=starts.filter(id=>id===target).length+1
  starts.push(target)
  const id='productjob-'+target+'-'+attempt,job={id,kind:'product',projectId:p.id,status:'running',briefRef:args.briefRef,createdAt:new Date().toISOString()}
  jobs.set(id,job)
  if(target==='product-cancel-first')queueMicrotask(()=>jobs.set(id,{...job,status:'completed',resultRef:{id:'product-cancel-first-result',revision:1,contentHash:'d'.repeat(64)}}))
  else if(attempt===1){reachedSecond();}
  else queueMicrotask(()=>jobs.set(id,{...job,status:'completed',resultRef:{id:'product-cancel-second-result',revision:1,contentHash:'e'.repeat(64)}}))
  return job
 }
 ;(app.product as any).list=()=>({products:[],jobs:[...jobs.values()]})
 const batch=await app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(oldSession),targets:[{kind:'product',ref:toRef(first)},{kind:'product',ref:toRef(second)}],message:'重做两项'},p.id)
 await secondStarted
 const started=Date.now()
 while(!(job(app,batch.id)?.results??[]).some((row:any)=>row.target.ref.id==='product-cancel-first')){if(Date.now()-started>3000)throw Error('first result not recorded');await new Promise(r=>setTimeout(r,10))}
 const cancelled=await app.revisions.call('studio.revisions.cancel',{id:batch.id},p.id)
 assert.equal(cancelled.status,'cancelled')
 const stopped=await settle(()=>job(app,batch.id))
 assert.equal(stopped.status,'cancelled')
 const retried=await app.revisions.call('studio.revisions.retry',{id:batch.id},p.id)
 assert.deepEqual(retried.targets.map((row:any)=>row.ref.id),['product-cancel-second'],'the completed first target must not run again')
 assert.deepEqual(retried.previousResults.map((row:any)=>row.target.ref.id),['product-cancel-first'])
 await settle(()=>job(app,retried.id))
 assert.deepEqual(starts,['product-cancel-first','product-cancel-second','product-cancel-second'])
})

test('impact and redo keep different requirement sessions isolated even with identical row IDs',async t=>{
 const {app,p,oldSession}=setup(t,async()=>{throw Error('must not call model')})
 const other=app.flow.assets.save('requirements',{...oldSession,id:'requirements-other'},0,undefined,p.id)
 const output=app.flow.assets.save('product',{id:'other-product',projectId:p.id,requirementsRef:toRef(other),document:productDoc(['search'])},0,undefined,p.id)
 const current=app.flow.assets.save('requirements',{...oldSession,matrix:[requirement('search','纠正后的检索','显示高亮')]},oldSession.revision,undefined,p.id)
 const preview=await app.revisions.call('studio.revisions.impact',{requirementsRef:toRef(current),sourceRequirementsRef:toRef(oldSession)},p.id)
 const item=preview.impacts.find((r:any)=>r.ref.id===output.id)
 assert.equal(item.affected,false);assert.equal(item.canRedo,false)
 await assert.rejects(app.revisions.call('studio.revisions.redo',{requirementsRef:toRef(current),targets:[{kind:'product',ref:toRef(output)}]},p.id),{code:'REQUIREMENTS_REF_MISMATCH'})
 assert.equal(app.revisions.listJobs(p.id).length,0)
})
