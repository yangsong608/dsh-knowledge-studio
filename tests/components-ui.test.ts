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
test('visual component cards expose working previews, downloads, searchable specs and real project adoption',async t=>{
 let calls=0;const root=mkdtempSync(join(tmpdir(),'studio-component-ui-')),app=new Application(root,{autoRebuild:false,agent:{run:async(prompt:string)=>{calls++;assert.match(prompt,/componentSpec/);return{taskId:'start-interview',text:JSON.stringify({reply:'先确认目标。',questions:[{text:'首先验证什么？',options:['视觉设计','需求覆盖','交互效果'],reason:'决定输出重点'}],matrix:[],summary:'开始澄清'})}}}})
 app.flow.project('create',{id:'alpha',positioning:'组件设计',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}});app.activateProject('alpha')
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app');assert.equal(await page.locator('[data-view="components"]').count(),1)
 await page.locator('[data-view="components"]').click();await page.locator('[data-library-tab=legacy]').click();assert.equal(await page.locator('.component-tile').count(),32)
 assert.ok(await page.locator('.component-tile img').first().evaluate((i:HTMLImageElement)=>i.complete&&i.naturalWidth>0))
 await page.locator('[data-component="interview"]').click();await page.locator('#component-detail').getByRole('heading',{name:'选项式问答',exact:true}).waitFor();const preview=page.frameLocator('[data-variant=clear] iframe');await preview.locator('html').evaluate(()=>new Promise<void>(resolve=>{if(document.readyState==='complete')resolve();else window.addEventListener('load',()=>resolve(),{once:true})}));await preview.getByRole('radio',{name:/交互路径/}).scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));await page.screenshot({animations:'disabled'});await preview.getByRole('radio',{name:/交互路径/}).check();assert.equal(await preview.getByRole('radio',{name:/交互路径/}).isChecked(),true)
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'下载设计图 SVG',exact:true}).click();assert.match((await download).suggestedFilename(),/interview.*svg$/)
 await page.getByRole('button',{name:'选入当前项目',exact:true}).click();await page.locator('#notice').filter({hasText:'已选入当前项目'}).waitFor();assert.ok(app.flow.assets.current('project','alpha').refs.some((r:any)=>r.id.includes('component-interview')))
 await page.locator('#component-query').fill('校验');assert.ok(await page.locator('.component-tile').count()>=1);assert.equal(await page.locator('[data-component=input]').count(),1)
 await page.locator('[data-view=design]').click();await page.locator('[data-jump=sessions]').click();await page.locator('#requirement-title').fill('选项式设计澄清');await page.getByRole('button',{name:'新建需求会话',exact:true}).click();assert.equal(await page.locator('#ask-questions').count(),1);await page.locator('#ask-questions').click();await page.locator('.question-card').filter({hasText:'首先验证什么'}).waitFor();assert.equal(calls,1);assert.equal(await page.locator('#chat-input').inputValue(),'','starting questions must not require a free-text chat prompt');assert.equal(await page.locator('.question-card .option-chip').count(),3)
 for(const width of [1440,1280,1000,700]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
 assert.deepEqual(errors,[])
})
