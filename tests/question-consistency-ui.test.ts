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
test('editing one answer through UI preserves its batch peers; revised questions never display stale answers as current',async t=>{
 const root=mkdtempSync(join(tmpdir(),'question-consistency-ui-')),app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'question-ui',text:JSON.stringify({reply:'已按有效答案更新，请复核需求。',questions:[],matrix:[],summary:'已更新'})})}})
 app.flow.project('create',{id:'alpha',positioning:'组件设计',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}});app.activateProject('alpha')
 const created=await app.studio('studio.requirements.create',{title:'历史一致性验证',mode:'ui'},'alpha'),stamp=new Date().toISOString()
 const questions=[{id:'q-audience',text:'主要使用者是谁？',options:['设计师','产品经理','共同使用'],answer:'设计师'},{id:'q-format',text:'首先需要什么成果？',options:['UI 图','产品方案','DEMO'],answer:'UI 图'}].map(q=>({...q,status:'answered',version:1,original:{text:q.text,options:q.options},sourceTurnId:'turn-ai',answerTurnId:'turn-batch',answerVersion:1,answerHistory:[]}))
 app.kb.assets.save('requirements',{...created,turns:[{id:'turn-ai',role:'assistant',text:'请确认使用者和成果。',createdAt:stamp},{id:'turn-batch',role:'user',text:'设计师，UI 图',answers:questions.map(q=>({questionId:q.id,value:q.answer})),createdAt:stamp}],questions,matrix:[{id:'goal',dimension:'目的',requirement:'明确目标用户',priority:'must',status:'confirmed',acceptance:'显示目标用户',origin:'manual',locked:true,sourceTurnIds:['turn-batch']}]},created.revision,undefined,'alpha')
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:1440,height:1000}});t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 const payloads:any[]=[];page.on('request',r=>{if(r.url().endsWith('/kb-app/api')){const b=r.postDataJSON();if(b.action==='studio.requirements.ask')payloads.push(b.args)}})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app#design');await page.locator('#answered-questions>summary').click();const first=page.locator('[data-question-id="q-audience"]');await first.getByRole('button',{name:'修改回答',exact:true}).click();await first.locator('[data-answer-input]').fill('产品经理');await page.getByRole('button',{name:'提交回答并继续',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#chat-history')?.textContent?.includes('已按有效答案更新'))
 let current=app.requirements.get('alpha',created.id);assert.notEqual(current.questions.find((q:any)=>q.id==='q-format').answerStale,true,'a per-question edit must preserve the other answer in the same old turn');assert.equal(current.questions.find((q:any)=>q.id==='q-format').answer,'UI 图');assert.equal(payloads[0].correctsTurnId,undefined)
 await page.locator('[data-question-id="q-format"]').getByRole('button',{name:'DEMO',exact:true}).click();
 const q2=current.questions.find((q:any)=>q.id==='q-format');await app.studio('studio.requirements.save',{ref:current,matrix:current.matrix,questions:current.questions.map((q:any)=>q.id===q2.id?{...q,text:'修订后：首先验证哪种成果？'}:q)},'alpha');await page.evaluate(async()=>{await (window as any).refresh()})
 const second=page.locator('[data-question-id="q-format"]');await second.filter({hasText:'修订后'}).waitFor();assert.equal(await second.getByRole('button',{name:'UI 图',exact:true}).getAttribute('aria-pressed'),'false');assert.equal(await second.locator('.question-answer').count(),0);assert.match(await second.locator('.question-state').innerText(),/重新回答|待回答/);await second.locator('details.answer-history summary').click();assert.match(await second.locator('details.answer-history').innerText(),/已作废/)
})
