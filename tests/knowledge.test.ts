import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, existsSync, unlinkSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { KnowledgeService } from '../src/host/knowledge.ts'
import { Ingest } from '../src/host/ingest.ts'
import { Workflow } from '../src/host/workflow.ts'
import { draft } from './fixtures.ts'

const source = '# 导航\n为桌面控制台选择导航结构。入口较多时评估侧栏，入口较少时使用顶栏。\n# 表格\n表格应提供清晰的列标题、筛选结果数和无结果空态。'
test('snapshot evidence, Chinese search and rebuilding preserve authority and persistent events', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-knowledge-'))
  let kb = new KnowledgeService(root)
  t.after(() => { kb.close(); rmSync(root, { recursive: true, force: true }) })
  const snapshot = await kb.snapshot({ type: 'text', text: source })
  const req = { cardDraft: draft({ evidence: [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: '1-2' } }] }), expectedRevision: 0, operationId: 'nav-create' }
  const result = kb.write(req)
  assert.equal(result.indexed, true)
  const found = kb.query({ intent: '导航放哪', k: 3 })
  assert.equal(found.hits[0].ref.id, 'ui-nav')
  assert.ok(found.hits[0].why.fields.includes('title'))
  assert.equal(kb.query({ intent: '完全无关词' }).hits.length, 0)
  assert.throws(() => kb.query({ intent: '  ' }), { code: 'EMPTY_QUERY' })
  assert.throws(() => kb.query({ intent: '导航', k: 4 }), { code: 'INVALID_QUERY' })
  const job = await new Ingest(kb).run('submit',{input:{type:'text',text:'等待人工处理的持久来源'},operationId:'persistent-job'})
  const matrix = new Workflow(kb).matrix({id:'matrix-persistent',title:'筛选结构矩阵',axes:{结构:['sidebar']},rules:[],criteria:[{id:'table',kind:'visible',selector:'table',mandatory:true}]})
  const eventsBefore = kb.state.db.prepare('SELECT count(*) n FROM usage_events').get()!.n
  const authority = readFileSync(join(root, 'kb/cards/ui/ui-nav.md'), 'utf8')
  kb.close(); unlinkSync(join(root, 'kb/index.db'))
  kb = new KnowledgeService(root); kb.rebuild()
  assert.equal(kb.state.db.prepare('SELECT count(*) n FROM usage_events').get()!.n,eventsBefore)
  assert.equal(kb.state.job(job.job_id).stage,'needs_human')
  assert.equal(kb.query({intent:'筛选结构',assetKind:'matrix'}).hits[0].ref.contentHash,matrix.contentHash)
  assert.equal(kb.query({ intent: '导航' }).hits[0].ref.contentHash, result.card.contentHash)
  assert.equal(readFileSync(join(root, 'kb/cards/ui/ui-nav.md'), 'utf8'), authority)
  assert.ok(existsSync(join(root, 'kb/state.db')))
})
test('secrets never reach raw files or state and evidence ranges are checked against actual snapshot text', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-source-'))
  const kb = new KnowledgeService(root)
  t.after(() => { kb.close(); rmSync(root, { recursive: true, force: true }) })
  const fakeSecret = 'sk-' + 'x'.repeat(35)
  await assert.rejects(kb.snapshot({ type: 'text', text: fakeSecret }), { code: 'SENSITIVE_INPUT' })
  assert.equal(existsSync(join(root, 'kb/raw')) && readdirSync(join(root, 'kb/raw')).length > 0, false)
  const snapshot = await kb.snapshot({ type: 'text', text: source + '\nAuthorization: harmless' })
  assert.equal(readFileSync(join(root, snapshot.rawPath), 'utf8').includes('Authorization:'), false)
  assert.throws(() => kb.write({ cardDraft: draft({ evidence: [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: '99-100' } }] }), expectedRevision: 0, operationId: 'bad-anchor' }), { code: 'INVALID_EVIDENCE' })
})
test('exact duplicate is blocked across levels while a specialized card remains a reviewable neighbor', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-neighbor-')), kb = new KnowledgeService(root)
  t.after(() => { kb.close(); rmSync(root, { recursive: true, force: true }) })
  const snapshot = await kb.snapshot({ type: 'text', text: source })
  const evidence = [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: '1-2' } }]
  kb.write({ cardDraft: draft({ evidence }), expectedRevision: 0, operationId: 'first' })
  assert.throws(() => kb.write({ cardDraft: draft({ id: 'other-nav', level: 'L1', evidence }), expectedRevision: 0, operationId: 'duplicate' }), { code: 'EXACT_DUPLICATE' })
  const result = kb.write({ cardDraft: draft({ id: 'small-nav', level: 'L1', body: '仅适用于小屏幕入口。导航入口较多时允许抽屉。', evidence }), expectedRevision: 0, operationId: 'specialized' })
  assert.equal(result.stored, true)
  assert.equal(result.neighbors[0].kind, 'overlap')
})
test('private evidence and private search cannot leak into a global write or another project', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-private-')), kb = new KnowledgeService(root)
  t.after(() => { kb.close(); rmSync(root, { recursive: true, force: true }) })
  const snapshot = await kb.snapshot({ type: 'text', text: source }, 'alpha')
  const cardDraft = draft({ scope: 'project', projectId: 'alpha', evidence: [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: '1-2' } }] })
  kb.write({ cardDraft, project: 'alpha', expectedRevision: 0, operationId: 'private' })
  assert.equal(kb.query({ intent: '导航', project: 'beta' }).matchedCount, 0)
  assert.equal(kb.query({ intent: '导航', project: 'alpha' }).hits.length, 1)
  assert.throws(() => kb.write({ cardDraft: { ...cardDraft, id: 'global-nav', scope: 'global', projectId: undefined }, expectedRevision: 0, operationId: 'leak' }), { code: 'EVIDENCE_NOT_AUTHORIZED' })
})
test('index failure preserves one authority revision and rebuild retries only the projection',async t=>{
 const root=mkdtempSync(join(tmpdir(),'dsh-index-pending-')),kb=new KnowledgeService(root)
 t.after(()=>{kb.close();rmSync(root,{recursive:true,force:true})})
 const snapshot=await kb.snapshot({type:'text',text:source}),request={cardDraft:draft({evidence:[{snapshotId:snapshot.id,locator:{kind:'lines',value:'1-2'}}]}),expectedRevision:0,operationId:'pending-write'}
 const rebuild=kb.index.rebuild.bind(kb.index);kb.index.rebuild=(force=true)=>{if(force)throw new Error('injected-index-failure');return rebuild(false)}
 const result=kb.write(request);assert.equal(result.stored,true);assert.equal(result.indexed,false);assert.equal(result.card.revision,1)
 assert.equal(kb.state.db.prepare("SELECT stage FROM operations WHERE operation_id='pending-write'").get()!.stage,'index_pending')
 kb.index.rebuild=rebuild;kb.rebuild();assert.equal(kb.state.db.prepare("SELECT stage FROM operations WHERE operation_id='pending-write'").get()!.stage,'indexed')
 assert.equal(kb.write(request).card.revision,1);assert.equal(kb.query({intent:'导航'}).hits[0].ref.contentHash,result.card.contentHash)
})
