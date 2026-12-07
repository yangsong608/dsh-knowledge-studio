import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { mkdtempSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'
import { capabilities } from '../src/host/capabilities.ts'
import { renderPage } from '../src/host/template.ts'
const installedChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const chrome=process.env.STUDIO_CHROME_PATH ?? (existsSync(installedChrome)?installedChrome:undefined)
test('real management UI completes three desktop B2B scenario fixtures, restores persisted results and blocks preview authority', {timeout:120000}, async t=>{
 const root=mkdtempSync(join(tmpdir(),'dsh-ui-')),app=new Application(root),route=managementRoute(capabilities(),app)
 const server=createServer((req,res)=>{void route.handler(req,res)})
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
 const origin='http://127.0.0.1:'+(server.address() as any).port
 const browser=await chromium.launch({headless:true,executablePath:chrome}),context=await browser.newContext({viewport:{width:1440,height:1080}}),page=await context.newPage(),errors:string[]=[]
 page.on('pageerror',error=>errors.push(error.message))
 t.after(async()=>{await browser.close();server.closeAllConnections();server.close();app.close();rmSync(root,{recursive:true,force:true})})
 const evidence=process.env.STUDIO_EVIDENCE_DIR;if(evidence)mkdirSync(evidence,{recursive:true})
 const metrics:any[]=[]
 await page.goto(origin+'/kb-app/legacy');await page.waitForFunction(()=>document.getElementById('busy')?.textContent==='')
 assert.equal((await fetch(origin+'/kb-app/api',{method:'POST',body:'{}'})).status,403)
 assert.equal(await new Promise(resolve=>{const req=request(origin+'/kb-app',{headers:{host:'outside.example'}},res=>{res.resume();resolve(res.statusCode)});req.end()}),403)
 for(const task of [{id:'customers',title:'客户跟进控制台',audience:'客户运营',entries:7},{id:'orders',title:'订单处理列表',audience:'订单专员',entries:8},{id:'audit',title:'审核任务工作台',audience:'审核人员',entries:6}]){
  const start=performance.now();await page.locator('#new-project').click();await page.locator('#project-id').fill(task.id);await page.locator('#positioning').fill(task.title);await page.locator('#audience').fill(task.audience);await page.locator('#entries').fill(String(task.entries));await page.locator('#project-form button[type=submit]').click();await page.waitForFunction(id=>(document.getElementById('project-select') as HTMLSelectElement)?.value===id,task.id)
  await page.locator('[data-view=sources]').click();await page.locator('#source-input').fill('# 项目参考\n需要清晰导航、客户表格、筛选与清除筛选的空态。');await page.locator('#ingest').click();await page.waitForFunction(()=>document.getElementById('source-result')?.textContent?.includes('needs_human'))
  await page.locator('[data-view=variants]').click();await page.locator('[data-panel=variants] summary').click();const matrix=JSON.parse(await page.locator('#matrix').inputValue());delete matrix.revision;delete matrix.expectedRevision;matrix.id='matrix-'+task.id;matrix.criteria[1].min=task.entries;matrix.axes.结构=['sidebar','top'];await page.locator('#matrix').fill(JSON.stringify(matrix));await page.locator('#save-matrix').click();await page.waitForFunction(()=>document.getElementById('notice')?.textContent?.includes('矩阵已保存'))
  await page.locator('#generate').click();await page.waitForFunction(()=>document.querySelectorAll('.candidate button').length===2,undefined,{timeout:30000});await page.locator('#selection-why').fill('同一内容下入口均可达，侧栏适合本项目的持续操作。');await page.locator('.candidate button').first().click();await page.waitForFunction(()=>document.getElementById('spec-output')?.textContent?.includes('resolvedTokens'))
  const spec=JSON.parse(await page.locator('#spec-output').textContent()||'{}'),project=app.flow.assets.current('project',task.id);assert.equal(Object.keys(spec.sections).length,6)
  // This is a generated test fixture based on the persisted spec, not a claimed human production task.
  mkdirSync(join(root,'projects',task.id,'demo'),{recursive:true});writeFileSync(join(root,'projects',task.id,'demo/index.html'),renderPage(project,spec.sections.layout.choices))
  await page.locator('[data-view=artifact]').click();await page.locator('#artifact-path').fill('demo/index.html');await page.locator('#register').click();await page.waitForFunction(()=>document.getElementById('notice')?.textContent?.includes('工件已登记'))
  await page.locator('#verify').click();await page.waitForFunction(()=>document.getElementById('report')?.textContent?.includes('待确认'),undefined,{timeout:30000});assert.match(await page.locator('#report').textContent()||'',/独立语义评审：暂不可用/)
  if(evidence)await page.screenshot({path:join(evidence,task.id+'-验收.png'),fullPage:true})
  const reports=app.flow.assets.list('verification',task.id).filter(r=>r.id.startsWith('verify-')),report=reports.at(-1)!;assert.equal(report.overall,'needs_confirmation');assert.equal(report.items.every((i:any)=>i.status==='pass'),true)
  metrics.push({task:task.id,kind:'automated-scenario-fixture',elapsedMs:Math.round(performance.now()-start),qualifiedCandidates:2,mandatoryChecks:report.items.filter((i:any)=>i.mandatory).length,browser:report.stages.browser,semantic:report.stages.semantic,overall:report.overall})
  await page.reload();await page.selectOption('#project-select',task.id);await page.waitForFunction(()=>document.getElementById('spec-output')?.textContent?.includes('resolvedTokens'));await page.locator('[data-view=artifact]').click();await page.waitForFunction(()=>document.getElementById('report')?.textContent?.includes('待确认'))
 }
 assert.deepEqual(errors,[])
 if(evidence)writeFileSync(join(evidence,'三场景运行数据.json'),JSON.stringify({kind:'automated-ui-fixtures',humanBaselineMeasured:false,metrics},null,2))
})
