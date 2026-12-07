import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'

// Regression: commas/semicolons inside one option must not turn it into many
// options, invalidate an answered question, or prevent a matrix from saving.
test('matrix save preserves punctuated question options and shows local success or failure',async t=>{
 const root=mkdtempSync(join(tmpdir(),'matrix-save-ui-'))
 const app=new Application(root,{autoRebuild:false,agent:{run:async()=>({taskId:'unused',text:'{}'})}})
 const p=app.flow.project('create',{id:'matrix-save',positioning:'健康首页',audience:'普通用户',constraints:{platform:'desktop',entries:4,minWidth:320,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}})
 app.activateProject(p.id)
 const options=['核心任务统一：评分+指标优先，差异放在呈现方式','四套各推一个模块：评分、报告、亮码、入口，逐套比较','保留两个重点：都含评分，但第二重点不同（心率、报告、入口、亮码）','两两分组：两套健康，两套报告; 对比后取舍；保留内容']
 const s=app.flow.assets.save('requirements',{id:'requirements-save',projectId:p.id,title:'标点选项保存',mode:'ui',turns:[],questions:[{id:'q-main',text:'如何区分四套？',options,status:'answered',answer:options[0],version:1}],matrix:[{id:'goal',dimension:'目的',requirement:'设计健康首页',acceptance:'完整展示截图内容',priority:'must',status:'proposed',sourceTurnIds:[],needsReview:true}]},0,undefined,p.id)
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res))
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r))
 const browser=await chromium.launch({headless:true,executablePath:app.flow.checker.executablePath}),page=await browser.newPage({viewport:{width:1440,height:900}})
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app#design')
 await page.locator('[data-design-step=matrix]').click()
 await page.locator('#requirement-advanced-actions summary').click();await page.locator('#confirm-all-requirements').click()
 await page.locator('#save-requirements').click()
 await page.waitForFunction(()=>!document.getElementById('busy')?.textContent,undefined,{timeout:5000})
 const saved=app.requirements.get(p.id,s.id)
 assert.equal(saved.revision,s.revision+1,'saving a valid matrix must persist, rather than fail INVALID_QUESTIONS')
 assert.equal(saved.matrix[0].status,'confirmed')
 assert.equal(saved.matrix[0].needsReview,false)
 assert.deepEqual(saved.questions[0].options,options)
 assert.equal(saved.questions[0].version,1,'saving an unchanged question must not create a question revision')
 assert.equal(saved.questions[0].answerStale,undefined)
 assert.equal(saved.questions[0].status,'answered')
 assert.match(await page.locator('#requirements-save-status').innerText(),/已保存/)
 const out=process.env.STUDIO_MATRIX_SAVE_EVIDENCE
 if(out){mkdirSync(out,{recursive:true});await page.locator('#save-requirements').scrollIntoViewIfNeeded();await page.screenshot({path:join(out,'01-save-success.png'),fullPage:true})}
 // Editing the option form also uses one line per option and preserves punctuation.
 await page.getByText('编辑问题与选项（高级）',{exact:true}).click()
 await page.locator('.q-options').fill(options.join('\n'))
 await page.locator('#save-requirements').click()
 await page.waitForFunction(()=>document.getElementById('notice')?.textContent?.includes('需求矩阵与问题已保存'))
 assert.deepEqual(app.requirements.get(p.id,s.id).questions[0].options,options)
 // A genuine invalid edit still fails visibly next to the action; draft survives.
 await page.locator('.q-options').fill('1\n2\n3\n4\n5\n6\n7\n8\n9')
 await page.locator('#save-requirements').click()
 await page.waitForFunction(()=>document.getElementById('requirements-save-status')?.textContent?.includes('保存失败'))
 assert.match(await page.locator('#requirements-save-status').innerText(),/INVALID_QUESTIONS/)
 assert.equal(await page.locator('.q-options').inputValue(),'1\n2\n3\n4\n5\n6\n7\n8\n9')
 assert.deepEqual(app.requirements.get(p.id,s.id).questions[0].options,options)
 if(out){await page.locator('#save-requirements').scrollIntoViewIfNeeded();await page.screenshot({path:join(out,'02-save-error-draft-retained.png'),fullPage:true});writeFileSync(join(out,'verification.json'),JSON.stringify({punctuationPreserved:true,confirmationPersisted:true,unchangedAnswersPreserved:true,localFeedback:true,errorDraftRetained:true},null,2))}
})
