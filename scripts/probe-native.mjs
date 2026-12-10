/** Uses adjacent, actually built DSH services in an isolated Cordis context. Never changes the user's runtime configuration. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dsh = new URL('../../deepseek-harness/packages/', import.meta.url)
const { Context } = await import(new URL('core/tools/node_modules/@deepseek-ai/cordis/lib/index.js', dsh))
const { default: SystemPrompt } = await import(new URL('core/system-prompt/lib/index.js', dsh))
const { default: ToolRuntime } = await import(new URL('core/tools/lib/index.js', dsh))
const { default: WebServer } = await import(new URL('host/webserver/lib/index.js', dsh))
const studio = await import('../lib/index.js')
const root=mkdtempSync(join(tmpdir(),'dsh-native-')),ctx=new Context()
try {
 await ctx.plugin(SystemPrompt)
 await ctx.plugin(ToolRuntime)
 await ctx.plugin(WebServer,{host:'127.0.0.1',port:0})
 const fork=await ctx.plugin(studio,{dataRoot:root,project:'native-probe'})
 assert.equal(ctx.tools.schemas().filter(t=>t.name.startsWith('kb_')).length,13)
 const call = async (name,args) => { const response=await ctx.tools.execute({signal:new AbortController().signal,callId:crypto.randomUUID(),name,arguments:args}); const result=JSON.parse(response.content[0].text); assert.equal(result.ok,true,JSON.stringify(result.error));return result.data }
 await call('kb_project',{action:'create',id:'native-probe',positioning:'原生宿主探针',audience:'开发者',constraints:{platform:'desktop',entries:7,minWidth:1280,hard:[]},tokens:{background:'#f8fafc',surface:'#ffffff',text:'#17212b',accent:'#165d4a',spacing:16,radius:6,font:'system-ui',motion:100}})
 const job=await call('kb_ingest',{action:'submit',input:{type:'text',text:'# 原生探针\n导航检索和写入均经过真实DSH工具管线。'},operationId:'probe-source'})
 const saved=await call('kb_write',{cardDraft:{id:'probe-nav',schemaVersion:1,domain:'ui',level:'L1',type:'heuristic',scope:'project',projectId:'native-probe',title:'导航结构',intent:'桌面管理界面的导航选择',body:'原生工具管线可写入、检索和精确读取。',confidence:0.7,evidenceStrength:'observed',evidence:[{snapshotId:job.snapshot_id,locator:{kind:'lines',value:'1-2'}}],constraints:{platform:'desktop'},relations:{},status:'active'},expectedRevision:0,operationId:'probe-write'})
 const hits=await call('kb_query',{intent:'导航放哪'});assert.equal(hits.hits[0].ref.id,'probe-nav')
 const card=await call('kb_read',{ref:saved.card});assert.equal(card.contentHash,saved.card.contentHash)

 const result=await ctx.tools.execute({signal:new AbortController().signal,callId:'native-probe',name:'kb_read',arguments:{ref:{}}})
 assert.equal(JSON.parse(result.content[0].text).error.code,'INVALID_REF')
 const page=await fetch(ctx.webServer.getOrigin()+'/kb-app');assert.equal(page.status,200)
 const html=await page.text()
 assert.ok(html.includes('data-view="role-pm"')&&html.includes('data-view="role-ui"')&&html.includes('data-view="role-fe"'),'native host serves the v2 three-role workbench')
 await fork.dispose()
 assert.equal(ctx.tools.schemas().filter(t=>t.name.startsWith('kb_')).length,0)
 assert.equal((await fetch(ctx.webServer.getOrigin()+'/kb-app')).status,404)
 console.log(JSON.stringify({evidenceKind:'isolated-native-dsh-services',liveUserRuntimeModified:false,hostVersion:'0.2.1-rc.2',tools:13,toolPipeline:true,sourceSnapshot:true,writeCAS:true,query:true,exactRead:true,httpRoute:true,unload:true},null,2))
} finally {await ctx.fiber.dispose();rmSync(root,{recursive:true,force:true})}
