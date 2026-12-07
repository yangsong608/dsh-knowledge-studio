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

test('drama revision preview selects changed shots, shows reused tasks and requires explicit video submission',async t=>{
 const root=mkdtempSync(join(tmpdir(),'drama-revision-ui-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'unused',text:'{}'})}})
 const p=app.flow.project('create',{id:'video-revision',positioning:'短剧',audience:'创作者',constraints:{platform:'desktop',entries:3,minWidth:1280},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:100}});app.activateProject(p.id)
 const req=app.flow.assets.save('requirements',{id:'requirements-video-ui',projectId:p.id,mode:'drama',title:'短剧',turns:[],questions:[],matrix:[{id:'drama-1',dimension:'故事',requirement:'父亲等待女儿',priority:'must',status:'confirmed',acceptance:'有等待与归来',origin:'manual',locked:true,sourceTurnIds:[]}]},0,undefined,p.id)
 const plan={id:'drama-ui',revision:2,contentHash:'a'.repeat(64),totalSeconds:10,review:{passed:true},document:{title:'灯',shots:[{id:'shot-1',seconds:5,prompt:'父亲等车',dialogue:'',start:'坐着',end:'坐着'},{id:'shot-2',seconds:5,prompt:'女儿回来',dialogue:'我回来了',start:'门口',end:'并肩'}],aspectRatio:'9:16'},documents:{'剧本.md':'父亲等待女儿'}}
 const oldJob={id:'dramajob-known',kind:'video-render',status:'completed',planRef:{id:plan.id,revision:1,contentHash:'b'.repeat(64)},createdAt:'2026-11-27T00:00:00Z'}
 const renders:any[]=[],original=app.studio.bind(app)
 app.studio=async(action:string,args:any={},project?:string)=>{
  if(action==='studio.drama.get')return{plan,compatibility:{applicable:true}}
  if(action==='studio.drama.list')return{plans:[],videos:[],jobs:[oldJob]}
  if(action==='studio.settings.get'){const s=app.settings.snapshot();return{...s,video:{...s.video,provider:'comfyui',model:'test-workflow',configured:true,credentialAvailable:true}}}
  if(action==='studio.revisions.videoReuse')return{sourceJobId:oldJob.id,reused:[{shotId:'shot-1',remoteId:'known-1'}],resubmit:['shot-2'],blocked:[],autoSubmitted:false}
  if(action==='studio.drama.render'){renders.push(structuredClone(args));return{id:'dramajob-fixture',status:'running'}}
  return original(action,args,project)
 }
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}})
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app')
 await page.evaluate(async ({p,id})=>{await (window as any).refresh();await (window as any).loadRequirement(id);(window as any).view('design');(window as any).setDesignStep('output',false);(document.getElementById('drama-results') as HTMLElement).hidden=false;await (window as any).showDrama(p)},{p:plan,id:req.id})
 await page.locator('#drama-reuse-preview').waitFor();assert.equal(renders.length,0,'preview must not submit video')
 assert.match(await page.locator('#drama-reuse-preview').innerText(),/shot-1/)
 assert.equal(await page.locator('[data-render-shot="shot-1"]').isChecked(),false)
 assert.equal(await page.locator('[data-render-shot="shot-2"]').isChecked(),true)
 await page.locator('#drama-render-consent').check();await page.getByRole('button',{name:'按所选镜头制作视频',exact:true}).click()
 await page.waitForFunction(()=>document.querySelector('#notice')?.textContent?.includes('视频制作已提交'))
 assert.equal(renders.length,1);assert.equal(renders[0].sourceJobId,oldJob.id);assert.deepEqual(renders[0].shotIds,['shot-2']);assert.equal(renders[0].confirmedPlanHash,plan.contentHash)
})
