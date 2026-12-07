import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KnowledgeService } from '../src/host/knowledge.ts'
import { Workflow, toRef } from '../src/host/workflow.ts'
const tokens = { background: '#f8fafc', surface: '#ffffff', text: '#17212b', accent: '#165d4a', spacing: 16, radius: 6, font: 'system-ui, sans-serif', motion: 100 }
export const criteria = [
  { id: 'overflow', kind: 'no_overflow', mandatory: true },
  { id: 'navigation', kind: 'count', selector: 'nav a', min: 7, mandatory: true },
  { id: 'table', kind: 'visible', selector: 'table', mandatory: true },
  { id: 'empty', kind: 'interaction', selector: '#filter', action: 'fill', value: '不存在的数据', target: '#empty', mandatory: true },
  { id: 'console', kind: 'console_clean', mandatory: true },
]
test('real browser-gated candidates -> trusted choice -> six-section spec -> fixed artifact -> unknown semantic review', { timeout: 60000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-flow-')), kb = new KnowledgeService(root), flow = new Workflow(kb)
  t.after(() => { flow.close(); kb.close(); rmSync(root, { recursive: true, force: true }) })
  const project = flow.project('create', { id: 'console', positioning: '客户数据控制台', audience: '运营人员', constraints: { platform: 'desktop', entries: 7, minWidth: 1280, hard: [] }, tokens })
  const matrix = flow.matrix({ id: 'matrix-layout', axes: { 结构: ['sidebar', 'top'] }, rules: [], guidance:[{id:'prefer-top',when:{field:'结构',op:'eq',value:'top'},score:2,reason:'顶栏保留更多表格横向空间'}], criteria })
  const set = await flow.variants({ projectRef: project, matrixRefs: [matrix], diversityAxes: ['结构'], maxVariants: 3 })
  assert.equal(set.eligible.length, 2)
  assert.equal(set.eligible[0].choices.结构,'top')
  assert.equal(set.eligible[0].score,2)
  assert.deepEqual(new Set(set.eligible.map((c: any) => c.choices.结构)), new Set(['sidebar', 'top']))
  assert.throws(() => flow.select({ projectRef: project, variantSetRef: set, variantId: set.eligible[0].id, why: '入口可达' }), { code: 'USER_INTENT_REQUIRED' })
  const userIntentRef = flow.intent('console', 'select', { variantSetRef: { id: set.id, revision: set.revision, contentHash: set.contentHash }, variantId: set.eligible[0].id })
  const selection = flow.select({ projectRef: project, variantSetRef: set, variantId: set.eligible[0].id, why: '入口可达', userIntentRef })
  assert.equal(selection.selectionMode,'engineering')
  const spec = flow.spec({ projectRef: project, selectionRef: selection })
  assert.deepEqual(Object.keys(spec.sections).sort(), ['components', 'hierarchy', 'layout', 'motion', 'responsive', 'states'])
  assert.equal(spec.resolvedTokens.accent, '#165d4a')
  const dir = join(root, 'projects/console/demo'); mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.html'), set.eligible[0].html)
  const artifact = flow.artifact({ projectRef: project, specRef: spec, entryPath: 'demo/index.html', resourcePaths: [] })
  const report = await flow.verify({ artifactRef: artifact, specRef: spec })
  assert.equal(report.stages.browser, 'completed')
  assert.equal(report.stages.semantic, 'unavailable')
  assert.equal(report.overall, 'needs_confirmation')
  assert.equal(report.items.every((item: any) => item.status === 'pass'), true)
  writeFileSync(join(dir, 'index.html'), set.eligible[0].html + '<p>变化</p>')
  await assert.rejects(flow.verify({ artifactRef: artifact, specRef: spec }), { code: 'ARTIFACT_CHANGED' })
})

function fakeCheck() {
  return async (_files: any, _entry: string, checkCriteria: any[], viewports: any[]) => ({
    stage: 'completed', checkerVersion: 'test-contract',
    items: checkCriteria.flatMap(item => viewports.map(viewport => ({ ...item, status: 'pass', actual: true, expected: true, viewport, evidencePaths: [] }))),
  })
}

async function controlledFixture(t: any, semantic?: (input: any) => Promise<any>) {
  const root = mkdtempSync(join(tmpdir(), 'dsh-flow-close-')), kb = new KnowledgeService(root), flow = new Workflow(kb, { semantic })
  t.after(() => { flow.close(); kb.close(); rmSync(root, { recursive: true, force: true }) })
  flow.checker.check = fakeCheck() as any
  const project = flow.project('create', { id: 'console', positioning: '客户数据控制台', audience: '运营人员', constraints: { platform: 'desktop', entries: 7, minWidth: 1280, hard: [] }, tokens })
  const matrix = flow.matrix({ id: 'matrix-layout', axes: { 结构: ['sidebar', 'top'] }, rules: [], criteria })
  const set = await flow.variants({ projectRef: project, matrixRefs: [matrix], diversityAxes: ['结构'], maxVariants: 2 })
  const userIntentRef = flow.intent('console', 'select', { variantSetRef: toRef(set), variantId: set.eligible[0]!.id })
  const selection = flow.select({ projectRef: project, variantSetRef: set, variantId: set.eligible[0]!.id, why: '入口可达', userIntentRef })
  const spec = flow.spec({ projectRef: project, selectionRef: selection })
  const dir = join(root, 'projects/console/demo'); mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.html'), set.eligible[0]!.html)
  const artifact = flow.artifact({ projectRef: project, specRef: spec, entryPath: 'demo/index.html', resourcePaths: [] })
  return { root, kb, flow, project, set, selection, spec, artifact }
}

function gate() {
  let startedResolve: () => void = () => {}
  let releaseResolve: () => void = () => {}
  const started = new Promise<void>(resolve => { startedResolve = resolve })
  const released = new Promise<void>(resolve => { releaseResolve = resolve })
  return { started, release: releaseResolve, startedResolve, released }
}

test('close before verify rejects instead of writing after shutdown', async t => {
  const { kb, flow, artifact, spec } = await controlledFixture(t)
  const before = kb.assets.list('verification', 'console').length
  flow.close()
  await assert.rejects(flow.verify({ artifactRef: artifact, specRef: spec }), { code: 'APPLICATION_CLOSED' })
  assert.equal(kb.assets.list('verification', 'console').length, before)
  assert.throws(() => flow.project('create', { id: 'closed', positioning: 'x', audience: 'y', constraints: { platform: 'desktop', entries: 1, minWidth: 320 } }), { code: 'APPLICATION_CLOSED' })
})

test('close during the browser await stops verify before semantic review and final write', async t => {
  let semanticCalls = 0
  const { kb, flow, artifact, spec } = await controlledFixture(t, async () => { semanticCalls++; return { stage: 'completed', isolationVerified: true, version: 'test', items: [] } })
  const before = kb.assets.list('verification', 'console').length
  const browser = gate()
  flow.checker.check = (async (..._args: any[]) => { browser.startedResolve(); await browser.released; return fakeCheck()(undefined, '', criteria, [{ width: 1440, height: 960 }]) }) as any
  const pending = flow.verify({ artifactRef: artifact, specRef: spec })
  await browser.started
  flow.close()
  browser.release()
  await assert.rejects(pending, { code: 'APPLICATION_CLOSED' })
  assert.equal(semanticCalls, 0, 'semantic review must not start after close')
  assert.equal(kb.assets.list('verification', 'console').length, before)
})

test('close during semantic review stops verify before the final report write', async t => {
  const semantic = gate()
  const { kb, flow, artifact, spec } = await controlledFixture(t, async () => {
    semantic.startedResolve()
    await semantic.released
    return { stage: 'completed', isolationVerified: true, version: 'test', items: [{ id: 'business-semantic', status: 'pass', mandatory: true, reason: 'reviewed' }] }
  })
  const before = kb.assets.list('verification', 'console').length
  const pending = flow.verify({ artifactRef: artifact, specRef: spec })
  await semantic.started
  flow.close()
  semantic.release()
  await assert.rejects(pending, { code: 'APPLICATION_CLOSED' })
  assert.equal(kb.assets.list('verification', 'console').length, before)
})

test('archiving the project during semantic review stops verify before the final write', async t => {
  const semantic = gate()
  const { kb, flow, project, artifact, spec } = await controlledFixture(t, async () => {
    semantic.startedResolve()
    await semantic.released
    return { stage: 'completed', isolationVerified: true, version: 'test', items: [{ id: 'business-semantic', status: 'pass', mandatory: true, reason: 'reviewed' }] }
  })
  const before = kb.assets.list('verification', 'console').length
  const pending = flow.verify({ artifactRef: artifact, specRef: spec })
  await semantic.started
  const current = flow.project('get', { id: 'console' })
  const userIntentRef = flow.intent('console', 'archive', { projectRef: toRef(current) })
  flow.project('archive', { id: 'console', userIntentRef })
  semantic.release()
  await assert.rejects(pending, { code: 'PROJECT_READ_ONLY' })
  assert.equal(kb.assets.list('verification', 'console').length, before)
})

test('cancel during semantic review propagates the signal and prevents a final report',async t=>{
 const semantic=gate(),controller=new AbortController();let receivedSignal:AbortSignal|undefined
 const {kb,flow,artifact,spec}=await controlledFixture(t,async input=>{receivedSignal=input.signal;semantic.startedResolve();await semantic.released;return{stage:'completed',isolationVerified:true,items:[{id:'business-semantic',mandatory:true,status:'pass'}]}})
 const before=kb.assets.list('verification','console').length,pending=flow.verify({artifactRef:artifact,specRef:spec,signal:controller.signal})
 await semantic.started;controller.abort();semantic.release()
 await assert.rejects(pending,{code:'AGENT_CANCELLED'});assert.equal(receivedSignal,controller.signal);assert.equal(kb.assets.list('verification','console').length,before)
})

test('a newly signed spec immediately invalidates the old report before any artifact revision',async t=>{
 const {flow,artifact,spec,project,set}=await controlledFixture(t)
 const report=await flow.verify({artifactRef:artifact,specRef:spec})
 assert.equal(flow.report(toRef(report),'console').compatibility.applicable,true)
 const detail={variantSetRef:toRef(set),variantId:set.eligible[0].id},selection=flow.select({projectRef:project,...detail,why:'工程回放：重新签发规范',userIntentRef:flow.intent('console','select',detail)})
 flow.spec({projectRef:project,selectionRef:selection})
 assert.equal(flow.report(toRef(report),'console').compatibility.applicable,false)
 await assert.rejects(flow.verify({artifactRef:artifact,specRef:spec}),{code:'STALE_SPEC'})
})
