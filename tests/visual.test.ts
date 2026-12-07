import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Application} from '../src/host/application.ts'
import {VisualWorkflow} from '../src/host/visual.ts'
import {toRef} from '../src/host/workflow.ts'
const html='<!doctype html><html><head><meta charset="utf-8"><style>body{font:14px system-ui;margin:24px}nav{display:flex;gap:20px}table{width:100%}#empty{display:none}</style></head><body><nav>'+Array.from({length:3},(_,i)=>'<a href="#'+i+'">入口'+i+'</a>').join('')+'</nav><h1>订单台</h1><label for="filter">搜索</label><input id="filter"><button id="clear">清空</button><button class="btn-primary" style="background:#b84c2f">主要操作</button><div id="empty">没有匹配项</div><table><thead><tr><th>订单</th><th>状态</th></tr></thead><tbody><tr><td><input type="checkbox" aria-label="选择2026001">2026001</td><td>待处理</td></tr></tbody></table><script>const f=document.querySelector("#filter"),rows=[...document.querySelectorAll("tbody tr")],e=document.querySelector("#empty");function update(){const matched=rows.filter(row=>row.textContent.includes(f.value));rows.forEach(row=>{row.hidden=!matched.includes(row)});e.style.display=matched.length?"none":"block"}f.oninput=update;document.querySelector("#clear").onclick=()=>{f.value="";update()};document.querySelectorAll("nav a").forEach(a=>a.onclick=()=>{document.querySelectorAll("nav a").forEach(x=>x.removeAttribute("aria-current"));a.setAttribute("aria-current","page")})</script></body></html>'
const projectTokens={background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
const makeProject=(app:Application,id:string)=>app.flow.project('create',{id,positioning:'订单台',audience:'运营',constraints:{platform:'desktop',entries:3,minWidth:1280},tokens:projectTokens})
const makeBrief=(app:Application,p:any,id:string,count=1)=>app.kb.assets.save('brief',{id:'brief-'+id,projectRef:toRef(p),request:'订单列表',count,knowledge:[],gaps:[]},0,undefined,p.id)
async function waitFor(check:()=>boolean,timeout=5000){const started=Date.now();while(!check()){if(Date.now()-started>timeout)throw new Error('timeout');await new Promise(resolve=>setTimeout(resolve,20))}}
test('real rendering binds PNG states and source hashes; selection freezes a spec; generation registers actual model HTML',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-')),app=new Application(root);const runner={run:async()=>({taskId:'test-external-model',sessionId:'fixture-session',text:JSON.stringify({directions:[{title:'任务台',rationale:'突出待处理订单',tradeoff:'详情另页',html}]})})};const v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 let p=app.flow.project('create',{id:'orders',positioning:'订单台',audience:'运营',constraints:{platform:'desktop',entries:3,minWidth:1280},tokens:{background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const brief=app.kb.assets.save('brief',{id:'brief-orders',projectRef:toRef(p),request:'订单列表',count:1,knowledge:[],gaps:['缺少来源知识']},0,undefined,p.id)
 const set=await v.design(brief,p.id);assert.equal(set.eligible.length,1);const c=set.eligible[0];assert.ok(c.imageManifest.files.find((x:any)=>x.name==='empty.png'));assert.notEqual(c.imageManifest.files.find((x:any)=>x.name==='empty.png').hash,c.imageManifest.files.find((x:any)=>x.name==='default.png').hash);assert.equal(v.asset(set,c.id,'default.png',p.id).type,'image/png')
 const selected=await v.select({setRef:set,candidateId:c.id,why:'测试中的明确选图动作'},p.id);assert.equal(Object.keys(selected.spec.readableSections).length,6);assert.match(selected.spec.readableSections.hierarchy,/14px/);assert.match(selected.spec.readableSections.components,/rgb\(/)
 assert.equal(selected.selection.selectionMode,'engineering');assert.equal(JSON.parse(String(app.kb.state.db.prepare('SELECT detail_json FROM intents WHERE id=?').get(selected.selection.userIntentRef!.id)?.detail_json)).selectionMode,'engineering')
 assert.equal(selected.spec.resolvedTokens.text,'#000000');assert.equal(selected.spec.resolvedTokens.accent,'#b84c2f')
 assert.deepEqual(app.flow.assets.current('project',p.id).decisions.at(-1).specRef,toRef(selected.spec))
 runner.run=async()=>({taskId:'test-implementation',sessionId:'implementation-session',text:JSON.stringify({html,summary:'生成交互'})})
 const result=await v.implement(selected.spec,p.id);assert.equal(result.artifact.specRef.contentHash,selected.spec.contentHash);assert.equal(result.report.stages.semantic,'unavailable');assert.equal(result.report.overall,'needs_confirmation')
 const refreshed=await v.select({setRef:set,candidateId:c.id,why:'测试中显式声明真人主动选图以验证模式传递',selectionMode:'human'},p.id)
 assert.equal(refreshed.selection.selectionMode,'human')
 await assert.rejects(()=>v.select({setRef:set,candidateId:c.id,why:'未声明的选择模式',selectionMode:'automatic'},p.id),{code:'INVALID_SELECTION_MODE'})
 await assert.rejects(()=>v.implement(selected.spec,p.id),/STALE_SPEC/)
 const revised=await v.implement(refreshed.spec,p.id,'同图规范更新后修订，保留既有交互')
 assert.equal(revised.artifact.id,result.artifact.id);assert.equal(revised.artifact.revision,2);assert.equal(revised.artifact.specRef.contentHash,refreshed.spec.contentHash);assert.equal(app.flow.report(result.report,p.id).compatibility.applicable,false)
 const resource=join(root,'projects',p.id,revised.artifact.entryPath);writeFileSync(resource,readFileSync(resource,'utf8')+'\n<!-- revision -->');assert.equal(app.flow.report(revised.report,p.id).compatibility.applicable,false)
 const design=join(root,'projects',p.id,c.designSourceRef.path);writeFileSync(design,readFileSync(design,'utf8')+'<!-- changed -->');assert.throws(()=>v.asset(set,c.id,'design.html',p.id),/ARTIFACT_CHANGED/)
})
test('two directions with different business data cannot be registered as a comparison',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-data-')),app=new Application(root);let calls=0
 const runner={run:async()=>({taskId:'task-'+(++calls),sessionId:'session-'+calls,text:JSON.stringify({directions:[{title:'方向'+calls,rationale:'布局',tradeoff:'取舍',html:calls===1?html:html.replace('2026001</td>','2026999</td>')}]})})};const v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'compare',positioning:'业务台',audience:'运营',constraints:{platform:'desktop',entries:3,minWidth:1280},tokens:{background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const brief=app.kb.assets.save('brief',{id:'brief-compare',projectRef:toRef(p),request:'同一组数据的不同方向',count:2,knowledge:[],gaps:[]},0,undefined,p.id)
 await assert.rejects(()=>v.design(brief,p.id),/DESIGN_DATA_MISMATCH/);assert.equal(app.kb.assets.list('variants',p.id).length,0)
})
test('selected state changes a row even when the model initially selected the first row',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-preselected-')),app=new Application(root)
 const initial=html.replace('type="checkbox" aria-label="选择2026001"','type="checkbox" checked aria-label="选择2026001"').replace('</tbody>','<tr><td><input type="checkbox" aria-label="选择2026002">2026002</td><td>待处理</td></tr></tbody>')
 const runner={run:async()=>({taskId:'preselected',sessionId:'preselected-session',text:JSON.stringify({directions:[{title:'已有选择',rationale:'已有一行选中',tradeoff:'进一步选择另一行',html:initial}]})})},v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'preselected',positioning:'业务台',audience:'运营',constraints:{platform:'desktop',entries:3,minWidth:1280},tokens:{background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const brief=app.kb.assets.save('brief',{id:'brief-preselected',projectRef:toRef(p),request:'继续选择未选行',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 const set=await v.design(brief,p.id),files=set.eligible[0].imageManifest.files
 assert.notEqual(files.find((f:any)=>f.name==='default.png').hash,files.find((f:any)=>f.name==='selected.png').hash)
})
test('quality gate requires every mandatory criterion at every declared viewport',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-quality-')),app=new Application(root)
 const runner={run:async()=>({taskId:'quality-model',sessionId:'quality-session',text:JSON.stringify({directions:[{title:'任务台',rationale:'布局',tradeoff:'取舍',html}]})})},v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=makeProject(app,'quality'),brief=makeBrief(app,p,'quality')
 ;(v as any).businessData=async()=>[['订单','状态'],['2026001','待处理']]
 ;(v as any).render=async()=>({viewport:{width:1440,height:960},files:['default.png','empty.png','selected.png'].map((name,index)=>({name,hash:String(index+1).repeat(64),bytes:1}))})
 const all=(criteria:any[],viewports:any[])=>viewports.flatMap(viewport=>criteria.map(criterion=>({...criterion,viewport,status:'pass'})))
 let scenarioItems:(criteria:any[],viewports:any[])=>any[]=()=>[]
 app.flow.checker.check=async(_files:any,_entry:any,criteria:any[],viewports:any[])=>({stage:'completed',items:scenarioItems(criteria,viewports)})
 const scenarios:any[]=[
  {name:'empty checker items',items:()=>[],eligible:0,eligibility:'unverified'},
  {name:'missing mandatory criterion',items:(criteria:any[],viewports:any[])=>all(criteria,viewports).filter((item:any)=>item.id!=='overflow'),eligible:0,eligibility:'unverified'},
  {name:'missing viewport',items:(criteria:any[],viewports:any[])=>all(criteria,viewports).filter((item:any)=>item.viewport.width===viewports[0].width),eligible:0,eligibility:'unverified'},
  {name:'duplicate measurement',items:(criteria:any[],viewports:any[])=>{const items=all(criteria,viewports);return [...items,items[0]]},eligible:0,eligibility:'unverified'},
  {name:'unknown mandatory',items:(criteria:any[],viewports:any[])=>all(criteria,viewports).map((item:any,index:number)=>index===0?{...item,status:'unknown'}:item),eligible:0,eligibility:'unverified'},
  {name:'failed mandatory',items:(criteria:any[],viewports:any[])=>all(criteria,viewports).map((item:any,index:number)=>index===0?{...item,status:'fail'}:item),eligible:0,eligibility:'ineligible'},
  {name:'complete pass',items:(criteria:any[],viewports:any[])=>all(criteria,viewports),eligible:1,eligibility:'eligible'}
 ]
 for(const scenario of scenarios){
  scenarioItems=scenario.items
  const set=await v.design(brief,p.id)
  assert.equal(set.eligible.length,scenario.eligible,scenario.name)
  if(scenario.eligible===0)assert.equal(set.exploratory[0].eligibility,scenario.eligibility,scenario.name)
 }
})
test('render rejects empty-state captures without a visible #empty or with data rows still visible',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-empty-')),app=new Application(root),v=new VisualWorkflow(app,{run:async()=>({taskId:'empty-model',sessionId:'empty-session',text:'{}'})})
 const dir=mkdtempSync(join(tmpdir(),'studio-visual-empty-images-'))
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true});rmSync(dir,{recursive:true,force:true})})
 const p=makeProject(app,'empty-state')
 const noEmpty=html.replace('e.style.display=matched.length?"none":"block"','e.style.display="none"')
 await assert.rejects(()=>(v as any).render(noEmpty,dir,undefined,p.id),{code:'DESIGN_EMPTY_STATE_MISSING'})
 const rowsRemain=html.replace('row.hidden=!matched.includes(row)','')
 await assert.rejects(()=>(v as any).render(rowsRemain,dir,undefined,p.id),{code:'DESIGN_EMPTY_STATE_MISSING'})
 const manifest=await (v as any).render(html,dir,undefined,p.id)
 const hash=(name:string)=>manifest.files.find((f:any)=>f.name===name).hash
 assert.notEqual(hash('default.png'),hash('empty.png'))
 assert.notEqual(hash('default.png'),hash('selected.png'))
})
test('archived projects still allow visual task read and cancel but reject new writes',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-archived-')),app=new Application(root)
 let release!:()=>void,started=0
 const gate=new Promise<void>(resolve=>{release=resolve})
 const runner={run:async()=>{started++;await gate;return{taskId:'archived-model',sessionId:'archived-session',text:JSON.stringify({directions:[{title:'任务台',rationale:'布局',tradeoff:'取舍',html}]})}}}
 const v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=makeProject(app,'archived'),brief=makeBrief(app,p,'archived')
 const task=await v.call('studio.design',{briefRef:toRef(brief)},p.id)
 await waitFor(()=>started===1)
 const archived=app.flow.project('archive',{id:p.id,userIntentRef:app.flow.intent(p.id,'archive',{projectRef:toRef(p)})})
 assert.equal(archived.status,'archived')
 assert.equal((await v.call('studio.task',{id:task.id},p.id)).status,'running')
 await assert.rejects(()=>v.call('studio.design',{briefRef:toRef(brief)},p.id),{code:'PROJECT_READ_ONLY'})
 await assert.rejects(()=>v.call('studio.select',{setRef:{id:'missing'},candidateId:'direction-1',why:'归档后不得选图'},p.id),{code:'PROJECT_READ_ONLY'})
 assert.equal((await v.call('studio.cancel',{id:task.id},p.id)).status,'cancelled')
 release()
 await v.settled()
 assert.equal((await v.call('studio.task',{id:task.id},p.id)).status,'cancelled')
 assert.equal(app.kb.assets.list('variants',p.id).length,0)
 assert.equal(app.kb.assets.list('matrix',p.id).length,0)
})
test('archiving during checking prevents quality and variant writes',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-archive-write-')),app=new Application(root)
 const runner={run:async()=>({taskId:'archive-write-model',sessionId:'archive-write-session',text:JSON.stringify({directions:[{title:'任务台',rationale:'布局',tradeoff:'取舍',html}]})})},v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=makeProject(app,'archive-write'),brief=makeBrief(app,p,'archive-write')
 ;(v as any).businessData=async()=>[['订单','状态'],['2026001','待处理']]
 ;(v as any).render=async()=>({viewport:{width:1440,height:960},files:['default.png','empty.png','selected.png'].map((name,index)=>({name,hash:String(index+1).repeat(64),bytes:1}))})
 app.flow.checker.check=async()=>{const current=app.flow.assets.current('project',p.id);app.flow.project('archive',{id:p.id,userIntentRef:app.flow.intent(p.id,'archive',{projectRef:toRef(current)})});return{stage:'completed',items:[]}}
 await assert.rejects(()=>v.design(brief,p.id),{code:'PROJECT_READ_ONLY'})
 assert.equal(app.kb.assets.list('verification',p.id).length,0)
 assert.equal(app.kb.assets.list('variants',p.id).length,0)
})
test('visual stop during checking prevents verification and variant writes',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-stop-')),app=new Application(root)
 const runner={run:async()=>({taskId:'stop-model',sessionId:'stop-session',text:JSON.stringify({directions:[{title:'任务台',rationale:'布局',tradeoff:'取舍',html}]})})},v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=makeProject(app,'stop'),brief=makeBrief(app,p,'stop')
 ;(v as any).businessData=async()=>[['订单','状态'],['2026001','待处理']]
 ;(v as any).render=async()=>({viewport:{width:1440,height:960},files:['default.png','empty.png','selected.png'].map((name,index)=>({name,hash:String(index+1).repeat(64),bytes:1}))})
 app.flow.checker.check=async()=>{v.stop();return{stage:'completed',items:[]}}
 await assert.rejects(()=>v.design(brief,p.id),{code:'AGENT_CANCELLED'})
 assert.equal(app.kb.assets.list('verification',p.id).length,0)
 assert.equal(app.kb.assets.list('variants',p.id).length,0)
})
test('design source validation rejects external bypasses and injects a restrictive CSP',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-external-')),app=new Application(root),v=new VisualWorkflow(app,{run:async()=>({taskId:'external-model',sessionId:'external-session',text:'{}'})})
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const base='<!doctype html><html><head><meta charset="utf-8"></head><body>'
 const cases=[
  '<style>@import url("https://evil.example/a.css");</style>',
  '<div style="background:url(https://evil.example/a.png)"></div>',
  '<img srcset="https://evil.example/a.png 1x, https://evil.example/b.png 2x">',
  '<base href="https://evil.example/">',
  '<form action="https://evil.example/post"><button>提交</button></form>',
  '<meta http-equiv="refresh" content="0;url=https://evil.example/">',
  '<script>window.open("https://evil.example")</script>',
  '<script>window . open("https://evil.example")</script>',
  '<script>location.href="https://evil.example"</script>',
  '<script>location . href = "https://evil.example"</script>',
  '<script>navigator.sendBeacon("https://evil.example","x")</script>',
  '<script>fetch("https://evil.example")</script>',
  '<script>new WebSocket("wss://evil.example")</script>',
  '<script>import("https://evil.example/x.js")</script>',
  '<img src="//evil.example/a.png">',
  '<a href="https://evil.example">外部</a>',
  '<img src="&#104;ttps://evil.example/a.png">',
  '<img src=https://evil.example/a.png>',
  '<object data="https://evil.example/x"></object>',
  '<video poster="https://evil.example/x.png"></video>',
  '<link rel="stylesheet" href="https://evil.example/x.css">',
  '<iframe src="https://evil.example/"></iframe>',
  '<script>new Image().src="https://evil.example/x.png"</script>'
 ]
 for(const body of cases)assert.throws(()=>(v as any).validateHTML(base+body+'</body></html>'),{code:'EXTERNAL_RESOURCE_DENIED'},body)
 const validated=(v as any).validateHTML(html)
 assert.match(validated,/Content-Security-Policy/)
 assert.match(validated,/default-src 'none'/)
 assert.match(validated,/script-src 'unsafe-inline'/)
 assert.match(validated,/const f=document.querySelector/)
 const safe=(v as any).validateHTML('<html><head></head><body><a href="#x">本地</a><img src="data:image/png;base64,AAAA"></body></html>')
 assert.match(safe,/Content-Security-Policy/)
})
test('implement enforces spec design hash, manifest and every image asset against the candidate',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-visual-binding-')),app=new Application(root)
 const runner={run:async()=>({taskId:'binding-model',sessionId:'binding-session',text:JSON.stringify({directions:[{title:'任务台',rationale:'布局',tradeoff:'取舍',html}]})})},v=new VisualWorkflow(app,runner)
 t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=makeProject(app,'binding'),brief=makeBrief(app,p,'binding')
 const set=await v.design(brief,p.id),c=set.eligible[0]
 const selected=await v.select({setRef:set,candidateId:c.id,why:'工程回放，非真人选择'},p.id)
 const presentation={readableSections:selected.spec.readableSections,resolvedTokens:selected.spec.resolvedTokens,resolvedDesignValues:selected.spec.resolvedDesignValues,designSourceHash:c.htmlHash,imageManifest:c.imageManifest,designTitle:c.title,designSourceRef:c.designSourceRef,designSetRef:toRef(set),candidateId:c.id}
 const sign=(patch:any)=>app.flow.spec({projectRef:toRef(p),selectionRef:toRef(selected.selection)},{...presentation,...patch})
 await assert.rejects(()=>v.implement(sign({designSourceHash:'0'.repeat(64)}),p.id),{code:'SPEC_BINDING_MISMATCH'})
 await assert.rejects(()=>v.implement(sign({imageManifest:{...c.imageManifest,files:[]}}),p.id),{code:'SPEC_BINDING_MISMATCH'})
 await assert.rejects(()=>v.implement(sign({candidateId:'direction-999'}),p.id),{code:'CANDIDATE_NOT_ELIGIBLE'})
 const fresh=await v.select({setRef:set,candidateId:c.id,why:'重新签发工程回放规范'},p.id)
 const imagePath=app.kb.layout.path(join('projects',p.id,c.designSourceRef.path.replace(/design\.html$/,'empty.png')))
 const originalImage=readFileSync(imagePath)
 writeFileSync(imagePath,Buffer.concat([originalImage,Buffer.from('tampered')]))
 ;(v as any).model=async()=>{const error:any=new Error('model must not run');error.code='MODEL_SHOULD_NOT_RUN';throw error}
 await assert.rejects(()=>v.implement(fresh.spec,p.id),{code:'ARTIFACT_CHANGED'})
 writeFileSync(imagePath,originalImage)
 ;(v as any).designMeasures=async()=>{const current=app.flow.assets.current('project',p.id);app.flow.project('update',{id:p.id,expectedRevision:current.revision,patch:{constraints:{...current.constraints,minWidth:1400}}});return{tokens:{background:'#ffffff',surface:'#ffffff',text:'#000000',accent:'#000000',font:'system-ui',spacing:0,radius:0},body:null,nav:null,sidebar:null,main:null,heading:null,button:null,input:null,row:null,columns:[]}}
 await assert.rejects(()=>v.select({setRef:set,candidateId:c.id,why:'约束变化后的负例'},p.id),{code:'STALE_VARIANTS'})
})

test('rechecking retains model source and immutable old evidence without generating again',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-recheck-'));const app=new Application(root);let calls=0
 const v=new VisualWorkflow(app,{run:async()=>{calls++;return{taskId:'fixture-original',text:JSON.stringify({directions:[{title:'检查示例',rationale:'固定输入',tradeoff:'仅示例',html}]})}}});t.after(()=>{v.stop();app.close();rmSync(root,{recursive:true,force:true})})
 const p=makeProject(app,'recheck'),brief=makeBrief(app,p,'recheck')
 const check=app.flow.checker.check.bind(app.flow.checker);app.flow.checker.check=async(...args)=>{const r=await check(...args);return{...r,items:r.items.map((x:any)=>({...x,status:'unknown',reason:'fixture_checker_unavailable'}))}}
 const set=await v.design(brief,p.id);assert.equal(set.eligible.length,0);const original=set.exploratory[0]
 app.flow.checker.check=check
 const updated=await v.recheck(toRef(set),p.id);assert.equal(updated.revision,set.revision+1);assert.equal(updated.eligible.length,1);assert.equal(calls,1);assert.equal(updated.eligible[0].htmlHash,original.htmlHash)
 assert.notEqual(updated.eligible[0].qualityRunRef.id,original.qualityRunRef.id);assert.equal(app.flow.assets.read('variants',toRef(set),p.id).eligible.length,0)
 assert.equal(v.asset(updated,updated.eligible[0].id,'default.png',p.id).content.length,v.asset(set,original.id,'default.png',p.id).content.length)
})
