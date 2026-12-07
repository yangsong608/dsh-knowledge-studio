import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'
import {draft} from './fixtures.ts'
test('workbench exposes five ordinary user flows and preserves the active view on reload',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-workbench-')),app=new Application(root),route=managementRoute(capabilities(),app)
 const server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}})
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message))
 const snapshot=await app.kb.snapshot({type:'text',text:'# 导航依据\n入口较多时使用侧栏，入口较少时使用顶栏。\n这里保留原始论据。'})
 app.kb.write({cardDraft:draft({evidence:[{snapshotId:snapshot.id,locator:{kind:'lines',value:'2-2'}}]}),expectedRevision:0,operationId:'workbench-evidence'})
 const tokens={background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui',motion:100}
 for(const id of ['alpha','beta'])app.flow.project('create',{id,positioning:id,audience:'设计者',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:['保留必需出处'],customRule:'必须保留'},tokens})
 const privateSource=await app.kb.snapshot({type:'text',text:'私有证据ABC\n仅项目alpha可见'},'alpha')
 app.kb.write({cardDraft:draft({id:'alpha-private',title:'项目A私有知识',body:'项目A私有主张ABC',scope:'project',projectId:'alpha',evidence:[{snapshotId:privateSource.id,locator:{kind:'lines',value:'1-2'}}]}),project:'alpha',expectedRevision:0,operationId:'private-ui'})
 app.activateProject('alpha')
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app')
 for(const name of ['收集参考','知识库','主题与组件','需求与设计','项目'])assert.equal(await page.getByRole('navigation').getByRole('button',{name,exact:true}).count(),1)
 await page.getByRole('button',{name:'知识库',exact:true}).click();await page.reload();await page.locator('[data-panel=knowledge]').waitFor({state:'visible'})
 assert.equal(await page.locator('[data-panel=knowledge]').getByRole('heading',{name:'找到适用的结论',exact:true}).count(),1)
 await page.getByRole('button',{name:'导航结构',exact:true}).click()
 for(const width of [1440,1280]){
  await page.setViewportSize({width,height:1000})
  const claim=await page.locator('#card-detail .knowledge-reading').first().boundingBox(),evidence=await page.locator('.card-evidence mark').boundingBox()
  assert.ok(claim&&evidence,'claim and anchored original text must both be rendered')
  assert.ok(evidence.x>claim.x+claim.width,'original evidence is alongside the editable knowledge')
  assert.ok(evidence.y>=0&&evidence.y+evidence.height<=1000,'anchored evidence is visible without scrolling the page')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 }
 await page.locator('#project-select').selectOption('alpha');await page.getByRole('button',{name:'浏览全部',exact:true}).click();
 await page.getByRole('button',{name:'项目A私有知识',exact:true}).click();await page.locator('.card-evidence').filter({hasText:'私有证据ABC'}).waitFor()
 await page.locator('#project-select').selectOption('beta');await page.waitForFunction(()=>(document.getElementById('positioning') as HTMLInputElement).value==='beta');await page.locator('#cards').getByRole('button',{name:'导航结构',exact:true}).waitFor()
 assert.doesNotMatch(await page.locator('#card-detail').innerText(),/项目A私有|私有证据ABC/)
 await page.getByRole('navigation').getByRole('button',{name:'项目',exact:true}).click();await page.locator('#edit-project').click();await page.locator('#positioning').fill('beta 修订')
 await page.getByRole('button',{name:'保存项目',exact:true}).click();await page.waitForFunction(()=>!!document.getElementById('notice')?.textContent);assert.equal(await page.locator('#notice').textContent(),'项目已保存，可以开始设计。')
 assert.deepEqual(app.flow.assets.current('project','beta').constraints.hard,['保留必需出处']);assert.equal(app.flow.assets.current('project','beta').constraints.customRule,'必须保留')
 // An old private response that arrives after the switch must not restore old content.
 await page.locator('#project-select').selectOption('alpha');await page.waitForFunction(()=>(document.getElementById('positioning') as HTMLInputElement).value==='alpha')
 await page.getByRole('navigation').getByRole('button',{name:'知识库',exact:true}).click()
 let release!:()=>void,arrived!:()=>void;const gate=new Promise<void>(r=>release=r),received=new Promise<void>(r=>arrived=r)
 await page.route('**/kb-app/api',async route=>{const data=route.request().postDataJSON();if(data.action==='studio.card'&&data.args.ref.id==='alpha-private'){const response=await route.fetch();arrived();await gate;await route.fulfill({response})}else await route.continue()})
 await page.getByRole('button',{name:'项目A私有知识',exact:true}).click();await received
 await page.locator('#project-select').selectOption('beta');await page.waitForFunction(()=>(document.getElementById('positioning') as HTMLInputElement).value==='beta 修订')
 const completed=page.waitForResponse(r=>r.url().endsWith('/kb-app/api')&&r.request().postDataJSON()?.action==='studio.card');release();await completed
 await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 assert.doesNotMatch(await page.locator('#card-detail').innerText(),/项目A私有|私有证据ABC/)
 assert.deepEqual(errors,[])
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
})
