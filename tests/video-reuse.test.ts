import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'
import {videoConfig} from '../src/host/video-provider.ts'

const KEY='STUDIO_TEST_REUSE_KEY'
const tokens={background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const shot=(id:string,prompt='固定动作')=>({id,seconds:5,prompt,dialogue:'',start:'a',end:'b',requirementIds:['story']})

function setup(t:any){
 process.env[KEY]='fixture-only'
 const root=mkdtempSync(join(tmpdir(),'studio-video-reuse-'))
 let submits=0,polls=0,submitted:string[]=[]
 const bytesPath=join(root,'fixture.mp4')
 execFileSync('ffmpeg',['-y','-f','lavfi','-i','testsrc2=size=54x96:rate=24','-t','5','-c:v','libx264','-pix_fmt','yuv420p',bytesPath],{stdio:'ignore'})
 const bytes=readFileSync(bytesPath)
 const provider={submit:async(s:any)=>{submits++;submitted.push(s.id);return 'remote-new-'+s.id},poll:async()=>{polls++;return{status:'completed',url:'https://example.com/fixture.mp4'}}}
 const video={provider:'seedance',baseUrl:'https://example.com/v3',model:'fixture-model',apiKeyEnv:KEY}
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'noop',text:'{}'})},dramaOptions:{video,provider,pollMs:1,download:async()=>bytes}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true});delete process.env[KEY]})
 const p=app.flow.project('create',{id:'video-project',positioning:'竖屏短剧',audience:'观众',constraints:{platform:'video',entries:2,minWidth:700},tokens})
 const session=app.flow.assets.save('requirements',{id:'requirements-video',projectId:p.id,mode:'drama',title:'留灯',turns:[],questions:[],matrix:[{id:'story',dimension:'剧情',requirement:'灯亮呈现归家',priority:'must',status:'confirmed',needsReview:false,acceptance:'镜头可观察',origin:'manual',locked:true,sourceTurnIds:[]}],summary:''},0,undefined,p.id)
 const planDoc=(shots:any[])=>({title:'灯',logline:'留灯',aspectRatio:'9:16',script:'夜。',visuals:'小站。',imagePrompts:'灯。',shots,acceptance:[{requirementId:'story',expected:'可观察'}]})
 const savePlan=(id:string,shots:any[])=>app.kb.assets.save('drama',{id,projectId:p.id,projectRef:toRef(p),requirementsRef:toRef(session),document:planDoc(shots),documents:{},review:{passed:true},execution:{},totalSeconds:shots.reduce((n:number,s:any)=>n+s.seconds,0)},0,undefined,p.id)
 const oldJob=(id:string,plan:any,tasks:any[],config:any=videoConfig(video))=>app.kb.state.db.prepare('INSERT OR REPLACE INTO drama_jobs VALUES(?,?,?)').run(id,p.id,JSON.stringify({id,projectId:p.id,kind:'video-render',status:'failed',createdAt:new Date().toISOString(),planRef:toRef(plan),config,providerTasks:tasks}))
 const putMedia=(jobId:string,shotId:string,buffer:Buffer)=>{const dir=join(root,'projects',p.id,'media',jobId);mkdirSync(dir,{recursive:true});writeFileSync(join(dir,shotId+'.mp4'),buffer)}
 return{root,app,p,session,bytes,hash,video,planDoc,savePlan,oldJob,putMedia,counts:()=>({submits,polls,submitted}),provider}
}
async function settle(app:Application,id:string,timeout=20000){
 const started=Date.now()
 while(true){const job=app.drama.list('video-project').jobs.find((j:any)=>j.id===id);if(job&&!['queued','running'].includes(job.status))return job;if(Date.now()-started>timeout)throw Error('render timeout');await new Promise(r=>setTimeout(r,20))}
}

test('videoReuse and render share the same exact reuse decision, copy verified files, and never auto-submit on preview',async t=>{
 const h=setup(t),{app,p}=h,shots=[shot('shot-1'),shot('shot-2')],plan=h.savePlan('drama-reuse',shots),sourceId='dramajob-source'
 h.putMedia(sourceId,'shot-1',h.bytes);h.putMedia(sourceId,'shot-2',h.bytes)
 h.oldJob(sourceId,plan,[{shotId:'shot-1',remoteId:'remote-1',status:'completed',sha256:h.hash(h.bytes)},{shotId:'shot-2',remoteId:'remote-2',status:'completed',sha256:h.hash(h.bytes)}])
 const before=app.drama.list(p.id).jobs.filter((j:any)=>j.kind==='video-render').length
 const preview=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(plan),sourceJobId:sourceId},p.id)
 assert.equal(preview.autoSubmitted,false);assert.equal(preview.configChanged,false);assert.equal(preview.blocked.length,0)
 assert.deepEqual(preview.reused.map((r:any)=>[r.shotId,r.remoteId]),[['shot-1','remote-1'],['shot-2','remote-2']]);assert.deepEqual(preview.resubmit,[])
 assert.equal(app.drama.list(p.id).jobs.filter((j:any)=>j.kind==='video-render').length,before,'preview must never call render')
 const render=await app.drama.call('studio.drama.render',{planRef:toRef(plan),confirmedPlanHash:plan.contentHash,settingsRevision:0,sourceJobId:sourceId},p.id)
 const done=await settle(app,render.id)
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 assert.equal(h.counts().submits,0,'unchanged shots must not be resubmitted');assert.equal(h.counts().polls,0,'verified copied files must not be polled again')
 assert.deepEqual(done.providerTasks.map((x:any)=>[x.shotId,x.remoteId,x.sourceJobId,x.sourceShotId]),[['shot-1','remote-1',sourceId,'shot-1'],['shot-2','remote-2',sourceId,'shot-2']])
 assert.ok(existsSync(join(h.root,'projects',p.id,'media',render.id,'shot-1.mp4')))
 assert.equal(app.drama.list(p.id).videos.length,1)
})

test('changed shots resubmit while unchanged shots keep their remote id and source mapping',async t=>{
 const h=setup(t),{app,p}=h,oldPlan=h.savePlan('drama-old',[shot('shot-1'),shot('shot-2','旧动作')]),newPlan=h.savePlan('drama-new',[shot('shot-1'),shot('shot-2','新动作')]),sourceId='dramajob-changed'
 h.putMedia(sourceId,'shot-1',h.bytes);h.putMedia(sourceId,'shot-2',h.bytes)
 h.oldJob(sourceId,oldPlan,[{shotId:'shot-1',remoteId:'remote-1',status:'completed',sha256:h.hash(h.bytes)},{shotId:'shot-2',remoteId:'remote-2',status:'completed',sha256:h.hash(h.bytes)}])
 const preview=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(newPlan),sourceJobId:sourceId},p.id)
 assert.deepEqual(preview.reused.map((r:any)=>r.shotId),['shot-1']);assert.deepEqual(preview.resubmit,['shot-2'])
 const render=await app.drama.call('studio.drama.render',{planRef:toRef(newPlan),confirmedPlanHash:newPlan.contentHash,settingsRevision:0,sourceJobId:sourceId},p.id)
 const done=await settle(app,render.id)
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 assert.equal(h.counts().submits,1);assert.deepEqual(h.counts().submitted,['shot-2'])
 const byShot=new Map(done.providerTasks.map((x:any)=>[x.shotId,x]))
 assert.equal((byShot.get('shot-1') as any).remoteId,'remote-1');assert.equal((byShot.get('shot-1') as any).sourceJobId,sourceId)
 assert.equal((byShot.get('shot-2') as any).remoteId,'remote-new-shot-2');assert.equal((byShot.get('shot-2') as any).sourceJobId,undefined)
})

test('unknown submitting remote ids block preview and render even for changed shots',async t=>{
 const h=setup(t),{app,p}=h,oldPlan=h.savePlan('drama-old',[shot('shot-1'),shot('shot-2','旧动作')]),newPlan=h.savePlan('drama-new',[shot('shot-1'),shot('shot-2','新动作')]),sourceId='dramajob-uncertain'
 h.putMedia(sourceId,'shot-1',h.bytes)
 h.oldJob(sourceId,oldPlan,[{shotId:'shot-1',remoteId:'remote-1',status:'completed',sha256:h.hash(h.bytes)},{shotId:'shot-2',status:'submitting'}])
 const preview=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(newPlan),sourceJobId:sourceId},p.id)
 assert.equal(preview.blocked.length,1);assert.equal(preview.blocked[0].shotId,'shot-2');assert.equal(preview.blocked[0].reason,'VIDEO_SUBMISSION_UNCERTAIN')
 const before=app.drama.list(p.id).jobs.length
 await assert.rejects(app.drama.call('studio.drama.render',{planRef:toRef(newPlan),confirmedPlanHash:newPlan.contentHash,settingsRevision:0,sourceJobId:sourceId},p.id),{code:'VIDEO_REUSE_BLOCKED'})
 assert.equal(h.counts().submits,0);assert.equal(app.drama.list(p.id).jobs.length,before,'blocked render must not create a job')
})

test('partial shotIds blocks when another changed or missing shot has no reusable material',async t=>{
 const h=setup(t),{app,p}=h,oldPlan=h.savePlan('drama-old',[shot('shot-1','旧动作'),shot('shot-2','旧动作')]),newPlan=h.savePlan('drama-new',[shot('shot-1','新动作'),shot('shot-2','新动作')]),sourceId='dramajob-partial'
 h.oldJob(sourceId,oldPlan,[{shotId:'shot-2',remoteId:'remote-2',status:'completed'}])
 const preview=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(newPlan),sourceJobId:sourceId,shotIds:['shot-2']},p.id)
 assert.ok(preview.blocked.some((x:any)=>x.shotId==='shot-1'&&x.reason==='VIDEO_SHOT_NOT_SELECTED'))
 await assert.rejects(app.drama.call('studio.drama.render',{planRef:toRef(newPlan),confirmedPlanHash:newPlan.contentHash,settingsRevision:0,sourceJobId:sourceId,shotIds:['shot-2']},p.id),{code:'VIDEO_REUSE_BLOCKED'})
 assert.equal(h.counts().submits,0)
})

test('missing video configuration or credentials blocks every shot instead of claiming reuse',async t=>{
 const roots:string[]=[],apps:Application[]=[]
 t.after(()=>{for(const app of apps)app.close();for(const root of roots)rmSync(root,{recursive:true,force:true});delete process.env.STUDIO_MISSING_CREDENTIAL_TEST})
 const fixture=(app:Application,projectId:string)=>{
  const p=app.flow.project('create',{id:projectId,positioning:'竖屏短剧',audience:'观众',constraints:{platform:'video',entries:2,minWidth:700},tokens})
  const session=app.flow.assets.save('requirements',{id:'requirements-'+projectId,projectId:p.id,mode:'drama',title:'留灯',turns:[],questions:[],matrix:[{id:'story',dimension:'剧情',requirement:'灯亮呈现归家',priority:'must',status:'confirmed',needsReview:false,acceptance:'镜头可观察',origin:'manual',locked:true,sourceTurnIds:[]}],summary:''},0,undefined,p.id)
  const document={title:'灯',logline:'留灯',aspectRatio:'9:16',script:'夜。',visuals:'小站。',imagePrompts:'灯。',shots:[shot('shot-1'),shot('shot-2')],acceptance:[{requirementId:'story',expected:'可观察'}]}
  const plan=app.kb.assets.save('drama',{id:'drama-'+projectId,projectId:p.id,projectRef:toRef(p),requirementsRef:toRef(session),document,documents:{},review:{passed:true},execution:{},totalSeconds:10},0,undefined,p.id)
  app.kb.state.db.prepare('INSERT OR REPLACE INTO drama_jobs VALUES(?,?,?)').run('dramajob-'+projectId,p.id,JSON.stringify({id:'dramajob-'+projectId,projectId:p.id,kind:'video-render',status:'completed',createdAt:new Date().toISOString(),planRef:toRef(plan),config:{provider:'seedance',model:'fixture'},providerTasks:[{shotId:'shot-1',remoteId:'remote-1',status:'completed'},{shotId:'shot-2',remoteId:'remote-2',status:'completed'}]}))
  return{p,plan,sourceId:'dramajob-'+projectId}
 }
 const noConfigRoot=mkdtempSync(join(tmpdir(),'studio-video-no-config-')),noConfigApp=new Application(noConfigRoot,{autoRebuild:false,agent:{run:async()=>({taskId:'noop',text:'{}'})},dramaOptions:{}})
 roots.push(noConfigRoot);apps.push(noConfigApp)
 const noConfig=fixture(noConfigApp,'video-no-config')
 const preview=await noConfigApp.revisions.call('studio.revisions.videoReuse',{planRef:toRef(noConfig.plan),sourceJobId:noConfig.sourceId},noConfig.p.id)
 assert.equal(preview.configAvailable,false);assert.equal(preview.reused.length,0);assert.deepEqual(preview.resubmit,[])
 assert.deepEqual(preview.blocked.map((row:any)=>row.shotId),['shot-1','shot-2'],'every shot must be blocked when configuration is unavailable')
 assert.ok(preview.blocked.every((row:any)=>row.reason==='VIDEO_CONFIG_UNAVAILABLE'&&/未配置|凭据/.test(row.message)))
 const before=noConfigApp.drama.list(noConfig.p.id).jobs.length
 await assert.rejects(noConfigApp.drama.call('studio.drama.render',{planRef:toRef(noConfig.plan),confirmedPlanHash:noConfig.plan.contentHash,settingsRevision:0,sourceJobId:noConfig.sourceId},noConfig.p.id),{code:'VIDEO_PROVIDER_NOT_CONFIGURED'})
 assert.equal(noConfigApp.drama.list(noConfig.p.id).jobs.length,before,'blocked render must not create a job')
 const missingCredentialRoot=mkdtempSync(join(tmpdir(),'studio-video-missing-credential-')),missingCredentialApp=new Application(missingCredentialRoot,{autoRebuild:false,agent:{run:async()=>({taskId:'noop',text:'{}'})},dramaOptions:{video:{provider:'seedance',baseUrl:'https://example.com/v3',model:'fixture-model',apiKeyEnv:'STUDIO_MISSING_CREDENTIAL_TEST'}}})
 roots.push(missingCredentialRoot);apps.push(missingCredentialApp)
 const missingCredential=fixture(missingCredentialApp,'video-missing-credential')
 const credentialPreview=await missingCredentialApp.revisions.call('studio.revisions.videoReuse',{planRef:toRef(missingCredential.plan),sourceJobId:missingCredential.sourceId},missingCredential.p.id)
 assert.equal(credentialPreview.configAvailable,false);assert.equal(credentialPreview.reused.length,0)
 assert.ok(credentialPreview.blocked.length===2&&credentialPreview.blocked.every((row:any)=>row.reason==='VIDEO_CONFIG_UNAVAILABLE'))
 await assert.rejects(missingCredentialApp.drama.call('studio.drama.render',{planRef:toRef(missingCredential.plan),confirmedPlanHash:missingCredential.plan.contentHash,settingsRevision:0,sourceJobId:missingCredential.sourceId},missingCredential.p.id),{code:'VIDEO_CREDENTIAL_MISSING'})
})

test('drama list identifies videos rendered from a historical plan even when requirements still match',async t=>{
 const h=setup(t),{app,p}=h
 const first=h.savePlan('drama-plan-history',[shot('shot-1')])
 const next=app.kb.assets.save('drama',{...first,document:h.planDoc([shot('shot-1','新动作')])},first.revision,undefined,p.id)
 app.kb.assets.save('video',{id:'video-history',projectId:p.id,requirementsRef:toRef(h.session),planRef:toRef(first),jobId:'job-history',files:[],provider:{},remoteTasks:[]},0,undefined,p.id)
 app.kb.assets.save('video',{id:'video-current',projectId:p.id,requirementsRef:toRef(h.session),planRef:toRef(next),jobId:'job-current',files:[],provider:{},remoteTasks:[]},0,undefined,p.id)
 const videos=app.drama.list(p.id).videos,history=videos.find((video:any)=>video.id==='video-history'),current=videos.find((video:any)=>video.id==='video-current')
 assert.equal(history.compatibility.applicable,true,'requirements are still current')
 assert.equal(history.planStatus.current,false)
 assert.equal(history.planStatus.planRef.revision,1)
 assert.equal(history.planStatus.currentPlanRef.revision,2)
 assert.match(history.planStatus.label,/历史计划版本/)
 assert.equal(current.planStatus.current,true)
 assert.equal(current.planStatus.currentPlanRef.revision,next.revision)
})

test('failed provider tasks are resubmitted, config changes disable reuse, and a missing source plan blocks instead of falling back',async t=>{
 const h=setup(t),{app,p}=h,oldPlan=h.savePlan('drama-old',[shot('shot-1'),shot('shot-2')]),plan=h.savePlan('drama-plan',[shot('shot-1'),shot('shot-2')]),sourceId='dramajob-failed'
 h.oldJob(sourceId,oldPlan,[{shotId:'shot-1',remoteId:'remote-1',status:'failed'},{shotId:'shot-2',remoteId:'remote-2',status:'completed'}])
 const failed=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(plan),sourceJobId:sourceId},p.id)
 assert.deepEqual(failed.reused.map((r:any)=>r.shotId),['shot-2']);assert.deepEqual(failed.resubmit,['shot-1']);assert.equal(failed.autoSubmitted,false)
 const changedConfig=videoConfig({provider:'seedance',baseUrl:'https://example.com/v3',model:'another-model',apiKeyEnv:KEY})
 h.oldJob('dramajob-config',plan,[{shotId:'shot-1',remoteId:'remote-1',status:'completed'},{shotId:'shot-2',remoteId:'remote-2',status:'completed'}],changedConfig)
 const configured=await app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(plan),sourceJobId:'dramajob-config'},p.id)
 assert.equal(configured.configChanged,true);assert.equal(configured.reused.length,0);assert.deepEqual(configured.resubmit,['shot-1','shot-2'])
 h.oldJob('dramajob-missing-plan',{id:'drama-missing',revision:1,contentHash:'f'.repeat(64)},[{shotId:'shot-1',remoteId:'remote-1',status:'completed'}])
 await assert.rejects(app.revisions.call('studio.revisions.videoReuse',{planRef:toRef(plan),sourceJobId:'dramajob-missing-plan'},p.id),{code:'SOURCE_PLAN_UNAVAILABLE'})
})
