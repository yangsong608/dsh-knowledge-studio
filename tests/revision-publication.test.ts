import {fixtureContract} from './fixtures/acceptance.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Application} from '../src/host/application.ts'
import {toRef,Workflow} from '../src/host/workflow.ts'
import {chromium} from 'playwright'
import {StudioError} from '../src/shared/errors.ts'
const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{font:16px system-ui;margin:32px}button{padding:12px}</style></head><body><h1>知识检索</h1><section data-requirement-id="r1"><label>关键词<input></label><button data-demo-action>检索</button><p role="status" data-demo-result hidden>本地知识</p></section><script>document.querySelector("button").onclick=()=>document.querySelector("p").hidden=false</script></body></html>'
async function setup(t:any){
 const prompts:string[]=[]
 let revisedHTML=html.replace('本地知识','本地知识（修改）')
 const root=mkdtempSync(join(tmpdir(),'revision-publication-'))
 const app=new Application(root,{autoRebuild:false,agent:{run:async(prompt:string)=>{prompts.push(prompt);return({taskId:'fixture-publication',text:JSON.stringify(/^(REVISION_ARTIFACT|REVISION_VARIANTS|REDO_ARTIFACT)：/.test(prompt)?{html:revisedHTML}:prompt.startsWith('Implement the selected design')?{html}:{directions:[{title:'检索',rationale:'便于查阅',tradeoff:'本地数据',html}]})})}}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'publication',positioning:'知识查阅',audience:'设计师',constraints:{platform:'desktop',entries:3,minWidth:1280,hard:[]},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 let req=app.flow.assets.save('requirements',{id:'requirements-publish',projectId:p.id,mode:'demo',title:'检索',turns:[],questions:[],matrix:[{id:'r1',dimension:'检索',requirement:'可检索知识',acceptance:'点击有结果',priority:'must',status:'confirmed',needsReview:false,origin:'manual',locked:true,sourceTurnIds:[]}]},0,undefined,p.id)
 req=app.flow.assets.save('requirements',{...req,matrix:req.matrix.map((r:any)=>({...r,acceptanceContract:fixtureContract(r,'检索')}))},req.revision,undefined,p.id)
 const brief=app.flow.assets.save('brief',{id:'brief-publish',projectRef:toRef(p),requirementsRef:toRef(req),requirementMatrix:req.matrix,outputKind:'demo',request:'可检索知识',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const set=await app.visual.design(brief,p.id)
 assert.equal(set.eligible.length,1,JSON.stringify({gaps:set.gaps,exploratory:set.exploratory}))
 const selection=await app.visual.select({setRef:toRef(set),candidateId:set.eligible[0].id,why:'工程验证'},p.id),implemented=await app.visual.implement(selection.spec,p.id),source=toRef(implemented.artifact)
 const oldHTML=app.flow.artifactFiles(implemented.artifact)[implemented.artifact.entryPath]!.content.toString()
 return{app,p,req,source,oldHTML,implemented,set,prompts,setHTML:(value:string)=>{revisedHTML=value}}
}
test('a verification failure after generating revised DEMO never replaces the usable source version',async t=>{
 const {app,p,req,source,oldHTML,implemented}=await setup(t)
 app.flow.checker.check=async()=>{throw new StudioError('BROWSER_CHECK_INTERRUPTED')}
 const j=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:source},requirementsRef:toRef(req),message:'只修改检索结果文案',scope:'partial',partIds:['requirement:r1']},p.id)
 await app.revisions.settled();const done=await app.revisions.call('studio.revisions.get',{id:j.id},p.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'BROWSER_CHECK_INTERRUPTED')
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source,'failed verification must not publish a replacement')
 assert.equal(app.flow.artifactFiles(app.flow.assets.read('artifact',source,p.id))[implemented.artifact.entryPath]!.content.toString(),oldHTML)
})

test('a model returning the exact old head can partially revise a page without duplicated host CSP',async t=>{
 const {app,p,req,source,oldHTML,setHTML}=await setup(t)
 setHTML(oldHTML.replace('本地知识','本地知识（修改）'))
 const j=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:source},requirementsRef:toRef(req),message:'只修改检索结果文案',scope:'partial',partIds:['requirement:r1']},p.id)
 await app.revisions.settled();const done=await app.revisions.call('studio.revisions.get',{id:j.id},p.id)
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 const output=app.flow.assets.read('artifact',done.resultRefs[0],p.id),updated=app.flow.artifactFiles(output)[output.entryPath]!.content.toString()
 assert.match(updated,/本地知识（修改）/);assert.equal(updated.match(/Content-Security-Policy/g)?.length,1)
 assert.equal(app.flow.artifactFiles(app.flow.assets.read('artifact',source,p.id))[app.flow.assets.read('artifact',source,p.id).entryPath]!.content.toString(),oldHTML)
})

test('cancelling during candidate checks leaves the source artifact and selected spec untouched',async t=>{
 const {app,p,req,source,implemented}=await setup(t),originalCheck=app.flow.checker.check.bind(app.flow.checker)
 let entered!:()=>void,release!:()=>void;const ready=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r)
 app.flow.checker.check=async(...args:any[])=>{const result=await (originalCheck as any)(...args);entered();await gate;return result}
 const j=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:source},requirementsRef:toRef(req),message:'只修改结果文案',scope:'partial',partIds:['requirement:r1']},p.id)
 await ready;await app.revisions.call('studio.revisions.cancel',{id:j.id},p.id);release();await app.revisions.settled()
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
 assert.deepEqual(toRef(app.flow.assets.current('spec',implemented.artifact.specRef.id,p.id)),implemented.artifact.specRef)
 assert.equal((await app.revisions.call('studio.revisions.get',{id:j.id},p.id)).status,'cancelled')
})

test('failed mandatory browser checks reject the candidate without publishing it',async t=>{
 const {app,p,req,source,setHTML}=await setup(t)
 setHTML(html.replace('data-requirement-id="r1"','data-requirement-id="missing"'))
 const j=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:source},requirementsRef:toRef(req),message:'更新页面说明',scope:'all'},p.id)
 await app.revisions.settled();const done=await app.revisions.call('studio.revisions.get',{id:j.id},p.id)
 assert.equal(done.status,'failed');assert.equal(done.error.code,'REVISION_VERIFICATION_FAILED')
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
})


test('partial revision preserves the exact head of legacy artifacts with duplicated identical host policies',async t=>{
 const {app,p,req,source,oldHTML,setHTML}=await setup(t)
 const tag=oldHTML.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)![0]
 const legacy=oldHTML.replace(tag,tag+tag),entryPath='ui/'+source.id+'/legacy/index.html'
 const dir=app.kb.layout.path(join('projects',p.id,'ui',source.id,'legacy'));mkdirSync(dir,{recursive:true});writeFileSync(join(dir,'index.html'),legacy)
 const sourceAsset=app.flow.assets.read('artifact',source,p.id)
 const registered=app.flow.artifact({projectRef:toRef(app.flow.assets.current('project',p.id)),specRef:sourceAsset.specRef,entryPath,resourcePaths:[],id:source.id,expectedRevision:source.revision})
 setHTML(legacy.replace('本地知识','本地知识（修改）'))
 const j=await app.revisions.call('studio.revisions.start',{source:{kind:'artifact',ref:toRef(registered)},requirementsRef:toRef(req),message:'只改区域文案，保留旧头部',scope:'partial',partIds:['requirement:r1']},p.id)
 await app.revisions.settled();const done=await app.revisions.call('studio.revisions.get',{id:j.id},p.id)
 assert.equal(done.status,'completed',JSON.stringify(done.error))
 const output=app.flow.assets.read('artifact',done.resultRefs[0],p.id),updated=app.flow.artifactFiles(output)[output.entryPath]!.content.toString()
 assert.equal(updated.match(/<head[^>]*>[\s\S]*?<\/head>/i)![0],legacy.match(/<head[^>]*>[\s\S]*?<\/head>/i)![0])
 assert.match(updated,/本地知识（修改）/)
 assert.equal(app.flow.artifactFiles(registered)[entryPath]!.content.toString(),legacy)
})


test('UI and DEMO revision prompts include newly adopted knowledge and record its fixed version',async t=>{
 const {app,p,req,source,oldHTML,setHTML,set,prompts}=await setup(t)
 const adopted=await app.studio('studio.components.adopt',{id:'button'},p.id)
 setHTML(set.eligible[0].html.replace('本地知识','本地知识（修改）'))
 const ui=await app.visual.reviseVariants({setRef:toRef(set),requirementsRef:toRef(req),scope:'partial',partIds:['candidate:direction-1::requirement:r1'],selections:[{candidateId:set.eligible[0].id,whole:false,selectors:['[data-requirement-id~="r1"]']}],message:'仅调整区域文案'},p.id)
 assert.ok(ui.knowledgeRefs.some((r:any)=>r.contentHash===adopted.card.contentHash))
 assert.match(prompts.find(p=>p.startsWith('REVISION_VARIANTS：'))!,/componentSpec/)
 setHTML(oldHTML.replace('本地知识','本地知识（修改）'))
 const demo=await app.visual.reviseArtifact(app.flow.assets.read('artifact',source,p.id),{requirementsRef:toRef(req),scope:'partial',partIds:['requirement:r1'],selectors:['[data-requirement-id~="r1"]'],message:'仅调整区域文案'},p.id)
 assert.ok(demo.knowledgeRefs.some((r:any)=>r.contentHash===adopted.card.contentHash))
 assert.ok(demo.report.knowledgeRefs.some((r:any)=>r.contentHash===adopted.card.contentHash))
 assert.match(prompts.find(p=>p.startsWith('REVISION_ARTIFACT：'))!,/componentSpec/)
})

test('DEMO redo rejects a stale acceptance contract without publishing any replacement',async t=>{
 const {app,p,req,source,implemented}=await setup(t)
 const session=app.flow.assets.save('requirements',{...req,matrix:req.matrix.map((r:any)=>({...r,acceptance:'点击有可见本地知识结果'}))},req.revision,undefined,p.id)
 const previousProject=toRef(app.flow.assets.current('project',p.id)),previousSpec=implemented.artifact.specRef
 await assert.rejects(app.visual.redoArtifact(app.flow.assets.read('artifact',source,p.id),app.flow.assets.read('spec',previousSpec,p.id),session,'补齐验收',p.id),{code:'CANDIDATE_NOT_ELIGIBLE'})
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
 assert.deepEqual(toRef(app.flow.assets.current('spec',previousSpec.id,p.id)),previousSpec)
 assert.deepEqual(toRef(app.flow.assets.current('project',p.id)),previousProject)
})

test('DEMO redo does not publish a spec or decision when the final publisher rejects before preparing its journal',async t=>{
 const {app,p,req,source,implemented}=await setup(t)
 const session=app.flow.assets.save('requirements',{...req,matrix:req.matrix.map((r:any)=>{const updated={...r,acceptance:'点击有可见本地知识结果'};return{...updated,acceptanceContract:fixtureContract(updated,'检索')}})},req.revision,undefined,p.id)
 const previousProject=toRef(app.flow.assets.current('project',p.id)),previousSpec=implemented.artifact.specRef
 app.flow.publishCheckedArtifact=()=>{throw new StudioError('REVISION_CONFLICT')}
 await assert.rejects(app.visual.redoArtifact(app.flow.assets.read('artifact',source,p.id),app.flow.assets.read('spec',previousSpec,p.id),session,'补齐验收',p.id),{code:'REVISION_CONFLICT'})
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
 assert.deepEqual(toRef(app.flow.assets.current('spec',previousSpec.id,p.id)),previousSpec)
 assert.deepEqual(toRef(app.flow.assets.current('project',p.id)),previousProject)
})

test('DEMO redo recovers spec, artifact, verification and project decision through one prepared project journal',async t=>{
 const {app,p,req,source,implemented,prompts}=await setup(t)
 const adopted=await app.studio('studio.components.adopt',{id:'button'},p.id)
 const session=app.flow.assets.save('requirements',{...req,matrix:req.matrix.map((r:any)=>{const updated={...r,acceptance:'点击有可见本地知识结果'};return{...updated,acceptanceContract:fixtureContract(updated,'检索')}})},req.revision,undefined,p.id)
 const previousSpec=implemented.artifact.specRef,save=app.flow.assets.save.bind(app.flow.assets)
 let reject=true
 app.flow.assets.save=((kind:string,...args:any[])=>{if(kind==='artifact'&&reject){reject=false;throw new Error('SIMULATED_DISK_ERROR_AFTER_SPEC')}return (save as any)(kind,...args)}) as any
 await assert.rejects(app.visual.redoArtifact(app.flow.assets.read('artifact',source,p.id),app.flow.assets.read('spec',previousSpec,p.id),session,'补齐验收',p.id),/SIMULATED_DISK_ERROR_AFTER_SPEC/)
 assert.throws(()=>app.flow.assets.current('spec',previousSpec.id,p.id),{code:'RECOVERY_REQUIRED'})
 assert.throws(()=>app.flow.assets.current('artifact',source.id,p.id),{code:'RECOVERY_REQUIRED'})
 app.flow.assets.save=save
 const recovered=new Workflow(app.kb)
 const artifact=recovered.assets.current('artifact',source.id,p.id),spec=recovered.assets.current('spec',previousSpec.id,p.id),project=recovered.assets.current('project',p.id)
 assert.equal(artifact.revision,source.revision+1);assert.equal(spec.revision,previousSpec.revision+1)
 assert.deepEqual(artifact.specRef,toRef(spec));assert.deepEqual(project.decisions.at(-1).specRef,toRef(spec))
 const report=recovered.assets.list('verification',p.id).find((r:any)=>r.artifactRef?.contentHash===artifact.contentHash)!
 assert.deepEqual(report.specRef,toRef(spec));assert.ok(spec.sourceRefs.some((r:any)=>r.contentHash===adopted.card.contentHash))
 assert.match(prompts.find(p=>p.startsWith('REDO_ARTIFACT：'))!,/componentSpec/)
 assert.equal(app.kb.state.db.prepare("SELECT 1 FROM operations WHERE kind='register_artifact' AND stage='prepared'").get(),undefined)
 recovered.close()
})


test('knowledge adoption during DEMO revision prevents publication and preserves the concurrent user change',async t=>{
 const {app,p,req,source,oldHTML,setHTML}=await setup(t)
 setHTML(oldHTML.replace('本地知识','本地知识（修改）'))
 const original=app.visual.agent.run.bind(app.visual.agent)
 app.visual.agent.run=async(prompt:string,options:any)=>{if(prompt.startsWith('REVISION_ARTIFACT：'))await app.studio('studio.components.adopt',{id:'button'},p.id);return original(prompt,options)}
 await assert.rejects(app.visual.reviseArtifact(app.flow.assets.read('artifact',source,p.id),{requirementsRef:toRef(req),scope:'partial',partIds:['requirement:r1'],selectors:['[data-requirement-id~="r1"]'],message:'只改文案'},p.id),{code:'PROJECT_CHANGED'})
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
 assert.ok(app.flow.assets.current('project',p.id).refs.length>0,'concurrent user adoption is preserved')
})


test('unverified artifact registration cannot use the internal replacementSpec publication field',async t=>{
 const {app,p,source,implemented}=await setup(t),artifact=app.flow.assets.read('artifact',source,p.id),spec=app.flow.assets.read('spec',artifact.specRef,p.id)
 assert.throws(()=>app.flow.artifact({projectRef:toRef(app.flow.assets.current('project',p.id)),specRef:implemented.artifact.specRef,entryPath:artifact.entryPath,resourcePaths:[],id:source.id,expectedRevision:source.revision,replacementSpec:spec}),{code:'INVALID_SPEC'})
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
})

test('staged bytes changed at final publication cannot be registered against an earlier browser report',async t=>{
 const {app,p,req,source,oldHTML,setHTML}=await setup(t);setHTML(oldHTML.replace('本地知识','本地知识（修改）'))
 const publish=app.flow.publishCheckedArtifact.bind(app.flow)
 app.flow.publishCheckedArtifact=(input:any,report:any)=>{writeFileSync(app.kb.layout.path(join('projects',p.id,input.entryPath)),oldHTML.replace('本地知识','未经验证的页面'));return publish(input,report)}
 await assert.rejects(app.visual.reviseArtifact(app.flow.assets.read('artifact',source,p.id),{requirementsRef:toRef(req),scope:'partial',partIds:['requirement:r1'],selectors:['[data-requirement-id~="r1"]'],message:'只改文案'},p.id),{code:'ARTIFACT_CHANGED'})
 assert.deepEqual(toRef(app.flow.assets.current('artifact',source.id,p.id)),source)
})


test('comments and quoted fake head tags cannot intercept the real host CSP injection',async t=>{
 const {app,oldHTML}=await setup(t),policy=oldHTML.match(/<meta http-equiv="Content-Security-Policy"[^>]*>/)![0]
 const input='<!doctype html><!-- <head>'+policy+'</head> --><html lang="zh-CN" data-note="<head>"><head><meta charset="utf-8"><title>真实页面</title></head><body>本地页面<script>const example="<head>";</script></body></html>'
 const validated=(app.visual as any).validateHTML(input)
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath})
 try{const page=await browser.newPage({javaScriptEnabled:false});await page.setContent(validated);assert.equal(await page.locator('head meta[http-equiv="Content-Security-Policy"]').count(),1);assert.match(await page.locator('head').innerHTML(),/default-src 'none'/)}finally{await browser.close()}
 assert.throws(()=>(app.visual as any).validateHTML('<html><script>const sample="<head>";</script><head></head><body>页面</body></html>'),{code:'DESIGN_SOURCE_INVALID'})
})
