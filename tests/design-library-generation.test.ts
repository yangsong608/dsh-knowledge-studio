import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import {toRef} from '../src/host/workflow.ts'
import {fixtureContract} from './fixtures/acceptance.ts'

test('two APP choices reach their own generation prompts, use APP layout measurement, and survive a single-candidate revision gate',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-choice-generation-'));let turn=0;const generated:string[]=[];let plan:any
 const app=new Application(root,{autoRebuild:false,agent:{run:async(prompt:string)=>{
  if(prompt.startsWith('REVISION_VARIANTS：'))return{taskId:'fixture-bad-revision',text:JSON.stringify({html:generated[0]!.replace(/<svg[\s\S]*?<\/svg>/,'<progress max="100" value="42">42%</progress>'),summary:'错误地换为横轴'})}
  const index=turn++,d=plan.directions[index];assert.match(prompt,new RegExp(d.themeId));assert.match(prompt,new RegExp('data-ui-region'));assert.ok(prompt.includes(d.components[0].recipeId))
  const shape=index===0?'<svg width="180" height="180" role="progressbar" aria-label="完成度" aria-valuenow="42"><circle cx="90" cy="90" r="60" fill="none" stroke="var(--accent)" stroke-width="10"/></svg>':'<div role="progressbar" aria-label="完成度" aria-valuenow="42" style="position:relative;width:240px;height:64px;border-bottom:4px solid var(--accent)"><svg data-runner width="32" height="32" style="position:absolute;left:42%;top:0" viewBox="0 0 24 24"><path d="M12 2v10l-5 9m5-9 6 9M7 8h10" stroke="var(--accent)" fill="none"/></svg></div>'
  const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:${d.theme.tokens.canvas};color:${d.theme.tokens.text};--accent:${d.theme.tokens.accent};font:16px system-ui}main{padding:20px}section{margin-top:${index===0?'10':'230'}px}button{padding:12px;background:var(--accent);color:${d.theme.tokens.surface};border:0}</style></head><body><main><h1>任务进度</h1><section data-requirement-id="progress" data-ui-region="目标进度" data-ui-component="progress" data-ui-recipe="${d.components[0].recipeId}">${shape}<p>42%</p><button data-demo-action>增加进度</button><p role="status" data-demo-result hidden>进度已更新</p></section></main><script>document.querySelector('button').onclick=()=>{document.querySelector('[data-demo-result]').hidden=false;document.querySelector('[role=progressbar]').setAttribute('aria-valuenow','52');const icon=document.querySelector('[data-runner]');if(icon)icon.style.left='52%'}</script></body></html>`
  generated.push(html);return{taskId:'fixture-direction-'+index,text:JSON.stringify({directions:[{title:'工程方向 '+index,rationale:'使用冻结的选择',tradeoff:'工程样例',html}]})}
 }}});t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 const p=app.flow.project('create',{id:'alpha',positioning:'组件绑定工程验证',audience:'实施方',constraints:{platform:'desktop',entries:2,minWidth:320,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#345',spacing:16,radius:8,font:'system-ui',motion:0}})
 plan=await app.designLibrary.save({platform:'app',expectedRevision:0,selectionOrigin:'engineering-example',directions:app.designLibrary.catalog().themes.filter(t=>t.platform==='app').slice(0,2).map((t,i)=>({themeId:t.id,components:[{componentId:'progress',recipeId:i?'runner':'ring',region:'目标进度'}]}))},p.id)
 const row:any={id:'progress',dimension:'交互',requirement:'显示进度，点击增加进度后显示反馈',acceptance:'点击增加进度后反馈可见',status:'confirmed',priority:'must',sourceTurnIds:[]};row.acceptanceContract=fixtureContract(row,'增加进度')
 const session=app.flow.assets.save('requirements',{id:'requirements-engineering',projectId:p.id,mode:'ui',title:'工程',turns:[],questions:[],matrix:[row]},0,undefined,p.id),brief=app.experience.briefFromRequirements(toRef(session),p.id,'ui',2)
 const set=await app.visual.design(brief,p.id);assert.equal(set.eligible.length,2);assert.equal(set.viewports[0].width,390);assert.equal(set.uiChoiceEvidence.every((e:any)=>e.passed),true);assert.ok(set.layoutComparisons[0].distance>=.06)
 await assert.rejects(app.visual.reviseVariants({setRef:toRef(set),requirementsRef:toRef(session),message:'工程回归：不能丢失圆环结构',selections:[{candidateId:'direction-1',whole:true}]},p.id),{code:'UI_DESIGN_CHOICES_NOT_APPLIED'})
 assert.equal(app.flow.assets.list('variants',p.id).length,1,'rejected revision cannot publish new candidates')
})
