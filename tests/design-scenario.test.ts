import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'
import {acceptanceHash} from '../src/host/acceptance.ts'
import {html,setup} from './fixtures/scenario.ts'
test('matrix-driven comparisons reject different observed data, even with identical requirement IDs',async t=>{
 const {app,p,brief}=setup(t,[html(),html('side','另一份数据')]);await assert.rejects(app.visual.design(brief,p.id),{code:'DESIGN_DATA_MISMATCH'})
})
test('changing only comments or colors cannot manufacture a distinct composition',async t=>{
 const {app,p,brief}=setup(t,[html(),html().replace('#f5f2fb','#fafafa')+'<!--different hash-->']);await assert.rejects(app.visual.design(brief,p.id),{code:'DESIGN_LAYOUT_NOT_DISTINCT'})
})
test('comparable candidates freeze observed data and deliver the actual empty/reset states with hashes',async t=>{
 const {app,p,brief}=setup(t,[html(),html('side')]),set=await app.visual.design(brief,p.id)
 assert.equal(set.eligible.length,2,JSON.stringify(set.exploratory.map((c:any)=>({id:c.id,gaps:c.acceptanceGaps,verification:app.flow.assets.read('verification',c.qualityRunRef,p.id).items}))));assert.ok(set.scenarioHash);assert.notEqual(set.scenarioHash,set.requirementMatrixHash)
 assert.ok(set.layoutComparisons[0].distance>=0.06)
 for(const c of set.eligible){assert.equal(c.imageManifest.scenarioHash,set.scenarioHash);assert.equal(c.imageManifest.stateCoverage.complete,true);assert.deepEqual(c.imageManifest.files.map((f:any)=>f.name),['default.png','state-search-empty.png','state-search-reset.png']);for(const file of c.imageManifest.files)assert.ok(app.visual.asset(set,c.id,file.name,p.id).content.length>100)}
 await assert.rejects(Promise.resolve().then(()=>app.visual.asset(set,'direction-1','../state-search-empty.png',p.id)),{code:'NOT_FOUND'})
})
test('an unreachable required state is reported missing and cannot become eligible after recheck',async t=>{
 const {app,p,brief}=setup(t,[html('top','按钮规范',true)],1),set=await app.visual.design(brief,p.id)
 assert.equal(set.eligible.length,0);assert.equal(set.exploratory[0].imageManifest.stateCoverage.complete,false);assert.ok(set.exploratory[0].imageManifest.stateCoverage.missing.some((m:any)=>m.id==='requirement-search-empty'))
 const next=await app.visual.recheck(toRef(set),p.id);assert.equal(next.eligible.length,0)
})


test('an old eligible label cannot bypass missing state files and recheck preserves original evidence',async t=>{
 const {app,p,brief}=setup(t,[html()],1),original=await app.visual.design(brief,p.id),candidate=original.eligible[0]
 const originalPNG=app.visual.asset(original,candidate.id,'state-search-empty.png',p.id).content
 const weakened=app.flow.assets.save('variants',{...original,eligible:[{...candidate,imageManifest:{...candidate.imageManifest,files:candidate.imageManifest.files.filter((f:any)=>f.name!=='state-search-empty.png')}}]},original.revision,undefined,p.id)
 await assert.rejects(app.visual.select({setRef:toRef(weakened),candidateId:candidate.id,why:'旧标记不能替代状态图'},p.id),{code:'CANDIDATE_NOT_ELIGIBLE'})
 assert.equal(app.flow.assets.list('selection',p.id).length,0)
 const next=await app.visual.recheck(toRef(weakened),p.id);assert.equal(next.eligible.length,0)
 assert.deepEqual(app.visual.asset(original,candidate.id,'state-search-empty.png',p.id).content,originalPNG)
 assert.throws(()=>app.visual.asset(next,candidate.id,'state-search-empty.png',p.id),{code:'NOT_FOUND'})
})
test('a global translation of identical content is not a distinct composition',async t=>{
 const {app,p,brief}=setup(t,[html(),html().replace('margin:32px','margin:48px')]);await assert.rejects(app.visual.design(brief,p.id),{code:'DESIGN_LAYOUT_NOT_DISTINCT'})
})

test('composition comparison measures selected component regions and their progress shapes',async()=>{
 const {inspectScenario,layoutDistance}=await import('../src/host/scenario.ts')
 const base=(ring:boolean)=>`<html><style>body{margin:0}main{width:390px;height:700px}section{position:absolute;top:150px;left:20px;width:350px;height:400px}button{position:absolute;top:600px}article{position:absolute;top:0;width:350px;height:380px}.progress{position:absolute;top:20px;left:20px;width:${ring?250:310}px;height:${ring?250:16}px}.card{position:absolute;top:${ring?300:100}px;width:310px;height:80px}</style><body><main><h1>任务</h1><section data-requirement-id="task"><article><div data-ui-region="进度" role="progressbar" aria-valuenow="42" class="progress">42%</div><div data-ui-region="卡片" class="card">任务摘要</div></article></section><button>更新</button></main></body></html>`
 const a=await inspectScenario(base(false),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',{width:390,height:844}),b=await inspectScenario(base(true),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',{width:390,height:844});assert.deepEqual(a.scenario,b.scenario);assert.ok(layoutDistance(a.layout,b.layout)>=.06,'component geometry must count even when h1/main/button have identical bounds')
})

test('styled numeric units preserve the same visible business content',async()=>{
 const {inspectScenario}=await import('../src/host/scenario.ts');const doc=(value:string)=>'<html><body><main><h1>进度</h1><p>'+value+'</p></main></body></html>'
 const plain=await inspectScenario(doc('42%'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),styled=await inspectScenario(doc('<span>42</span><small>%</small>'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),changed=await inspectScenario(doc('<span>52</span><small>%</small>'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');assert.deepEqual(styled.scenario,plain.scenario);assert.notEqual(changed.scenario.hash,plain.scenario.hash)
})
