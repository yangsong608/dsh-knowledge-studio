import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium, type Page} from 'playwright'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'

const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
function project(app:Application,id:string,positioning=id){
  return app.flow.project('create',{id,positioning,audience:'设计者',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#f4f7fb',surface:'#ffffff',text:'#25334a',accent:'#2859b8',spacing:16,radius:6,font:'system-ui, sans-serif',motion:100}})
}
async function open(t:TestContext,app:Application){
  const route=managementRoute(capabilities(),app)
  const server=createServer((req,res)=>void route.handler(req,res))
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  const browser=await chromium.launch({headless:true,executablePath:CHROME})
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  t.after(async()=>{await browser.close();server.closeAllConnections();server.close()})
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('http://127.0.0.1:'+(server.address() as any).port+'/kb-app')
  return {page,errors}
}
async function waitText(page:Page,selector:string,text:string,timeout=30000){
  await page.waitForFunction(({selector,text})=>(document.querySelector(selector)?.textContent||'').includes(text),{selector,text},{timeout})
}

const roundQuestions=[
  {text:'主要使用者是谁？',options:['产品设计师','开发者'],reason:'参考 turn-12345678-1234-1234-1234-123456789abc 影响信息层级'},
  {text:'空结果时应如何提示？',options:['显示空态和清空入口','仅显示无结果文字'],reason:'影响验收'},
]
const baseMatrix=[
  {id:'req-goal',dimension:'目的',requirement:'用户能按关键词检索知识',priority:'must',status:'proposed',acceptance:'输入关键词后显示匹配结果。',sourceTurnIds:[]},
  {id:'req-source',dimension:'数据',requirement:'每条结果展示来源与固定版本',priority:'should',status:'unknown',acceptance:'每条结果可查看来源和版本。',sourceTurnIds:[]},
]
function agentFor(calls:string[],rounds:{reply:string;questions?:any[]}[]){
  let round=0
  return {run:async(prompt:string,options:any)=>{
    calls.push(prompt)
    options.onTask?.('req-redesign-'+calls.length)
    if(prompt.includes('需求澄清访谈员')){
      const item=rounds[Math.min(round,rounds.length-1)]!
      round++
      return {taskId:'req-redesign-'+round,text:JSON.stringify({reply:item.reply,questions:item.questions??[],matrix:baseMatrix,summary:'知识检索工作台'})}
    }
    throw Error('unexpected model prompt')
  }}
}

test('workbench redesign keeps direct answers, drafts, corrections and matrix review while preserving project scope',async t=>{
  const root=mkdtempSync(join(tmpdir(),'studio-workbench-redesign-')),calls:string[]=[]
  const app=new Application(root,{autoRebuild:false,agent:agentFor(calls,[
    {reply:'第一轮确认：先明确使用者与空结果。',questions:roundQuestions},
    {reply:'本轮回答已记录，继续确认检索范围。',questions:[]},
    {reply:'已按修改重算，相关需求需要复核。',questions:[]},
  ])})
  t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
  project(app,'alpha','Alpha 知识检索工作台')
 await app.designLibrary.save({platform:'pc',expectedRevision:0,selectionOrigin:'engineering-example',directions:app.designLibrary.catalog().themes.filter(t=>t.platform==='pc').slice(0,2).map(t=>({themeId:t.id}))},'alpha')
  project(app,'beta','Beta 项目')
  app.activateProject('alpha')
  const {page,errors}=await open(t,app)
  const askPayloads:any[]=[]
  page.on('request',request=>{
    if(!request.url().endsWith('/kb-app/api'))return
    try{
      const body=request.postDataJSON()
      if(body?.action==='studio.requirements.ask')askPayloads.push(body.args)
    }catch{}
  })

  // New navigation: five visible destinations, with the old data-view values retained.
  for(const [label,view] of [['收集参考','ingest'],['知识库','knowledge'],['主题与组件','components'],['需求与设计','design'],['项目','projects']] as const){
    const nav=page.getByRole('navigation').getByRole('button',{name:label,exact:true})
    assert.equal(await nav.count(),1,label+' is a primary navigation destination')
    assert.equal(await nav.getAttribute('data-view'),view)
  }
  assert.equal(await page.locator('#project-select').inputValue(),'alpha')
  assert.match(await page.locator('header').innerText(),/Alpha 知识检索工作台/)

  await page.getByRole('navigation').getByRole('button',{name:'需求与设计',exact:true}).click()
  await page.locator('[data-jump=sessions]').click();await page.locator('#requirement-title').fill('知识检索工作台')
  await page.locator('#requirement-mode').selectOption('ui')
  await page.getByRole('button',{name:'新建需求会话',exact:true}).click()
  await waitText(page,'#requirement-session-title','UI 设计')
  await page.locator('#chat-input').fill('我要做一个给设计师使用的知识检索工作台。')
  await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
  await waitText(page,'#chat-history','第一轮确认')
  await page.locator('.question-card').first().waitFor()

  await page.setViewportSize({width:1000,height:1000});await page.evaluate(()=>scrollTo(0,0));
  const firstChoice=await page.locator('.question-card .option-chip').first().boundingBox();assert.ok(firstChoice&&firstChoice.y+firstChoice.height<1000,'current answers must be reachable in the narrow first screen, ahead of session management');
  await page.getByRole('button',{name:'管理会话',exact:true}).click();const create=await page.locator('#requirement-title').boundingBox();assert.ok(create&&create.y>=0&&create.y<1000);await page.getByRole('button',{name:'返回当前会话',exact:true}).click();const returned=await page.locator('.question-card .option-chip').first().boundingBox();assert.ok(returned&&returned.y<1000);
  await page.setViewportSize({width:1440,height:1000});
  // Step navigation hides the matrix instead of deleting its editor.
  await page.getByRole('tab',{name:/回答问题/}).waitFor()
  assert.equal(await page.locator('[data-step-panel=matrix]').isHidden(),true)
  assert.equal(await page.locator('[data-step-panel=questions]').isVisible(),true)
  await page.getByRole('tab',{name:/查看与生成/}).click();assert.equal(await page.locator('#output-guide').isVisible(),true);await page.getByRole('button',{name:'返回确认需求',exact:true}).click();assert.equal(await page.locator('[data-step-panel=matrix]').isVisible(),true);await page.getByRole('tab',{name:/回答问题/}).click()

  const firstCard=page.locator('.question-card').filter({hasText:'主要使用者是谁'})
  assert.equal((await firstCard.locator('.question-reason').innerText()).includes('turn-12345678'),false)
  await firstCard.getByRole('button',{name:'产品设计师',exact:true}).click()
  assert.equal(await firstCard.getByRole('button',{name:'产品设计师',exact:true}).getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('#chat-input').inputValue(),'','choosing an option must not stuff text into a chat box')

  const secondCard=page.locator('.question-card').filter({hasText:'空结果时应如何提示'})
  await secondCard.getByRole('button',{name:'自己写一句',exact:true}).click()
  const customInput=secondCard.locator('input[data-answer-input]')
  await customInput.fill('显示空态和清空入口，并说明筛选条件')
  await firstCard.getByRole('button',{name:'反馈此问题',exact:true}).click()
  const feedback=firstCard.locator('textarea[data-feedback-input]')
  await feedback.fill('反馈：问题需要说明它如何影响信息层级')
  await customInput.focus()
  assert.match(await page.locator('#answer-progress').innerText(),/2 \/ 2/)

  // Polling can reload a newer session without losing this round's choices, custom text or focus.
  const current=await app.studio('studio.requirements.list',{},'alpha')
  const session=current.sessions[0]
  await app.studio('studio.requirements.save',{ref:{id:session.id,revision:session.revision,contentHash:session.contentHash},matrix:session.matrix,questions:[...session.questions,{id:'question-background',text:'后台补充的问题？',options:['是','否'],reason:'轮询压力测试'}]},'alpha')
  await page.evaluate(async()=>{await (window as any).refresh()})
  await page.waitForTimeout(150)
  assert.equal(await firstCard.getByRole('button',{name:'产品设计师',exact:true}).getAttribute('aria-pressed'),'true')
  assert.equal(await secondCard.locator('input[data-answer-input]').inputValue(),'显示空态和清空入口，并说明筛选条件')
  assert.equal(await firstCard.locator('textarea[data-feedback-input]').inputValue(),'反馈：问题需要说明它如何影响信息层级')
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-focus-key')),session.questions[1].id+':input')

  const beforeBatch=calls.filter(prompt=>prompt.includes('需求澄清访谈员')).length
  await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
  await waitText(page,'#chat-history','本轮回答已记录')
  const batch=askPayloads.find(args=>Array.isArray(args.answers)&&args.answers.length===2)
  assert.ok(batch,'the batch request carries every answer in one ask call')
  assert.deepEqual(batch.answers.map((answer:any)=>answer.value),['产品设计师','显示空态和清空入口，并说明筛选条件'])
  await page.waitForTimeout(200)
  assert.equal(calls.filter(prompt=>prompt.includes('需求澄清访谈员')).length,beforeBatch+1,'one batch means one model round')

  // Re-selecting the saved answer does not spend another model round; a real edit replaces it.
  const beforeRepeated=calls.length;
  await page.locator('#answered-questions>summary').click();
  await firstCard.getByRole('button',{name:'产品设计师',exact:true}).click()
  await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
  await waitText(page,'#notice','先点选一个选项')
  assert.equal(calls.length,beforeRepeated,'unchanged answers must not create another model call')
  await page.waitForFunction(()=>/当前答案/.test([...document.querySelectorAll('.question-card')].find(card=>card.textContent?.includes('主要使用者是谁'))?.textContent||''))
  await firstCard.getByRole('button',{name:'修改回答',exact:true}).click()
  const modified=firstCard.locator('input[data-answer-input]')
  await modified.fill('产品设计师与内容策略师')
  await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
  await waitText(page,'#chat-history','已按修改重算')
  await waitText(page,'#correction-impact','待复核')
  assert.equal(await page.locator('#correction-impact').isVisible(),true)
  assert.match(await firstCard.innerText(),/修改回答/)
  await firstCard.locator('details.answer-history summary').click()
  assert.match(await firstCard.locator('details.answer-history').innerText(),/已作废/)

  // This scenario continues by manual review after retiring unresolved prompts.
  // Active unanswered questions are covered by requirements-flow-ux.test.ts.
  const reviewSession=(await app.studio('studio.requirements.list',{},'alpha')).sessions[0];
  await app.studio('studio.requirements.save',{ref:{id:reviewSession.id,revision:reviewSession.revision,contentHash:reviewSession.contentHash},matrix:reviewSession.matrix,questions:reviewSession.questions.map((q:any)=>q.status==='open'||q.answerStale?{...q,status:'superseded'}:q)},'alpha');
  await page.evaluate(async()=>{await (window as any).refresh()});
  // The correction marks the edited matrix for review; it never auto-confirms.
  await page.getByRole('tab',{name:/确认需求/}).click()
  await page.locator('#matrix-rows .matrix-row').first().waitFor({state:'visible'})
  assert.ok(await page.locator('#matrix-rows .matrix-row.needs-review').count()>0,'correction leaves affected rows awaiting review')
  await page.locator('#requirement-advanced-actions').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.getByRole('button',{name:'全部标为已确认',exact:true}).click()
  await page.getByRole('button',{name:'保存草稿',exact:true}).click()
  await waitText(page,'#notice','需求矩阵与问题已保存')
  await page.locator('#requirement-output-kind').selectOption('ui')
  await page.locator('#requirement-advanced-actions').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.getByRole('button',{name:'更新设计计划',exact:true}).click()
  await waitText(page,'#requirements-basis','本次设计计划')
  await page.getByRole('tab',{name:/查看与生成/}).click()
  await page.waitForFunction(()=>!!document.querySelector('#requirements-generate button'))
  assert.match(await page.locator('#requirements-generate').innerText(),/生成UI 设计/)
  assert.equal(await page.locator('#output-guide').isVisible(),false)

  // A draft belongs to its project/session and must not leak to another project.
  await page.getByRole('tab',{name:/回答问题/}).click()
  await page.locator('#chat-input').fill('alpha 尚未提交的补充')
  await page.locator('#project-select').selectOption('beta')
  await page.waitForFunction(()=>(document.getElementById('positioning') as HTMLInputElement).value==='Beta 项目')
  assert.equal(await page.locator('#chat-input').inputValue(),'')
  assert.equal(await page.locator('.question-card').count(),0)
  await page.locator('#project-select').selectOption('alpha')
  await page.waitForFunction(()=>(document.getElementById('positioning') as HTMLInputElement).value==='Alpha 知识检索工作台')
  await waitText(page,'#requirement-session-title','UI 设计')
  assert.equal(await page.locator('#chat-input').inputValue(),'alpha 尚未提交的补充','the alpha draft stays with alpha')

  // The component library panel is a real navigation destination and owns its section.
  await page.getByRole('navigation').getByRole('button',{name:'主题与组件',exact:true}).click()
  await page.locator('[data-panel=components]').waitFor({state:'visible'})

  for(const width of [1440,1280,1000]){
    await page.setViewportSize({width,height:1000})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal page overflow at '+width)
  }
  assert.deepEqual(errors,[])
})
