import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CardStore } from '../src/host/store.ts'
import { draft } from './fixtures.ts'

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-kb-test-'))
  const store = new CardStore(root)
  t.after(() => { store.close(); rmSync(root, { recursive: true, force: true }) })
  return { root, store }
}
test('updating a card keeps the precise old Ref readable and persists across reopen', t => {
  const { root, store } = fixture(t)
  const first = store.write({ cardDraft: draft(), expectedRevision: 0, operationId: 'create-1' }).card
  const second = store.write({ cardDraft: draft({ title: '更新导航' }), expectedRevision: 1, expectedHash: first.contentHash, operationId: 'update-1' }).card
  assert.equal(second.revision, 2)
  assert.equal(store.read(first).title, '导航结构')
  const reopened = new CardStore(root)
  try { assert.deepEqual(reopened.read(second), second) } finally { reopened.close() }
  assert.throws(() => store.read({ ...first, contentHash: '0'.repeat(64) }), { code: 'REF_MISMATCH' })
})
test('stale compare-and-swap cannot overwrite newer content', t => {
  const { store } = fixture(t)
  store.write({ cardDraft: draft(), expectedRevision: 0, operationId: 'create-1' })
  assert.throws(() => store.write({ cardDraft: draft({ title: '丢失更新' }), expectedRevision: 0, operationId: 'update-2' }), { code: 'REVISION_CONFLICT' })
})
test('operation replay returns the saved version and changed payload is rejected', t => {
  const { store } = fixture(t)
  const req = { cardDraft: draft(), expectedRevision: 0, operationId: 'create-1' }
  const first = store.write(req)
  assert.deepEqual(store.write(req), first)
  assert.throws(() => store.write({ ...req, cardDraft: draft({ title: '不同内容' }) }), { code: 'OPERATION_CONFLICT' })
})
test('private cards stay private and ids cannot move between projects or scopes', t => {
  const { store } = fixture(t)
  const card = store.write({ cardDraft: draft({ scope: 'project', projectId: 'alpha' }), project: 'alpha', expectedRevision: 0, operationId: 'private-1' }).card
  assert.equal(store.read(card, 'alpha').id, 'ui-nav')
  for (const project of [undefined, 'beta']) assert.throws(() => store.read(card, project), { code: 'NOT_FOUND' })
  assert.throws(() => store.write({ cardDraft: draft(), expectedRevision: 1, operationId: 'move-1' }), { code: 'NOT_FOUND' })
})
test('tampering with the authority file fails closed instead of returning stale state', t => {
  const { root, store } = fixture(t)
  const card = store.write({ cardDraft: draft(), expectedRevision: 0, operationId: 'create-1' }).card
  const path = join(root, 'kb/cards/ui/ui-nav.md')
  writeFileSync(path, readFileSync(path, 'utf8').replace('导航结构', '篡改结构'))
  assert.throws(() => store.read(card), { code: 'HASH_MISMATCH' })
})
test('two real processes cannot both replace the same revision', { timeout: 10000 }, async t => {
  const { root, store } = fixture(t)
  store.write({ cardDraft: draft(), expectedRevision: 0, operationId: 'seed' })
  const children = ['writer-a', 'writer-b'].map(label => fork(new URL('./helpers/writer.ts', import.meta.url), [root, label], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] }))
  t.after(() => { for (const child of children) child.kill() })
  await Promise.all(children.map(child => once(child, 'message')))
  const pending = children.map(child => once(child, 'message'))
  for (const child of children) child.send('write')
  const results = (await Promise.all(pending)).map(([value]) => value as { ok: boolean; code?: string; ref?: any })
  assert.equal(results.filter(r => r.ok).length, 1)
  assert.ok(['OBJECT_BUSY', 'REVISION_CONFLICT'].includes(results.find(r => !r.ok)!.code!))
  const winner = results.find(r => r.ok)!.ref
  assert.equal(store.read(winner).revision, 2)
})
test('prepared journal resumes after history save and after atomic replacement without creating another revision', t => {
  const { root, store } = fixture(t)
  const first = store.write({ cardDraft: draft(), expectedRevision: 0, operationId: 'seed' }).card
  const path = join(root, 'kb/cards/ui/ui-nav.md'), original = readFileSync(path, 'utf8')
  const second = store.write({ cardDraft: draft({ title: '恢复后的导航' }), expectedRevision: 1, operationId: 'update' }).card
  const state = new DatabaseSync(join(root, 'kb/state.db'))
  try {
    writeFileSync(path, original)
    state.prepare("UPDATE operations SET stage = 'prepared' WHERE operation_id = 'update'").run()
    assert.throws(() => store.read(first), { code: 'RECOVERY_REQUIRED' })
    store.recover()
    assert.deepEqual(store.read(second), second)
    state.prepare("UPDATE operations SET stage = 'prepared' WHERE operation_id = 'update'").run()
    store.recover()
    assert.deepEqual(store.read(second), second)
    assert.deepEqual(store.read(first), first)
  } finally { state.close() }
})
test('corrupt private cards do not disclose their existence through validation errors', t => {
  const { root, store } = fixture(t)
  const card = store.write({ cardDraft: draft({ scope: 'project', projectId: 'alpha' }), project: 'alpha', expectedRevision: 0, operationId: 'private' }).card
  writeFileSync(join(root, 'projects/alpha/cards/ui-nav.md'), 'broken private card')
  assert.throws(() => store.read(card), { code: 'NOT_FOUND' })
})
test('unmanaged project directories do not break unrelated global reads', t => {
  const { root, store } = fixture(t)
  const card = store.write({ cardDraft: draft(), expectedRevision: 0, operationId: 'seed' }).card
  mkdirSync(join(root, 'projects', 'unmanaged notes'))
  assert.deepEqual(store.read(card), card)
  assert.equal(store.write({ cardDraft: draft({ title: '新的结构' }), expectedRevision: 1, operationId: 'update' }).card.revision, 2)
})
test('a real SIGKILL lock owner can be reclaimed without stealing a live process lock',{timeout:10000},async t=>{
 const {root,store}=fixture(t),child=fork(new URL('./helpers/lock-owner.ts',import.meta.url),[root],{stdio:['ignore','ignore','pipe','ipc']})
 t.after(()=>child.kill('SIGKILL'));await once(child,'message')
 assert.throws(()=>store.coordinate('killed-lock',()=>true),{code:'OBJECT_BUSY'})
 const exited=once(child,'exit');child.kill('SIGKILL');await exited
 assert.equal(store.coordinate('killed-lock',()=>true),true)
})
