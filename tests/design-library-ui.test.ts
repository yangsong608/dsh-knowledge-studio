import {test} from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'

test('a user can browse PC and APP themes, combine four directions and preserve choices after reload',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-library-ui-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>{throw Error('UI browsing must not silently call a model')}}})
 app.flow.project('create',{id:'alpha',positioning:'主题组件验证',audience:'设计用户',constraints:{platform:'desktop',entries:4,minWidth:320,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#345',spacing:16,radius:8,font:'system-ui',motion:0}});app.activateProject('alpha')
 app.flow.project('create',{id:'beta',positioning:'另一个项目',audience:'设计用户',constraints:{platform:'desktop',entries:4,minWidth:320,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#345',spacing:16,radius:8,font:'system-ui',motion:0}});app.flow.assets.save('ui-reference',{id:'ui-reference-alpha-private',platform:'app',status:'failed',source:{kind:'image',fileName:'Alpha私有参考'},message:'工程失败记录，不调用模型'},0,undefined,'alpha')
 const refHTML='<!doctype html><html><body><button onclick="this.textContent=String(Number(this.textContent)+1)">0</button></body></html>';app.flow.assets.save('ui-reference',{id:'ui-reference-alpha-ready',platform:'app',status:'review',source:{kind:'image',fileName:'可操作参考'},result:{name:'保留交互状态',componentId:'button',observations:['测试观察'],uncertainties:[],implementationHtml:refHTML,implementationHash:createHash('sha256').update(refHTML).digest('hex')}},0,undefined,'alpha');
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath});t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));app.close();rmSync(root,{recursive:true,force:true})})
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const origin='http://127.0.0.1:'+(server.address() as any).port
 const evidence=process.env.STUDIO_LIBRARY_EVIDENCE;if(evidence)mkdirSync(evidence,{recursive:true})
 const shot=async(name:string)=>{await page.evaluate(()=>window.scrollTo(0,0));if(evidence)await page.screenshot({path:join(evidence,name+'.png'),fullPage:true,animations:'disabled'})}
 await page.goto(origin+'/kb-app#components');await page.locator('#library-count').filter({hasText:'PC 36'}).waitFor();assert.equal(await page.locator('.library-theme-card').count(),12);await shot('batch1-pc-themes')
 await page.getByRole('button',{name:'APP 移动端',exact:true}).click();await page.locator('#library-count').filter({hasText:'APP 72'}).waitFor();await shot('batch1-app-themes')
 await page.getByRole('button',{name:'查看主题与组件',exact:true}).first().click();await page.locator('#library-theme-dialog iframe').first().waitFor();assert.ok(await page.locator('#library-theme-dialog iframe').count()>=4);await shot('batch1-theme-components')
 await page.getByRole('button',{name:'关闭主题详情'}).click()
 for(let i=0;i<4;i++)await page.locator('.library-theme-card').nth(i).getByRole('button',{name:'加入方案',exact:true}).click()
 await page.locator('[data-library-tab="recipes"]').click();await page.locator('#library-component-name').filter({hasText:'进度'}).waitFor();assert.equal(await page.locator('#library-recipe-grid iframe').count(),3);await page.frameLocator('iframe[src*="recipeId=runner"]').locator('[data-runner-icon]').waitFor();await shot('batch2-progress-three-expressions')
 const ringFrame=page.frameLocator('iframe[src*="recipeId=ring"]');await ringFrame.getByRole('slider').fill('71');await page.evaluate(async()=>{await (window as any).refresh()});assert.equal(await ringFrame.getByRole('slider').inputValue(),'71','background refresh must preserve interactive previews');
 const ring=page.locator('#library-recipe-grid .library-example').filter({has:page.locator('iframe[src*="recipeId=ring"]')});await ring.getByRole('button',{name:'加入当前方案'}).click()
 await page.locator('#library-component-list').getByRole('button',{name:'信息卡片',exact:true}).click();await shot('batch2-card-three-expressions')
 await page.locator('[data-library-tab="plan"]').click();assert.equal(await page.locator('.library-plan-card').count(),4);await page.getByRole('button',{name:'保存并用于设计',exact:true}).click();await page.locator('#library-save-hint').filter({hasText:'已保存'}).waitFor();await shot('batch3-four-direction-plan')
 let releaseSave!:()=>void,arrivedSave!:()=>void;const gateSave=new Promise<void>(r=>releaseSave=r),seenSave=new Promise<void>(r=>arrivedSave=r);let holdSave=true;
 await page.route('**/kb-app/api',async route=>{const data=route.request().postDataJSON();if(holdSave&&data.action==='studio.library.save'){holdSave=false;const response=await route.fetch();arrivedSave();await gateSave;await route.fulfill({response})}else await route.continue()});
 try {
  const firstRegion=page.locator('.library-plan-card').first().locator('input').first();await firstRegion.fill('提交时区域');await page.getByRole('button',{name:'保存并用于设计',exact:true}).click();await seenSave;await firstRegion.fill('保存期间的新修改');releaseSave();await page.locator('#library-save-hint').filter({hasText:'有未保存'}).waitFor();assert.equal(app.designLibrary.plan('alpha').directions[0].components[0].region,'提交时区域');assert.equal(await firstRegion.inputValue(),'保存期间的新修改');await page.getByRole('button',{name:'保存并用于设计',exact:true}).click();await page.locator('#library-save-hint').filter({hasText:'已保存'}).waitFor();
 } finally { releaseSave();await page.unrouteAll({behavior:'wait'}) }
 const plan=app.designLibrary.plan('alpha');assert.equal(plan.directions.length,4);assert.equal(plan.directions[3].components.find((c:any)=>c.componentId==='progress').recipeId,'ring')
 await page.reload();await page.locator('#library-plan-count').filter({hasText:'4'}).waitFor();await page.locator('[data-library-tab="plan"]').click();assert.equal(await page.locator('.library-plan-card').count(),4)
 await page.getByRole('button',{name:'前往需求与设计',exact:true}).click();assert.match(await page.locator('#design-choice-text').innerText(),/已选择 4 套 APP/);await shot('batch3-design-choice-summary')
 await page.getByRole('button',{name:'选择主题与组件',exact:true}).click();await page.locator('[data-library-tab="references"]').click();await page.locator('#library-reference-kind').selectOption('image');await page.locator('#library-reference-image').waitFor({state:'visible'});await shot('batch3-image-reference-entry')
 const referenceFrame=page.frameLocator('iframe[title="保留交互状态重建预览"]');await referenceFrame.getByRole('button',{name:'0',exact:true}).click();await page.locator('#library-reference-refresh').click();assert.equal(await referenceFrame.getByRole('button').innerText(),'1','unchanged reference iframe must keep its state during record refresh');assert.match(await page.locator('#library-references').innerText(),/Alpha私有参考/);await page.locator('#project-select').selectOption('beta');await page.waitForFunction(()=>!document.querySelector('#library-references')?.textContent?.includes('Alpha私有参考'));assert.equal(await page.locator('#library-plan-count').innerText(),'0');await page.locator('#project-select').selectOption('alpha');await page.locator('#library-plan-count').filter({hasText:'4'}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.locator('[data-library-tab="themes"]').click();await shot('batch3-mobile-library');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 assert.deepEqual(errors,[])
})
