import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {Requirements} from '../src/host/requirements.ts'
import {toRef} from '../src/host/workflow.ts'

// These runners are explicit engineering fixtures. The main agent records real
// Flash runs and UI screenshots separately; nothing here claims a human review.
type Runner={run:(prompt:string,options?:any)=>Promise<{taskId:string;sessionId?:string;text:string}>}
const tokens={background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
function makeProject(app:Application,id:string){return app.flow.project('create',{id,positioning:id+' 知识检索产品',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:['离线可用']},tokens})}
function setup(t:any,run:Runner['run']){
 const root=mkdtempSync(join(tmpdir(),'studio-requirements-')),agent:Runner={run}
 const app=new Application(root,{autoRebuild:false,agent}),service=new Requirements(app,agent)
 t.after(()=>{try{service.stop()}catch{}try{app.close()}catch{}rmSync(root,{recursive:true,force:true})})
 return{root,app,service,agent}
}
async function waitJob(service:Requirements,project:string,id:string,timeout=5000){
 const started=Date.now()
 while(true){
  const job=service.listJobs(project).find((item:any)=>item.id===id)
  if(job&&!['queued','running'].includes(job.status))return job
  if(Date.now()-started>timeout)throw new Error('requirements job did not settle: '+id)
  await new Promise(resolve=>setTimeout(resolve,10))
 }
}
async function waitFor(check:()=>boolean,timeout=5000){
 const started=Date.now()
 while(!check()){
  if(Date.now()-started>timeout)throw new Error('condition did not become true')
  await new Promise(resolve=>setTimeout(resolve,10))
 }
}
const ok=(extra:any={})=>({taskId:'fixture-task',sessionId:'fixture-session',text:JSON.stringify({reply:'已记录。',questions:[],matrix:[],summary:'知识检索需求',...extra})})
const row=(extra:any={})=>({id:'goal',dimension:'目的',requirement:'提供本地知识检索',priority:'must',status:'proposed',acceptance:'输入关键词后展示本地结果',sourceTurnIds:[],...extra})

test('multi-turn answers keep full history, answer the referenced question, and only ask up to three questions per round',async t=>{
 const calls:string[]=[]
 let first=true
 const {app,service}=setup(t,async(prompt,options)=>{
  calls.push(prompt);options?.onTask?.('task-'+calls.length)
  const text=first
   ? JSON.stringify({reply:'先确认使用者。',questions:[{text:'主要使用者是谁？',options:['设计师','运营'],reason:'决定页面密度'}],matrix:[row()],summary:'知识检索工具'})
   : JSON.stringify({reply:'已把使用者补入需求。',questions:[],matrix:[row(),row({id:'data',dimension:'数据',requirement:'本地知识库',priority:'should',status:'proposed',acceptance:'展示来源与标题'})],summary:'面向设计师的知识检索工具'})
  first=false
  return{taskId:'task-'+calls.length,sessionId:'session-'+calls.length,text}
 })
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索需求',mode:'demo'},'alpha')
 assert.equal(created.id.startsWith('requirements-'),true);assert.equal(created.projectId,'alpha');assert.equal(created.revision,1)
 const firstAsk=await service.call('studio.requirements.ask',{ref:created,message:'做一个本地知识检索工具'},'alpha')
 assert.equal(firstAsk.job.id.startsWith('reqjob-'),true);assert.equal(firstAsk.job.kind,'requirements')
 const firstJob=await waitJob(service,'alpha',firstAsk.job.id)
 assert.equal(firstJob.status,'completed');assert.equal(firstJob.taskId,'task-1')
 const got=await service.call('studio.requirements.get',{id:created.id},'alpha')
 assert.equal(got.session.id,created.id);assert.ok(got.jobs.some((job:any)=>job.id===firstJob.id))
 const listed=await service.call('studio.requirements.list',{},'alpha')
 assert.ok(listed.sessions.some((item:any)=>item.id===created.id));assert.ok(listed.jobs.some((job:any)=>job.id===firstJob.id))
 let session=await service.get('alpha',created.id)
 assert.equal(session.turns.length,2);assert.equal(session.turns[0].role,'user');assert.equal(session.turns[1].role,'assistant')
 assert.equal(session.questions.length,1);assert.equal(session.questions[0].status,'open')
 assert.equal(session.matrix[0].status,'proposed','AI proposals must never self-confirm')
 assert.match(calls[0]!,/最多 ?3 个|最多3个/);assert.match(calls[0]!,/知识检索产品/);assert.match(calls[0]!,/硬|constraints/);assert.match(calls[0]!,/supersededBy|correctsTurnId/)
 const question=session.questions[0]
 const secondAsk=await service.call('studio.requirements.ask',{ref:toRef(session),message:'设计师使用，需要在结果中看到来源',replyTo:question.id},'alpha')
 assert.equal(secondAsk.session.turns.at(-1)!.replyTo,question.id,'replyTo is recorded on the user answer turn')
 await waitJob(service,'alpha',secondAsk.job.id)
 session=await service.get('alpha',created.id)
 assert.equal(session.questions[0].status,'answered')
 assert.ok(session.matrix.find((item:any)=>item.id==='data'))
 assert.match(calls[1]!,/主要使用者是谁/,'the full history including the earlier question is sent again')
 assert.match(calls[1]!,/"replyTo":"question-/)
 assert.equal(session.turns.length,4)
})

test('correcting a previous user or assistant turn appends history, supersedes the old turn, and reopens confirmed rows',async t=>{
 let release!:()=>void,started=0
 let gate:Promise<void>=Promise.resolve()
 let gated=false
 let first=true
 const {app,service}=setup(t,async(_prompt,_options)=>{
  if(first){first=false;return{taskId:'task-q',text:JSON.stringify({reply:'需要确认范围。',questions:[{text:'是否包含外部网页？',options:['仅本地','包含网页']}],matrix:[row({id:'scope',status:'proposed'})],summary:'范围待确认'})}}
  if(gated){started++;await gate}
  return ok()
 })
 // The fixture runner reads the mutable gate variables for later rounds.
 gate=new Promise<void>(resolve=>{release=resolve})
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索',mode:'product'},'alpha')
 const asked=await service.call('studio.requirements.ask',{ref:created,message:'做一个知识库'},'alpha')
 await waitJob(service,'alpha',asked.job.id)
 let session=await service.get('alpha',created.id)
 const originalUser=session.turns[0],assistant=session.turns[1]
 // A manual confirmation before the correction must be reopened for review.
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[{id:'scope',dimension:'范围',requirement:'仅本地知识',priority:'must',status:'confirmed',acceptance:'只显示本地来源',sourceTurnIds:[originalUser.id]}]},'alpha')
 assert.equal(session.matrix[0].needsReview,false);assert.equal(session.matrix[0].locked,true)
 gated=true
 const correction=await service.call('studio.requirements.ask',{ref:toRef(session),message:'更正：还需要包含外部网页来源',correctsTurnId:originalUser.id},'alpha')
 await waitFor(()=>started===1)
 let corrected=await service.get('alpha',created.id)
 assert.equal(corrected.turns.length,3)
 assert.equal(corrected.turns[0].supersededBy,corrected.turns[2].id)
 assert.equal(corrected.turns[2].correctsTurnId,originalUser.id)
 assert.equal(corrected.matrix[0].status,'confirmed');assert.equal(corrected.matrix[0].needsReview,true);assert.equal(corrected.matrix[0].locked,true)
 release();await waitJob(service,'alpha',correction.job.id)
 corrected=await service.get('alpha',created.id)
 // Explicit reconfirmation clears needsReview; an ordinary save retains it.
 corrected=await service.call('studio.requirements.save',{ref:toRef(corrected),matrix:[{...corrected.matrix[0],needsReview:false}]},'alpha')
 assert.equal(corrected.matrix[0].needsReview,false)
 // Correcting the assistant turn also retires questions that came from it.
 session=corrected
 gate=new Promise<void>(resolve=>{release=resolve})
 gated=true;started=0
 const assistantCorrection=await service.call('studio.requirements.ask',{ref:toRef(session),message:'更正：外部网页仅作可选来源',correctsTurnId:assistant.id},'alpha')
 await waitFor(()=>started===1)
 corrected=await service.get('alpha',created.id)
 const sourceQuestion=corrected.questions.find((item:any)=>item.sourceTurnId===assistant.id)
 assert.equal(sourceQuestion.status,'superseded')
 assert.equal(corrected.turns[1].supersededBy,corrected.turns.at(-1).id)
 release();await waitJob(service,'alpha',assistantCorrection.job.id)
})

test('manual matrix add/delete/lock and question edits survive AI suggestions, with originals and revisions retained',async t=>{
 let promptSeen=''
 const {app,service}=setup(t,async(prompt)=>{
  promptSeen=prompt
  return ok({
   questions:[{text:'新问题：需要导出吗？',options:['需要','不需要']}],
   matrix:[
    row({id:'kept',requirement:'模型试图覆盖手工行'}),
    row({id:'deleted',dimension:'数据',requirement:'模型试图复活已删行'}),
    row({id:'ai-new',dimension:'约束',requirement:'离线可用',priority:'should',status:'confirmed',acceptance:'断网仍可检索'}),
   ],
   summary:'AI 汇总',
  })
 })
 makeProject(app,'alpha')
 let session=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[
  row({id:'kept',requirement:'手工确认的检索需求',status:'confirmed',acceptance:'输入后立即过滤'}),
  row({id:'deleted',dimension:'数据',requirement:'已删除的临时行',priority:'could',status:'proposed',acceptance:'无'}),
 ],questions:[{id:'question-manual',text:'原始问题',options:['A','B'],status:'answered'}]},'alpha')
 assert.equal(session.matrix.every((item:any)=>item.origin==='manual'&&item.locked===true),true)
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[
  row({id:'kept',requirement:'手工确认的检索需求',status:'confirmed',acceptance:'输入后立即过滤'}),
  row({id:'manual-new',dimension:'任务',requirement:'手工新增',priority:'should',status:'proposed',acceptance:'保留',locked:false}),
 ],questions:[{id:'question-manual',text:'修改后的问题',options:['C']}]},'alpha')
 assert.deepEqual(session.deletedIds,['deleted'])
 assert.equal(session.matrix.find((item:any)=>item.id==='manual-new').locked,false)
 assert.equal(session.questions[0].id,'question-manual');assert.equal(session.questions[0].text,'修改后的问题');assert.equal(session.questions[0].status,'answered')
 assert.deepEqual(session.questions[0].options,['C']);assert.deepEqual(session.questions[0].original,{text:'原始问题',options:['A','B']})
 assert.equal(session.questions[0].revisions.length,1);assert.equal(session.questions[0].revisions[0].text,'原始问题')
 const asked=await service.call('studio.requirements.ask',{ref:toRef(session),message:'补充离线要求'},'alpha')
 await waitJob(service,'alpha',asked.job.id)
 session=await service.get('alpha',session.id)
 assert.equal(session.matrix.find((item:any)=>item.id==='kept').requirement,'手工确认的检索需求','manual rows are not silently overwritten')
 assert.equal(session.matrix.some((item:any)=>item.id==='deleted'),false,'deleted rows are not revived')
 const added=session.matrix.find((item:any)=>item.id==='ai-new')
 assert.equal(added.origin,'ai');assert.equal(added.status,'proposed','AI cannot confirm a requirement')
 assert.equal(session.questions.some((item:any)=>item.text.startsWith('新问题')),true)
 assert.match(promptSeen,/"deletedIds":\["deleted"\]/)
 assert.match(promptSeen,/"locked":true/)
})

test('invented turn and question references are rejected instead of being trusted as history',async t=>{
 const {app,service}=setup(t,async()=>ok({matrix:[row({id:'invented',sourceTurnIds:['turn-does-not-exist']})]}))
 makeProject(app,'alpha')
 const session=await service.call('studio.requirements.create',{title:'引用校验',mode:'ui'},'alpha')
 await assert.rejects(service.call('studio.requirements.save',{ref:toRef(session),matrix:[row({id:'bad-source',sourceTurnIds:['turn-missing']})]},'alpha'),{code:'INVALID_REQUIREMENT_MATRIX'})
 await assert.rejects(service.call('studio.requirements.ask',{ref:toRef(session),message:'纠正不存在轮次',correctsTurnId:'turn-missing'},'alpha'),{code:'INVALID_CORRECTION'})
 await assert.rejects(service.call('studio.requirements.ask',{ref:toRef(session),message:'回答不存在问题',replyTo:'question-missing'},'alpha'),{code:'INVALID_REPLY_TO'})
 const asked=await service.call('studio.requirements.ask',{ref:toRef(session),message:'正常提问'},'alpha')
 const job=await waitJob(service,'alpha',asked.job.id)
 assert.equal(job.status,'failed');assert.equal(job.error.code,'MODEL_RESULT_INVALID')
 const current=await service.get('alpha',session.id)
 assert.equal(current.matrix.length,0);assert.equal(current.turns.length,1)
})

test('manual save during an AI run wins, the late AI result is stale, and stale refs cannot overwrite a newer revision',async t=>{
 let release!:()=>void,started=0
 const gate=new Promise<void>(resolve=>{release=resolve})
 const {app,service}=setup(t,async()=>{started++;await gate;return ok({matrix:[row({id:'ai-late',requirement:'AI 迟到的需求'})],questions:[{text:'迟到的问题？'}]})})
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索',mode:'demo'},'alpha')
 const asked=await service.call('studio.requirements.ask',{ref:created,message:'先给一个初稿'},'alpha')
 await waitFor(()=>started===1)
 await assert.rejects(service.call('studio.requirements.ask',{ref:toRef(asked.session),message:'同一会话重复提问'},'alpha'),{code:'REQUIREMENTS_JOB_RUNNING'})
 const manual=await service.call('studio.requirements.save',{ref:toRef(asked.session),matrix:[row({id:'manual',dimension:'目的',requirement:'用户手改的需求',priority:'must',status:'confirmed',acceptance:'用户验收'})]},'alpha')
 assert.equal(manual.revision,asked.session.revision+1)
 // The same old reference is now rejected by CAS instead of overwriting the save.
 await assert.rejects(service.call('studio.requirements.save',{ref:toRef(asked.session),matrix:[]},'alpha'),{code:'REQUIREMENTS_CHANGED'})
 release()
 const job=await waitJob(service,'alpha',asked.job.id)
 assert.equal(job.status,'stale');assert.match(job.message,/重新|重问/)
 const session=await service.get('alpha',manual.id)
 assert.equal(session.turns.length,1,'no assistant answer is written for a stale job')
 assert.equal(session.matrix.length,1);assert.equal(session.matrix[0].id,'manual')
 assert.equal(session.matrix.some((item:any)=>item.id==='ai-late'),false)
 assert.equal(session.questions.length,0)
})

test('prepare freezes only valid confirmed rows, names unresolved work, never writes a brief, and rejects an old ref',async t=>{
 const {app,service}=setup(t,async()=>ok())
 makeProject(app,'alpha')
 let session=await service.call('studio.requirements.create',{title:'检索',mode:'product'},'alpha')
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[
  row({id:'search',dimension:'任务',requirement:'关键词检索',priority:'must',status:'confirmed',acceptance:'输入关键词后展示结果'}),
  row({id:'later',dimension:'页面',requirement:'结果导出',priority:'should',status:'proposed',acceptance:''}),
 ]},'alpha')
 const prepared=service.prepare('alpha',toRef(session))
 assert.equal(Object.isFrozen(prepared),true);assert.equal(Object.isFrozen(prepared.requirementMatrix),true);assert.equal(Object.isFrozen(prepared.requirementMatrix[0]),true)
 assert.equal(prepared.requirementsRef.contentHash,session.contentHash);assert.equal(prepared.outputKind,'product')
 assert.deepEqual(prepared.requirementMatrix.map((item:any)=>item.id),['search'])
 assert.match(prepared.request,/search/);assert.match(prepared.request,/must/);assert.match(prepared.request,/输入关键词后展示结果/)
 assert.match(prepared.request,/知识检索产品/);assert.match(prepared.request,/离线可用/);assert.match(prepared.request,/不得擅自实现|不擅自实现/)
 assert.match(prepared.request,/later/)
 assert.equal(prepared.warnings.length,1);assert.equal(prepared.unconfirmed[0].id,'later')
 assert.equal(app.flow.assets.list('brief','alpha').length,0)
 const viaAction=await service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha')
 assert.deepEqual(viaAction.requirementMatrix,prepared.requirementMatrix)
 const oldRef=toRef(session)
 const newer=await service.call('studio.requirements.save',{ref:toRef(session),matrix:session.matrix},'alpha')
 assert.notEqual(newer.contentHash,oldRef.contentHash)
 assert.throws(()=>service.prepare('alpha',oldRef),{code:'REQUIREMENTS_CHANGED'})
 assert.equal(service.prepare('alpha',toRef(newer)).requirementMatrix.length,1)
})

test('prepare blocks unknown/proposed must rows, empty acceptance, needsReview, and an empty matrix',async t=>{
 const {app,service}=setup(t,async()=>ok())
 makeProject(app,'alpha')
 let session=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha'),{code:'REQUIREMENT_MATRIX_EMPTY'})
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[row({id:'unknown',status:'unknown',acceptance:'待定'})]},'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha'),{code:'NO_CONFIRMED_MUST'})
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[row({id:'proposed',status:'proposed'})]},'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha'),{code:'NO_CONFIRMED_MUST'})
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[row({id:'no-acceptance',status:'confirmed',acceptance:'   '})]},'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha'),{code:'NO_CONFIRMED_MUST'})
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[row({id:'only-should',priority:'should',status:'confirmed',acceptance:'只确认了非必需项'})]},'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha'),{code:'NO_CONFIRMED_MUST'})
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[
  row({id:'valid-must',status:'confirmed',acceptance:'有效验收'}),
  row({id:'blocked-must',status:'proposed',acceptance:'尚未确认的必需项'}),
 ]},'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(session)},'alpha'),{code:'NO_CONFIRMED_MUST'})
 const review=app.flow.assets.save('requirements',{...session,matrix:[row({id:'review',status:'confirmed',needsReview:true,acceptance:'复核前不得生成'})]},session.revision,undefined,'alpha')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(review)},'alpha'),{code:'NO_CONFIRMED_MUST'})
})

test('sessions and jobs are private to their project and a project archive stops later AI writes',async t=>{
 let release!:()=>void,started=0
 const gate=new Promise<void>(resolve=>{release=resolve})
 const {app,service}=setup(t,async()=>{started++;await gate;return ok({matrix:[row({id:'late'})]})})
 makeProject(app,'alpha');makeProject(app,'beta')
 const created=await service.call('studio.requirements.create',{title:'alpha 需求',mode:'demo'},'alpha')
 assert.equal((await service.call('studio.requirements.list',{},'beta')).sessions.length,0)
 await assert.rejects(async()=>service.get('beta',created.id),{code:'NOT_FOUND'})
 await assert.rejects(service.call('studio.requirements.save',{ref:toRef(created),matrix:[]},'beta'),{code:'NOT_FOUND'})
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(created)},'beta'),{code:'NOT_FOUND'})
 const asked=await service.call('studio.requirements.ask',{ref:created,message:'开始'},'alpha')
 await waitFor(()=>started===1)
 await assert.rejects(service.call('studio.requirements.cancel',{id:asked.job.id},'beta'),{code:'NOT_FOUND'})
 const project=app.flow.assets.current('project','alpha')
 app.flow.project('archive',{id:'alpha',userIntentRef:app.flow.intent('alpha','archive',{projectRef:toRef(project)})})
 release()
 const job=await waitJob(service,'alpha',asked.job.id)
 assert.equal(job.status,'interrupted');assert.match(job.message,/归档|关闭|只读|停止/)
 const after=await service.get('alpha',created.id)
 assert.equal(after.turns.length,1);assert.equal(after.matrix.length,0)
 await assert.rejects(service.call('studio.requirements.ask',{ref:toRef(after),message:'归档后继续'},'alpha'),{code:'PROJECT_READ_ONLY'})
 await assert.rejects(service.call('studio.requirements.save',{ref:toRef(after),matrix:[]},'alpha'),{code:'PROJECT_READ_ONLY'})
})

test('cancel and stop retain the user turn but never write a late assistant answer',async t=>{
 let release!:()=>void,started=0
 const gate=new Promise<void>(resolve=>{release=resolve})
 const {app,service}=setup(t,async()=>{started++;await gate;return ok({questions:[{text:'迟到问题？'}]})})
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 let asked=await service.call('studio.requirements.ask',{ref:created,message:'保留这句回答'},'alpha')
 await waitFor(()=>started===1)
 const cancelled=await service.call('studio.requirements.cancel',{id:asked.job.id},'alpha')
 assert.equal(cancelled.status,'cancelled')
 release();await waitJob(service,'alpha',asked.job.id)
 let session=await service.get('alpha',created.id)
 assert.equal(session.turns.length,1);assert.equal(session.questions.length,0)
 // A second ask can start after the cancelled run; stop() interrupts it.
 let secondRelease!:()=>void
 const secondGate=new Promise<void>(resolve=>{secondRelease=resolve})
 service.agent.run=async()=>{started++;await secondGate;return ok({questions:[{text:'关闭后不应写入的问题？'}]})}
 started=0
 const second=await service.call('studio.requirements.ask',{ref:toRef(session),message:'第二次回答'},'alpha')
 await waitFor(()=>started===1)
 service.stop()
 assert.equal(service.listJobs('alpha').find((item:any)=>item.id===second.job.id).status,'interrupted')
 secondRelease()
 await new Promise(resolve=>setTimeout(resolve,30))
 session=app.kb.assets.current('requirements',created.id,'alpha')
 assert.equal(session.turns.length,2);assert.equal(session.turns.at(-1).role,'user')
 await assert.rejects(service.call('studio.requirements.ask',{ref:toRef(session),message:'关闭后'},'alpha'),{code:'APPLICATION_CLOSED'})
})

test('a restart marks running jobs interrupted and the persisted session can continue',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-requirements-restart-'))
 let release!:()=>void,started=0
 const gate=new Promise<void>(resolve=>{release=resolve})
 const firstRunner:Runner={run:async()=>{started++;await gate;return ok({matrix:[row({id:'late'})]})}}
 let app=new Application(root,{autoRebuild:false,agent:firstRunner})
 let service=new Requirements(app,firstRunner)
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'重启需求',mode:'demo'},'alpha')
 const asked=await service.call('studio.requirements.ask',{ref:created,message:'重启前的问题'},'alpha')
 await waitFor(()=>started===1)
 // Simulate a host crash: close without Requirements.stop().
 app.close()
 release()
 await new Promise(resolve=>setTimeout(resolve,50))
 const secondRunner:Runner={run:async()=>ok({matrix:[row({id:'after-restart',status:'proposed'})],summary:'重启后继续'})}
 app=new Application(root,{autoRebuild:false,agent:secondRunner})
 service=new Requirements(app,secondRunner)
 t.after(()=>{try{service.stop()}catch{}try{app.close()}catch{}rmSync(root,{recursive:true,force:true})})
 const interrupted=service.listJobs('alpha').find((item:any)=>item.id===asked.job.id)
 assert.equal(interrupted.status,'interrupted')
 let session=await service.get('alpha',created.id)
 assert.equal(session.turns.length,1);assert.equal(session.projectId,'alpha')
 const resumed=await service.call('studio.requirements.ask',{ref:toRef(session),message:'重启后继续回答'},'alpha')
 await waitJob(service,'alpha',resumed.job.id)
 session=await service.get('alpha',created.id)
 assert.equal(session.turns.length,3)
 assert.ok(session.matrix.find((item:any)=>item.id==='after-restart'))
 assert.equal(session.matrix.some((item:any)=>item.id==='late'),false,'the crashed run cannot write later')
})

test('construction recovers a persisted active job as interrupted while the session stays usable',async t=>{
 const {app,service,agent}=setup(t,async()=>ok({summary:'恢复后继续'}))
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'恢复',mode:'ui'},'alpha')
 const jobId='reqjob-crashed-fixture',stamp=new Date().toISOString()
 app.kb.state.db.prepare('INSERT INTO requirements_jobs(id,project_id,session_id,status,detail_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)')
  .run(jobId,'alpha',created.id,'running',JSON.stringify({id:jobId,kind:'requirements',projectId:'alpha',sessionId:created.id,status:'running',message:'旧进程',createdAt:stamp,updatedAt:stamp,baseRevision:created.revision,sessionRef:toRef(created)}),stamp,stamp)
 const recovered=new Requirements(app,agent)
 const job=recovered.listJobs('alpha').find((item:any)=>item.id===jobId)
 assert.equal(job.status,'interrupted');assert.match(job.message,/重启|中断/)
 const continued=await recovered.call('studio.requirements.ask',{ref:toRef(created),message:'恢复后继续回答'},'alpha')
 await waitJob(recovered,'alpha',continued.job.id)
 const session=await recovered.get('alpha',created.id)
 assert.equal(session.turns.length,2);assert.equal(session.summary,'恢复后继续')
})

test('invalid model JSON and illegal fields are repaired exactly once; failure retains user turn and matrix without a fake reply',async t=>{
 let calls=0;const prompts:string[]=[]
 const {app,service}=setup(t,async(prompt)=>{
  calls++;prompts.push(prompt)
  return{taskId:'bad-'+calls,text:calls===1?'not json':JSON.stringify({reply:7,questions:'many',matrix:[{id:'../escape'}],summary:12})}
 })
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 const asked=await service.call('studio.requirements.ask',{ref:created,message:'保留用户轮'},'alpha')
 const job=await waitJob(service,'alpha',asked.job.id)
 assert.equal(calls,2);assert.match(prompts[1]!,/上一次输出不合法|修复/);assert.match(prompts[1]!,/修复/)
 assert.equal(job.status,'failed');assert.equal(job.error.code,'MODEL_RESULT_INVALID')
 const session=await service.get('alpha',created.id)
 assert.equal(session.turns.length,1);assert.equal(session.matrix.length,0);assert.equal(session.questions.length,0)
})
test('one invalid response followed by a repaired valid response completes and appends only the real answer',async t=>{
 let calls=0
 const {app,service}=setup(t,async()=>{
  calls++
  return calls===1?{taskId:'repair-1',text:JSON.stringify({reply:'缺少矩阵',questions:[]})}:ok({matrix:[row({id:'repaired'})],summary:'修复后'})
 })
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 const asked=await service.call('studio.requirements.ask',{ref:created,message:'修复测试'},'alpha')
 const job=await waitJob(service,'alpha',asked.job.id)
 assert.equal(calls,2);assert.equal(job.status,'completed')
 const session=await service.get('alpha',created.id)
 assert.equal(session.turns.length,2);assert.equal(session.turns[1].text,'已记录。')
 assert.ok(session.matrix.find((item:any)=>item.id==='repaired'))
 assert.equal(session.summary,'修复后')
})

test('reopening a session restores only the brief bound to the current matrix and project',async t=>{
 const {app,service}=setup(t,async()=>ok());makeProject(app,'alpha')
 let s=await service.call('studio.requirements.create',{title:'恢复生成依据',mode:'product'},'alpha')
 s=await service.call('studio.requirements.save',{ref:toRef(s),matrix:[row({id:'search',priority:'must',status:'confirmed',acceptance:'可检索'})]},'alpha')
 const brief=await app.studio('studio.requirements.brief',{ref:toRef(s),outputKind:'product',count:1},'alpha')
 assert.equal((await service.call('studio.requirements.get',{id:s.id},'alpha')).brief.contentHash,brief.contentHash)
 s=await service.call('studio.requirements.save',{ref:toRef(s),matrix:s.matrix},'alpha')
 assert.equal((await service.call('studio.requirements.get',{id:s.id},'alpha')).brief,undefined)
})
