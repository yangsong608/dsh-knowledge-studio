import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'
import {toRef} from '../src/host/workflow.ts'

test('revision workspace sends explicit partial feedback, keeps typing on refresh, and selects impacted rebuilds',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-revision-ui-'))
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'unused-ui-fixture',text:'{}'})}})
 const p=app.flow.project('create',{id:'revision-ui',positioning:'知识检索设计',audience:'设计师',constraints:{platform:'desktop',entries:3,minWidth:1280},tokens:{background:'#ffffff',surface:'#ffffff',text:'#222222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:100}})
 const matrix=[{id:'r1',dimension:'目标',requirement:'展示可查阅的知识',priority:'must',status:'confirmed',acceptance:'知识可查看',origin:'manual',locked:true,sourceTurnIds:[]},{id:'excluded',dimension:'边界',requirement:'本期不做多人协作',priority:'should',status:'rejected',needsReview:false,acceptance:'明确排除',origin:'manual',locked:true,sourceTurnIds:[]}]
 const session=app.flow.assets.save('requirements',{id:'requirements-revision-ui',projectId:p.id,title:'检索体验',mode:'product',summary:'知识检索',turns:[],questions:[],matrix},0,undefined,p.id)
 app.activateProject(p.id)
 const source={kind:'product',ref:{id:'product-original',revision:1,contentHash:'a'.repeat(64)}}
 const target={...source,label:'知识检索产品方案',title:'知识检索产品方案',requirementsRef:toRef(session),partIds:[{id:'section:0',label:'核心检索流程'},{id:'section:1',label:'知识详情'}],compatibility:{applicable:true,reasons:[]}}
 const requests:any[]=[],jobs:any[]=[],outputRequests:any[]=[]
 const original=app.studio.bind(app)
 app.studio=async(action:string,args:any={},project?:string)=>{
  if(action==='studio.revisions.output'){outputRequests.push(structuredClone(args));return{kind:args.source.kind,ref:args.source.ref,asset:{...args.source.ref,document:{title:'修订前的方案',overview:'这是精确历史版本的内容'},markdown:'这是精确历史版本的内容'},readOnly:true,isCurrent:false,compatibility:{applicable:false}}}
  if(action==='studio.revisions.targets')return{targets:[target,...['晨笺','观测台','卷宗'].map((label,i)=>({kind:'variants',label,ref:{id:'design-'+i,revision:1,contentHash:String(i).repeat(64)},compatibility:{applicable:false}}))]}
  if(action==='studio.revisions.list')return{jobs}
  if(action==='studio.revisions.impact')return{requirementsRef:toRef(session),changes:{changed:[{id:'r1'}]},impacts:[{...target,affected:true,canRedo:true,reason:'r1 已修改'}]}
  if(action==='studio.revisions.redo'){requests.push(structuredClone(args));return{id:'revision-batch',mode:'redo',status:'running'}}
  if(action==='studio.revisions.start'){requests.push(structuredClone(args));const j={id:'revision-fixture-'+requests.length,status:'completed',message:args.message,messageText:'修改完成',source:args.source,turns:[{role:'user',text:args.message}],scope:args.scope,partIds:args.partIds??[],createdAt:new Date().toISOString(),resultRefs:[{...source.ref,id:'product-updated',revision:2}]};jobs.push(j);return j}
  if(action==='studio.drama.list')return{plans:[{id:'drama-ui',revision:2,contentHash:'f'.repeat(64),requirementsRef:toRef(session),compatibility:{applicable:true},totalSeconds:10,document:{title:'灯',logline:'留灯',aspectRatio:'9:16',shots:[]},documents:{}}],videos:[{id:'video-old',planRef:{id:'drama-ui',revision:1,contentHash:'a'.repeat(64)},requirementsRef:toRef(session),compatibility:{applicable:true},planStatus:{current:false,planRef:{id:'drama-ui',revision:1,contentHash:'a'.repeat(64)},currentPlanRef:{id:'drama-ui',revision:2,contentHash:'f'.repeat(64)},label:'历史计划版本 v1'}}],jobs:[]}
  return original(action,args,project)
 }
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res))
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[]
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app')
 await page.getByRole('navigation').getByRole('button',{name:'需求与设计',exact:true}).click()
 await page.evaluate(async id=>{await (window as any).loadRequirement(id);(window as any).setDesignStep('output',false)},session.id)
 await page.locator('#revision-target option').filter({hasText:'知识检索产品方案'}).waitFor({state:'attached',timeout:5000})
 assert.equal(await page.locator('#design-output-library .output-package').count(),3,'all design packages must have direct read entries')
 assert.match(await page.locator('#design-output-library').innerText(),/历史/)
 if(process.env.STUDIO_LIBRARY_EVIDENCE){mkdirSync(process.env.STUDIO_LIBRARY_EVIDENCE,{recursive:true});await page.locator('#design-output-library').screenshot({path:join(process.env.STUDIO_LIBRARY_EVIDENCE,'all-designs.png')})}
 await page.locator('#design-output-library .output-package').nth(1).click()
 await page.waitForFunction(()=>document.querySelector('#output-preview h3')?.textContent==='观测台')
 assert.equal(outputRequests.at(-1).source.ref.id,'design-1','view selected package rather than latest package')
 assert.equal(requests.length,0,'viewing never generates or edits outputs')
 await page.locator('#open-revision-workspace').click();await page.locator('#revision-target').selectOption({label:'产品方案 · 知识检索产品方案 · v1'})
 await page.getByRole('checkbox',{name:'核心检索流程',exact:true}).check()
 await page.locator('#revision-message').fill('只把检索流程的文字写得更易懂，保留知识详情。')
 await page.locator('#revision-message').evaluate((e:any)=>{e.focus();e.setSelectionRange(6,6)})
 await page.evaluate(async()=>{await (window as any).refreshRevisions()})
 assert.equal(await page.locator('#revision-message').evaluate((e:any)=>e.selectionStart),6,'background refresh preserves the edit position')
 assert.match(await page.locator('#revision-message').inputValue(),/保留知识详情/)
 assert.equal(await page.getByRole('checkbox',{name:'核心检索流程',exact:true}).isChecked(),true)
 await page.locator('#revision-send').click()
 await page.waitForFunction(()=>document.querySelector('#revision-history')?.textContent?.includes('修改完成'))
 assert.equal(requests.length,1);assert.equal(requests[0].scope,'partial');assert.deepEqual(requests[0].partIds,['section:0']);assert.deepEqual(requests[0].source,source);assert.deepEqual(requests[0].requirementsRef,toRef(session))
 await page.locator('#revision-redo-tab').click();await page.locator('#revision-impact-check').click()
 await page.locator('#revision-impact-targets input[type=checkbox]').waitFor()
 await page.locator('#revision-impact-none').click();await page.locator('#revision-redo-submit').click();assert.equal(requests.length,1,'no implicit rebuild when nothing selected')
 await page.locator('#revision-impact-all').click();await page.locator('#revision-redo-message').fill('采用修复后的知识查阅要求。');await page.locator('#revision-redo-submit').click()
 await page.waitForFunction(()=>document.querySelector('#revision-impact-state')?.textContent?.includes('已提交'))
 assert.equal(requests.length,2);assert.deepEqual(requests[1].targets,[source]);assert.deepEqual(requests[1].requirementsRef,toRef(session))
 jobs.push({id:'revision-failed',status:'failed',source,scope:'partial',partIds:['section:1'],turns:[{role:'user',text:'仅调整检索区域说明'}],error:{code:'REVISION_SCOPE_MISMATCH'},createdAt:new Date().toISOString()})
 jobs.push({id:'revision-partial',status:'completed',mode:'redo',source:null,targets:[source],results:[{target:source,status:'completed',resultRefs:[{...source.ref,id:'product-partial',revision:2}]}],failed:[{kind:'product',ref:source.ref,error:{code:'PRODUCT_REDO_FAILED'}}],createdAt:new Date().toISOString()})
 await page.evaluate(async()=>{await (window as any).refreshRevisions()});await page.locator('.revision-task-history summary').click();await page.getByRole('button',{name:'带着原意见继续修改'}).click();await page.waitForFunction(()=> (document.querySelector('#revision-message') as HTMLTextAreaElement)?.value==='仅调整检索区域说明');assert.equal(await page.locator('#revision-message').inputValue(),'仅调整检索区域说明');assert.equal(requests.length,2,'opening failed feedback never resubmits it');assert.equal(await page.getByRole('checkbox',{name:'知识详情',exact:true}).isChecked(),true);assert.equal(await page.getByRole('checkbox',{name:'核心检索流程',exact:true}).isChecked(),false)
 assert.equal(await page.getByRole('button',{name:'重试未完成的重做项'}).count(),1,'partially completed redo keeps a retry entry')
 await page.getByRole('button',{name:'查看修改前的成果',exact:true}).first().click();await page.locator('#revision-output-dialog[open]').waitFor();assert.deepEqual(outputRequests.at(-1),{source});assert.match(await page.locator('#revision-output-body').innerText(),/精确历史版本/);assert.match(await page.locator('#revision-output-title').innerText(),/v1/);assert.equal(await page.locator('#revision-output-body pre').count(),0,'product history uses the readable document layout');await page.locator('#revision-output-close').click();
 await page.evaluate(async()=>{await (window as any).refreshDrama()})
 await page.waitForFunction(()=>document.querySelector('#drama-list')?.textContent?.includes('历史计划版本'))
 await page.setViewportSize({width:700,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 assert.deepEqual(errors,[])
})
