import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {Drama} from '../src/host/drama.ts'
import {toRef} from '../src/host/workflow.ts'

const document={title:'最后一盏灯',logline:'守夜人替陌生人留灯，发现来人是多年未归的女儿。',aspectRatio:'9:16',script:'夜。小站。老周留下一盏灯。女儿：爸，我回来了。',visuals:'同一小站、暖黄台灯、两位成年人，固定衣着。',imagePrompts:'小站、旧台灯、雨夜。',shots:[{id:'shot-1',seconds:5,prompt:'雨夜小站，老周拨亮台灯，暖黄光。单次拨灯动作，固定镜头。',dialogue:'我给你留着灯。',start:'台灯未亮',end:'台灯亮起',requirementIds:['story']}],acceptance:[{requirementId:'story',expected:'灯亮引出归家反转'}]}
function setup(t:any,doc:any=document,options:any={}){
 const root=mkdtempSync(join(tmpdir(),'studio-drama-'));const app=new Application(root,{autoRebuild:false,agent:{run:async(prompt:string)=>({taskId:'fixture-drama',text:JSON.stringify(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：')?{passed:true,issues:[]}:doc)})}})
 const p=app.flow.project('create',{id:'drama',positioning:'竖屏原创温情短剧',audience:'短剧观众',constraints:{platform:'video',entries:2,minWidth:700},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:100}})
 const matrix=[{id:'story',dimension:'剧情',requirement:'通过灯亮呈现归家反转',priority:'must',status:'confirmed',needsReview:false,acceptance:'镜头中有可观察动作与归家台词',origin:'manual',locked:true,sourceTurnIds:[]}]
 const session=app.flow.assets.save('requirements',{id:'requirements-drama',mode:'drama',projectId:p.id,title:'留灯',turns:[],questions:[],matrix},0,undefined,p.id)
 const brief=app.flow.assets.save('brief',{id:'brief-drama',projectRef:toRef(p),requirementsRef:toRef(session),requirementMatrix:matrix,outputKind:'drama',request:'原创竖屏温情短剧',knowledge:[],gaps:[]},0,undefined,p.id)
 const service=new Drama(app,{run:async(prompt:string)=>({taskId:'fixture-drama',text:JSON.stringify(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：')?{passed:true,issues:[]}:doc)})},options);t.after(()=>{service.stop();app.close();rmSync(root,{recursive:true,force:true})});return{app,service,brief,session,root}
}
async function settle(s:Drama,id:string){for(let i=0;i<150;i++){const j=s.list('drama').jobs.find((j:any)=>j.id===id);if(!['queued','running'].includes(j.status))return j;await new Promise(r=>setTimeout(r,10))}throw Error('not settled')}
test('drama plan uses frozen requirements, stores five documents and becomes stale after correction',async t=>{
 const {app,service,brief,session}=setup(t);assert.equal(app.requirements.prepare('drama',toRef(session)).outputKind,'drama')
 const j=await service.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),done=await settle(service,j.id);assert.equal(done.status,'completed')
 const {plan,compatibility}=await service.call('studio.drama.get',{id:done.resultRef.id},'drama');assert.equal(compatibility.applicable,true);assert.equal(Object.keys(plan.documents).length,5);assert.equal(plan.execution.taskId,'fixture-drama');assert.equal(plan.document.shots[0].seconds,5)
 app.flow.assets.save('requirements',{...session,summary:'更换结尾'},session.revision,undefined,'drama')
 await assert.rejects(service.call('studio.drama.render',{planRef:toRef(plan),confirmedPlanHash:plan.contentHash},'drama'),{code:'REQUIREMENTS_CHANGED'})
})
test('drama refuses unconfirmed video execution and unavailable provider without submitting',async t=>{
 const {service,brief}=setup(t);const j=await service.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),done=await settle(service,j.id);const {plan}=await service.call('studio.drama.get',{id:done.resultRef.id},'drama')
 await assert.rejects(service.call('studio.drama.render',{planRef:toRef(plan)},'drama'),{code:'VIDEO_CONFIRMATION_REQUIRED'})
 await assert.rejects(service.call('studio.drama.render',{planRef:toRef(plan),confirmedPlanHash:plan.contentHash},'drama'),{code:'VIDEO_PROVIDER_NOT_CONFIGURED'})
 assert.equal(service.list('drama').jobs.filter((j:any)=>j.kind==='video-render').length,0)
})
test('drama rejects missing requirement coverage and out-of-range durations',async t=>{
 const {service,brief}=setup(t,{...document,shots:[{...document.shots[0],seconds:90}]});const j=await service.call('studio.drama.start',{briefRef:toRef(brief)},'drama');assert.equal((await settle(service,j.id)).status,'failed');assert.equal(service.list('drama').plans.length,0)
})

// Offline provider fixture: verifies media handling and recovery, not paid model quality.
test('video collect reuses the remote task, validates real media, assembles MP4 and detects tampering',async t=>{
 const key='STUDIO_TEST_VIDEO_KEY';process.env[key]='fixture-only';t.after(()=>delete process.env[key]);let submits=0,polls=0;let bytes:Buffer
 const provider={submit:async()=>{submits++;return 'fixture_remote_1'},poll:async()=>{polls++;return polls===1?{status:'failed'}:{status:'completed',url:'https://example.com/fixture.mp4'}}}
 const {app,service,brief,root,session}=setup(t,document,{video:{provider:'seedance',baseUrl:'https://example.com/v3',model:'fixture-model',apiKeyEnv:key},provider,download:async()=>bytes,pollMs:1})
 const source=join(root,'fixture.mp4');execFileSync('ffmpeg',['-y','-f','lavfi','-i','testsrc2=size=54x96:rate=24','-t','5.166667','-c:v','libx264','-pix_fmt','yuv420p',source],{stdio:'ignore'});bytes=readFileSync(source)
 const j=await service.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),planned=await settle(service,j.id),plan=(await service.call('studio.drama.get',{id:planned.resultRef.id},'drama')).plan
 const render=await service.call('studio.drama.render',{planRef:toRef(plan),confirmedPlanHash:plan.contentHash,settingsRevision:0},'drama');assert.equal((await settle(service,render.id)).status,'failed');assert.equal(submits,1)
 app.flow.assets.save('requirements',{...session,summary:'修改需求后仍能取回已提交镜头'},session.revision,undefined,'drama')
 await service.call('studio.drama.collect',{id:render.id},'drama');const done=await settle(service,render.id);assert.equal(done.status,'completed');assert.equal(submits,1)
 const video=service.list('drama').videos[0];assert.ok(service.media(video.id,'final.mp4','drama').length>1000);const finalProbe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','json',join(root,'projects','drama','media',render.id,'final.mp4')],{encoding:'utf8'}));assert.ok(Math.abs(Number(finalProbe.format.duration)-5)<.05,'final video must match the frozen five seconds, even when the model snaps frames');assert.equal(video.files.find((f:any)=>f.name==='final.mp4').seconds,5);assert.equal(video.requiresHumanReview,true);assert.equal(video.compatibility.applicable,false);assert.throws(()=>service.media(video.id,'../fixture.mp4','drama'),{code:'NOT_FOUND'})
 writeFileSync(join(root,'projects','drama','media',render.id,'final.mp4'),'tampered');assert.throws(()=>service.media(video.id,'final.mp4','drama'),{code:'ARTIFACT_CHANGED'})
})

test('uncertain remote acceptance is recorded before submission and blocks automatic resubmission',async t=>{
 const key='STUDIO_TEST_UNCERTAIN_KEY';process.env[key]='fixture';t.after(()=>delete process.env[key]);let submits=0
 const {service,brief}=setup(t,document,{video:{provider:'seedance',baseUrl:'https://example.com',model:'fixture-model',apiKeyEnv:key},provider:{submit:async()=>{submits++;throw Error('connection lost after remote acceptance')},poll:async()=>({status:'running'})}})
 const j=await service.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),planned=await settle(service,j.id),plan=(await service.call('studio.drama.get',{id:planned.resultRef.id},'drama')).plan,args={planRef:toRef(plan),confirmedPlanHash:plan.contentHash,settingsRevision:0}
 const render=await service.call('studio.drama.render',args,'drama'),failed=await settle(service,render.id)
 assert.equal(failed.providerTasks[0].status,'submitting');assert.equal(failed.providerTasks[0].remoteId,undefined)
 await assert.rejects(service.call('studio.drama.render',args,'drama'),{code:'VIDEO_SUBMISSION_UNCERTAIN'});assert.equal(submits,1)
 await service.call('studio.drama.reconcile',{id:render.id,shotId:'shot-1',remoteId:'known-after-provider-check'},'drama');assert.equal(service.list('drama').jobs.find((x:any)=>x.id===render.id).providerTasks[0].remoteId,'known-after-provider-check');assert.equal(submits,1)
})

test('an independent continuity review can prevent a formally valid plan from being signed',async t=>{
 const {app,brief}=setup(t);let reviews=0,generations=0
 const checked=new Drama(app,{run:async prompt=>{const review=prompt.startsWith('DRAMA_CONTINUITY_REVIEW：');if(review)reviews++;else generations++;return{taskId:'fixture-'+(review?'review':'writer')+'-'+(review?reviews:generations),text:JSON.stringify(review?{passed:false,issues:['shot-1 的手在膝上，shot-2 起始却在灯座旁。']}:document)}}});t.after(()=>checked.stop())
 const job=await checked.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),done=await settle(checked,job.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'DRAMA_CONTINUITY_REVIEW_FAILED');assert.equal(reviews,2);assert.equal(generations,2);assert.equal(checked.list('drama').plans.length,0)
})

 test('continuity repair receives the rejected document and exact issues before a second review',async t=>{
 const {app,brief}=setup(t);let reviews=0,writes=0
 const issue='shot-1 起始帧的灯必须关闭'
 const checked=new Drama(app,{run:async prompt=>{
  if(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：')){reviews++;return {taskId:'review-'+reviews,text:JSON.stringify({passed:reviews===2,issues:reviews===1?[issue]:[]})}}
  writes++;if(writes===2){assert.ok(prompt.includes(JSON.stringify(document)));assert.ok(prompt.includes(issue));assert.ok(prompt.includes('局部修复'))}
  return {taskId:'writer-'+writes,text:JSON.stringify(document)}
 }});t.after(()=>checked.stop())
 const job=await checked.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),done=await settle(checked,job.id)
 assert.equal(done.status,'completed');assert.equal(reviews,2);assert.equal(writes,2)
 })

test('review transport failure does not regenerate a valid creative document',async t=>{
 const {app,brief}=setup(t);let writes=0,reviews=0
 const checked=new Drama(app,{run:async prompt=>{
  if(prompt.startsWith('DRAMA_CONTINUITY_REVIEW：')){reviews++;throw Object.assign(new Error('connect timeout'),{code:'MODEL_TASK_FAILED'})}
  writes++;return {taskId:'writer-once',text:JSON.stringify(document)}
 }});t.after(()=>checked.stop())
 const job=await checked.call('studio.drama.start',{briefRef:toRef(brief)},'drama'),done=await settle(checked,job.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'MODEL_TASK_FAILED');assert.equal(writes,1);assert.equal(reviews,1);assert.equal(checked.list('drama').plans.length,0)
})
