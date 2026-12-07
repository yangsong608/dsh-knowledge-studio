import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {Requirements} from '../src/host/requirements.ts'
import {toRef} from '../src/host/workflow.ts'

// Explicit engineering fixtures. These runners do not claim a real model or a
// human review; they only exercise the Requirements service contract.
type Runner={run:(prompt:string,options?:any)=>Promise<{taskId:string;sessionId?:string;text:string}>}
const tokens={background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
function makeProject(app:Application,id:string){return app.flow.project('create',{id,positioning:id+' 知识检索产品',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:['离线可用']},tokens})}
function setup(t:any,run:Runner['run']){
 const root=mkdtempSync(join(tmpdir(),'studio-requirements-answers-')),agent:Runner={run}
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
function promptPayload(prompt:string):any{
 const marker='当前批次资料：',index=prompt.lastIndexOf(marker)
 if(index<0)throw new Error('prompt payload is missing')
 return JSON.parse(prompt.slice(index+marker.length))
}
function question(id:string,text:string,extra:any={}){return{id,text,options:['A','B','C'],status:'open',version:1,...extra}}

test('批量选项回答：无 message 时自动拼接，逐题持久化，单次模型调用，重复题不重建',async t=>{
 const prompts:string[]=[];let calls=0
 const {app,service}=setup(t,async(prompt)=>{
  prompts.push(prompt);calls++
  if(calls===1)return{taskId:'batch-1',text:JSON.stringify({
   reply:'请确认使用者和导出范围。',
   questions:[
    {text:'主要使用者是谁？',options:['设计师','运营','管理者'],reason:'决定信息密度'},
    {text:'需要导出吗？',options:['需要导出','不需要导出','稍后决定'],reason:'决定本轮范围'},
   ],
   matrix:[
    row({id:'ai-search',dimension:'任务',requirement:'本地关键词检索'}),
    row({id:'ai-export',dimension:'页面',requirement:'导出检索结果',priority:'should',acceptance:'可下载当前结果'}),
   ],
   summary:'待确认使用者与导出范围',
  })}
  // The fixture deliberately repeats old question text; answered questions must
  // not be re-created as new open questions.
  return{taskId:'batch-'+calls,text:JSON.stringify({reply:'已记录。',questions:[
   {text:'主要使用者是谁？',options:['设计师','运营','管理者']},
   {text:'需要导出吗？',options:['需要导出','不需要导出','稍后决定']},
  ],matrix:[],summary:'批次回答后的摘要'})}
 })
 makeProject(app,'alpha')
 let session=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 session=await service.call('studio.requirements.save',{ref:toRef(session),matrix:[
  {id:'manual-row',dimension:'约束',requirement:'仅本地运行',priority:'must',status:'confirmed',acceptance:'断网仍可用'},
 ]},'alpha')
 assert.equal(session.matrix[0].locked,true)
 const first=await service.call('studio.requirements.ask',{ref:toRef(session),message:'做一个本地检索工具'},'alpha')
 await waitJob(service,'alpha',first.job.id)
 session=await service.get('alpha',session.id)
 assert.equal(session.questions.length,2)
 const [q1,q2]=session.questions
 assert.equal(q1.status,'open');assert.equal(q2.status,'open')
 const callsBefore=calls
 const batch=await service.call('studio.requirements.ask',{ref:toRef(session),answers:[
  {questionId:q1.id,value:'设计师'},
  {questionId:q2.id,value:'需要导出'},
 ]},'alpha')
 const userTurn=batch.session.turns.at(-1)!
 assert.equal(userTurn.role,'user');assert.equal(Array.isArray(userTurn.answers),true);assert.equal(userTurn.answers.length,2)
 assert.match(userTurn.text,/主要使用者是谁/)
 assert.match(userTurn.text,/设计师/)
 assert.match(userTurn.text,/需要导出吗/)
 assert.match(userTurn.text,/需要导出/)
 assert.equal(userTurn.answers[0].questionId,q1.id)
 assert.equal(userTurn.answers[0].value,'设计师')
 assert.equal(userTurn.answers[0].replacesAnswerTurnId,undefined)
 const job=await waitJob(service,'alpha',batch.job.id)
 assert.equal(job.status,'completed')
 assert.equal(calls,callsBefore+1,'one batch must result in exactly one model call')
 assert.equal(prompts.length,callsBefore+1)
 session=await service.get('alpha',session.id)
 assert.equal(session.questions.length,2,'the repeated answered question text must not be re-created')
 for(const [id,value] of [[q1.id,'设计师'],[q2.id,'需要导出']] as [string,string][]){
  const answered=session.questions.find((item:any)=>item.id===id)
  assert.equal(answered.answer,value)
  assert.equal(answered.answerTurnId,userTurn.id)
  assert.equal(answered.status,'answered')
  assert.deepEqual(answered.answerHistory,[])
 }
 const batchPrompt=prompts[callsBefore]!
 assert.match(batchPrompt,/"effectiveAnswers"/)
 assert.match(batchPrompt,/独立权威/)
 assert.match(batchPrompt,/仅用于追溯/)
 assert.match(batchPrompt,/禁止重复/)
 assert.match(batchPrompt,/至少 3 个/)
 const payload=promptPayload(batchPrompt)
 assert.deepEqual(payload.effectiveAnswers.map((item:any)=>[item.questionId,item.value]).sort(),[[q1.id,'设计师'],[q2.id,'需要导出']].sort())
 assert.match(batchPrompt,/"answers":\[/)
})

test('再次回答是修正：同批其他答案保留，所有矩阵待复核，旧摘要清空且历史可追溯',async t=>{
 let release!:()=>void,started=0,gated=false
 let gate:Promise<void>=Promise.resolve()
 const {app,service}=setup(t,async(_prompt)=>{
  if(!gated)return ok()
  started++
  await gate
  return ok({summary:'模型重新汇总'})
 })
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'检索',mode:'ui'},'alpha')
 const stamp=new Date().toISOString()
 const seeded=app.flow.assets.save('requirements',{
  ...created,
  turns:[
   {id:'turn-assistant',role:'assistant',text:'请确认使用者和导出。',createdAt:stamp},
   {id:'turn-answer-batch',role:'user',text:'设计师；需要导出',createdAt:stamp,answers:[
    {questionId:'q-who',value:'设计师'},
    {questionId:'q-export',value:'需要导出'},
   ]},
  ],
  questions:[
   question('q-who','主要使用者是谁？',{status:'answered',answer:'设计师',answerTurnId:'turn-answer-batch',answerHistory:[]}),
   question('q-export','需要导出吗？',{status:'answered',answer:'需要导出',answerTurnId:'turn-answer-batch',answerHistory:[]}),
  ],
  matrix:[
   {id:'manual',dimension:'约束',requirement:'仅本地运行',priority:'must',status:'confirmed',acceptance:'断网仍可用',origin:'manual',locked:true,sourceTurnIds:[]},
   {id:'ai',dimension:'任务',requirement:'关键词检索',priority:'should',status:'proposed',acceptance:'展示本地结果',origin:'ai',locked:false,sourceTurnIds:[]},
  ],
  summary:'旧摘要不能继续当事实',
 },created.revision,undefined,'alpha')
 gated=true;gate=new Promise(resolve=>{release=resolve})
 const corrected=await service.call('studio.requirements.ask',{ref:toRef(seeded),answers:[{questionId:'q-who',value:'运营'}]},'alpha')
 const userTurn=corrected.session.turns.at(-1)!
 assert.match(userTurn.text,/主要使用者是谁/)
 assert.match(userTurn.text,/运营/)
 assert.deepEqual(userTurn.answers,[{questionId:'q-who',value:'运营',replacesAnswerTurnId:'turn-answer-batch'}])
 assert.equal(corrected.session.summary,'','old summary must be cleared when an answer is corrected')
 assert.equal(corrected.session.matrix.every((item:any)=>item.needsReview===true),true)
 const qWho=corrected.session.questions.find((item:any)=>item.id==='q-who')
 const qExport=corrected.session.questions.find((item:any)=>item.id==='q-export')
 assert.equal(qWho.answer,'运营');assert.equal(qWho.answerTurnId,userTurn.id);assert.equal(qWho.answerHistory.length,1)
 assert.equal(qWho.answerHistory[0].value,'设计师');assert.equal(qWho.answerHistory[0].turnId,'turn-answer-batch')
 assert.equal(qExport.answer,'需要导出','another answer from the same old batch must survive')
 assert.equal(qExport.answerTurnId,'turn-answer-batch');assert.deepEqual(qExport.answerHistory,[])
 await waitFor(()=>started===1)
 release();await waitJob(service,'alpha',corrected.job.id)
 const after=await service.get('alpha',created.id)
 assert.equal(after.matrix.find((item:any)=>item.id==='manual').needsReview,true)
 assert.equal(after.matrix.find((item:any)=>item.id==='ai').needsReview,true)
 assert.equal(after.questions.find((item:any)=>item.id==='q-export').answer,'需要导出')
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(after)},'alpha'),{code:'NO_CONFIRMED_MUST'})
})

test('非法批次原子拒绝且不写入轮次、答案、矩阵或任务',async t=>{
 let calls=0
 const {app,service}=setup(t,async()=>{calls++;return ok()})
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'校验',mode:'ui'},'alpha')
 const stamp=new Date().toISOString()
 const seeded=app.flow.assets.save('requirements',{
  ...created,
  turns:[{id:'turn-old-answer',role:'user',text:'旧答案',createdAt:stamp,replyTo:'q-answered'}],
  questions:[
   question('q-open','开放问题？'),
   question('q-answered','已答问题？',{status:'answered',answer:'旧答案',answerTurnId:'turn-old-answer',answerHistory:[]}),
   question('q-superseded','已替代问题？',{status:'superseded'}),
  ],
  matrix:[row({id:'keep',status:'proposed'})],
 },created.revision,undefined,'alpha')
 const before=await service.get('alpha',created.id)
 const attempts:{answers:any[];code:string}[]=[
  {answers:[{questionId:'q-open',value:'A'},{questionId:'q-open',value:'B'}],code:'INVALID_ANSWERS'},
  {answers:[{questionId:'q-open',value:'   '}],code:'INVALID_ANSWERS'},
  {answers:[],code:'INVALID_ANSWERS'},
  {answers:Array.from({length:101},()=>({questionId:'q-open',value:'x'})),code:'INVALID_ANSWERS'},
  {answers:[{questionId:'q-missing',value:'x'}],code:'UNKNOWN_QUESTION'},
  {answers:[{questionId:'q-superseded',value:'x'}],code:'QUESTION_SUPERSEDED'},
  {answers:[{questionId:'q-answered',value:'新答案',replacesAnswerTurnId:'turn-wrong'}],code:'ANSWER_STALE'},
 ]
 for(const attempt of attempts){
  await assert.rejects(service.call('studio.requirements.ask',{ref:toRef(before),answers:attempt.answers},'alpha'),{code:attempt.code})
  const current=await service.get('alpha',created.id)
  assert.equal(current.revision,before.revision)
  assert.equal(current.contentHash,before.contentHash)
  assert.deepEqual(current.turns,before.turns)
  assert.deepEqual(current.questions,before.questions)
  assert.deepEqual(current.matrix,before.matrix)
 }
 assert.equal(calls,0,'invalid batches must not call the model')
 assert.equal(service.listJobs('alpha').length,0,'invalid batches must not persist a job')
})

test('普通 replyTo 也写入 answer/answerTurnId；旧会话从 turns 取最近非 superseded 回答',async t=>{
 const prompts:string[]=[]
 const {app,service}=setup(t,async(prompt)=>{prompts.push(prompt);return ok()})
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'兼容',mode:'product'},'alpha')
 const stamp=new Date().toISOString()
 const seeded=app.flow.assets.save('requirements',{
  ...created,
  turns:[
   {id:'turn-older',role:'user',text:'旧回答：设计师',createdAt:stamp,replyTo:'q-legacy'},
   {id:'turn-newer',role:'user',text:'最新回答：运营',createdAt:new Date(Date.now()+1).toISOString(),replyTo:'q-legacy'},
  ],
  questions:[question('q-legacy','主要使用者是谁？',{status:'answered'})],
  matrix:[{id:'manual',dimension:'约束',requirement:'仅本地运行',priority:'must',status:'confirmed',acceptance:'断网仍可用',origin:'manual',locked:true,sourceTurnIds:[]}],
  summary:'旧摘要',
 },created.revision,undefined,'alpha')
 const probe=await service.call('studio.requirements.ask',{ref:toRef(seeded),message:'补充说明'},'alpha')
 await waitJob(service,'alpha',probe.job.id)
 const payload=promptPayload(prompts[0]!)
 const effective=payload.effectiveAnswers.find((item:any)=>item.questionId==='q-legacy')
 assert.equal(effective.value,'最新回答：运营')
 assert.equal(effective.answerTurnId,'turn-newer')
 let session=await service.get('alpha',created.id)
 const correction=await service.call('studio.requirements.ask',{ref:toRef(session),message:'最新回答：运营（修正）',replyTo:'q-legacy'},'alpha')
 const userTurn=correction.session.turns.at(-1)!
 assert.equal(userTurn.replyTo,'q-legacy')
 const answered=correction.session.questions.find((item:any)=>item.id==='q-legacy')
 assert.equal(answered.answer,'最新回答：运营（修正）')
 assert.equal(answered.answerTurnId,userTurn.id)
 assert.equal(answered.status,'answered')
 assert.equal(answered.answerHistory.length,1)
 assert.equal(answered.answerHistory[0].value,'最新回答：运营')
 assert.equal(answered.answerHistory[0].turnId,'turn-newer')
 assert.equal(correction.session.summary,'')
 assert.equal(correction.session.matrix[0].needsReview,true)
 await waitJob(service,'alpha',correction.job.id)
})

test('correctsTurnId 保守标记 manual/locked 与 AI 提议，AI 合并不得清除待复核或改 manual',async t=>{
 let release!:()=>void,started=0
 const gate=new Promise<void>(resolve=>{release=resolve})
 const {app,service}=setup(t,async()=>{
  started++
  await gate
  return ok({matrix:[row({id:'ai-row',requirement:'模型建议的新检索范围',priority:'should',acceptance:'待复核验收',status:'proposed'})],summary:'模型重新汇总'})
 })
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'纠正',mode:'ui'},'alpha')
 const stamp=new Date().toISOString()
 const seeded=app.flow.assets.save('requirements',{
  ...created,
  turns:[
   {id:'turn-user-old',role:'user',text:'最初范围是全部来源',createdAt:stamp},
   {id:'turn-assistant-old',role:'assistant',text:'已记录。',createdAt:stamp},
  ],
  questions:[],
  matrix:[
   {id:'manual',dimension:'约束',requirement:'手工需求：仅本地',priority:'must',status:'confirmed',acceptance:'断网仍可用',origin:'manual',locked:true,sourceTurnIds:[]},
   {id:'ai-row',dimension:'范围',requirement:'AI 旧建议：可含网页',priority:'should',status:'proposed',acceptance:'旧验收',origin:'ai',locked:false,sourceTurnIds:[]},
  ],
  summary:'旧摘要',
 },created.revision,undefined,'alpha')
 const asked=await service.call('studio.requirements.ask',{ref:toRef(seeded),message:'更正：只检索本地来源',correctsTurnId:'turn-user-old'},'alpha')
 assert.equal(asked.session.summary,'')
 assert.equal(asked.session.matrix.every((item:any)=>item.needsReview===true),true)
 assert.equal(asked.session.turns.find((item:any)=>item.id==='turn-user-old').supersededBy,asked.session.turns.at(-1)!.id)
 await waitFor(()=>started===1)
 release();await waitJob(service,'alpha',asked.job.id)
 const after=await service.get('alpha',created.id)
 const ai=after.matrix.find((item:any)=>item.id==='ai-row')
 assert.equal(ai.origin,'ai')
 assert.equal(ai.requirement,'模型建议的新检索范围')
 assert.equal(ai.needsReview,true,'AI merge must not clear needsReview')
 assert.equal(after.matrix.find((item:any)=>item.id==='manual').requirement,'手工需求：仅本地','AI must not silently overwrite a manual row')
 assert.equal(after.matrix.find((item:any)=>item.id==='manual').locked,true)
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(after)},'alpha'),{code:'NO_CONFIRMED_MUST'})
})

test('纠正问题文本/选项：矩阵待复核，旧答案进历史且不再作为 effectiveAnswers',async t=>{
 const prompts:string[]=[]
 const {app,service}=setup(t,async(prompt)=>{prompts.push(prompt);return ok({summary:'根据新问题重新汇总'})})
 makeProject(app,'alpha')
 const created=await service.call('studio.requirements.create',{title:'问题修订',mode:'ui'},'alpha')
 const stamp=new Date().toISOString()
 const seeded=app.flow.assets.save('requirements',{
  ...created,
  turns:[{id:'turn-answer-batch',role:'user',text:'设计师；需要导出',createdAt:stamp,answers:[
   {questionId:'q-who',value:'设计师'},
   {questionId:'q-export',value:'需要导出'},
  ]}],
  questions:[
   question('q-who','主要使用者是谁？',{status:'answered',answer:'设计师',answerTurnId:'turn-answer-batch',answerHistory:[]}),
   question('q-export','需要导出吗？',{status:'answered',answer:'需要导出',answerTurnId:'turn-answer-batch',answerHistory:[],options:['需要导出','不需要导出','稍后决定']}),
  ],
  matrix:[
   {id:'manual',dimension:'约束',requirement:'仅本地运行',priority:'must',status:'confirmed',acceptance:'断网仍可用',origin:'manual',locked:true,sourceTurnIds:[]},
   {id:'ai',dimension:'任务',requirement:'关键词检索',priority:'should',status:'proposed',acceptance:'展示本地结果',origin:'ai',locked:false,sourceTurnIds:[]},
  ],
  summary:'旧摘要',
 },created.revision,undefined,'alpha')
 const saved=await service.call('studio.requirements.save',{ref:toRef(seeded),matrix:seeded.matrix,questions:[
  {id:'q-who',text:'主要使用者是谁（修订）？',options:['设计师','运营','管理者','其他']},
  {id:'q-export',text:'需要导出吗？',options:['需要导出','不需要导出','稍后决定']},
 ]},'alpha')
 assert.equal(saved.summary,'')
 assert.equal(saved.matrix.every((item:any)=>item.needsReview===true),true)
 const edited=saved.questions.find((item:any)=>item.id==='q-who')
 assert.equal(edited.answerStale,true)
 assert.equal(edited.answerHistory.length,1)
 assert.equal(edited.answerHistory[0].value,'设计师')
 assert.equal(edited.answerHistory[0].turnId,'turn-answer-batch')
 const asked=await service.call('studio.requirements.ask',{ref:toRef(saved),message:'继续补充'},'alpha')
 await waitFor(()=>prompts.length===1)
 const payload=promptPayload(prompts[0]!)
 assert.equal(payload.effectiveAnswers.some((item:any)=>item.questionId==='q-who'),false,'stale question answer must not be effective')
 assert.equal(payload.effectiveAnswers.find((item:any)=>item.questionId==='q-export').value,'需要导出')
 await waitJob(service,'alpha',asked.job.id)
 const after=await service.get('alpha',created.id)
 assert.equal(after.matrix.every((item:any)=>item.needsReview===true),true)
 await assert.rejects(service.call('studio.requirements.prepare',{ref:toRef(after)},'alpha'),{code:'NO_CONFIRMED_MUST'})
})
