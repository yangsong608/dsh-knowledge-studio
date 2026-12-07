import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'
import {toRef} from '../src/host/workflow.ts'

test('workbench exposes bound design and implementation images; screenshot route rejects changes and foreign context',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-evidence-')),app=new Application(root,{autoRebuild:false}),route=managementRoute(capabilities(),app)
 const server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath}),page=await browser.newPage({viewport:{width:1440,height:1000}})
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 const project='evidence',runId='verify-evidence',dir=join(root,'projects',project,'verification',runId),html='<!doctype html><html><body><h1>图像绑定测试样例</h1></body></html>'
 app.flow.project('create',{id:project,positioning:'本产品图像对照验证',audience:'测试者',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{}});app.activateProject(project)
 const checked=await app.flow.checker.check({'index.html':{content:html,type:'text/html'}},'index.html',[{id:'title',kind:'visible',selector:'h1',mandatory:true}],[{width:1440,height:960}],dir)
 const buffer=readFileSync(join(dir,'1440x960.png')),hash=createHash('sha256').update(buffer).digest('hex'),htmlHash=createHash('sha256').update(html).digest('hex')
 const imageDir=join(root,'projects',project,'design/images/design-evidence/direction-1');mkdirSync(imageDir,{recursive:true});writeFileSync(join(imageDir,'design.html'),html)
 const files=['default.png','empty.png','selected.png'].map(name=>{writeFileSync(join(imageDir,name),buffer);return{name,hash,bytes:buffer.length}})
 const candidate={id:'direction-1',title:'仅测试工件',rationale:'验证来源可见和图像绑定',tradeoff:'不代表模型设计',htmlHash,imageManifest:{files,sourceHash:htmlHash,viewport:{width:1440,height:960}},knowledgeRefs:[],eligibility:'eligible'}
 const set=app.flow.assets.save('variants',{id:'design-evidence',eligible:[candidate],exploratory:[],viewports:[{width:1440,height:960}]},0,undefined,project)
 const spec=app.flow.assets.save('spec',{id:'spec-evidence',designSetRef:toRef(set),candidateId:'direction-1',designSourceHash:htmlHash,readableSections:{layout:'测试布局',hierarchy:'测试层级',components:'测试组件',states:'测试状态',motion:'100ms',responsive:'1280px'}},0,undefined,project)
 const artifact=app.flow.assets.save('artifact',{id:'artifact-evidence',specRef:toRef(spec)},0,undefined,project)
 const report=app.flow.assets.save('verification',{id:runId,projectId:project,artifactRef:toRef(artifact),specRef:toRef(spec),items:checked.items,viewports:[{width:1440,height:960}],stages:{browser:'completed',semantic:'unavailable'},overall:'needs_confirmation'},0,undefined,project)
 const origin='http://127.0.0.1:'+(server.address() as any).port,url=(args:any={})=>origin+'/kb-app/verification-image?'+new URLSearchParams({project,run:report.id,revision:String(report.revision),hash:report.contentHash,width:'1440',...args})
 assert.deepEqual(app.verificationImage(toRef(report),project,1440),buffer)
 let response=await fetch(url());assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await response.arrayBuffer()),buffer)
 assert.equal((await fetch(url({project:'other'}))).status,404)
 assert.equal((await fetch(url({run:'../escape'}))).status,404)
 assert.equal((await fetch(url({hash:'0'.repeat(64)}))).status,404)
 assert.equal((await fetch(url({width:'1280'}))).status,404)
 await page.goto(origin+'/kb-app#design');await page.getByRole('tab',{name:/查看与生成/}).click();await page.getByRole('heading',{name:'设计图与实现截图对照',exact:true}).waitFor()
 await page.locator('#design-inspection>summary').click();await page.getByText('图源、视口与依据',{exact:true}).click();assert.ok((await page.locator('.design-card').innerText()).includes(htmlHash));assert.ok((await page.locator('.design-card').innerText()).includes('1440×960'))
 await page.waitForFunction(()=>['选定设计图','实际实现截图'].every(alt=>{const img=document.querySelector('img[alt="'+alt+'"]') as HTMLImageElement;return img?.complete&&img.naturalWidth>0}))
 assert.equal(await page.locator('.comparison-grid img').count(),2)
 await page.getByAltText('实际实现截图',{exact:true}).click();assert.equal(await page.locator('#image-dialog').isVisible(),true);await page.getByRole('button',{name:'关闭',exact:true}).click()
 writeFileSync(join(dir,'1440x960.png'),'tampered screenshot');assert.equal((await fetch(url())).status,404)
})
