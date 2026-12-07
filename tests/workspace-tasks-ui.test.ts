import{test}from'node:test'
import assert from'node:assert/strict'
import{createServer}from'node:http'
import{mkdtempSync,rmSync}from'node:fs'
import{tmpdir}from'node:os'
import{join}from'node:path'
import{chromium}from'playwright'
import{Application}from'../src/host/application.ts'
import{managementRoute}from'../src/host/routes.ts'
import{capabilities}from'../src/host/capabilities.ts'

async function open(t:any){
 const root=mkdtempSync(join(tmpdir(),'studio-polish-')),app=new Application(root,{autoRebuild:false})
 app.flow.project('create',{id:'polish',positioning:'设计知识工作台',audience:'设计者',constraints:{platform:'desktop',entries:4,minWidth:1280},tokens:{background:'#f5f3fa',surface:'#ffffff',text:'#292438',accent:'#7151a5',spacing:16,radius:8,font:'system-ui',motion:100}});app.activateProject('polish')
 const session=app.flow.assets.save('requirements',{id:'requirements-polish',projectId:'polish',title:'界面优化',mode:'ui',turns:[],summary:'',matrix:[{id:'ui-1',dimension:'使用目标',requirement:'在不同屏幕下查阅知识并保留来源',priority:'must',status:'proposed',acceptance:'手机和桌面都可操作',origin:'manual',locked:true,sourceTurnIds:[]}],questions:[{id:'question-polish',text:'更希望怎样浏览参考？',options:['按方向筛选','按任务检索'],reason:'确定浏览方式',status:'open'}]},0,undefined,'polish')
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await b.newPage({viewport:{width:1440,height:1000}}),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000)
 t.after(async()=>{await b.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address()as any).port+'/kb-app');await page.waitForFunction(()=>(document.getElementById('project-select')as HTMLSelectElement)?.value==='polish'&&document.getElementById('busy')?.textContent==='');await page.evaluate(async id=>{await(window as any).loadRequirement(id)},session.id)
 return{page,errors}
}

test('task-oriented workspaces separate actions, retain drafts and show project entry points',async t=>{
 const {page,errors}=await open(t)
 await page.evaluate(()=>(window as any).view('ingest'))
 assert.equal(await page.locator('#source-form').isVisible(),true)
 assert.equal(await page.locator('#discovery-form').isVisible(),false)
 await page.locator('#source-input').fill('https://example.com/reference')
 await page.locator('[data-collect-tab=discover]').click()
 assert.equal(await page.locator('#source-form').isVisible(),false)
 await page.locator('#discovery-directions').fill('组件交互')
 await page.locator('[data-collect-tab=add]').click()
 assert.equal(await page.locator('#source-input').inputValue(),'https://example.com/reference')
 await page.locator('[data-collect-tab=discover]').click()
 assert.equal(await page.locator('#discovery-directions').inputValue(),'组件交互')
 await page.evaluate(()=>(window as any).view('settings'))
 await page.waitForFunction(()=>document.getElementById('settings-version')?.textContent?.startsWith('配置 v'))
 assert.equal(await page.locator('#settings-text-model').isVisible(),true)
 assert.equal(await page.locator('#settings-video-provider').isVisible(),false)
 await page.locator('[data-settings-tab=skills]').click()
 const skillCount=await page.locator('#settings-skills .skill-row').count()
 await page.locator('#settings-add-skill').click()
 await page.evaluate(()=>(window as any).view('knowledge'));await page.evaluate(()=>(window as any).view('settings'));
 assert.equal(await page.locator('#settings-skills .skill-row').count(),skillCount+1,'adding a row is an unsaved edit even before typing')
 await page.locator('[data-settings-tab=video]').click()
 assert.equal(await page.locator('#settings-video-provider').isVisible(),true)
 await page.locator('#settings-video-model').fill('unsaved-model')
 await page.locator('[data-settings-tab=text]').click()
 await page.locator('[data-settings-tab=video]').click()
 await page.evaluate(()=>(window as any).view('knowledge'));await page.evaluate(()=>(window as any).view('settings'));
 assert.equal(await page.locator('#settings-video-model').inputValue(),'unsaved-model')
 await page.evaluate(()=>(window as any).view('projects'))
 assert.match(await page.locator('#project-directory').innerText(),/设计知识工作台/)
 assert.equal(await page.locator('#project-form').isVisible(),false)
 await page.locator('#edit-project').click()
 assert.equal(await page.locator('#project-form').isVisible(),true)
 await page.evaluate(()=>(window as any).view('design'))
 assert.equal(await page.locator('#history-panel').getAttribute('open'),null)
 assert.equal(await page.locator('.compose-actions button:not([hidden])').count(),1)
 assert.deepEqual(errors,[])
})
