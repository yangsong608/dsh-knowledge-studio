import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {Application} from '../src/host/application.ts'
import {managementRoute} from '../src/host/routes.ts'
import {capabilities} from '../src/host/capabilities.ts'
import {createHash} from 'node:crypto'

function fixture(t:any){const root=mkdtempSync(join(tmpdir(),'ui-system-')),app=new Application(root,{autoRebuild:false});t.after(()=>{app.close();rmSync(root,{recursive:true,force:true})});return app}
test('knowledge system import is evidence-backed and repeatable without replacing edited knowledge',async t=>{
 const app=fixture(t),catalog=await app.studio('studio.uiKnowledge.list',{})
 assert.ok(catalog.categories.length>=12);assert.ok(catalog.entries.length>=48)
 const id=catalog.entries[0].id
 const first=await app.studio('studio.uiKnowledge.import',{ids:[id]})
 assert.equal(first.cards.length,1)
 const card=first.cards[0];app.kb.sources.evidence(card.evidence)
 const edited=app.kb.write({cardDraft:{...card,title:'项目维护者补充的知识标题'},expectedRevision:card.revision,expectedHash:card.contentHash,operationId:'manual-title'}).card
 const second=await app.studio('studio.uiKnowledge.import',{ids:[id]})
 assert.equal(second.cards[0].contentHash,edited.contentHash)
 assert.equal(app.kb.store.list().cards.length,1)
 await assert.rejects(app.studio('studio.uiKnowledge.import',{ids:[catalog.entries[1].id,'nonexistent']}))
 assert.equal(app.kb.store.list().cards.length,1,'invalid batch cannot partially import')
})
test('style-specific image and sandboxed HTML routes expose the selected implementation and reject unknown styles',async t=>{
 const app=fixture(t),route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res))
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close()})
 const base='http://127.0.0.1:'+(server.address() as any).port
 const a=await fetch(base+'/kb-app/component-image?id=button&style=clear'),b=await fetch(base+'/kb-app/component-image?id=button&style=dark')
 assert.equal(a.status,200);assert.equal(b.status,200);assert.notEqual(await a.text(),await b.text())
 const html=await fetch(base+'/kb-app/component-preview?id=checkbox&style=soft')
 assert.equal(html.status,200);assert.match(html.headers.get('content-security-policy')!,/sandbox allow-scripts/)
 assert.doesNotMatch(html.headers.get('content-security-policy')!,/allow-same-origin/)
 assert.match(await html.text(),/checkbox/)
 assert.equal((await fetch(base+'/kb-app/component-preview?id=button&style=unknown')).status,404)
 assert.equal((await fetch(base+'/kb-app/component-image?id=button&style=unknown')).status,404)
})
test('adopted implementation preview reads the exact card revision and isolates project ownership',async t=>{
 const app=fixture(t)
 app.flow.project('create',{id:'fixed',positioning:'固定实现',audience:'设计师',constraints:{platform:'desktop',entries:4,minWidth:1280,hard:[]},tokens:{background:'#fff',surface:'#fff',text:'#222',accent:'#7052a3',spacing:16,radius:8,font:'system-ui',motion:0}})
 const adopted=await app.studio('studio.components.adopt',{id:'button',style:'dark'},'fixed'),card=adopted.card
 const original=(card.componentSpec as any).implementationHtml
 const historical=original.replace('</title>',' / 历史审查版本</title>'),hash=createHash('sha256').update(historical).digest('hex')
 const edited=app.kb.write({cardDraft:{...card,componentSpec:{...(card.componentSpec as any),implementationHtml:historical,implementationHash:hash}},expectedRevision:card.revision,expectedHash:card.contentHash,operationId:'fixed-history',project:'fixed'}).card
 const route=managementRoute(capabilities(),app),server=createServer((req,res)=>void route.handler(req,res));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close()})
 const base='http://127.0.0.1:'+(server.address() as any).port
 const url=(c:any,project='fixed')=>base+'/kb-app/component-fixed-preview?'+new URLSearchParams({project,card:c.id,revision:String(c.revision),hash:c.contentHash})
 assert.equal(await (await fetch(url(card))).text(),original)
 assert.equal(await (await fetch(url(edited))).text(),historical)
 assert.equal((await fetch(url(edited,'another-project'))).status,404)
 assert.equal((await fetch(url({...edited,contentHash:'0'.repeat(64)}))).status,404)
})
