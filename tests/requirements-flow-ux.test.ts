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

test('confirm and continue saves once, shows a readable plan, and routes unanswered questions back before confirmation',async t=>{
 const root=mkdtempSync(join(tmpdir(),'requirements-flow-ux-'))
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>{throw Error('no generation authorized by this test')}}})
 const p=app.flow.project('create',{id:'guided',positioning:'健康首页设计',audience:'普通用户',constraints:{platform:'desktop',entries:4,minWidth:320,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}});app.activateProject(p.id)
 await app.designLibrary.save({platform:'pc',expectedRevision:0,selectionOrigin:'engineering-example',directions:app.designLibrary.catalog().themes.filter(t=>t.platform==='pc').slice(0,2).map(t=>({themeId:t.id}))},'guided')
 const create=(id:string,questions:any[])=>app.flow.assets.save('requirements',{id,projectId:p.id,title:id,mode:'ui',turns:[{id:'turn-user',role:'user',text:'按截图设计健康首页'}],questions,matrix:[{id:'home',dimension:'页面',requirement:'展示评分90与今日健康指标',acceptance:'血氧暂无测量，不编造数值',priority:'must',status:'proposed',sourceTurnIds:[],needsReview:true}]},0,undefined,p.id)
 const ready=create('requirements-ready',[]),pending=create('requirements-pending',[{id:'q-visual',text:'四套视觉怎样区分？',options:['排版不同','密度不同'],status:'open',version:1}])
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath}),page=await browser.newPage({viewport:{width:1440,height:1000}})
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app#design')
 await page.locator('[data-jump=sessions]').click();await page.getByRole('button',{name:'requirements-pending',exact:true}).click();await page.locator('[data-design-step=matrix]').click()
 assert.equal(await page.getByRole('button',{name:'确认并继续',exact:true}).count(),1,'one explicit action must confirm, persist and advance')
 await page.getByRole('button',{name:'确认并继续',exact:true}).click()
 await page.waitForFunction(()=>document.querySelector('[data-step-panel=questions]')?.getAttribute('hidden')===null)
 assert.match(await page.locator('#questions-guidance').innerText(),/还有 1 个问题/)
 assert.equal(app.requirements.get(p.id,pending.id).matrix[0].status,'proposed','an unanswered question must not be silently confirmed')
 assert.equal(app.flow.assets.list('brief',p.id).length,0)
 const out=process.env.STUDIO_FLOW_UX_EVIDENCE
 if(out){mkdirSync(out,{recursive:true});await page.screenshot({path:join(out,'01-answer-required.png'),fullPage:true})}
 await page.locator('[data-jump=sessions]').click();await page.getByRole('button',{name:'requirements-ready',exact:true}).click();await page.locator('[data-design-step=matrix]').click()
 await page.getByRole('button',{name:'确认并继续',exact:true}).click()
 await page.locator('[data-step-panel=output]').waitFor({state:'visible'})
 const saved=app.requirements.get(p.id,ready.id)
 assert.equal(saved.matrix[0].status,'confirmed');assert.equal(saved.matrix[0].needsReview,false)
 assert.equal(app.flow.assets.list('brief',p.id).length,1)
 assert.equal(app.flow.assets.list('variants',p.id).length,0,'continuing must not trigger a model generation')
 const plan=page.locator('#requirements-basis')
 assert.equal(await plan.getByRole('heading',{name:'本次设计计划',exact:true}).count(),1)
 assert.match(await plan.innerText(),/展示评分90与今日健康指标/)
 assert.match(await plan.innerText(),/血氧暂无测量，不编造数值/)
 assert.match(await plan.innerText(),/参考知识与组件/)
 assert.match(await plan.innerText(),/本批生成 2 套方案/)
 assert.equal(app.flow.assets.list('brief',p.id)[0]!.count,2)
 assert.equal(await plan.locator('details').getByText(/requirements-ready/).isVisible(),false,'internal IDs belong in collapsed source records')
 assert.equal(await page.getByRole('button',{name:'生成UI 设计',exact:true}).isVisible(),true)
 if(out)await page.screenshot({path:join(out,'02-readable-plan.png'),fullPage:true})
 await page.setViewportSize({width:390,height:844});await page.locator('[data-design-step=matrix]').click()
 const action=page.getByRole('button',{name:'确认并继续',exact:true});await action.scrollIntoViewIfNeeded()
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 if(out){await page.screenshot({path:join(out,'03-mobile-confirm.png'),fullPage:true});writeFileSync(join(out,'verification.json'),JSON.stringify({explicitConfirmSavesAndPrepares:true,pendingAnswersBlock:true,readablePlan:true,technicalRecordsCollapsed:true,noModelStarted:true,narrowWidth:390},null,2))}
})
