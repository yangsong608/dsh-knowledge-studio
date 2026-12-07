import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'
import {acceptanceHash} from '../src/host/acceptance.ts'
test('users save a behavior contract with ordinary forms and edits revoke confirmation',async t=>{
 const root=mkdtempSync(join(tmpdir(),'acceptance-ui-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'unused',text:'{}'})}})
 const p=app.flow.project('create',{id:'acceptance',positioning:'知识检索验收',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}});app.activateProject(p.id)
 const session=app.flow.assets.save('requirements',{id:'requirements-acceptance',mode:'demo',projectId:p.id,title:'关键词搜索与空态',turns:[],questions:[],matrix:[{id:'search',dimension:'任务',requirement:'搜索本地知识',priority:'must',status:'confirmed',acceptance:'输入不存在的词后，结果为零并显示暂无结果',sourceTurnIds:[],origin:'manual',locked:true}]},0,undefined,p.id)
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app');await page.locator('[data-view=design]').click();await page.locator('[data-design-step=matrix]').click()
 const row=page.locator('[data-row-id=search]');await row.locator('.matrix-details>summary').click();await row.locator('.acceptance-editor summary').click();await row.getByRole('button',{name:'添加验收场景',exact:true}).click()
 await row.getByLabel('状态或场景名称',{exact:true}).fill('无匹配空态')
 await row.getByRole('button',{name:'添加操作步骤',exact:true}).click()
 let rule=row.locator('.acceptance-rule').first();await rule.getByLabel('执行动作',{exact:true}).selectOption('fill');await rule.getByLabel('按什么定位',{exact:true}).selectOption('label');await rule.getByLabel('界面名称（组件类型可留空表示全部）',{exact:true}).fill('关键词');await rule.getByLabel('填写内容或选项值',{exact:true}).fill('不存在')
 await row.getByRole('button',{name:'添加预期检查',exact:true}).click();rule=row.locator('.acceptance-rule').nth(1);await rule.getByLabel('检查结果',{exact:true}).selectOption('count');await rule.getByLabel('按什么定位',{exact:true}).selectOption('role');await rule.getByLabel('组件类型',{exact:true}).selectOption('listitem');await rule.getByLabel('预期值',{exact:true}).fill('0')
 await row.getByRole('button',{name:'添加预期检查',exact:true}).click();rule=row.locator('.acceptance-rule').nth(2);await rule.getByLabel('界面名称（组件类型可留空表示全部）',{exact:true}).fill('暂无结果')
 await row.locator('.acceptance-approved').check();await page.locator('#save-requirements').click();await page.waitForFunction(()=>document.getElementById('notice')?.textContent?.includes('需求矩阵与问题已保存'))
 const saved=app.requirements.get(p.id,session.id),contract=saved.matrix[0].acceptanceContract
 assert.equal(contract.approved,true);assert.equal(contract.requirementHash,acceptanceHash(saved.matrix[0]));assert.equal(contract.cases[0].steps[0].value,'不存在');assert.equal(contract.cases[0].assertions[0].expected,0)
 const out=process.env.STUDIO_ACCEPTANCE_EVIDENCE
 if(out){mkdirSync(out,{recursive:true});await row.locator('.acceptance-editor').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.screenshot({path:join(out,'01-acceptance-form.png'),fullPage:true});await row.locator('.acceptance-editor').screenshot({path:join(out,'02-contract-detail.png')})}
 await row.locator('.matrix-details').evaluate(e=>(e as HTMLDetailsElement).open=true);await row.locator('.matrix-acceptance').fill('需求已修改，需要重新核对验收');assert.equal(await row.locator('.acceptance-approved').isChecked(),false)
 await page.evaluate(()=>document.getElementById('notice')!.textContent='');await page.locator('#save-requirements').click();await page.waitForFunction(()=>document.getElementById('notice')?.textContent?.includes('需求矩阵与问题已保存'))
 assert.equal(app.requirements.get(p.id,session.id).matrix[0].acceptanceContract.approved,false)
 await page.setViewportSize({width:700,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 if(out){await page.screenshot({path:join(out,'03-contract-needs-review-narrow.png'),fullPage:true});writeFileSync(join(out,'screenshots.json'),JSON.stringify({kind:'real-workbench-form',fixture:'offline isolated requirements; no model generation',viewport:[1440,1000],narrow:[700,1000],contractSaved:true,requirementChangeRevokedApproval:true,errors},null,2))}
 assert.deepEqual(errors,[])
})
