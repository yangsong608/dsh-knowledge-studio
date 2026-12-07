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

test('sandboxed component forms handle submission locally and native file controls fit 320px',async t=>{
 const root=mkdtempSync(join(tmpdir(),'component-sandbox-')),app=new Application(root,{autoRebuild:false}),route=managementRoute(capabilities(),app)
 const server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:320,height:900}})
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+(server.address() as any).port
 const failures:string[]=[]
 for(const style of ['clear','soft','dark']){
  await page.goto(base+'/kb-app/component-preview?id=interview&style='+style)
  await page.getByRole('button',{name:'提交本轮回答'}).click()
  if(!(await page.locator('#interview-status').innerText()).includes('已提交 2 题'))failures.push(style+' interview submit')
  await page.goto(base+'/kb-app/component-preview?id=dialog&style='+style)
  await page.locator('[data-role=open]').click();await page.locator('dialog button[value=discard]').click()
  if(await page.locator('dialog').evaluate((d:any)=>d.open))failures.push(style+' dialog confirm')
  await page.goto(base+'/kb-app/component-preview?id=upload&style='+style)
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))failures.push(style+' file input width')
  await page.locator('input[type=file]').setInputFiles({name:'很长的本地参考文件名用于验证窄屏布局不会横向溢出.png',mimeType:'image/png',buffer:Buffer.from('demo')})
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))failures.push(style+' selected filename width')
 }
 assert.deepEqual(failures,[])
})
