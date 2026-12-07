import {productReviewFixture} from './fixtures/product-review.ts'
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
function json(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}})}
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

test('discovery form shows GitHub progress, repository direction tags and reused knowledge across directions',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-discovery-ui-')),calls:string[]=[]
 const agent={run:async(prompt:string,options:any)=>{calls.push(prompt);options.onTask?.('agent-'+calls.length);if(prompt.includes('方向白名单'))return{taskId:'plan-'+calls.length,text:JSON.stringify({queries:[{query:'accessible components',directions:['可访问组件']},{query:'product patterns',directions:['产品原型']}]})};const snapshot=/来源快照:\s*(src-[a-z0-9]+)/.exec(prompt)?.[1];return{taskId:'extract-'+calls.length,text:JSON.stringify({drafts:[{title:'入口较多时使用侧栏',intent:'为桌面控制台选择导航结构',claim:'入口较多且需要持续可见时，侧栏比顶栏更合适。',conditions:'桌面端、入口数量较多。',counterexample:'入口很少时侧栏会浪费横向空间。',confidence:0.8,evidence:[{snapshotId:snapshot,locator:{kind:'lines',value:'2-2'},quote:'可访问组件说明。'}]}]})}}}
 const fetcher=async(input:any)=>{const url=new URL(String(input));if(url.host==='api.github.com'&&url.pathname==='/search/repositories')return json({items:[{full_name:'acme/access-kit',html_url:'https://github.com/acme/access-kit',name:'access-kit'}]});if(url.host==='api.github.com'&&url.pathname==='/repos/acme/access-kit')return json({default_branch:'main',license:{spdx_id:'MIT'},updated_at:'2026-11-27T00:00:00Z'});if(url.host==='api.github.com'&&url.pathname==='/repos/acme/access-kit/commits/main')return json({sha:'abc123'});if(url.host==='api.github.com'&&url.pathname==='/repos/acme/access-kit/readme')return json({encoding:'base64',content:Buffer.from('# access-kit\n可访问组件说明。\n').toString('base64'),path:'README.md'});return json({},404)}
 const app=new Application(root,{autoRebuild:false,agent,fetcher})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 project(app,'alpha','发现界面项目');app.activateProject('alpha')
 const {page,errors}=await open(t,app)
 assert.equal(await page.locator('#discovery-form').count(),1)
 await page.locator('[data-collect-tab=discover]').first().click();await page.locator('#discovery-directions').fill('可访问组件\n产品原型')
 await page.locator('#discovery-limit').selectOption('1')
 await page.getByRole('button',{name:'开始自动发现',exact:true}).click()
 await waitText(page,'#discovery-jobs','已完成')
 await waitText(page,'#discovery-repos','access-kit')
 assert.match(await page.locator('#discovery-jobs').innerText(),/可访问组件/)
 assert.match(await page.locator('#discovery-jobs').innerText(),/产品原型/)
 assert.match(await page.locator('#discovery-repos').innerText(),/可访问组件/)
 assert.match(await page.locator('#discovery-repos').innerText(),/产品原型/)
 await page.locator('[data-collect-tab=discover]').first().click();await page.locator('#discovery-directions').fill('需求澄清')
 await page.locator('#discovery-query').fill('accessible components')
 await page.getByRole('button',{name:'开始自动发现',exact:true}).click()
 await waitText(page,'#discovery-jobs','复用已有知识')
 await waitText(page,'#discovery-repos','需求澄清')
 assert.equal(await page.locator('#discovery-jobs').innerText().then(text=>(text.match(/复用已有知识/g)||[]).length>=1),true)
 await page.locator('#discovery-repos').getByRole('button',{name:/查看知识/}).first().click()
 await page.locator('#card-detail').filter({hasText:'入口较多时使用侧栏'}).waitFor({timeout:15000})
 for(const width of [1440,1280]){
  await page.setViewportSize({width,height:1000})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 }
 assert.deepEqual(errors,[])
})

test('requirement dialogue keeps corrections, confirms an edited matrix, prepares knowledge and renders a product proposal',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-requirements-ui-')),prompts:string[]=[]
 let requirementRound=0
 const productDocument=(prompt:string)=>{
  let data:any={matrix:[]}
  try{const marker=prompt.lastIndexOf('资料：');data=JSON.parse(prompt.slice(marker+3))}catch{}
  const ids=[...new Set((data.matrix||[]).filter((row:any)=>row.status==='confirmed'&&!row.needsReview).map((row:any)=>row.id))] as string[]
  return JSON.stringify({title:'知识检索产品方案',overview:'为产品设计师提供可检索知识卡片与来源版本的桌面工作台。',personas:[{name:'产品设计师',goal:'快速找到适用的设计知识并核对来源'}],flows:[{name:'检索与核对',steps:['输入关键词','浏览匹配结果','查看来源与版本'],requirementIds:ids}],sections:[{title:'检索工作台',body:'页面以关键词检索为主任务，结果区展示结论、适用条件与来源版本。',requirementIds:ids}],acceptance:ids.map(id=>({requirementId:id,scenario:'按确认矩阵执行 '+id,expected:'行为与验收条件一致'})),outOfScope:['不接入真实外部数据源'],risks:['示例数据需在页面明确标注']})
 }
 const agent={run:async(prompt:string,options:any)=>{if(prompt.startsWith('PRODUCT_CONSISTENCY_REVIEW：'))return productReviewFixture(prompt);prompts.push(prompt);options.onTask?.('req-agent-'+prompts.length);if(prompt.includes('需求澄清访谈员')){
  requirementRound++
  if(requirementRound===1)return{taskId:'req-1',text:JSON.stringify({reply:'第一轮确认：先明确使用者与检索对象。',questions:[{text:'主要使用者是谁？',options:['产品设计师','开发者'],reason:'影响信息层级'},{text:'结果如何排序？',options:['相关度','更新时间'],reason:'影响检索交互'}],matrix:[{id:'req-goal',dimension:'目的',requirement:'用户能按关键词检索知识',priority:'must',status:'proposed',acceptance:'输入关键词后显示匹配的知识结果。',sourceTurnIds:[]},{id:'req-source',dimension:'数据',requirement:'每条结果展示来源与固定版本',priority:'should',status:'unknown',acceptance:'每条结果可查看来源和版本。',sourceTurnIds:[]}],summary:'知识检索工具'})}
  if(requirementRound===2)return{taskId:'req-2',text:JSON.stringify({reply:'已记录使用者和来源范围，继续确认空结果行为。',questions:[{text:'空结果时应如何提示？',options:['显示空态和清空入口','仅显示无结果文字'],reason:'影响验收'}],matrix:[{id:'req-goal',dimension:'目的',requirement:'用户能按关键词检索知识',priority:'must',status:'proposed',acceptance:'输入关键词后显示匹配结果；空关键词给出提示。',sourceTurnIds:[]},{id:'req-source',dimension:'数据',requirement:'每条结果展示来源与固定版本',priority:'should',status:'proposed',acceptance:'每条结果可查看来源和版本。',sourceTurnIds:[]},{id:'req-sort',dimension:'交互',requirement:'支持按相关度或更新时间排序',priority:'should',status:'proposed',acceptance:'切换排序后结果顺序可见变化。',sourceTurnIds:[]}],summary:'知识检索工具'})}
  return{taskId:'req-3',text:JSON.stringify({reply:'已按纠正重算：使用者以产品设计师为主，并保留来源版本与空态验收。',questions:[],matrix:[{id:'req-goal',dimension:'目的',requirement:'产品设计师能按关键词检索知识',priority:'must',status:'proposed',acceptance:'输入关键词后显示匹配结果；空关键词给出提示。',sourceTurnIds:[]},{id:'req-source',dimension:'数据',requirement:'每条结果展示来源与固定版本',priority:'should',status:'proposed',acceptance:'每条结果可查看来源和版本。',sourceTurnIds:[]},{id:'req-sort',dimension:'交互',requirement:'支持按相关度或更新时间排序',priority:'should',status:'proposed',acceptance:'切换排序后结果顺序可见变化。',sourceTurnIds:[]}],summary:'知识检索工具'})}}
  if(prompt.includes('产品设计师'))return{taskId:'product-1',text:productDocument(prompt)}
  throw Error('unexpected model prompt')
 }}
 const app=new Application(root,{autoRebuild:false,agent})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 project(app,'alpha','知识检索工作台')
 await app.designLibrary.save({platform:'pc',expectedRevision:0,selectionOrigin:'engineering-example',directions:app.designLibrary.catalog().themes.filter(t=>t.platform==='pc').slice(0,2).map(t=>({themeId:t.id}))},'alpha')
 const snapshot=await app.kb.snapshot({type:'text',text:'# 检索布局\n知识检索页面先提供关键词输入，再显示结果与来源。'})
 const card=app.kb.write({cardDraft:{schemaVersion:1,id:'search-layout',domain:'ui',level:'L2',type:'pattern',scope:'global',title:'检索布局',intent:'设计知识检索页面',body:'知识检索页面先提供关键词输入，再显示结果与来源。',confidence:0.8,evidenceStrength:'documented',evidence:[{snapshotId:snapshot.id,locator:{kind:'lines',value:'2-2'}}],constraints:{desktop:true},relations:{},status:'active'},expectedRevision:0,operationId:'requirements-ui-knowledge'}).card
 await app.studio('studio.adopt',{ref:card},'alpha')
 app.activateProject('alpha')
 const {page,errors}=await open(t,app)
 await page.getByRole('navigation').getByRole('button',{name:'需求与设计',exact:true}).click()
 await page.locator('[data-jump=sessions]').click();await page.locator('#requirement-title').fill('知识检索工具')
 await page.locator('#requirement-mode').selectOption('product')
 await page.getByRole('button',{name:'新建需求会话',exact:true}).click()
 await waitText(page,'#requirement-session-title','产品方案')
 await page.locator('#chat-input').fill('我要做一个给设计师使用的知识检索工具。')
 await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
 await waitText(page,'#chat-history','第一轮确认')
 await page.locator('.question-card').filter({hasText:'主要使用者是谁'}).getByRole('button',{name:'产品设计师',exact:true}).click()
 await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
 await waitText(page,'#chat-history','已记录使用者和来源范围')
 await page.locator('#history-panel>summary').click();await page.locator('.chat-turn.user').first().getByRole('button',{name:'纠正此轮',exact:true}).click()
 await page.locator('#chat-input').fill('纠正：使用者主要是产品设计师，也需要来源版本。')
 await page.getByRole('button',{name:'提交回答并继续',exact:true}).click()
 await waitText(page,'#chat-history','已按纠正重算')
 assert.match(await page.locator('#chat-history').innerText(),/纠正前轮/)
 assert.equal(await page.locator('.chat-turn.user').count()>=3,true)
 await page.waitForFunction(()=>document.querySelectorAll('#matrix-rows .matrix-row').length>=3)
  // This scenario continues by manual review after retiring unresolved prompts.
  // Active unanswered questions are covered by requirements-flow-ux.test.ts.
  const reviewSession=(await app.studio('studio.requirements.list',{},'alpha')).sessions[0];
  await app.studio('studio.requirements.save',{ref:{id:reviewSession.id,revision:reviewSession.revision,contentHash:reviewSession.contentHash},matrix:reviewSession.matrix,questions:reviewSession.questions.map((q:any)=>q.status==='open'||q.answerStale?{...q,status:'superseded'}:q)},'alpha');
  await page.evaluate(async()=>{await (window as any).refresh()});
 const rowIds=await page.locator('#matrix-rows .matrix-row').evaluateAll(rows=>rows.map(row=>(row as HTMLElement).dataset.rowId))
 assert.equal(rowIds.every(Boolean),true)
 await page.getByRole('tab',{name:/确认需求/}).click()
 await page.locator('#requirement-advanced-actions').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.getByRole('button',{name:'全部标为已确认',exact:true}).click()
 await page.locator('.matrix-details summary').first().click();await page.locator('#matrix-rows .matrix-row').first().locator('.matrix-acceptance').fill('输入关键词后显示匹配结果；空关键词给出提示；列表标注本地样例。')
 await page.getByRole('button',{name:'保存草稿',exact:true}).click()
 await waitText(page,'#notice','需求矩阵与问题已保存')
 const saved=await app.studio('studio.requirements.get',{id:(await app.studio('studio.requirements.list',{},'alpha')).sessions[0].id},'alpha')
 assert.equal(saved.session.matrix.every((row:any)=>row.status==='confirmed'),true)
 assert.deepEqual(saved.session.matrix.map((row:any)=>row.id),rowIds)
 await page.reload()
 await waitText(page,'#chat-history','已按纠正重算')
 assert.equal(await page.locator('#matrix-rows .matrix-row').count(),rowIds.length)
 await page.getByRole('tab',{name:/确认需求/}).click()
 await page.locator('#requirement-advanced-actions').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.getByRole('button',{name:'更新设计计划',exact:true}).click()
 await waitText(page,'#requirements-basis','本次设计计划')
 await waitText(page,'#requirements-basis','检索布局')
 assert.match(await page.locator('#requirements-basis').innerText(),/产品方案/)
 assert.match(await page.locator('#requirements-basis').innerText(),/已确认需求：3 \/ 3/)
 await page.getByRole('tab',{name:/查看与生成/}).click()
 await page.getByRole('button',{name:'生成产品方案',exact:true}).click()
 await waitText(page,'#product-list','知识检索产品方案',45000)
 await page.getByRole('button',{name:'阅读产品方案',exact:true}).first().click()
 await waitText(page,'#product-detail','逐项验收')
 assert.match(await page.locator('#product-detail').innerText(),/需求矩阵 requirements-/)
 const downloadPromise=page.waitForEvent('download')
 await page.getByRole('button',{name:'下载 Markdown',exact:true}).click()
 const download=await downloadPromise
 assert.match(download.suggestedFilename(),/\.md$/)
 await page.getByRole('tab',{name:/确认需求/}).click()
 await page.locator('#requirement-output-kind').selectOption('ui')
 assert.equal(await page.locator('#requirements-generate').isHidden(),true,'changing output type requires a fresh brief')
 await page.locator('#requirement-advanced-actions').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.getByRole('button',{name:'更新设计计划',exact:true}).click()
 await waitText(page,'#requirements-basis','输出类型：UI 设计')
 await page.getByRole('tab',{name:/查看与生成/}).click()
 await page.getByRole('button',{name:'生成UI 设计',exact:true}).waitFor()
 await page.getByRole('tab',{name:/确认需求/}).click()
 await page.locator('#requirement-output-kind').selectOption('demo')
 await page.locator('#requirement-advanced-actions').evaluate(e=>(e as HTMLDetailsElement).open=true);await page.getByRole('button',{name:'更新设计计划',exact:true}).click()
 await waitText(page,'#requirements-basis','输出类型：DEMO')
 const briefs=app.flow.assets.list('brief','alpha')
 assert.equal(new Set(briefs.map((brief:any)=>brief.requirementsRef.contentHash)).size,1,'all output types use the same confirmed matrix version')
 assert.deepEqual(new Set(briefs.map((brief:any)=>brief.outputKind)),new Set(['ui','product','demo']))

 await page.setViewportSize({width:1440,height:1000})
 await page.getByRole('tab',{name:/回答问题/}).click()
 assert.equal(await page.locator('[data-step-panel=matrix]').isHidden(),true,'steps keep the matrix editor out of the question workspace')
 await page.getByRole('tab',{name:/确认需求/}).click()
 assert.equal(await page.locator('#matrix-rows').isVisible(),true)
 for(const width of [1440,1280]){
  await page.setViewportSize({width,height:1000})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 }
 for(const width of [1160,1000]){
  await page.setViewportSize({width,height:1000})
  await page.locator('.matrix-details').evaluateAll(els=>els.forEach(el=>(el as HTMLDetailsElement).open=true))
  const widths=await page.locator('.matrix-requirement,.matrix-acceptance').evaluateAll(elements=>elements.map(element=>element.getBoundingClientRect().width))
  assert.ok(widths.every(width=>width>=110),'matrix text remains readable inside the native DSH shell')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 }
 assert.deepEqual(errors,[])
})

test('project switch clears old requirement scope while unsaved edits survive polling and reload restores the chosen session',async t=>{
 const root=mkdtempSync(join(tmpdir(),'studio-requirements-privacy-'))
 const agent={run:async(prompt:string,options:any)=>{options.onTask?.('privacy-agent');if(prompt.includes('需求澄清访谈员'))return{taskId:'privacy-agent',text:JSON.stringify({reply:'后台追问：还有哪些验收边界？',questions:[{text:'是否需要导出？',options:['需要','不需要'],reason:'影响范围'}],matrix:[],summary:'更新边界'})};throw Error('unexpected prompt')}}
 const app=new Application(root,{autoRebuild:false,agent})
 t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})})
 for(const [id,title] of [['alpha','Alpha 设计工作台'],['beta','Beta 设计工作台']] as const)project(app,id,title)
 const matrix=(requirement:string)=>[{id:'req-alpha',dimension:'目的',requirement,priority:'must',status:'confirmed',acceptance:'可以看到结果。',sourceTurnIds:[],origin:'manual',locked:true}]
 const alphaSession=app.flow.assets.save('requirements',{id:'requirements-alpha',projectId:'alpha',mode:'ui',title:'Alpha 私密会话',turns:[{id:'turn-alpha-user',role:'user',text:'Alpha 机密答案',createdAt:new Date().toISOString()}],questions:[],matrix:matrix('Alpha 私有需求'),summary:'Alpha 摘要'},0,undefined,'alpha')
 app.flow.assets.save('requirements',{id:'requirements-beta',projectId:'beta',mode:'product',title:'Beta 需求会话',turns:[{id:'turn-beta-user',role:'user',text:'Beta 公开答案',createdAt:new Date().toISOString()}],questions:[],matrix:matrix('Beta 私有需求'),summary:'Beta 摘要'},0,undefined,'beta')
 app.activateProject('alpha')
 const {page,errors}=await open(t,app)
 await page.getByRole('navigation').getByRole('button',{name:'需求与设计',exact:true}).click()
 await waitText(page,'#requirement-sessions','Alpha 私密会话')
 await page.locator('[data-jump=sessions]').click();await page.locator('#requirement-sessions').getByRole('button',{name:'Alpha 私密会话',exact:true}).click()
 await waitText(page,'#chat-history','Alpha 机密答案')
 const originalEditor=await page.locator('#matrix-rows .matrix-requirement').first().elementHandle()
 await page.evaluate(async()=>{await (window as any).refresh()})
 assert.equal(await originalEditor!.evaluate(element=>element.isConnected),true,'unchanged polling keeps the editor node, including focus and in-progress composition')
 await page.locator('#chat-input').fill('尚未发送的补充')
 await page.getByRole('tab',{name:/确认需求/}).click()
 await page.locator('.matrix-details summary').first().click();await page.locator('#matrix-rows .matrix-requirement').first().fill('尚未保存的需求编辑')
 await page.evaluate(async()=>{await (window as any).refresh()})
 await page.waitForTimeout(300)
 assert.equal(await page.locator('#chat-input').inputValue(),'尚未发送的补充')
 assert.equal(await page.locator('#matrix-rows .matrix-requirement').first().inputValue(),'尚未保存的需求编辑')
 const job=await app.studio('studio.requirements.ask',{ref:{id:alphaSession.id,revision:alphaSession.revision,contentHash:alphaSession.contentHash},message:'后台补充'},'alpha')
 for(let i=0;i<200;i++){const listed=await app.studio('studio.requirements.list',{},'alpha');const found=listed.jobs.find((item:any)=>item.id===job.job.id);if(found&&!['queued','running'].includes(found.status))break;await new Promise(resolve=>setTimeout(resolve,25))}
 await page.evaluate(async()=>{await (window as any).refresh()})
 await page.getByRole('button',{name:'加载新 AI 结果',exact:true}).waitFor({timeout:10000})
 assert.match(await page.locator('#matrix-state').innerText(),/未保存/)
 assert.equal(await page.locator('#chat-input').inputValue(),'尚未发送的补充')
 assert.equal(await page.locator('#matrix-rows .matrix-requirement').first().inputValue(),'尚未保存的需求编辑')
 assert.equal(await page.evaluate(()=>((window as any).requirementRef().revision)),alphaSession.revision,'unsaved editor retains its base revision so a save cannot overwrite unseen AI changes')
 await page.getByRole('button',{name:'保存草稿',exact:true}).click()
 await waitText(page,'#notice','需求会话已更新')
 assert.equal(await page.locator('#matrix-rows .matrix-requirement').first().inputValue(),'尚未保存的需求编辑')
 await page.getByRole('button',{name:'加载新 AI 结果',exact:true}).click()
 await waitText(page,'#chat-history','后台追问')
 await page.evaluate(stale=>(window as any).applyRequirement(stale,[]),alphaSession)
 assert.match(await page.locator('#chat-history').innerText(),/后台追问/,'a delayed older response cannot roll back the loaded session')
 await page.reload()
 await waitText(page,'#requirement-sessions','Alpha 私密会话')
 await waitText(page,'#chat-history','后台追问')
 assert.equal(await page.evaluate(()=>localStorage.getItem('studio.requirements.alpha')),'requirements-alpha')
 await page.locator('#project-select').selectOption('beta')
 await waitText(page,'#requirement-sessions','Beta 需求会话')
 assert.doesNotMatch(await page.locator('#requirement-sessions').innerText(),/Alpha 私密会话|Alpha 机密答案/)
 assert.doesNotMatch(await page.locator('#chat-history').innerText(),/Alpha 机密答案|尚未保存的需求编辑/)
 assert.doesNotMatch(await page.locator('#matrix-rows').innerText(),/Alpha 私有需求|尚未保存的需求编辑/)
 assert.equal(await page.evaluate(()=>localStorage.getItem('studio.requirements.beta')),'requirements-beta')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 assert.deepEqual(errors,[])
})
