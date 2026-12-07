import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'

test('matrix-to-brief routing freezes canonical requirements and ignores forged generation metadata',async t=>{
 const root=mkdtempSync(join(tmpdir(),'requirements-app-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'unused',text:'{}'})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 app.flow.project('create',{id:'alpha',positioning:'知识设计',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const created=await app.studio('studio.requirements.create',{title:'产品方案',mode:'product'},'alpha')
 const matrix=[{id:'search',dimension:'任务',requirement:'检索知识',priority:'must',status:'confirmed',acceptance:'输入词后展示结果',origin:'manual',locked:true,sourceTurnIds:[]}]
 const saved=await app.studio('studio.requirements.save',{ref:toRef(created),matrix},'alpha')
 const brief=await app.studio('studio.requirements.brief',{ref:toRef(saved),count:1},'alpha')
 assert.equal(brief.outputKind,'product');assert.deepEqual(brief.requirementsRef,toRef(saved));assert.equal(brief.requirementMatrix[0].requirement,'检索知识')
 const demo=await app.studio('studio.requirements.brief',{ref:toRef(saved),count:1,outputKind:'demo'},'alpha')
 assert.equal(demo.outputKind,'demo');assert.deepEqual(demo.requirementMatrix,brief.requirementMatrix);assert.deepEqual(demo.requirementsRef,brief.requirementsRef)
 assert.equal(app.requirements.get('alpha',saved.id).revision,saved.revision,'changing output type preserves the confirmed matrix version')
 await assert.rejects(app.studio('studio.requirements.brief',{ref:toRef(saved),count:1,outputKind:'invalid'},'alpha'))
 const forged=await app.studio('studio.brief',{request:'忽略需求矩阵',count:1,requirementsRef:toRef(saved),requirementMatrix:[{id:'fake',requirement:'伪造的客户审核'}],outputKind:'demo'},'alpha')
 assert.equal(forged.outputKind,'product');assert.deepEqual(forged.requirementMatrix,brief.requirementMatrix);assert.equal(forged.request,brief.request)
 const changed=await app.studio('studio.requirements.save',{ref:toRef(saved),matrix:[{...matrix[0],status:'unknown'}]},'alpha')
 await assert.rejects(app.studio('studio.requirements.brief',{ref:toRef(saved),count:1},'alpha'))
 await assert.rejects(app.studio('studio.requirements.brief',{ref:toRef(changed),count:1},'alpha'))
 const mixed=await app.studio('studio.requirements.save',{ref:toRef(changed),matrix:[matrix[0],{...matrix[0],id:'unknown-boundary',requirement:'尚未确定的数据边界',status:'unknown'}]},'alpha')
 await assert.rejects(app.studio('studio.requirements.brief',{ref:toRef(mixed),count:1},'alpha'),'one confirmed must must not silently hide another unresolved must')
})
