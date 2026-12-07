import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'
import {textHash} from '../src/host/source.ts'

const tokens={background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
const requirement=(id:string,text:string,acceptance:string)=>({id,dimension:'核心任务',requirement:text,priority:'must',status:'confirmed',needsReview:false,acceptance,origin:'manual',locked:true,sourceTurnIds:[]})

function setup(t:any){
 const root=mkdtempSync(join(tmpdir(),'studio-revisions-output-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'noop',text:'{}'})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'alpha',positioning:'知识检索工具',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens})
 const session=app.flow.assets.save('requirements',{id:'requirements-alpha',projectId:p.id,mode:'ui',title:'检索',turns:[],questions:[],matrix:[requirement('search','关键词检索知识','输入关键词后展示本地知识')],summary:''},0,undefined,p.id)
 return{root,app,p,session}
}

test('output reads exact historical refs, keeps project isolation, and never substitutes the current revision',async t=>{
 const {app,p,session}=setup(t),oldDoc={title:'知识检索方案',overview:'旧版总览',personas:[{name:'设计师',goal:'检索'}],flows:[{name:'检索',steps:['输入'],requirementIds:['search']}],sections:[{title:'旧章节',body:'旧正文',requirementIds:['search']}],acceptance:[{requirementId:'search',scenario:'输入',expected:'展示'}],outOfScope:[],risks:[]}
 const product=app.kb.assets.save('product',{id:'product-alpha',projectId:p.id,requirementsRef:toRef(session),document:oldDoc,markdown:'# 旧版总览\n',execution:{taskId:'old-product'}},0,undefined,p.id)
 app.kb.assets.save('product',{...product,document:{...oldDoc,overview:'新版总览'},markdown:'# 新版总览\n'},product.revision,undefined,p.id)
 const output=await app.revisions.call('studio.revisions.output',{source:{kind:'product',ref:toRef(product)}},p.id)
 assert.equal(output.kind,'product');assert.deepEqual(output.ref,toRef(product));assert.equal(output.readOnly,true);assert.equal(output.isCurrent,false)
 assert.equal(output.asset.document.overview,'旧版总览');assert.match(output.asset.markdown,/旧版总览/)
 assert.equal(output.compatibility.applicable,true)
 assert.equal(JSON.stringify(output).includes('新版总览'),false,'exact historical ref must not be replaced by current')
 // Same ref in another project is not readable.
 const other=app.flow.project('create',{id:'beta',positioning:'其他工具',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens})
 await assert.rejects(app.revisions.call('studio.revisions.output',{source:{kind:'product',ref:toRef(product)}},other.id),/NOT_FOUND|REF_MISMATCH/)
})

test('output serializes variants with existing per-ref image route parameters and no file-system paths',async t=>{
 const {root,app,p,session}=setup(t)
 const html='<html><body><main data-revision-part="hero">检索</main></body></html>',hash=textHash(html),png=Buffer.from('png-fixture')
 const dir=join(root,'projects',p.id,'design/images/set-1/direction-1');mkdirSync(dir,{recursive:true})
 writeFileSync(join(dir,'design.html'),html);writeFileSync(join(dir,'default.png'),png)
 const candidate={id:'direction-1',title:'检索台',rationale:'围绕检索',tradeoff:'本地样例',html,htmlHash:hash,designSourceRef:{path:join('design/images/set-1/direction-1/design.html'),hash},imageManifest:{viewport:{width:1440,height:960},files:[{name:'default.png',hash:'b'.repeat(64),bytes:png.length}]},qualityRunRef:{id:'quality-1',revision:1,contentHash:'c'.repeat(64)},eligibility:'eligible'}
 const set=app.kb.assets.save('variants',{id:'set-1',projectId:p.id,requirementsRef:toRef(session),requirementMatrix:session.matrix,eligible:[candidate],exploratory:[],criteria:[],viewports:[]},0,undefined,p.id)
 const output=await app.revisions.call('studio.revisions.output',{source:{kind:'variants',ref:toRef(set)}},p.id)
 assert.equal(output.kind,'variants');assert.deepEqual(output.ref,toRef(set));assert.equal(output.readOnly,true)
 const shown=output.asset.candidates[0]
 assert.equal(shown.id,'direction-1');assert.equal(shown.title,'检索台')
 assert.equal(shown.imageFiles[0].name,'default.png')
 assert.match(shown.imageFiles[0].url,/\/kb-app\/asset\?/)
 const url=new URL(shown.imageFiles[0].url,'http://localhost')
 assert.equal(url.searchParams.get('set'),set.id);assert.equal(url.searchParams.get('candidate'),'direction-1');assert.equal(url.searchParams.get('file'),'default.png')
 assert.equal(url.searchParams.get('hash'),set.contentHash);assert.equal(url.searchParams.get('project'),p.id)
 const serialized=JSON.stringify(output)
 assert.equal(serialized.includes(root),false,'absolute paths must not leak')
 assert.equal(serialized.includes('design/images/set-1'),false,'internal file paths must not leak')
})

test('output exposes readable product/drama bodies and artifact preview refs without reading arbitrary files',async t=>{
 const {app,p,session}=setup(t)
 const drama=app.kb.assets.save('drama',{id:'drama-alpha',projectId:p.id,requirementsRef:toRef(session),document:{title:'灯',logline:'留灯',aspectRatio:'9:16',script:'夜。',visuals:'小站。',imagePrompts:'灯。',shots:[{id:'shot-1',seconds:5,prompt:'拨灯',dialogue:'留灯',start:'暗',end:'亮',requirementIds:['search']}],acceptance:[{requirementId:'search',expected:'可观察'}]},documents:{'剧本.md':'# 灯\n\n夜。'},review:{passed:true},execution:{taskId:'old-drama'},totalSeconds:5},0,undefined,p.id)
 const dramaOut=await app.revisions.call('studio.revisions.output',{source:{kind:'drama',ref:toRef(drama)}},p.id)
 assert.equal(dramaOut.asset.document.title,'灯');assert.match(dramaOut.asset.documents['剧本.md'],/夜。/);assert.equal(dramaOut.kind,'drama')
 const artifact=app.kb.assets.save('artifact',{id:'artifact-alpha',projectId:p.id,specRef:{id:'spec-alpha',revision:1,contentHash:'d'.repeat(64)},entryPath:'ui/artifact-alpha/v1/index.html',resources:[{path:'ui/artifact-alpha/v1/index.html',hash:'e'.repeat(64)}]},0,undefined,p.id)
 const artifactOut=await app.revisions.call('studio.revisions.output',{source:{kind:'artifact',ref:toRef(artifact)}},p.id)
 assert.equal(artifactOut.kind,'artifact');assert.deepEqual(artifactOut.preview,{kind:'artifact',ref:toRef(artifact)})
 assert.equal(Object.hasOwn(artifactOut.asset,'content'),false)
 assert.equal(JSON.stringify(artifactOut).includes('ui/artifact-alpha/v1/index.html'),false,'artifact output must use the existing preview ref, not file paths')
})


test('a new output ID supersedes its exact source without presenting both as current editable outputs',async t=>{
 const {app,p,session}=setup(t)
 const old=app.flow.assets.save('variants',{id:'source-set',projectId:p.id,requirementsRef:toRef(session),eligible:[],exploratory:[]},0,undefined,p.id)
 const next=app.flow.assets.save('variants',{id:'replacement-set',projectId:p.id,requirementsRef:toRef(session),previousRef:toRef(old),eligible:[],exploratory:[]},0,undefined,p.id)
 const targets=(await app.revisions.call('studio.revisions.targets',{},p.id)).targets
 assert.equal(targets.find((x:any)=>x.ref.id===old.id).isCurrent,false)
 assert.equal(targets.find((x:any)=>x.ref.id===next.id).isCurrent,true)
 const historical=await app.revisions.call('studio.revisions.output',{source:{kind:'variants',ref:toRef(old)}},p.id)
 assert.equal(historical.isCurrent,false);assert.deepEqual(historical.ref,toRef(old))
 const latest=await app.revisions.call('studio.revisions.output',{source:{kind:'variants',ref:toRef(next)}},p.id);assert.equal(latest.version.label,'v2');assert.equal(latest.ref.revision,1,'display sequence does not alter the exact asset ref')
 await assert.rejects(app.revisions.call('studio.revisions.start',{source:{kind:'variants',ref:toRef(old)},requirementsRef:toRef(session),message:'不能误改已替代版本'},p.id),{code:'STALE_SOURCE'})
})
