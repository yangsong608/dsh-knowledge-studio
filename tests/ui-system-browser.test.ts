import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'

test('design system connects searchable source knowledge, selected visual implementations and project context',async t=>{
 const root=mkdtempSync(join(tmpdir(),'ui-system-browser-')),app=new Application(root,{autoRebuild:false})
 app.flow.project('create',{id:'system',positioning:'多视觉组件选用',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}});app.activateProject('system')
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[]
 page.on('pageerror',e=>errors.push(e.message));t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app#components')
 await page.locator('[data-library-tab=legacy]').click()
 await page.locator('[data-component=checkbox]').click()
 assert.equal(await page.locator('.component-variant iframe').count(),3)
 const frame=page.frameLocator('[data-variant=dark] iframe'),checkbox=frame.getByRole('checkbox').first()
 await frame.locator('html').evaluate(()=>new Promise<void>(resolve=>{if(document.readyState==='complete')resolve();else window.addEventListener('load',()=>resolve(),{once:true})}));
 await checkbox.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));await page.screenshot({animations:'disabled'});
 const checked=await checkbox.isChecked();await checkbox.setChecked(!checked);assert.equal(await checkbox.isChecked(),!checked)
 await page.getByRole('button',{name:'深色专业',exact:true}).click()
 await page.getByRole('button',{name:'选入当前项目',exact:true}).click();await page.locator('#notice').filter({hasText:'已选入当前项目'}).waitFor()
 const adopted=app.kb.store.list('system').cards.find((c:any)=>c.componentId==='checkbox')!
 assert.equal((adopted.componentSpec as any).styleId,'dark')
 assert.match((adopted.componentSpec as any).implementationHtml,/checkbox/)
 await page.locator('[data-component=interview]').click()
 for(const style of ['clear','soft','dark']){
  const form=page.frameLocator('[data-variant='+style+'] iframe')
  await form.locator('html').evaluate(()=>new Promise<void>(resolve=>{if(document.readyState==='complete')resolve();else window.addEventListener('load',()=>resolve(),{once:true})}));
  const submit=form.getByRole('button',{name:'提交本轮回答'});await submit.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));await page.screenshot({animations:'disabled'});await submit.click()
  assert.match(await form.locator('#interview-status').innerText(),/已提交 2 题/)
 }
 await page.locator('[data-library-tab=knowledge]').click()
 assert.ok(await page.locator('.ui-knowledge-category').count()>=13)
 await page.locator('#ui-knowledge-query').fill('对比度')
 assert.ok(await page.locator('.ui-knowledge-entry').count()>0)
 await page.locator('.ui-knowledge-entry').first().click()
 const knowledge=page.locator('#ui-knowledge-detail')
 assert.ok((await knowledge.locator('blockquote').innerText()).length>0)
 assert.match((await knowledge.locator('a').first().getAttribute('href'))!,/^https:\/\//)
 await knowledge.getByRole('button',{name:'用于当前项目',exact:true}).click();await page.locator('#notice').filter({hasText:'已采用该知识'}).waitFor()
 assert.equal(app.flow.assets.current('project','system').refs.length,2)
 await page.locator('#ui-knowledge-query').fill('没有这条规则-48375')
 assert.equal(await page.locator('.ui-knowledge-entry').count(),0)
 assert.equal(await knowledge.locator('h2').count(),0,'empty filter cannot retain an unrelated detail')
 for(const width of [1440,1024,768,390]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
 assert.deepEqual(errors,[])
})
