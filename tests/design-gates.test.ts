import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const {setup,html}=await import(pathToFileURL(resolve('tests/fixtures/scenario.ts')).href)
const {toRef}=await import(pathToFileURL(resolve('src/host/workflow.ts')).href)
for(const weakness of ['missing-contract-criteria','missing-state-image'])test('the core selection API rejects '+weakness+' without publishing decisions',async t=>{
 const {app,p,brief}=setup(t,[html()],1),set=await app.visual.design(brief,p.id),c=set.eligible[0]
 const weak=app.flow.assets.save('variants',{...set,...(weakness==='missing-contract-criteria'?{criteria:set.criteria.filter((x:any)=>x.kind!=='acceptance_case')}:{eligible:[{...c,imageManifest:{...c.imageManifest,files:c.imageManifest.files.filter((f:any)=>f.name!=='state-search-empty.png')}}]})},set.revision,undefined,p.id)
 const current=app.flow.assets.current('project',p.id),intent=app.flow.intent(p.id,'select',{variantSetRef:toRef(weak),variantId:c.id,selectionMode:'engineering'})
 assert.throws(()=>app.flow.select({projectRef:toRef(current),variantSetRef:toRef(weak),variantId:c.id,why:'核心API不应绕过工作台门槛',selectionMode:'engineering',userIntentRef:intent}),{code:'CANDIDATE_NOT_ELIGIBLE'})
 assert.equal(app.flow.assets.list('selection',p.id).length,0);assert.equal(app.flow.assets.current('project',p.id).decisions.length,0)
})

test('the native spec API cannot weaken a selected confirmed acceptance plan',async t=>{
 const {app,p,brief}=setup(t,[html()],1),set=await app.visual.design(brief,p.id),c=set.eligible[0],intent=app.flow.intent(p.id,'select',{variantSetRef:toRef(set),variantId:c.id,selectionMode:'engineering'})
 const selection=app.flow.select({projectRef:toRef(app.flow.assets.current('project',p.id)),variantSetRef:toRef(set),variantId:c.id,why:'工程选择',selectionMode:'engineering',userIntentRef:intent})
 assert.throws(()=>app.flow.spec({projectRef:toRef(app.flow.assets.current('project',p.id)),selectionRef:toRef(selection)},{criteria:[]}),{code:'SPEC_BINDING_MISMATCH'})
 assert.throws(()=>app.flow.spec({projectRef:toRef(app.flow.assets.current('project',p.id)),selectionRef:toRef(selection)},{viewports:[]}),{code:'SPEC_BINDING_MISMATCH'})
 assert.equal(app.flow.assets.list('spec',p.id).length,0);assert.equal(app.flow.assets.current('project',p.id).decisions.at(-1).specRef,undefined)
})
