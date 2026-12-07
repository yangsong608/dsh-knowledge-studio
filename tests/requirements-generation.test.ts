import {fixtureContract} from './fixtures/acceptance.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'

const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{margin:32px;font:16px system-ui}main{max-width:1000px}button{background:#2859b8;color:white;padding:16px}</style></head><body><main><h1>知识检索</h1><section data-requirement-id="search"><label for="term">关键词</label><input id="term"><button data-demo-action>检索知识</button><p role="status" data-demo-result hidden>已检索本地知识</p></section></main><script>document.querySelector("[data-demo-action]").onclick=()=>{document.querySelector("[data-demo-result]").hidden=false}</script></body></html>'
test('a confirmed matrix creates a non-table design and demo without inventing an order scenario; changed requirements block selection',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-requirements-generation-')),prompts:string[]=[],app=new Application(root,{autoRebuild:false,agent:{run:async(prompt:string)=>{prompts.push(prompt);return{taskId:'fixture-matrix-ui',text:JSON.stringify({directions:[{title:'知识检索台',rationale:'围绕检索任务',tradeoff:'本地样例演示',html}]})}}}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'search',positioning:'知识检索工具',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}})
 const matrix:any[]=[{id:'search',dimension:'任务',requirement:'关键词检索知识',priority:'must',status:'confirmed',acceptance:'检索后展示本地结果',origin:'manual',locked:true,sourceTurnIds:[]}]
 matrix[0]!.acceptanceContract=fixtureContract(matrix[0])
 const session=app.flow.assets.save('requirements',{id:'requirements-search',mode:'demo',projectId:p.id,title:'检索工具',summary:'知识检索工具',turns:[],questions:[],matrix},0,undefined,p.id)
 const brief=app.flow.assets.save('brief',{id:'brief-search',projectRef:toRef(p),requirementsRef:toRef(session),requirementMatrix:matrix,outputKind:'demo',request:'按确认矩阵生成知识检索工具',count:1,knowledge:[],gaps:[]},0,undefined,p.id)
 assert.deepEqual(brief.requirementsRef,toRef(session));assert.equal(brief.outputKind,'demo')
 const set=await app.visual.design(brief,p.id)
 assert.equal(set.eligible.length,1);assert.equal(set.outputKind,'demo');assert.deepEqual(set.requirementsRef,toRef(session));assert.match(prompts[0]!,/关键词检索知识/)
 assert.doesNotMatch(prompts[0]!,/real populated business table|at least6 rows/)
 assert.deepEqual(set.eligible[0].imageManifest.files.map((f:any)=>f.name),['default.png','state-search-result.png'])
 assert.ok(set.criteria.find((c:any)=>c.kind==='acceptance_case'));assert.equal(set.criteria.some((c:any)=>c.selector==='table'),false)
 const weak=app.flow.assets.save('variants',{...set,criteria:set.criteria.filter((c:any)=>c.kind!=='acceptance_case')},set.revision,undefined,p.id)
 await assert.rejects(app.visual.select({setRef:toRef(weak),candidateId:weak.eligible[0].id,why:'拒绝旧可见性门槛'},p.id),{code:'CANDIDATE_NOT_ELIGIBLE'})
 const rechecked=await app.visual.recheck(toRef(weak),p.id);assert.ok(rechecked.criteria.some((c:any)=>c.kind==='acceptance_case'))
 app.flow.assets.save('requirements',{...session,summary:'更新目标'},session.revision,undefined,p.id)
 await assert.rejects(app.visual.select({setRef:toRef(set),candidateId:set.eligible[0].id,why:'使用过期矩阵'},p.id),{code:'REQUIREMENTS_CHANGED'})
 assert.equal(app.flow.assets.list('selection',p.id).length,0,'stale selection must not leave a selection side effect')
})

test('a legacy matrix with no approved behavioral contract stays unverified and cannot be selected',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-unverified-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'fixture-unverified',text:JSON.stringify({directions:[{title:'错误搜索页',rationale:'只显示反馈',tradeoff:'行为缺失',html}]})})}})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'search',positioning:'搜索',audience:'用户',constraints:{platform:'desktop',entries:4,minWidth:1280},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:0}})
 const matrix=[{id:'search',dimension:'任务',requirement:'搜索',acceptance:'无匹配时结果为零并显示空态，清空后恢复',priority:'must',status:'confirmed',sourceTurnIds:[]}]
 const session=app.flow.assets.save('requirements',{id:'requirements-unverified',projectId:p.id,mode:'demo',title:'搜索',turns:[],questions:[],matrix},0,undefined,p.id)
 const brief=app.flow.assets.save('brief',{id:'brief-unverified',projectRef:toRef(p),requirementsRef:toRef(session),requirementMatrix:matrix,outputKind:'demo',count:1,request:'搜索',knowledge:[],gaps:[]},0,undefined,p.id)
 const set=await app.visual.design(brief,p.id)
 assert.equal(set.eligible.length,0);assert.equal(set.exploratory[0].eligibility,'unverified')
 await assert.rejects(app.visual.select({setRef:toRef(set),candidateId:set.exploratory[0].id,why:'不能把通用反馈当成业务通过'},p.id),{code:'CANDIDATE_NOT_ELIGIBLE'})
})
