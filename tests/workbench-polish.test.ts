import{test}from'node:test'
import assert from'node:assert/strict'
import{createServer}from'node:http'
import{mkdtempSync,rmSync,mkdirSync}from'node:fs'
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

test('workbench aligns paired controls, phone navigation and adaptive panels without masking overflow',async t=>{
 const{page,errors}=await open(t)
 const evidence=process.env.STUDIO_WORKSPACE_EVIDENCE;if(evidence)mkdirSync(evidence,{recursive:true})
 for(const width of[375,768,1440,1920]){
  await page.setViewportSize({width,height:1000})
  for(const panel of['ingest','knowledge','components','design','projects','settings']){
   await page.evaluate(name=>(window as any).view(name),panel);if(panel==='settings')await page.waitForFunction(()=>document.getElementById('settings-version')?.textContent?.startsWith('配置 v'))
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),panel+' overflows at '+width)
   assert.notEqual(await page.evaluate(()=>getComputedStyle(document.body).overflowX),'hidden','do not hide layout errors')
   if(evidence&&[375,1440].includes(width))await page.screenshot({path:join(evidence,panel+'-'+width+'.png'),fullPage:false})
  }
  await page.evaluate(()=>{(window as any).view('design');(window as any).setDesignStep('matrix',false)})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'matrix overflows at '+width)
  if(width===375){const rects=await page.locator('.sidebar nav [data-view]').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}));assert.equal(rects.length,6);assert.equal(new Set(rects.map(r=>Math.round(r.y))).size,2);assert.ok(Math.abs(rects[0]!.w-rects[5]!.w)<1);assert.ok(Math.abs(rects[0]!.x-rects[3]!.x)<1);assert.ok(rects.every(r=>r.h>=42),'touch targets')}
 }
 await page.setViewportSize({width:375,height:1000});await page.evaluate(()=>(window as any).view('ingest'));await page.selectOption('#source-type','douyin')
 const check=await page.locator('#video-audio-authorized').boundingBox(),label=await page.locator('#video-audio-label').boundingBox();assert.ok(check&&label);assert.ok(check.width<=20&&check.height<=20);assert.ok(Math.abs(check.x-label.x)<2,'checkbox aligns before label text');assert.ok(check.y-label.y<8,'checkbox aligns with first text line')
 await page.setViewportSize({width:1440,height:1000});const pair=await page.locator('#source-domain,#source-scope').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));assert.ok(Math.abs(pair[0].y-pair[1].y)<1);assert.ok(Math.abs(pair[0].height-pair[1].height)<1)
 await page.evaluate(()=>(window as any).view('settings'));const footer=await page.locator('main>footer').boundingBox(),settings=await page.locator('[data-panel=settings]').boundingBox();assert.ok(footer&&settings&&footer.y>=settings.y+settings.height-1,'footer follows settings')
 const modelActions=await page.locator('#settings-reload-models,#settings-test-model').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));assert.ok(Math.abs(modelActions[0].y-modelActions[1].y)<1);assert.ok(modelActions[1].x-modelActions[0].right>=8,'model actions have a readable gap');
 await page.locator('[data-settings-tab=skills]').click();await page.locator('#settings-add-skill').click();const enabled=await page.locator('.skill-enabled').last().boundingBox(),enabledLabel=await page.locator('.skill-enabled').last().locator('..').boundingBox();assert.ok(enabled&&enabledLabel&&Math.abs(enabled.x-enabledLabel.x)<2,'checkbox added after text still aligns left')
 assert.deepEqual(errors,[])
})

test('workbench navigation responds with motion and respects reduced motion without losing focus or state',async t=>{
 const{page,errors}=await open(t)
 await page.evaluate(()=>{const w=window as any;w.polishAnimations=[];const original=Element.prototype.animate;Element.prototype.animate=function(...args:any[]){w.polishAnimations.push({target:(this as HTMLElement).dataset.panel||this.id,options:args[1]});return original.apply(this,args as any)}})
 await page.locator('.sidebar [data-view=components]').click();await page.waitForTimeout(50)
 const motion=await page.evaluate(()=>({waapi:(window as any).polishAnimations.length,css:document.getAnimations().filter(a=>a.playState==='running').length,transition:getComputedStyle(document.querySelector('.sidebar [data-view=components]')!).transitionDuration}));assert.ok(motion.waapi>0||motion.css>0||motion.transition.split(',').some(v=>parseFloat(v)>0),'user action has motion')
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(400);await page.evaluate(()=>(window as any).polishAnimations=[])
 await page.locator('.sidebar [data-view=design]').click();await page.locator('[data-design-step=matrix]').click();await page.waitForTimeout(50)
 assert.equal(await page.locator('[data-step-panel=matrix]').isVisible(),true);assert.equal(await page.evaluate(()=>(document.activeElement as HTMLElement)?.dataset.designStep),'matrix','step focus remains stable')
 assert.equal(await page.evaluate(()=>(window as any).polishAnimations.length),0,'reduced motion skips WAAPI')
 assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length),0,'reduced motion has no running animation')
 const durations=await page.locator('.sidebar [data-view=design]').evaluate(el=>getComputedStyle(el).transitionDuration);assert.ok(durations.split(',').every(v=>parseFloat(v)===0))
 await page.evaluate(async()=>{(window as any).setDesignStep('questions',false);await(window as any).refreshRevisions()});assert.equal(await page.locator('[data-step-panel=questions]').isVisible(),true);assert.deepEqual(errors,[])
})
