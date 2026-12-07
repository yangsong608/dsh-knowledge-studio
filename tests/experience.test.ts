import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { Experience } from '../src/host/experience.ts'
import type { AgentRunner } from '../src/host/agent.ts'
import { StudioError } from '../src/shared/errors.ts'
import { draft } from './fixtures.ts'

const SOURCE = '# 导航\n入口较多时使用侧栏，入口较少时使用顶栏。\n# 表格\n表格应有清晰的列标题、筛选结果数和无结果空态。'
const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'interrupted', 'needs_human'])
type RunOptions = Parameters<AgentRunner['run']>[1]
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

class FakeAgent implements AgentRunner {
  calls: { prompt: string; options: RunOptions }[] = []
  capabilitiesHandler: (() => Promise<any>) | undefined
  private readonly handler: (prompt: string, options: RunOptions, call: number) => Promise<string> | string
  constructor(handler: (prompt: string, options: RunOptions, call: number) => Promise<string> | string = () => '{"drafts":[]}') {
    this.handler = handler
  }
  async run(task: string, options: RunOptions = {}): Promise<{ taskId: string; sessionId?: string; text: string }> {
    this.calls.push({ prompt: task, options })
    const call = this.calls.length, taskId = 'host-' + call
    options.onTask?.(taskId)
    const text = await this.handler(task, options, call)
    return { taskId, sessionId: 'sess-' + call, text }
  }
  async capabilities(): Promise<any> {
    if (!this.capabilitiesHandler) throw new StudioError('DISPATCHER_UNAVAILABLE')
    return this.capabilitiesHandler()
  }
}

function sourceId(prompt: string): string {
  const match = /来源快照:\s*(src-[a-z0-9]+)/.exec(prompt)
  assert.ok(match, 'prompt must contain the trusted snapshot id')
  return match[1]!
}

function modelDraft(snapshotId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: '入口较多时使用侧栏',
    intent: '为桌面控制台选择导航结构',
    claim: '入口较多且需要持续可见时，侧栏比顶栏更合适。',
    conditions: '桌面端、入口数量较多、需要同时看到当前分组。',
    counterexample: '入口很少时侧栏会浪费横向空间。',
    confidence: 0.8,
    evidence: [{ snapshotId, locator: { kind: 'lines', value: '1-2' }, quote: '入口较多时' }],
    ...extra,
  }
}
const response = (drafts: unknown[], reason?: string) => JSON.stringify({ drafts, ...(reason ? { reason } : {}) })

async function waitFor(check: () => boolean | Promise<boolean>, timeout = 5000): Promise<void> {
  const end = Date.now() + timeout
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out waiting for condition')
    await sleep(15)
  }
}

async function waitTask(exp: Experience, id: string, project?: string): Promise<any> {
  let found: any
  await waitFor(async () => {
    const state = await exp.call('studio.state', {}, project)
    found = state.tasks.find((task: any) => task.id === id)
    return !!found && TERMINAL.has(found.status)
  })
  return found
}

function setup(t: TestContext, agent: AgentRunner) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-experience-'))
  const app = new Application(root, { autoRebuild: false })
  const exp = new Experience(app, agent)
  t.after(() => { try { exp.stop() } catch { /* already stopped */ } try { app.close() } catch { /* already closed */ } rmSync(root, { recursive: true, force: true }) })
  return { root, app, exp }
}

function project(app: Application, id: string, refs: any[] = []) {
  return app.flow.project('create', {
    id, positioning: id + ' 工作台', audience: '运营人员',
    constraints: { platform: 'desktop', entries: 7, minWidth: 1280, hard: [] },
    tokens: { background: '#f8fafc', surface: '#ffffff', text: '#17212b', accent: '#165d4a', spacing: 16, radius: 6, font: 'system-ui, sans-serif', motion: 100 },
    refs,
  })
}

test('ingest persists a queued task, drafts a real snapshot, and confirm is idempotent without auto-writing cards', async t => {
  const agent = new FakeAgent(prompt => response([modelDraft(sourceId(prompt))]))
  const { app, exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' })
  assert.equal(task.id.startsWith('task-'), true)
  assert.equal(task.status, 'queued')

  const done = await waitTask(exp, task.id)
  assert.equal(done.status, 'completed')
  assert.match(done.snapshotId, /^src-/)
  assert.equal(done.draftRefs.length, 1)
  assert.equal(agent.calls.length, 1)
  assert.equal(agent.calls[0]!.options?.kind, 'ingest')
  assert.equal(agent.calls[0]!.options?.maxOutput, undefined)
  assert.ok(agent.calls[0]!.options?.signal)
  assert.match(agent.calls[0]!.prompt, /不可信数据/)
  assert.match(agent.calls[0]!.prompt, /<source>/)

  const source = await exp.call('studio.source', { snapshotId: done.snapshotId })
  assert.equal(source.text, SOURCE)
  assert.equal(source.manifest.id, done.snapshotId)

  let drafts = await exp.call('studio.drafts', { taskId: task.id })
  assert.equal(drafts.length, 1)
  assert.equal(drafts[0].id, 'draft-' + task.id.slice(5) + '-0')
  assert.equal(drafts[0].status, 'needs_review')
  assert.equal(drafts[0].scope, 'global')
  assert.equal(drafts[0].domain, 'ui')
  assert.equal(app.kb.store.list().cards.length, 0, 'ingest must not write cards')

  const fields = {
    title: '侧栏导航的适用条件', intent: '入口较多的桌面控制台如何选择导航',
    claim: '入口多且需持续可见时优先侧栏。', conditions: '桌面端，入口数量多。',
    counterexample: '入口很少时侧栏浪费空间。',
  }
  const originalRef = drafts[0]
  const confirmed = await exp.call('studio.confirm', { ref: originalRef, fields })
  const card = confirmed.card
  assert.equal(card.id, 'card-' + originalRef.id.slice(0, 64))
  assert.equal(card.scope, 'global')
  assert.equal(Object.hasOwn(card, 'projectId'), false)
  assert.equal(card.title, fields.title)
  assert.equal(card.status, 'active')
  assert.equal(card.confidence, originalRef.confidence)
  assert.deepEqual(card.evidence, originalRef.evidence)
  assert.deepEqual(card.constraints, { conditions: fields.conditions, counterexample: fields.counterexample })
  assert.deepEqual(card.relations, {})
  assert.equal(card.claim, fields.claim)
  assert.ok(card.body.includes(fields.claim) && card.body.includes(fields.conditions) && card.body.includes(fields.counterexample))
  assert.ok(Array.from(card.body as string).length <= 400)

  drafts = await exp.call('studio.drafts', { taskId: task.id })
  assert.equal(drafts[0].status, 'accepted')
  assert.equal(drafts[0].cardRef.id, card.id)

  const repeated = await exp.call('studio.confirm', { ref: originalRef, fields })
  assert.equal(repeated.card.id, card.id)
  assert.equal(repeated.cardRef.contentHash, card.contentHash)
  assert.equal(app.kb.store.list().cards.length, 1)
  assert.equal((await exp.call('studio.cards', {})).total, 1)
})

test('one repair is attempted with the source and prior output, then both host task ids are persisted', async t => {
  const agent = new FakeAgent((prompt, _options, call) => call === 1
    ? response([modelDraft(sourceId(prompt), { evidence: [{ snapshotId: sourceId(prompt), locator: { kind: 'lines', value: '1-999' }, quote: '入口较多时' }] })])
    : response([modelDraft(sourceId(prompt))]))
  const { exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' })
  const done = await waitTask(exp, task.id)
  assert.equal(done.status, 'completed')
  assert.equal(agent.calls.length, 2)
  assert.deepEqual(done.executionTaskIds, ['host-1', 'host-2'])
  assert.match(agent.calls[1]!.prompt, /上一次输出/)
  assert.match(agent.calls[1]!.prompt, /MODEL_OUTPUT_INVALID|INVALID_EVIDENCE/)
  assert.ok(agent.calls[1]!.prompt.includes('入口较多时'), 'repair must include the original required source')
  assert.ok(agent.calls[1]!.prompt.includes('1-999'), 'repair must include the retry data')
  assert.equal((await exp.call('studio.drafts', { taskId: task.id })).length, 1)
})

test('invalid output after exactly one repair fails visibly and writes no draft or card', async t => {
  const agent = new FakeAgent(prompt => response([modelDraft(sourceId(prompt), { confidence: 2 })]))
  const { app, exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'product', scope: 'global' })
  const failed = await waitTask(exp, task.id)
  assert.equal(failed.status, 'failed')
  assert.equal(agent.calls.length, 2)
  assert.equal(failed.error.code, 'MODEL_OUTPUT_INVALID')
  assert.equal((await exp.call('studio.drafts', { taskId: task.id })).length, 0)
  assert.equal(app.kb.store.list().cards.length, 0)
  assert.equal(app.kb.assets.list('draft').length, 0)
})

test('no drafts completes with the reason and oversized text is rejected before persistence', async t => {
  const agent = new FakeAgent(() => response([], '这是操作说明，没有可复用设计知识'))
  const { app, exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'km', scope: 'global' })
  const done = await waitTask(exp, task.id)
  assert.equal(done.status, 'completed')
  assert.match(done.message, /没有可复用设计知识/)
  assert.equal(done.draftRefs.length, 0)
  assert.equal(agent.calls.length, 1)

  const before = (await exp.call('studio.state', {})).tasks.length
  await assert.rejects(
    exp.call('studio.ingest', { input: { type: 'text', text: 'x'.repeat(100_001) }, domain: 'ui', scope: 'global' }),
    (error: any) => error instanceof StudioError && error.code === 'SOURCE_TOO_LARGE' && /更小/.test((error.details as any)?.message ?? ''),
  )
  assert.equal((await exp.call('studio.state', {})).tasks.length, before)
  assert.equal(app.kb.assets.list('draft').length, 0)
})

test('cancel aborts a running task and terminal state is not overwritten', async t => {
  let signal: AbortSignal | undefined
  const agent = new FakeAgent((_prompt, options) => new Promise<string>((_resolve, reject) => {
    signal = options?.signal ?? undefined
    options?.signal?.addEventListener('abort', () => reject(new StudioError('AGENT_CANCELLED')), { once: true })
  }))
  const { app, exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' })
  await waitFor(async () => (await exp.call('studio.task', { id: task.id })).status === 'running')
  const cancelled = await exp.call('studio.cancel', { id: task.id })
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(signal?.aborted, true)
  const stored = app.kb.state.db.prepare('SELECT detail_json FROM studio_tasks WHERE id=?').get(task.id) as any
  const snapshot = stored.detail_json
  await sleep(50)
  assert.equal((app.kb.state.db.prepare('SELECT detail_json FROM studio_tasks WHERE id=?').get(task.id) as any).detail_json, snapshot)
  assert.equal((await exp.call('studio.state', {})).tasks[0].status, 'cancelled')
})

test('stop aborts running work, marks queued/running interrupted and performs no later writes', async t => {
  let signal: AbortSignal | undefined
  const agent = new FakeAgent((_prompt, options) => new Promise<string>((_resolve, reject) => {
    signal = options?.signal ?? undefined
    options?.signal?.addEventListener('abort', () => reject(new StudioError('AGENT_CANCELLED')), { once: true })
  }))
  const { app, exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'tech', scope: 'global' })
  await waitFor(async () => (await exp.call('studio.task', { id: task.id })).status === 'running')
  exp.stop()
  assert.equal(signal?.aborted, true)
  const row = app.kb.state.db.prepare('SELECT status,detail_json FROM studio_tasks WHERE id=?').get(task.id) as any
  assert.equal(row.status, 'interrupted')
  const before = row.detail_json
  await sleep(50)
  assert.equal((app.kb.state.db.prepare('SELECT detail_json FROM studio_tasks WHERE id=?').get(task.id) as any).detail_json, before)
  await assert.rejects(exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' }), { code: 'APPLICATION_CLOSED' })
})

test('restart marks persisted queued/running tasks interrupted without retrying', async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-experience-restart-'))
  const app1 = new Application(root, { autoRebuild: false })
  const exp1 = new Experience(app1, new FakeAgent())
  const now = new Date().toISOString()
  app1.kb.state.db.prepare('INSERT INTO studio_tasks VALUES(?,?,?,?,?)').run('task-restart', 'ingest', 'running', null, JSON.stringify({
    id: 'task-restart', kind: 'ingest', status: 'running', input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global', createdAt: now, updatedAt: now, startedAt: now,
  }))
  // Do not let this app's normal shutdown mark the row; the next constructor must do it.
  ;(app1 as any).experience.stop = () => undefined
  app1.close()
  const agent = new FakeAgent()
  const app2 = new Application(root, { autoRebuild: false })
  const exp2 = new Experience(app2, agent)
  t.after(() => { exp2.stop(); app2.close(); rmSync(root, { recursive: true, force: true }) })
  const state = await exp2.call('studio.state', {})
  const task = state.tasks.find((item: any) => item.id === 'task-restart')
  assert.equal(task.status, 'interrupted')
  assert.match(task.message, /中断/)
  await sleep(30)
  assert.equal(agent.calls.length, 0)
  assert.equal((await exp2.call('studio.task', { id: 'task-restart' })).status, 'interrupted')
})

test('project authorization keeps private drafts/sources scoped and global cards omit projectId', async t => {
  const agent = new FakeAgent(prompt => response([modelDraft(sourceId(prompt))]))
  const { app, exp } = setup(t, agent)
  project(app, 'alpha')
  project(app, 'beta')
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' }, 'alpha')
  const done = await waitTask(exp, task.id, 'alpha')
  assert.equal(done.status, 'completed')
  assert.equal((await exp.call('studio.state', {}, 'beta')).tasks.length, 0)
  await assert.rejects(exp.call('studio.drafts', { taskId: task.id }, 'beta'), { code: 'NOT_FOUND' })

  // The global snapshot itself is readable from another project.
  assert.equal((await exp.call('studio.source', { snapshotId: done.snapshotId }, 'beta')).text, SOURCE)
  const privateSnapshot = await app.kb.snapshot({ type: 'text', text: 'alpha private' }, 'alpha')
  await assert.rejects(exp.call('studio.source', { snapshotId: privateSnapshot.id }, 'beta'), { code: 'EVIDENCE_NOT_AUTHORIZED' })

  const drafts = await exp.call('studio.drafts', { taskId: task.id }, 'alpha')
  assert.equal(drafts.length, 1)
  assert.equal(drafts[0].projectId, 'alpha')
  const card = (await exp.call('studio.confirm', { ref: drafts[0], fields: {} }, 'alpha')).card
  assert.equal(card.scope, 'global')
  assert.equal(Object.hasOwn(card, 'projectId'), false)

  const current = app.kb.assets.current('project', 'alpha')
  app.kb.assets.save('project', { ...current, status: 'archived' }, current.revision)
  const currentDraft = (await exp.call('studio.drafts', { taskId: task.id }, 'alpha'))[0]
  await assert.rejects(exp.call('studio.draft.save', { ref: currentDraft, fields: { title: '只读修改' } }, 'alpha'), { code: 'PROJECT_READ_ONLY' })
  await assert.rejects(exp.call('studio.confirm', { ref: currentDraft, fields: {} }, 'alpha'), { code: 'PROJECT_READ_ONLY' })
  await assert.rejects(exp.call('studio.brief', { request: '导航', count: 1 }, 'alpha'), { code: 'PROJECT_READ_ONLY' })
})

test('draft save/reject use CAS, whitelist form fields, and require needs_review', async t => {
  const agent = new FakeAgent(prompt => response([modelDraft(sourceId(prompt))]))
  const { exp } = setup(t, agent)
  const task = await exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' })
  await waitTask(exp, task.id)
  const original = (await exp.call('studio.drafts', { taskId: task.id }))[0]
  const saved = await exp.call('studio.draft.save', {
    ref: original,
    fields: { title: '修改后的标题', intent: '修改后的使用时机', claim: '修改后的结论。', conditions: '修改后的条件。', counterexample: '修改后的反例。', status: 'accepted', evil: 'ignored' },
  })
  assert.equal(saved.revision, 2)
  assert.equal(saved.title, '修改后的标题')
  assert.equal(saved.status, 'needs_review')
  assert.equal(Object.hasOwn(saved, 'evil'), false)
  assert.equal(saved.evidence.length, 1)
  await assert.rejects(exp.call('studio.draft.save', { ref: original, fields: { title: '过期写入' } }), { code: 'REVISION_CONFLICT' })
  const rejected = await exp.call('studio.reject', { ref: saved })
  assert.equal(rejected.status, 'rejected')
  await assert.rejects(exp.call('studio.draft.save', { ref: rejected, fields: { title: '不能修改' } }), { code: 'INVALID_DRAFT_STATE' })
  await assert.rejects(exp.call('studio.confirm', { ref: rejected, fields: {} }), { code: 'INVALID_DRAFT_STATE' })
})

test('cards browse/filter/paginate, card detail exposes real sources and history, card.save is CAS, adopt is idempotent', async t => {
  const { app, exp } = setup(t, new FakeAgent())
  project(app, 'alpha')
  project(app, 'beta')
  const snapA = await app.kb.snapshot({ type: 'text', text: '# 导航\n导航入口与侧栏结构。\n第二行说明。' })
  const snapB = await app.kb.snapshot({ type: 'text', text: '# 表格\n表格筛选与空状态。\n第二行说明。' })
  const makeCard = (id: string, title: string, intent: string, snapshot: any) => app.kb.write({
    cardDraft: draft({
      id, title, intent, body: title + ' 的正文说明。',
      evidence: [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: '1-2' }, quote: title.slice(0, 2) }],
    }),
    expectedRevision: 0, operationId: 'seed-' + id,
  }).card
  const cards = []
  for (let i = 1; i <= 12; i++) {
    const snapshot = i <= 6 ? snapA : snapB
    cards.push(makeCard('browse-' + i, (i <= 6 ? '导航模式 ' : '表格模式 ') + i, i <= 6 ? '导航与入口' : '筛选与空状态', snapshot))
  }
  const detail = makeCard('detail-card', '导航历史卡', '导航历史版本', snapA)
  app.kb.write({
    cardDraft: draft({
      id: 'beta-private', title: 'beta 私有导航', intent: '私有导航', body: 'beta 私有导航的正文。',
      scope: 'project', projectId: 'beta',
      evidence: [{ snapshotId: snapA.id, locator: { kind: 'lines', value: '1-2' }, quote: '导航' }],
    }),
    project: 'beta', expectedRevision: 0, operationId: 'seed-beta-private',
  })

  const first = await exp.call('studio.cards', { page: 1 }, 'alpha')
  assert.equal(first.total, 13)
  assert.equal(first.cards.length, 10)
  const second = await exp.call('studio.cards', { page: 2 }, 'alpha')
  assert.equal(second.cards.length, 3)
  assert.equal(second.total, 13)
  assert.equal((await exp.call('studio.cards', { query: '导航', page: 1 }, 'alpha')).total, 7)
  assert.equal((await exp.call('studio.cards', { source: snapB.contentHash, page: 1 }, 'alpha')).total, 6)
  assert.equal((await exp.call('studio.cards', { scope: 'project', page: 1 }, 'alpha')).total, 0)
  assert.equal(JSON.stringify(first).includes('beta-private'), false)

  const cardView = await exp.call('studio.card', { ref: detail }, 'alpha')
  assert.equal(cardView.card.id, 'detail-card')
  assert.equal(cardView.sources.length, 1)
  assert.equal(cardView.sources[0].manifest.id, snapA.id)
  assert.ok(cardView.sources[0].text.includes('导航入口'))
  assert.deepEqual(cardView.history.map((item: any) => item.revision), [1])

  const saved = await exp.call('studio.card.save', {
    ref: detail,
    fields: { title: '历史导航卡 v2', intent: '导航历史版本 v2', claim: '新结论。', conditions: '新条件。', counterexample: '新反例。' },
  })
  assert.equal(saved.card.revision, 2)
  assert.equal(saved.card.evidence.length, 1)
  assert.equal(saved.card.confidence, detail.confidence)
  await assert.rejects(exp.call('studio.card.save', { ref: detail, fields: { title: '过期写入' } }), { code: 'REVISION_CONFLICT' })
  const viewed = await exp.call('studio.card', { ref: saved.card }, 'alpha')
  assert.equal(viewed.history.length, 2)
  assert.equal(viewed.history[0].revision, 1)
  assert.equal(viewed.history[0].title, '导航历史卡')
  assert.equal(viewed.history[1].revision, 2)

  const adopted = await exp.call('studio.adopt', { ref: saved.card }, 'alpha')
  assert.equal(adopted.refs.some((ref: any) => ref.id === 'detail-card' && ref.contentHash === saved.card.contentHash), true)
  const again = await exp.call('studio.adopt', { ref: saved.card }, 'alpha')
  assert.equal(again.revision, adopted.revision)
  const cited = app.kb.state.db.prepare("SELECT count(*) n FROM usage_events WHERE kind='cited' AND card_id='detail-card'").get() as any
  assert.equal(Number(cited.n), 1)
  const alphaView = await exp.call('studio.card', { ref: saved.card }, 'alpha')
  assert.deepEqual(alphaView.usedBy.map((item: any) => item.id), ['alpha'])
  const betaView = await exp.call('studio.card', { ref: saved.card }, 'beta')
  assert.deepEqual(betaView.usedBy, [])

  const current = app.kb.assets.current('project', 'alpha')
  app.kb.assets.save('project', { ...current, status: 'archived' }, current.revision)
  await assert.rejects(exp.call('studio.adopt', { ref: saved.card }, 'alpha'), { code: 'PROJECT_READ_ONLY' })
})

test('legacy cards save title/intent only with the original body preserved, while their empty optional form fields stay allowed', async t => {
  const { app, exp } = setup(t, new FakeAgent())
  const snap = await app.kb.snapshot({ type: 'text', text: '# 旧卡\n旧正文第一行。\n旧正文第二行。' })
  const originalBody = '旧正文第一行。\n旧正文第二行。 '
  const legacy = app.kb.write({
    cardDraft: draft({
      id: 'legacy-card', title: '旧卡标题', intent: '旧卡使用时机', body: originalBody,
      constraints: { conditions: '来自约束的旧条件', desktop: true },
      evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-2' }, quote: '旧正文' }],
    }),
    expectedRevision: 0, operationId: 'seed-legacy-card',
  }).card
  assert.equal(Object.hasOwn(legacy, 'claim'), false)
  assert.equal(Object.hasOwn(legacy, 'conditions'), false)
  assert.equal(Object.hasOwn(legacy, 'counterexample'), false)

  // API callers may send only the changed fields; the original body must not be recomposed
  // with constraints.conditions or any other fallback text.
  const titleOnly = await exp.call('studio.card.save', { ref: legacy, fields: { title: '只改标题' } })
  assert.equal(titleOnly.card.revision, 2)
  assert.equal(titleOnly.card.title, '只改标题')
  assert.equal(titleOnly.card.intent, legacy.intent)
  assert.equal(titleOnly.card.body, originalBody)
  assert.equal(titleOnly.card.body.includes('来自约束的旧条件'), false)

  // The workbench always submits all five form fields. For a legacy card the claim
  // field is pre-filled with the old body while conditions/counterexample stay empty.
  const fullForm = await exp.call('studio.card.save', {
    ref: titleOnly.card,
    fields: { title: '只改标题二', intent: '新的使用时机', claim: titleOnly.card.body, conditions: '', counterexample: '' },
  })
  assert.equal(fullForm.card.revision, 3)
  assert.equal(fullForm.card.title, '只改标题二')
  assert.equal(fullForm.card.intent, '新的使用时机')
  assert.equal(fullForm.card.body, originalBody)
  assert.equal(fullForm.card.conditions, '')
  assert.equal(fullForm.card.counterexample, '')
  assert.equal(Object.hasOwn(fullForm.card, 'claim'), false, 'a title-only legacy edit must not migrate the body into claim')
  assert.equal((fullForm.card.body as string).match(/旧正文第一行/g)?.length, 1)
  assert.equal((fullForm.card.body as string).includes('来自约束的旧条件'), false)

  // Draft confirmation must keep requiring every extracted field; the legacy-card
  // allowance must not relax needs_review validation.
  const agent = new FakeAgent(prompt => response([modelDraft(sourceId(prompt))]))
  const exp2setup = setup(t, agent)
  const task = await exp2setup.exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'global' })
  await waitTask(exp2setup.exp, task.id)
  const pending = (await exp2setup.exp.call('studio.drafts', { taskId: task.id }))[0]
  assert.equal(pending.status, 'needs_review')
  await assert.rejects(exp2setup.exp.call('studio.draft.save', { ref: pending, fields: { conditions: '' } }), { code: 'INVALID_DRAFT_FIELD' })
  await assert.rejects(exp2setup.exp.call('studio.confirm', { ref: pending, fields: { counterexample: '' } }), { code: 'INVALID_DRAFT_FIELD' })
  assert.equal((await exp2setup.exp.call('studio.drafts', { taskId: task.id }))[0].status, 'needs_review')
})

test('studio.cards search matches card aliases like the underlying retrieval index', async t => {
  const { app, exp } = setup(t, new FakeAgent())
  const snap = await app.kb.snapshot({ type: 'text', text: '# 别名\n侧边栏导航。' })
  const card = app.kb.write({
    cardDraft: draft({
      id: 'alias-card', title: '导航结构', intent: '选择桌面导航', body: '入口较多时优先侧栏。', aliases: ['sidenav', '侧边栏'],
      evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-2' }, quote: '侧边栏' }],
    }),
    expectedRevision: 0, operationId: 'seed-alias-card',
  }).card
  const byEnglishAlias = await exp.call('studio.cards', { query: 'sidenav', page: 1 })
  assert.equal(byEnglishAlias.total, 1)
  assert.equal(byEnglishAlias.cards[0].id, card.id)
  const byChineseAlias = await exp.call('studio.cards', { query: '侧边栏', page: 1 })
  assert.equal(byChineseAlias.total, 1)
  assert.equal(byChineseAlias.cards[0].id, card.id)
  assert.equal((await exp.call('studio.cards', { query: '完全无关的搜索词', page: 1 })).total, 0)
})

test('brief keeps mandatory project refs, adds at most three lexical matches, dedups refs, and saves gaps', async t => {
  const { app, exp } = setup(t, new FakeAgent())
  const snap = await app.kb.snapshot({ type: 'text', text: '# 依据\n筛选结果数应明确，空状态应给出下一步。\n第二行。' })
  const makeCard = (id: string, title: string, intent: string) => app.kb.write({
    cardDraft: draft({ id, title, intent, body: title + ' 的正文。', evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-2' }, quote: '筛选' }] }),
    expectedRevision: 0, operationId: 'brief-seed-' + id,
  }).card
  const mandatoryA = makeCard('mandatory-a', '导航固定依据', '入口分组')
  const mandatoryB = makeCard('mandatory-b', '表格固定依据', '表格列结构')
  makeCard('match-c', '筛选结果数', '筛选 结果数')
  makeCard('match-d', '空状态引导', '空状态 下一步')
  makeCard('match-e', '筛选空状态合并', '筛选 空状态')
  makeCard('unrelated-f', '配色对比', '颜色对比度')
  project(app, 'alpha', [mandatoryA, mandatoryB])
  const brief = await exp.call('studio.brief', { request: '筛选 空状态', count: 2 }, 'alpha')
  const refs = brief.knowledge.map((item: any) => item.ref)
  assert.deepEqual(refs.slice(0, 2).map((ref: any) => ref.id), ['mandatory-a', 'mandatory-b'])
  assert.ok(brief.knowledge.length <= 5)
  assert.equal(new Set(refs.map((ref: any) => ref.id + ':' + ref.revision + ':' + ref.contentHash)).size, refs.length)
  for (const item of brief.knowledge) assert.doesNotThrow(() => app.kb.store.read(item.ref, 'alpha'))
  assert.deepEqual(brief.notUsed, [])
  assert.ok(Array.isArray(brief.gaps))
  const stored = app.kb.assets.read('brief', { id: brief.id, revision: brief.revision, contentHash: brief.contentHash }, 'alpha')
  assert.equal(stored.request, '筛选 空状态')
  const none = await exp.call('studio.brief', { request: '完全无关的检索词 xyz', count: 1 }, 'alpha')
  assert.equal(none.knowledge.length, 2, 'mandatory dependencies are never dropped')
  assert.ok(none.gaps.length > 0)
  await assert.rejects(exp.call('studio.brief', { request: '', count: 1 }, 'alpha'), { code: 'INVALID_REQUEST' })
  await assert.rejects(exp.call('studio.brief', { request: '导航', count: 5 }, 'alpha'), { code: 'INVALID_REQUEST' })
  await assert.rejects(exp.call('studio.brief', { request: '导航', count: 1 }), { code: 'PROJECT_CONTEXT_REQUIRED' })
})

test('brief exposes authorized but unused knowledge with concrete reasons and never leaks another project', async t => {
  const { app, exp } = setup(t, new FakeAgent())
  const snap = await app.kb.snapshot({ type: 'text', text: '# 依据\n筛选结果数应明确，空状态应给出下一步。\n第二行。' })
  const makeCard = (id: string, title: string, intent: string, extra: Record<string, unknown> = {}) => app.kb.write({
    cardDraft: draft({ id, title, intent, body: title + ' 的正文。', evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-2' }, quote: '筛选' }], ...extra }),
    expectedRevision: 0, operationId: 'unused-seed-' + id,
  }).card
  const mandatory = makeCard('mandatory-filter', '筛选固定依据', '筛选 空状态')
  const matching = ['match-one', 'match-two', 'match-three', 'match-four'].map((id, index) => makeCard(id, '筛选空状态候选 ' + (index + 1), '筛选 空状态'))
  const expired = makeCard('expired-filter', '过期筛选规则', '筛选 空状态', { status: 'expired' })
  const incompatible = makeCard('mobile-filter', '移动端筛选规则', '筛选 空状态', { constraints: { platform: 'mobile' } })
  project(app, 'alpha', [mandatory])
  project(app, 'beta')
  const betaPrivate = app.kb.write({
    cardDraft: draft({
      id: 'beta-private-filter', title: 'beta 私有筛选规则', intent: '筛选 空状态', body: 'beta 私有筛选正文。',
      scope: 'project', projectId: 'beta',
      evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-2' }, quote: '筛选' }],
    }),
    project: 'beta', expectedRevision: 0, operationId: 'unused-seed-beta-private',
  }).card
  assert.equal(betaPrivate.projectId, 'beta')

  const brief = await exp.call('studio.brief', { request: '筛选 空状态', count: 2 }, 'alpha')
  const usedIds = new Set(brief.knowledge.map((item: any) => item.ref.id))
  const unusedById = new Map(brief.notUsed.map((item: any) => [item.ref.id, item]))
  assert.ok(brief.notUsed.length > 0, 'authorized candidates that were not adopted must be explained')
  assert.equal(usedIds.has(mandatory.id), true, 'mandatory project refs are always adopted')
  assert.equal(unusedById.has(mandatory.id), false)
  const leftoverMatches = matching.filter(card => !usedIds.has(card.id)).map(card => card.id)
  assert.ok(leftoverMatches.length > 0, 'this fixture retrieves more than three lexical matches')
  for (const id of leftoverMatches) {
    const item: any = unusedById.get(id)
    assert.ok(item, 'a lexical match that did not make the adopted set must be listed')
    assert.match(item.reason, /字面|关键词|最多 3 条|未做语义/)
  }
  assert.match((unusedById.get(expired.id) as any).reason, /expired|过期/)
  assert.match((unusedById.get(incompatible.id) as any).reason, /platform|硬约束/)
  for (const item of brief.notUsed) {
    assert.ok(item.title && item.reason, 'notUsed rows need a readable title and concrete reason')
    assert.doesNotThrow(() => app.kb.store.read(item.ref, 'alpha'), 'notUsed refs must stay inside the authorized scope')
  }
  assert.equal(JSON.stringify(brief).includes('beta-private-filter'), false)
  assert.equal(JSON.stringify(brief).includes('beta 私有筛选规则'), false)
  const stored = app.kb.assets.read('brief', { id: brief.id, revision: brief.revision, contentHash: brief.contentHash }, 'alpha')
  assert.deepEqual(stored.notUsed.map((item: any) => item.ref.id), brief.notUsed.map((item: any) => item.ref.id))
})

test('state uses verify- acceptance reports, annotates applicability, and keeps stale reports readable', async t => {
  const { app, exp } = setup(t, new FakeAgent())
  const alpha = project(app, 'alpha')
  const ref = (asset: any) => ({ id: asset.id, revision: asset.revision, contentHash: asset.contentHash })
  const spec = app.kb.assets.save('spec', {
    id: 'spec-report', projectId: 'alpha', projectRef: ref(alpha), matrixRefs: [], criteria: [], viewports: [], requiredStates: [],
  }, 0, 'spec-report-create', 'alpha')
  const artifact = app.kb.assets.save('artifact', {
    id: 'artifact-report', projectId: 'alpha', specRef: ref(spec), entryPath: 'index.html', resources: [],
  }, 0, 'artifact-report-create', 'alpha')
  const verify = app.kb.assets.save('verification', {
    id: 'verify-report', projectId: 'alpha', artifactRef: ref(artifact), specRef: ref(spec),
    criterionRefs: [], items: [], stages: {}, overall: 'needs_confirmation',
  }, 0, 'verify-report-create', 'alpha')
  app.kb.assets.save('verification', {
    id: 'quality-report', projectId: 'alpha', projectRef: ref(alpha), items: [], stages: {}, overall: 'passed',
  }, 0, 'quality-report-create', 'alpha')

  let state = await exp.call('studio.state', {}, 'alpha')
  assert.equal(state.latestReport.id, verify.id, 'quality checks are not implementation acceptance reports')
  assert.equal(state.latestReport.overall, 'needs_confirmation')
  assert.equal(state.latestReport.compatibility.applicable, true)
  assert.deepEqual(state.latestReport.compatibility.reasons, [])

  project(app, 'beta')
  app.kb.assets.save('verification', { id: 'quality-only', projectId: 'beta', items: [], overall: 'passed' }, 0, 'quality-only-create', 'beta')
  const betaState = await exp.call('studio.state', {}, 'beta')
  assert.equal(Object.hasOwn(betaState, 'latestReport'), false, 'a quality-only project has no acceptance report')

  app.kb.assets.save('artifact', { ...artifact, id: 'artifact-report', projectId: 'alpha', specRef: ref(spec), resources: [] }, artifact.revision, 'artifact-report-revise', 'alpha')
  state = await exp.call('studio.state', {}, 'alpha')
  assert.equal(state.latestReport.id, verify.id, 'the stale acceptance report remains readable')
  assert.equal(state.latestReport.overall, 'needs_confirmation')
  assert.equal(state.latestReport.compatibility.applicable, false)
  assert.ok(state.latestReport.compatibility.reasons.includes('artifact_revision_changed'))
})

test('structured validation and capabilities failures stay visible without claiming isolation', async t => {
  const agent = new FakeAgent()
  agent.capabilitiesHandler = async () => ({ version: 'fake-1.0', default_model: 'fake-model', isolationVerified: true, credential_mode: 'managed' })
  const { exp } = setup(t, agent)
  const caps = await exp.call('studio.capabilities', {})
  assert.equal(caps.version, 'fake-1.0')
  assert.equal(caps.default_model, 'fake-model')
  assert.equal(caps.isolationVerified, false)

  agent.capabilitiesHandler = async () => { throw new StudioError('DISPATCHER_UNAVAILABLE', { command: 'doctor' }) }
  const unavailable = await exp.call('studio.capabilities', {})
  assert.equal(unavailable.available, false)
  assert.equal(unavailable.error.code, 'DISPATCHER_UNAVAILABLE')
  assert.equal(unavailable.isolationVerified, false)

  await assert.rejects(exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'wat', scope: 'global' }), { code: 'INVALID_DOMAIN' })
  await assert.rejects(exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'project' }), { code: 'PROJECT_CONTEXT_REQUIRED' })
  await assert.rejects(exp.call('studio.ingest', { input: { type: 'text', text: SOURCE }, domain: 'ui', scope: 'wat' }), { code: 'INVALID_SCOPE' })
  await assert.rejects(exp.call('studio.design', {}), { code: 'INVALID_ACTION' })
  await assert.rejects(exp.call('studio.task', { id: 'task-missing' }), { code: 'NOT_FOUND' })
})
