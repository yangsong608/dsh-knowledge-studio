import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { apply } from '../src/host/index.ts'
import { KnowledgeService } from '../src/host/knowledge.ts'
import { draft } from './fixtures.ts'

interface Tool {
  name: string; parameters: Record<string, unknown>;
  output: { schema: Record<string, unknown>; render(args: unknown, value: unknown): unknown[] };
  execute(args: unknown): Promise<any>;
}
interface Route { path: string; handler(req: IncomingMessage, res: ServerResponse): void | Promise<void> }
async function host(t: TestContext, config: Record<string, unknown> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-kb-host-'))
  const seed = new KnowledgeService(root)
  const snapshot = await seed.snapshot({ type: 'text', text: '导航来源\n第二行' })
  const evidence = [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: '1-2' } }]
  const publicCard = seed.write({ cardDraft: draft({ evidence }), expectedRevision: 0, operationId: 'seed-global' }).card
  const privateCard = seed.write({ cardDraft: draft({ evidence, body: '项目私有导航约定', id: 'private-nav', scope: 'project', projectId: 'alpha' }), project: 'alpha', expectedRevision: 0, operationId: 'seed-private' }).card
  seed.close()
  const tools = new Map<string, Tool>(), routes = new Map<string, Route>(), cleanups: (() => void)[] = []
  const ctx = {
    get(name: string) { return name === 'tools' ? this.tools : undefined },
    tools: { register(tool: Tool) { tools.set(tool.name, tool); return () => { tools.delete(tool.name) } } },
    webServer: { register(route: Route) { routes.set(route.path, route); return () => { routes.delete(route.path) } } },
    effect(callback: () => (() => void), _label?: string) { const cleanup = callback(); cleanups.push(cleanup); return cleanup },
  }
  const dispose = apply(ctx, { dataRoot: root, ...config })
  t.after(() => { dispose(); for (const fn of cleanups.reverse()) fn(); rmSync(root, { recursive: true, force: true }) })
  return { root, tools, routes, dispose, publicCard, privateCard }
}
test('DSH read tool validates Ref, emits ledger and uses the current output renderer contract', async t => {
  const { tools, publicCard } = await host(t)
  const tool = tools.get('kb_read')!
  const result = await tool.execute({ ref: publicCard })
  assert.equal(result.ok, true)
  assert.equal(result.data.title, '导航结构')
  assert.deepEqual(result.warnings, [])
  assert.deepEqual(result.ledger[0].ref, { id: publicCard.id, revision: 1, contentHash: publicCard.contentHash })
  assert.deepEqual(tool.output.render({}, result), [{ type: 'text', text: JSON.stringify(result) }])
  const invalid = await tool.execute({ ref: { id: '../escape' } })
  assert.equal(invalid.ok, false)
  assert.equal(invalid.error.code, 'INVALID_REF')
  assert.equal(tools.has('kb_write'), true)
  assert.equal(tools.size, 13)
})
test('untrusted model project argument cannot grant access to a private card', async t => {
  const { tools, privateCard } = await host(t)
  const response = await tools.get('kb_read')!.execute({ ref: privateCard, project: 'alpha' })
  assert.equal(response.ok, false)
  assert.equal(response.error.code, 'PROJECT_NOT_AUTHORIZED')
  assert.equal(JSON.stringify(response).includes('private-nav'), false)
})
test('query ledger distinguishes filtered knowledge and no match without inventing references', async t => {
  const { tools } = await host(t)
  const filtered = await tools.get('kb_query')!.execute({ intent: '导航', domain: 'product' })
  assert.equal(filtered.ok, true)
  assert.equal(filtered.data.hits.length, 0)
  assert.equal(filtered.ledger.some((entry: any) => entry.kind === 'not_used' && entry.id === 'ui-nav' && entry.reason === 'domain_or_level'), true)
  assert.equal(JSON.stringify(filtered).includes('private-nav'), false)
  const missing = await tools.get('kb_query')!.execute({ intent: 'xylophonequux' })
  assert.equal(missing.ok, true)
  assert.deepEqual(missing.ledger, [{ kind: 'no_match', reason: 'no_visible_eligible_match' }])
  const budgeted = await tools.get('kb_query')!.execute({ intent: '导航', budget: 1 })
  assert.deepEqual(budgeted.ledger, [{ kind: 'not_returned', reason: 'budget' }])
})
test('host-configured project grants only that project and does not select model-provided scope', async t => {
  const { tools, privateCard } = await host(t, { project: 'alpha' })
  assert.equal((await tools.get('kb_read')!.execute({ ref: privateCard, project: 'alpha' })).ok, true)
  assert.equal((await tools.get('kb_read')!.execute({ ref: privateCard, project: 'beta' })).error.code, 'PROJECT_NOT_AUTHORIZED')
})
test('loopback HTTP management route denies writes and exposes no preview files or private knowledge', async t => {
  const { routes } = await host(t)
  const route = routes.get('/kb-app')!
  const server = createServer((req, res) => { void route.handler(req, res) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  const origin = 'http://127.0.0.1:' + (server.address() as { port: number }).port
  const page = await fetch(origin + '/kb-app')
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-security-policy')!, /default-src 'none'/)
  assert.equal((await page.text()).includes('private-nav'), false)
  const state = await (await fetch(origin + '/kb-app/status')).json() as any
  assert.equal(state.preview.ok, true)
  assert.equal(state.semantic.ok, false)
  assert.equal((await fetch(origin + '/kb-app', { method: 'POST' })).status, 405)
  assert.equal((await fetch(origin + '/kb-app/unknown')).status, 404)
  assert.equal((await fetch(origin + '/kb-app/status', { headers: { origin: 'https://outside.example' } })).status, 403)
})
test('disposal unregisters routes and tools and can be called repeatedly', async t => {
  const { dispose, tools, routes } = await host(t)
  dispose(); dispose()
  assert.equal(tools.size, 0)
  assert.equal(routes.size, 0)
})
test('activation requires a selected workspace and rolls back partial host registration', t => {
  assert.throws(() => apply({}, {}), { code: 'DATA_ROOT_REQUIRED' })
  const root = mkdtempSync(join(tmpdir(), 'dsh-kb-rollback-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  let count = 0
  assert.throws(() => apply({
    tools: { register() { count++; return () => { count-- } } },
    webServer: { register() { throw new Error('route unavailable') } },
  }, { dataRoot: root }))
  assert.equal(count, 0)
})
test('trusted management project selection binds Agent tools; a model cannot activate a project itself',async t=>{
 const {tools,routes,privateCard}=await host(t)
 assert.equal((await tools.get('kb_read')!.execute({ref:privateCard})).ok,false)
 const server=createServer((req,res)=>{void routes.get('/kb-app')!.handler(req,res)});await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>{server.closeAllConnections();server.close()})
 const origin='http://127.0.0.1:'+(server.address() as any).port,html=await(await fetch(origin+'/kb-app')).text(),session=/name="studio-session" content="([^"]+)"/.exec(html)![1]!
 const response=await fetch(origin+'/kb-app/api',{method:'POST',headers:{'content-type':'application/json','x-studio-session':session},body:JSON.stringify({action:'project.save',args:{id:'alpha',positioning:'私有项目',audience:'运营',constraints:{platform:'desktop',entries:7,minWidth:1280,hard:[]},tokens:{background:'#f8fafc',surface:'#ffffff',text:'#17212b',accent:'#165d4a',spacing:16,radius:6,font:'system-ui',motion:100}}})});assert.equal((await response.json() as any).ok,true)
 assert.equal((await tools.get('kb_read')!.execute({ref:privateCard})).ok,true)
 assert.equal((await tools.get('kb_project')!.execute({action:'activate',id:'alpha'})).error.code,'INVALID_ACTION')
})
