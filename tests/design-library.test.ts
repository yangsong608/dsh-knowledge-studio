import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'

function fixture(t:any,agent:any={run:async()=>{throw Error('unexpected model call')}},options:any={}){
 const root=mkdtempSync(join(tmpdir(),'studio-design-library-'))
 const app=new Application(root,{autoRebuild:false,agent,...options});t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 for(const id of ['alpha','beta'])app.flow.project('create',{id,positioning:'主题与组件选择',audience:'普通设计用户',constraints:{platform:'desktop',entries:4,minWidth:320,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#345',spacing:16,radius:8,font:'system-ui',motion:0}})
 return app
}
const call=(app:Application,action:string,args:any={},project='alpha')=>app.studio('studio.library.'+action,args,project)
async function selection(app:Application,count=1){const c=await call(app,'catalog');return{platform:'app',directions:c.themes.filter((t:any)=>t.platform==='app').slice(0,count).map((t:any,i:number)=>({id:'direction-'+(i+1),themeId:t.id,components:[{componentId:'progress',recipeId:i%2?'runner':'ring',region:'目标进度'},{componentId:'card',recipeId:'ticket',region:'信息卡'}]}))}}

test('PC and APP catalogs expose theme families, source evidence, and component expressions separately',async t=>{
 const app=fixture(t),c=await call(app,'catalog')
 assert.ok(c.themes.filter((x:any)=>x.platform==='pc').length>=36)
 assert.ok(c.themes.filter((x:any)=>x.platform==='app').length>=72)
 assert.equal(new Set(c.themes.map((x:any)=>x.id)).size,c.themes.length)
 assert.deepEqual(c.recipes.filter((x:any)=>x.componentId==='progress').map((x:any)=>x.id).sort(),['linear','ring','runner'])
 for(const theme of c.themes){assert.ok(theme.components.length>=4);assert.ok(theme.sourceIds.every((id:string)=>c.sources.some((s:any)=>s.id===id&&/^[a-f0-9]{40}$/.test(s.commit))))}
})

test('saving a four-direction plan preserves exact implementations and stale edits cannot overwrite it',async t=>{
 const app=fixture(t),input=await selection(app,4),plan=await call(app,'save',{...input,expectedRevision:0})
 assert.equal(plan.directions.length,4);assert.equal(plan.platform,'app')
 for(const d of plan.directions){assert.equal(d.theme.platform,'app');assert.equal(d.components[0].recipeId,input.directions.find((x:any)=>x.id===d.id).components[0].recipeId);const card=app.kb.read(d.components[0].knowledgeRef,'alpha');assert.match(card.componentSpec.implementationHtml,/data-recipe=/);assert.ok(card.componentSpec.implementationHash);assert.throws(()=>app.kb.read(d.components[0].knowledgeRef,'beta'))}
 await assert.rejects(call(app,'save',{...input,expectedRevision:0}),{code:'REVISION_CONFLICT'})
 const other=await call(app,'plan',{},'beta');assert.equal(other.plan,null)
 assert.equal((await call(app,'plan')).plan.contentHash,plan.contentHash)
})

test('mixed platforms and unknown expressions fail before creating component knowledge',async t=>{
 const app=fixture(t),input=await selection(app);input.platform='pc'
 await assert.rejects(call(app,'save',{...input,expectedRevision:0}),{code:'UI_THEME_PLATFORM_MISMATCH'})
 input.platform='app';input.directions[0].components[0].recipeId='not-a-recipe'
 await assert.rejects(call(app,'save',{...input,expectedRevision:0}),{code:'UI_RECIPE_NOT_FOUND'})
 assert.equal(app.kb.store.list('alpha').cards.length,0)
})

test('the saved theme and chosen component expressions reach the frozen brief and later changes invalidate it',async t=>{
 const app=fixture(t),input=await selection(app,4),plan=await call(app,'save',{...input,expectedRevision:0})
 const session=await app.studio('studio.requirements.create',{title:'四套首页',mode:'ui'},'alpha')
 const saved=await app.studio('studio.requirements.save',{ref:session,matrix:[{id:'progress',dimension:'内容',requirement:'显示百分比进度',priority:'must',status:'confirmed',acceptance:'进度数字可见'}]},'alpha')
 const brief=await app.studio('studio.requirements.brief',{ref:saved,count:4},'alpha')
 assert.equal(brief.uiDesignPlan.contentHash,plan.contentHash);assert.equal(brief.count,4)
 assert.ok(brief.knowledge.some((k:any)=>k.componentSpec?.recipeId==='runner'))
 await assert.rejects(app.studio('studio.requirements.brief',{ref:saved,count:1},'alpha'),{code:'UI_PLAN_COUNT_MISMATCH'})
 const next=await call(app,'save',{...input,expectedRevision:plan.revision})
 assert.notEqual(next.contentHash,plan.contentHash)
 await assert.rejects(app.visual.design(brief,'alpha'),{code:'UI_DESIGN_PLAN_CHANGED'})
})

test('reference extraction validates images and public links before starting a model job',async t=>{
 const app=fixture(t)
 await assert.rejects(call(app,'extract',{kind:'image',platform:'app',image:'data:image/svg+xml;base64,PHN2Zz4='}),{code:'UI_REFERENCE_IMAGE_INVALID'})
 await assert.rejects(call(app,'extract',{kind:'url',platform:'app',url:'http://localhost:4796'}),{code:'SOURCE_NOT_ALLOWED'})
 assert.equal((await call(app,'references')).references.length,0)
})

async function settle(app:Application,id:string){for(let i=0;i<100;i++){const job=await call(app,'reference',{id});if(!['queued','running'].includes(job.status))return job;await new Promise(r=>setTimeout(r,20))}throw Error('reference job did not finish')}
const referenceHTML='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{font-family:sans-serif}article{padding:20px;border:1px solid #bbb}</style></head><body><main><article><h1>信息卡片</h1><p>参考中的内容组织</p><button type="button" onclick="this.textContent=\'已展开\'">展开</button></article></main></body></html>'
const referenceResult={name:'图文信息卡',componentId:'card',observations:['标题与摘要分组呈现'],uncertainties:['链接不能证明真实的展开行为'],implementationHtml:referenceHTML}

test('a link produces a reviewable reconstruction and only an explicit reviewed revision can join a plan',async t=>{
 const app=fixture(t,{run:async(prompt:string)=>{assert.match(prompt,/仅分析下面实际抓取的文档/);assert.match(prompt,/测试来源标题/);return{taskId:'fixture-link',text:JSON.stringify(referenceResult)}}},{designLibraryOptions:{fetchDocument:async()=>({url:'https://example.com/design',body:'<h1>测试来源标题</h1><p>图文卡片规范</p>',type:'text/html'})}})
 const queued=await call(app,'extract',{kind:'url',url:'https://example.com/design',platform:'app'}),review=await settle(app,queued.id)
 assert.equal(review.status,'review');assert.equal(review.execution.imageOpened,false);assert.ok(review.source.snapshotId);assert.ok(review.result.implementationHash)
 await assert.rejects(call(app,'adopt',{ref:review,confirm:false}),{code:'UI_REFERENCE_REVIEW_REQUIRED'})
 const adopted=await call(app,'adopt',{ref:review,confirm:true});assert.equal(adopted.status,'adopted');assert.equal(app.kb.read(adopted.cardRef,'alpha').provenance,'reference-reconstruction')
 const input=await selection(app);input.directions[0].components=[{componentId:'card',recipeId:'reference',region:'信息',referenceRef:{id:adopted.id,revision:adopted.revision,contentHash:adopted.contentHash}}]
 const plan=await call(app,'save',{...input,expectedRevision:0});assert.equal(plan.directions[0].components[0].knowledgeRef.contentHash,adopted.cardRef.contentHash)
 await assert.rejects(call(app,'reference',{id:adopted.id},'beta'),{code:'NOT_FOUND'})
})

test('an image reconstruction cannot pass without a completed read of that exact approved image',async t=>{
 const app=fixture(t,{run:async()=>({taskId:'fixture-unseen-image',text:JSON.stringify(referenceResult)})})
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJzsAAAAASUVORK5CYII='
 const queued=await call(app,'extract',{kind:'image',platform:'app',image}),job=await settle(app,queued.id)
 assert.equal(job.status,'failed');assert.equal(job.error.code,'UI_REFERENCE_IMAGE_NOT_READ');assert.equal(job.result,undefined)
})

test('cancelled analysis cannot overwrite the cancellation when a model result arrives late',async t=>{
 let finish!:(value:any)=>void;let began=false
 const app=fixture(t,{run:async()=>{began=true;return new Promise(r=>finish=r)}},{designLibraryOptions:{fetchDocument:async()=>({url:'https://example.com/ui',body:'<h1>组件</h1>',type:'text/html'})}})
 const queued=await call(app,'extract',{kind:'url',platform:'pc',url:'https://example.com/ui'})
 for(let i=0;i<100&&!began;i++)await new Promise(r=>setTimeout(r,10));assert.equal(began,true)
 await call(app,'cancel',{id:queued.id});finish({taskId:'fixture-late',text:JSON.stringify(referenceResult)});await new Promise(r=>setTimeout(r,30))
 const job=await call(app,'reference',{id:queued.id});assert.equal(job.status,'cancelled');assert.equal(job.result,undefined)
})

test('failed reference tasks are visible globally and a retry preserves the failed evidence',async t=>{
 let requests=0
 const app=fixture(t,{run:async()=>({taskId:'fixture-retry',text:JSON.stringify(referenceResult)})},{designLibraryOptions:{fetchDocument:async()=>{if(requests++===0)throw Error('network unavailable');return{url:'https://example.com/design',body:'<h1>恢复后的来源</h1>',type:'text/html'}}}})
 const first=await call(app,'extract',{kind:'url',platform:'pc',url:'https://example.com/design'}),failed=await settle(app,first.id)
 assert.equal(failed.status,'failed');assert.ok((await app.studio('studio.state',{},'alpha')).tasks.some((j:any)=>j.id===first.id))
 const retried=await app.studio('studio.retry',{id:first.id},'alpha');assert.notEqual(retried.id,first.id)
 assert.equal((await settle(app,retried.id)).status,'review');assert.equal((await call(app,'reference',{id:first.id})).contentHash,failed.contentHash)
})

test('archiving during reference analysis records a terminal state and still permits cancellation',async t=>{
 let finish!:(v:any)=>void;let began=false
 const app=fixture(t,{run:async()=>{began=true;return new Promise(r=>finish=r)}},{designLibraryOptions:{fetchDocument:async()=>({url:'https://example.com/ui',body:'<h1>组件</h1>',type:'text/html'})}})
 const queued=await call(app,'extract',{kind:'url',platform:'app',url:'https://example.com/ui'});while(!began)await new Promise(r=>setTimeout(r,5))
 const project=app.flow.assets.current('project','alpha');app.flow.assets.save('project',{...project,status:'archived'},project.revision)
 await app.studio('studio.cancel',{id:queued.id},'alpha');finish({taskId:'fixture-archived',text:JSON.stringify(referenceResult)});await new Promise(r=>setTimeout(r,20))
 assert.equal((await call(app,'reference',{id:queued.id})).status,'cancelled');assert.equal(app.kb.store.list('alpha').cards.length,0)
})

test('image evidence requires a decoded image result, not a successful text read',async t=>{
 for(const decoded of [false,true]){
  let app:Application
  app=fixture(t,{run:async(prompt:string)=>{
   const path=/图片路径：([^\n]+)/.exec(prompt)![1]!,eventsPath=join(app.kb.layout.dataRoot,'image-events-'+decoded+'.jsonl')
   writeFileSync(eventsPath,[{type:'tool_call',callId:'image-read',tool:'read',input:{file_path:path}},{type:'tool_result',callId:'image-read',status:'completed',result:decoded?'<type>image</type>image/png image, 1x1 px':'<type>file</type><content>image/png image, 1x1 px</content>'}].map(e=>JSON.stringify(e)).join('\n'))
   return{taskId:'fixture-image-proof',eventsPath,text:JSON.stringify(referenceResult)}
  }})
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJzsAAAAASUVORK5CYII='
  const queued=await call(app,'extract',{kind:'image',platform:'app',image}),job=await settle(app,queued.id)
  assert.equal(job.status,decoded?'review':'failed');if(!decoded)assert.equal(job.error.code,'UI_REFERENCE_IMAGE_NOT_READ')
 }
})

test('component input cannot override the plan platform or chosen theme',async t=>{
 const app=fixture(t),input=await selection(app),component=input.directions[0].components[0] as any;component.themeId='pc-ink-atelier';component.platform='pc';const plan=await call(app,'save',{...input,expectedRevision:0}),card=app.kb.read(plan.directions[0].components[0].knowledgeRef,'alpha');assert.equal(card.componentSpec.platform,'app');assert.deepEqual(card.componentSpec.tokens,plan.directions[0].theme.tokens)
})
