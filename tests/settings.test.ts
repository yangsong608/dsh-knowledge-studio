import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { AgentRunner } from '../src/host/agent.ts'
import { ConfiguredAgent } from '../src/host/configured-agent.ts'
import {
  DEFAULT_TEXT_MODEL,
  StudioSettings,
  createDefaultSettings,
  type StudioSettingsOptions,
  type ModelCatalog,
} from '../src/host/settings.ts'

const FAKE_DISPATCHER = `#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
const dir = path.dirname(fs.realpathSync(process.argv[1]))
const args = process.argv.slice(2)
const option = name => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined }
const log = entry => fs.appendFileSync(path.join(dir, 'calls.jsonl'), JSON.stringify(entry) + '\\n')
const tasksDir = path.join(dir, 'tasks')
fs.mkdirSync(tasksDir, { recursive: true })
const command = args[0]
if (command === 'models') {
  const file = path.join(dir, 'models.json')
  if (!fs.existsSync(file)) { process.stderr.write('missing models catalog\\n'); process.exit(2) }
  process.stdout.write(fs.readFileSync(file, 'utf8'))
  process.exit(0)
}
if (command === 'submit') {
  const taskFile = option('--task-file')
  const task = fs.readFileSync(taskFile, 'utf8')
  const id = 'task-settings-' + Date.now() + '-' + Math.random().toString(16).slice(2, 8)
  const folder = path.join(tasksDir, id)
  fs.mkdirSync(folder, { recursive: true })
  const state = { id, status: 'queued', exit_code: null, session_id: null, result_path: path.join(folder, 'result.txt'), task, args }
  fs.writeFileSync(path.join(folder, 'state.json'), JSON.stringify(state))
  log({ cmd: 'submit', id, args, task, mode: fs.statSync(taskFile).mode & 0o777, pid: process.pid })
  process.stdout.write(JSON.stringify(state))
  process.exit(0)
}
const id = command === 'work' ? option('--task') : args[1]
const statePath = path.join(tasksDir, String(id), 'state.json')
if (!fs.existsSync(statePath)) { process.stdout.write(JSON.stringify({ error: 'Unknown task ID' })); process.exit(2) }
if (command === 'work') {
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
  state.status = 'completed'
  state.exit_code = 0
  state.session_id = 'sess-settings'
  fs.writeFileSync(state.result_path, 'answer:' + state.task)
  fs.writeFileSync(statePath, JSON.stringify(state))
  process.stdout.write(JSON.stringify({ tasks: [state], stopped: false }))
  process.exit(0)
}
if (command === 'show') { process.stdout.write(fs.readFileSync(statePath, 'utf8')); process.exit(0) }
if (command === 'cancel') {
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
  state.status = 'cancelled'
  fs.writeFileSync(statePath, JSON.stringify(state))
  process.stdout.write(JSON.stringify(state))
  process.exit(0)
}
process.stderr.write('unsupported command\\n')
process.exit(2)
`

interface FakeDispatcher {
  root: string
  script: string
  modelsPath: string
  callsPath: string
}

function modelDocument(models: Record<string, any[]> = {
  'opencode-go': [{ id: 'deepseek-v4.1-flash' }],
}): Record<string, unknown> {
  return {
    default: DEFAULT_TEXT_MODEL,
    providers: models,
    remote_inference_tested: false,
    credential_mode: 'DSH managed store; no secret file copied',
  }
}

function fakeDispatcher(t: TestContext, models: Record<string, unknown> = modelDocument()): FakeDispatcher {
  const root = mkdtempSync(join(tmpdir(), 'studio-settings-models-'))
  const script = join(root, 'fake-dispatcher.mjs')
  const modelsPath = join(root, 'models.json')
  const callsPath = join(root, 'calls.jsonl')
  writeFileSync(script, FAKE_DISPATCHER, { mode: 0o755 })
  chmodSync(script, 0o755)
  writeFileSync(modelsPath, JSON.stringify(models))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return { root, script, modelsPath, callsPath }
}

function sandbox(t: TestContext, options: StudioSettingsOptions = {}) {
  const root = mkdtempSync(join(tmpdir(), 'studio-settings-'))
  const db = new DatabaseSync(join(root, 'state.db'))
  let closed = false
  t.after(() => {
    if (!closed) { closed = true; db.close() }
    rmSync(root, { recursive: true, force: true })
  })
  return { root, db, settings: new StudioSettings({ db, root }, options) }
}

function calls(fake: FakeDispatcher): any[] {
  if (!existsSync(fake.callsPath)) return []
  return readFileSync(fake.callsPath, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
}

function submitCalls(fake: FakeDispatcher): any[] {
  return calls(fake).filter(call => call.cmd === 'submit')
}

function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

test('constructor accepts app, db/root and explicit store forms without exposing storage paths', async t => {
  const { root, db } = sandbox(t)
  const app = { kb: { state: { db }, layout: { dataRoot: root } } }
  const fromApp = new StudioSettings(app)
  const fromDbRoot = new StudioSettings(db, root)
  const fromStore = new StudioSettings({ db, root })
  assert.equal(fromApp.snapshot().text.model, DEFAULT_TEXT_MODEL)
  assert.equal(fromDbRoot.snapshot().text.model, DEFAULT_TEXT_MODEL)
  assert.equal(fromStore.snapshot().text.model, DEFAULT_TEXT_MODEL)
  assert.equal(JSON.stringify(fromApp.snapshot()).includes(root), false)
  assert.throws(() => new StudioSettings({ db, root: 'relative/path' }), (error: any) => error.code === 'ABSOLUTE_ROOT_REQUIRED')
  assert.throws(() => new StudioSettings({} as any), (error: any) => error.code === 'INVALID_ARGUMENTS')
})

test('defaults use Flash, safe search/media/knowledge values and never pretend video is available', async t => {
  const { root, settings } = sandbox(t)
  const snapshot = settings.snapshot()
  assert.equal(snapshot.revision, 0)
  assert.equal(snapshot.updatedAt, null)
  assert.equal(snapshot.text.model, DEFAULT_TEXT_MODEL)
  assert.deepEqual(snapshot.text.byKind, {})
  assert.equal(snapshot.search.engine, 'github')
  assert.equal(snapshot.search.api.endpoint, '')
  assert.equal(snapshot.search.api.apiKeyEnv, '')
  assert.deepEqual(snapshot.video, {
    credentialAvailable:false, provider: '', baseUrl: '', model: '', apiKeyEnv: '',
    configured: false, available: false, status: 'unconfigured',
  })
  assert.equal(snapshot.media.extractor, 'yt-dlp')
  assert.deepEqual(snapshot.media.asr, { endpoint: '', apiKeyEnv: '', model: '', configured: false, available: false })
  assert.equal(snapshot.media.available, false)
  assert.deepEqual(snapshot.prompts, {})
  assert.deepEqual(snapshot.skills, [])
  assert.deepEqual(snapshot.knowledge, { minConfidence: 0.6, defaultScope: 'global', autoConfirm: true })
  assert.equal(JSON.stringify(snapshot).includes(root), false)

  const result = await settings.call('studio.settings.get', {})
  assert.equal(result.revision, 0)
  assert.equal(result.settings.text.model, DEFAULT_TEXT_MODEL)
  assert.equal(result.text.model, DEFAULT_TEXT_MODEL)
  assert.deepEqual(createDefaultSettings().text, { model: DEFAULT_TEXT_MODEL, byKind: {} })
})

test('save persists a validated partial config and reloads it with defaults intact', async t => {
  const { root, db, settings } = sandbox(t)
  const saved = await settings.call('studio.settings.save', {
    expectedRevision: 0,
    settings: {
      text: { model: DEFAULT_TEXT_MODEL, byKind: { ingest: 'opencode-go/mimo-v2.6-flash' } },
      search: {
        engine: 'public-web',
        api: { endpoint: 'https://search.example.com/v1', apiKeyEnv: 'SEARCH_TOKEN' },
      },
      video: {
        provider: 'seedance', baseUrl: 'https://video.example.com/v1',
        model: 'video-1', apiKeyEnv: 'VIDEO_TOKEN',
      },
      media: {
        extractor: 'ASR',
        asr: { endpoint: 'http://127.0.0.1:9000/asr', apiKeyEnv: 'ASR_TOKEN', model: 'whisper-1' },
      },
      prompts: { ingest: '只返回严格 JSON。' },
      skills: [{ url: 'https://github.com/acme/design-system', enabled: true, directions: ['组件规范', '可访问性'] }],
      knowledge: { minConfidence: 0.82, defaultScope: 'project', autoConfirm: true },
    },
  })
  assert.equal(saved.revision, 1)
  assert.equal(saved.text.byKind.ingest, 'opencode-go/mimo-v2.6-flash')
  assert.equal(saved.search.engine, 'public-web')
  assert.equal(saved.video.provider, 'seedance')
  assert.equal(saved.video.configured, true)
  assert.equal(saved.video.available, false)
  assert.equal(saved.video.apiKey, undefined)
  assert.equal(saved.media.extractor, 'asr')
  assert.equal(saved.media.asr.endpoint, 'http://127.0.0.1:9000/asr')
  assert.equal(saved.media.available, false)
  assert.equal(saved.prompts.ingest, '只返回严格 JSON。')
  assert.equal(saved.skills[0].directions[1], '可访问性')
  assert.equal(saved.knowledge.minConfidence, 0.82)
  assert.equal(saved.knowledge.autoConfirm, true)

  const reloaded = new StudioSettings({ db, root })
  const snapshot = reloaded.snapshot()
  assert.equal(snapshot.revision, 1)
  assert.equal(snapshot.text.byKind.ingest, 'opencode-go/mimo-v2.6-flash')
  assert.equal(snapshot.prompts.ingest, '只返回严格 JSON。')
  assert.equal(snapshot.media.asr.model, 'whisper-1')

  const partial = await settings.call('studio.settings.save', {
    expectedRevision: 1,
    settings: { knowledge: { autoConfirm: false } },
  })
  assert.equal(partial.revision, 2)
  assert.equal(partial.knowledge.autoConfirm, false)
  assert.equal(partial.prompts.ingest, '只返回严格 JSON。')
  assert.equal(partial.skills.length, 1)
  assert.equal(reloaded.snapshot().revision, 2)
  assert.equal(reloaded.snapshot().knowledge.autoConfirm, false)
})

test('CAS rejects stale revisions and requires an explicit expectedRevision', async t => {
  const { settings } = sandbox(t)
  await settings.call('studio.settings.save', {
    expectedRevision: 0,
    settings: { knowledge: { minConfidence: 0.7 } },
  })
  await assert.rejects(
    settings.call('studio.settings.save', {
      expectedRevision: 0,
      settings: { knowledge: { minConfidence: 0.9 } },
    }),
    (error: any) => error.code === 'REVISION_CONFLICT' && error.details.actual === 1,
  )
  assert.equal(settings.snapshot().revision, 1)
  assert.equal(settings.snapshot().knowledge.minConfidence, 0.7)
  await assert.rejects(
    settings.call('studio.settings.save', { settings: { knowledge: { minConfidence: 0.8 } } }),
    (error: any) => error.code === 'REVISION_REQUIRED',
  )
})

test('sensitive values and inline key fields are rejected without advancing the revision', async t => {
  const { settings } = sandbox(t)
  await assert.rejects(
    settings.call('studio.settings.save', {
      expectedRevision: 0,
      settings: { prompts: { analysis: 'sk-' + 'a'.repeat(40) } },
    }),
    (error: any) => error.code === 'SENSITIVE_INPUT',
  )
  await assert.rejects(
    settings.call('studio.settings.save', {
      expectedRevision: 0,
      settings: { video: { provider: '', apiKey: 'sk-' + 'b'.repeat(40) } },
    }),
    (error: any) => error.code === 'SENSITIVE_INPUT',
  )
  await assert.rejects(
    settings.call('studio.settings.save', {
      expectedRevision: 0,
      settings: { search: { api: { apiKeyEnv: 'sk-' + 'c'.repeat(40) } } },
    }),
    (error: any) => error.code === 'SENSITIVE_INPUT',
  )
  assert.equal(settings.snapshot().revision, 0)
  assert.equal(JSON.stringify(settings.snapshot()).includes('sk-'), false)
})

test('invalid URLs, env names, engines and ranges are rejected before persistence', async t => {
  const { settings } = sandbox(t)
  const reject = async (settingsValue: unknown, code: string) => {
    await assert.rejects(
      settings.call('studio.settings.save', { expectedRevision: 0, settings: settingsValue }),
      (error: any) => error.code === code,
    )
  }
  await reject({ video: { provider: 'p', baseUrl: 'file:///etc/passwd', model: 'm' } }, 'INVALID_URL')
  await reject({ video: { provider: 'p', baseUrl: 'https://video.example.com/v1', model: 'm', apiKeyEnv: 'not-valid' } }, 'INVALID_ENV')
  await reject({ search: { api: { endpoint: 'https://user:pass@example.com/v1' } } }, 'INVALID_URL')
  await reject({ media: { asr: { endpoint: 'not-a-url' } } }, 'INVALID_URL')
  await reject({ skills: [{ url: 'javascript:alert(1)', enabled: true, directions: [] }] }, 'INVALID_URL')
  await reject({ search: { engine: 'bing' } }, 'INVALID_SETTINGS')
  await reject({ media: { extractor: 'ffmpeg' } }, 'INVALID_SETTINGS')
  await reject({ knowledge: { minConfidence: 1.5 } }, 'INVALID_SETTINGS')
  await reject({ knowledge: { defaultScope: 'team' } }, 'INVALID_SETTINGS')
  assert.equal(settings.snapshot().revision, 0)
})

test('models action returns only provider/model/available from a sanitized catalog and never secrets', async t => {
  const fake = fakeDispatcher(t, {
    default: DEFAULT_TEXT_MODEL,
    providers: {
      'opencode-go': [
        {
          id: 'deepseek-v4.1-flash', apiKeyEnv: 'LEAK_ENV', baseURL: 'https://leak.example/v1',
          apiKey: 'sk-' + 'd'.repeat(40),
        },
        { id: 'mimo-v2.6-flash', available: false },
      ],
      '../escape': [{ id: 'ignored' }],
    },
    remote_inference_tested: true,
    apiKey: 'sk-' + 'e'.repeat(40),
  })
  const { root, db, settings } = sandbox(t, { modelsCommand: fake.script })
  const catalog = await settings.call('studio.settings.models', {}) as ModelCatalog
  assert.equal(catalog.source, 'dsh-dispatch')
  assert.equal(catalog.default, DEFAULT_TEXT_MODEL)
  assert.equal(catalog.remoteTested, false)
  assert.deepEqual(catalog.models.map(item => [item.provider, item.model, item.available]), [
    ['opencode-go', 'deepseek-v4.1-flash', true],
    ['opencode-go', 'mimo-v2.6-flash', false],
  ])
  for (const item of catalog.models) assert.deepEqual(Object.keys(item).sort(), ['available', 'model', 'provider'])
  const serialized = JSON.stringify(catalog)
  assert.equal(serialized.includes('LEAK_ENV'), false)
  assert.equal(serialized.includes('leak.example'), false)
  assert.equal(serialized.includes('sk-'), false)
  assert.equal((await settings.resolveModel(DEFAULT_TEXT_MODEL, catalog)).available, true)
  await assert.rejects(settings.resolveModel('opencode-go/mimo-v2.6-flash', catalog), (error: any) => error.code === 'MODEL_NOT_AVAILABLE')

  const offline = new StudioSettings({ db, root }, { modelsCommand: join(fake.root, 'missing-dispatcher') })
  const fallback = await offline.models()
  assert.equal(fallback.source, 'fallback')
  assert.equal(fallback.error?.code, 'MODEL_CATALOG_UNAVAILABLE')
  assert.deepEqual(fallback.models, [{ provider: 'opencode-go', model: 'deepseek-v4.1-flash', available: true }])
  assert.equal((await offline.resolveModel(DEFAULT_TEXT_MODEL, fallback)).defaultRoute, true)
  await assert.rejects(offline.resolveModel('opencode-go/mimo-v2.6-flash', fallback), (error: any) => error.code === 'MODEL_CATALOG_UNAVAILABLE')
})

test('ConfiguredAgent snapshots config per run, routes by task kind, appends revision and prompt, and keeps options', async t => {
  const fake = fakeDispatcher(t, modelDocument({
    'opencode-go': [{ id: 'deepseek-v4.1-flash' }],
    test: [{ id: 'route-a' }, { id: 'route-b' }, { id: 'route-c' }],
  }))
  const { root, settings } = sandbox(t, { modelsCommand: fake.script })
  await settings.call('studio.settings.save', {
    expectedRevision: 0,
    settings: {
      text: { model: DEFAULT_TEXT_MODEL, byKind: { ingest: 'test/route-a', coding: 'test/route-b' } },
      prompts: { ingest: '只输出严格 JSON。' },
    },
  })
  const agent = new ConfiguredAgent(root, settings, { dispatcher: fake.script, timeout: 20 })

  const first = await agent.run('原始任务一', { kind: 'ingest', maxOutput: 8192 })
  assert.match(first.text, /原始任务一/)
  let submitted = submitCalls(fake)
  assert.equal(submitted.length, 1)
  assert.equal(option(submitted[0].args, '--model'), 'test/route-a')
  assert.equal(option(submitted[0].args, '--kind'), 'analysis')
  assert.equal(option(submitted[0].args, '--max-output'), '8192')
  assert.match(submitted[0].task, /原始任务一/)
  assert.match(submitted[0].task, /知识工作台配置版本：1/)
  assert.match(submitted[0].task, /任务用途：ingest/)
  assert.match(submitted[0].task, /只输出严格 JSON。/)
  assert.equal(submitted[0].mode & 0o777, 0o600)

  await agent.run('原始任务二', { kind: 'coding' })
  submitted = submitCalls(fake)
  assert.equal(submitted.length, 2)
  assert.equal(option(submitted[1].args, '--model'), 'test/route-b')
  assert.equal(option(submitted[1].args, '--max-output'), undefined)
  assert.equal(submitted[1].task.includes('只输出严格 JSON。'), false)

  await settings.call('studio.settings.save', {
    expectedRevision: 1,
    settings: {
      text: { byKind: { ingest: 'test/route-c' } },
      prompts: { ingest: '版本二提示。' },
    },
  })
  await agent.run('原始任务三', { kind: 'ingest' })
  submitted = submitCalls(fake)
  assert.equal(submitted.length, 3)
  assert.equal(option(submitted[2].args, '--model'), 'test/route-c')
  assert.match(submitted[2].task, /知识工作台配置版本：2/)
  assert.match(submitted[2].task, /版本二提示。/)
})

test('default Flash works offline, while a custom route without a readable catalog fails unless a fallback is injected', async t => {
  const fake = fakeDispatcher(t)
  const { root, settings } = sandbox(t, { modelsCommand: join(fake.root, 'missing-dispatcher') })
  const agent = new ConfiguredAgent(root, settings, { dispatcher: fake.script, timeout: 20 })
  await agent.run('离线默认任务', { kind: 'analysis' })
  let submitted = submitCalls(fake)
  assert.equal(submitted.length, 1)
  assert.equal(option(submitted[0].args, '--model'), DEFAULT_TEXT_MODEL)
  assert.equal(option(submitted[0].args, '--kind'), 'analysis')

  let defaultFallbackCalls = 0
  const defaultFallback: AgentRunner = {
    async run(task) {
      defaultFallbackCalls++
      return { taskId: 'default-fallback', text: task }
    },
  }
  const withDefaultFallback = new ConfiguredAgent(root, settings, { fallback: defaultFallback, dispatcher: fake.script })
  await withDefaultFallback.run('离线回退默认任务', { kind: 'analysis' })
  assert.equal(defaultFallbackCalls, 1)
  assert.equal(submitCalls(fake).length, 1)

  await settings.call('studio.settings.save', {
    expectedRevision: 0,
    settings: { text: { byKind: { ingest: 'test/route-a' } } },
  })
  await assert.rejects(agent.run('无目录自定义任务', { kind: 'ingest' }), (error: any) => error.code === 'MODEL_CATALOG_UNAVAILABLE')
  assert.equal(submitCalls(fake).length, 1)

  let fallbackTask = ''
  const fallback: AgentRunner = {
    async run(task) {
      fallbackTask = task
      return { taskId: 'fallback-task', text: 'fallback-answer' }
    },
  }
  const withFallback = new ConfiguredAgent(root, settings, { fallback, dispatcher: fake.script })
  const result = await withFallback.run('回退任务', { kind: 'ingest' })
  assert.equal(result.text, 'fallback-answer')
  assert.match(fallbackTask, /回退任务/)
  assert.match(fallbackTask, /知识工作台配置版本：1/)
  assert.match(fallbackTask, /文本模型：test\/route-a/)
})

test('a readable catalog that lacks the configured route fails without a fallback', async t => {
  const fake = fakeDispatcher(t, modelDocument({ 'opencode-go': [{ id: 'deepseek-v4.1-flash' }] }))
  const { root, settings } = sandbox(t, { modelsCommand: fake.script })
  await settings.call('studio.settings.save', {
    expectedRevision: 0,
    settings: { text: { byKind: { coding: 'test/missing-route' } } },
  })
  const fallback: AgentRunner = {
    async run() { return { taskId: 'should-not-run', text: 'wrong' } },
  }
  const agent = new ConfiguredAgent(root, settings, { fallback, dispatcher: fake.script })
  await assert.rejects(agent.run('任务', { kind: 'coding' }), (error: any) => error.code === 'MODEL_NOT_AVAILABLE')
  assert.equal(submitCalls(fake).length, 0)
})

test('readable model catalogs cannot silently revive an absent or unavailable default Flash route',async t=>{
 const {settings}=sandbox(t)
 for(const models of [[],[{provider:'opencode-go',model:'deepseek-v4.1-flash',available:false}]])await assert.rejects(settings.resolveModel(DEFAULT_TEXT_MODEL,{source:'dsh-dispatch',models} as ModelCatalog),{code:'MODEL_NOT_AVAILABLE'})
})
