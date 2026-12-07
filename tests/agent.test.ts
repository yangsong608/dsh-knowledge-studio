import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DshAgent } from '../src/host/agent.ts'

// A controlled, real dispatcher subprocess. It speaks the same JSON-on-stdout CLI
// as /Users/ysmac/.local/bin/dsh-dispatch without calling a model.
const FAKE_DISPATCHER = `#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const scriptDir = path.dirname(fs.realpathSync(process.argv[1]))
const scenarioPath = path.join(scriptDir, 'scenario.json')
const stateDir = path.join(scriptDir, 'fake-state')
const tasksDir = path.join(stateDir, 'tasks')
fs.mkdirSync(tasksDir, { recursive: true })
const args = process.argv.slice(2)
const command = args[0]
const scenario = fs.existsSync(scenarioPath) ? JSON.parse(fs.readFileSync(scenarioPath, 'utf8')) : {}
const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const log = entry => fs.appendFileSync(path.join(stateDir, 'calls.jsonl'), JSON.stringify(entry) + '\\n')
const statePath = path.join(stateDir, 'state.json')
const showFailuresPath = path.join(stateDir, 'show-failures.json')
const readState = () => JSON.parse(fs.readFileSync(statePath, 'utf8'))
const writeState = value => { const temp = statePath + '.tmp'; fs.writeFileSync(temp, JSON.stringify(value)); fs.renameSync(temp, statePath) }
const output = (value, code = 0) => { process.stdout.write(JSON.stringify(value, null, 2) + '\\n'); process.exitCode = code }

if (command === 'submit') {
  const file = option('--task-file')
  const content = fs.readFileSync(file, 'utf8')
  const mode = fs.statSync(file).mode & 0o777
  log({ cmd: 'submit', file, mode, content, args, pid: process.pid })
  const id = 'task-fake' + Math.random().toString(16).slice(2, 10)
  const folder = path.join(tasksDir, id)
  fs.mkdirSync(folder, { recursive: true })
  const state = {
    id, status: 'queued', exit_code: null, session_id: null, task: content, args,
    result_path: path.join(folder, 'result.txt'), events_path: path.join(folder, 'events.jsonl'),
  }
  writeState(state)
  if (scenario.submitDelayMs) { const end = Date.now() + scenario.submitDelayMs; while (Date.now() < end) {} }
  output({ ...state, spec: { cwd: option('--cwd'), model: option('--model') } })
} else if (command === 'work') {
  log({ cmd: 'work', args, pid: process.pid })
  if (scenario.hold) {
    fs.writeFileSync(path.join(stateDir, 'work-started'), String(process.pid))
    let done = false
    const finish = () => {
      if (done) return
      done = true
      fs.writeFileSync(path.join(stateDir, 'work-terminated'), 'graceful')
      process.exit(0)
    }
    process.on('SIGTERM', finish)
    process.on('SIGINT', finish)
    setInterval(() => {}, 1000)
  } else {
    if (scenario.workDelayMs) {
      const end = Date.now() + scenario.workDelayMs
      while (Date.now() < end) { /* simulate scheduler work */ }
    }
    const state = readState()
    const defaultResult = state.result_path
    state.status = scenario.status ?? 'completed'
    state.exit_code = scenario.exitCode ?? 0
    state.session_id = scenario.sessionId === undefined ? 'sess-fake-1' : scenario.sessionId
    if (scenario.resultPath === 'missing') {
      delete state.result_path
    } else if (scenario.resultPath === 'relative') {
      state.result_path = 'relative-result.txt'
    } else if (scenario.resultPath) {
      state.result_path = path.resolve(scriptDir, scenario.resultPath)
    }
    if (state.result_path && scenario.writeResult !== false) {
      fs.mkdirSync(path.dirname(state.result_path), { recursive: true })
      fs.writeFileSync(state.result_path, scenario.text ?? ('answer:' + state.task), { mode: 0o600 })
    }
    if (scenario.decoy) fs.writeFileSync(defaultResult, 'decoy at guessed location', { mode: 0o600 })
    writeState(state)
    output({ tasks: [state], stopped: false })
  }
} else if (command === 'show') {
  log({ cmd: 'show', id: args[1], pid: process.pid })
  let temporaryFailure = false
  if (scenario.showFailures) {
    const count = fs.existsSync(showFailuresPath) ? JSON.parse(fs.readFileSync(showFailuresPath, 'utf8')).count : 0
    if (count < scenario.showFailures) {
      fs.writeFileSync(showFailuresPath, JSON.stringify({ count: count + 1 }))
      log({ cmd: 'show-failed', id: args[1], attempt: count + 1 })
      temporaryFailure = true
    }
  }
  if (temporaryFailure) output({ error: 'temporary status store failure' }, 2)
  else try {
    const state = readState()
    if (state.status === 'completed' && scenario.hideResultPath) delete state.result_path
    output(state)
  } catch {
    output({ error: 'Unknown task ID' }, 2)
  }
} else if (command === 'cancel') {
  log({ cmd: 'cancel', id: args[1] }); const state = readState(); state.status = 'cancelled'; state.cancel_requested = 1; writeState(state); output(state)
} else if (command === 'doctor') {
  log({ cmd: 'doctor', args, pid: process.pid })
  output(scenario.doctor ?? {
    dsh: '/fake/dsh', version: 'fake-1.0', version_exit: 0,
    default_model: 'opencode-go/deepseek-v4.1-flash', configured_providers: ['opencode-go'],
    credential_mode: 'DSH managed store; no secret file copied',
    state_dir: stateDir, global_parallel_limit: 2, remote_inference_tested: false,
  })
} else {
  output({ error: 'unsupported command' }, 2)
}
`

interface Fake {
  root: string; dispatcher: string; fakeDir: string; stateDir: string; logPath: string;
  scenario(value: Record<string, unknown>): void
}

function fakeDispatcher(t: { after(fn: () => void): void }): Fake {
  const root = mkdtempSync(join(tmpdir(), 'dsh-agent-test-'))
  const fakeDir = join(root, 'fake')
  mkdirSync(fakeDir, { recursive: true })
  const dispatcher = join(fakeDir, 'dispatch.mjs')
  writeFileSync(dispatcher, FAKE_DISPATCHER, { mode: 0o755 })
  chmodSync(dispatcher, 0o755)
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const stateDir = join(fakeDir, 'fake-state'), logPath = join(stateDir, 'calls.jsonl')
  return {
    root, dispatcher, fakeDir, stateDir, logPath,
    scenario(value) { writeFileSync(join(fakeDir, 'scenario.json'), JSON.stringify(value)) },
  }
}

function calls(fake: Fake): any[] {
  if (!existsSync(fake.logPath)) return []
  return readFileSync(fake.logPath, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
}

async function waitFor(check: () => boolean, timeout = 5000): Promise<void> {
  const end = Date.now() + timeout
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting for condition')
    await new Promise(resolve => setTimeout(resolve, 20))
  }
}

test('submits a durable UTF-8 task file, tracks the real id, and returns the dispatcher result', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ text: '提炼结果\n第二行', sessionId: 'sess-abc' })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  const task = '请提炼下面的中文内容\n第二行'
  const seen: string[] = []
  const result = await agent.run(task, { onTask: id => seen.push(id) })

  assert.match(result.taskId, /^task-/)
  assert.equal(result.sessionId, 'sess-abc')
  assert.equal(result.text, '提炼结果\n第二行')
  assert.deepEqual(seen, [result.taskId])

  const all = calls(fake), submits = all.filter(call => call.cmd === 'submit'), works = all.filter(call => call.cmd === 'work')
  assert.equal(submits.length, 1)
  assert.equal(works.length, 1)
  assert.equal(works[0].args.slice(1).join(' '), '--once --task '+result.taskId)
  const submit = submits[0]
  assert.equal(submit.content, task)
  assert.equal(submit.mode, 0o600)
  assert.equal(submit.args[submit.args.indexOf('--cwd') + 1], fake.root)
  assert.equal(submit.args[submit.args.indexOf('--model') + 1], 'opencode-go/deepseek-v4.1-flash')
  assert.equal(submit.args[submit.args.indexOf('--kind') + 1], 'analysis')
  assert.equal(submit.args.includes('--effort'), false, 'do not force an unsupported reasoning effort on configured models')
  assert.equal(submit.args.includes('--max-output'), false, 'default uses the configured model capacity')
  assert.equal(submit.args[submit.args.indexOf('--timeout') + 1], '1800')

  const files = readdirSync(join(fake.root, 'kb', 'agent-inputs'))
  assert.equal(files.length, 1)
  const path = join(fake.root, 'kb', 'agent-inputs', files[0]!)
  assert.equal(readFileSync(path, 'utf8'), task)
  assert.equal(statSync(path).mode & 0o777, 0o600)
})

test('per-task kind and output limit are passed without changing model; task files stay unique', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ text: 'ok' })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  await agent.run('first task', { kind: 'coding', maxOutput: 2048 })
  await agent.run('second task', { kind: 'review', maxOutput: 4096 })

  const submits = calls(fake).filter(call => call.cmd === 'submit')
  assert.equal(submits.length, 2)
  assert.notEqual(submits[0].file, submits[1].file)
  assert.equal(submits[1].args[submits[1].args.indexOf('--kind') + 1], 'review')
  assert.equal(submits[1].args[submits[1].args.indexOf('--max-output') + 1], '4096')
  assert.equal(submits[1].args[submits[1].args.indexOf('--model') + 1], 'opencode-go/deepseek-v4.1-flash')
  const files = readdirSync(join(fake.root, 'kb', 'agent-inputs')).sort()
  assert.equal(files.length, 2)
  assert.deepEqual(files.map(file => readFileSync(join(fake.root, 'kb', 'agent-inputs', file), 'utf8')).sort(), ['first task', 'second task'])
})

test('rejects non-completed executions and validates the trusted result path and contents', async t => {
  const fake = fakeDispatcher(t)
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })

  fake.scenario({ status: 'failed', exitCode: 1 })
  await assert.rejects(agent.run('failed task'), { code: 'TASK_NOT_COMPLETED' })

  fake.scenario({ status: 'completed', exitCode: 7 })
  await assert.rejects(agent.run('bad exit'), { code: 'TASK_NOT_COMPLETED' })

  fake.scenario({ status: 'completed', exitCode: 0, resultPath: 'missing' })
  await assert.rejects(agent.run('no result path'), { code: 'TASK_RESULT_INVALID' })

  fake.scenario({ status: 'completed', exitCode: 0, resultPath: 'relative' })
  await assert.rejects(agent.run('relative result path'), { code: 'TASK_RESULT_INVALID' })

  fake.scenario({ status: 'completed', exitCode: 0, resultPath: 'custom/expected.txt', writeResult: false })
  await assert.rejects(agent.run('missing result file'), { code: 'TASK_RESULT_INVALID' })

  fake.scenario({ status: 'completed', exitCode: 0, resultPath: 'custom/expected.txt', text: 'trusted dispatcher output', decoy: true })
  const result = await agent.run('custom result location')
  assert.equal(result.text, 'trusted dispatcher output')
  const submit = calls(fake).filter(call => call.cmd === 'submit').at(-1)!
  const defaultPath = join(fake.stateDir, 'tasks', JSON.parse(readFileSync(join(fake.stateDir, 'state.json'), 'utf8')).id, 'result.txt')
  assert.equal(readFileSync(defaultPath, 'utf8'), 'decoy at guessed location')
  assert.equal(submit.content, 'custom result location')
})

test('cancellation terminates the single scheduler process gracefully and never retries', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ hold: true })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  const controller = new AbortController()
  let taskId: string | undefined
  const running = agent.run('cancel me', { signal: controller.signal, onTask: id => { taskId = id } })
  await waitFor(() => existsSync(join(fake.stateDir, 'work-started')))

  controller.abort()
  await assert.rejects(running, (error: any) => error?.code === 'AGENT_CANCELLED' && error?.name === 'AbortError')

  assert.match(taskId!, /^task-/)
  assert.equal(existsSync(join(fake.stateDir, 'work-terminated')), true)
  const all = calls(fake)
  assert.equal(all.filter(call => call.cmd === 'submit').length, 1)
  assert.equal(all.filter(call => call.cmd === 'work').length, 1)
  assert.equal(all.some(call => call.cmd === 'cancel'), true)
})

test('a transient show failure is retried while the worker is alive and does not cancel the task', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ text: 'survived a transient poll failure', showFailures: 1, workDelayMs: 400 })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  const result = await agent.run('retry one show failure')

  assert.equal(result.text, 'survived a transient poll failure')
  const all = calls(fake)
  assert.equal(all.filter(call => call.cmd === 'submit').length, 1)
  assert.equal(all.filter(call => call.cmd === 'work').length, 1)
  assert.equal(all.filter(call => call.cmd === 'cancel').length, 0)
  assert.equal(all.filter(call => call.cmd === 'show-failed').length, 1)
  assert.ok(all.filter(call => call.cmd === 'show').length >= 2)
})

test('consecutive show failures fail explicitly instead of polling forever', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ showFailures: 20, workDelayMs: 3000 })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  const started = Date.now()
  await assert.rejects(agent.run('persistent show failure'), (error: any) => {
    assert.equal(error?.code, 'DISPATCHER_SHOW_FAILED')
    assert.match(JSON.stringify(error?.details ?? {}), /persistent show failure|task-/) // details identify the task, not a silent timeout
    return true
  })
  assert.ok(Date.now() - started < 5000, 'consecutive poll failures must fail promptly')
  assert.equal(calls(fake).filter(call => call.cmd === 'cancel').length, 1)
})

test('cancellation interrupts show retry backoff immediately', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ hold: true, showFailures: 20 })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  const controller = new AbortController()
  const running = agent.run('cancel during retry backoff', { signal: controller.signal })
  await waitFor(() => calls(fake).some(call => call.cmd === 'show-failed'))

  const started = Date.now()
  controller.abort()
  await assert.rejects(running, { code: 'AGENT_CANCELLED' })
  assert.ok(Date.now() - started < 2000, 'abort must not wait for the retry deadline')
  assert.equal(existsSync(join(fake.stateDir, 'work-terminated')), true)
})

test('capabilities returns the observed doctor facts without inferring inference access', async t => {
  const fake = fakeDispatcher(t)
  const doctor = {
    dsh: '/fake/dsh', version: 'fake-1.0', version_exit: 0,
    default_model: 'opencode-go/deepseek-v4.1-flash', configured_providers: ['opencode-go'],
    credential_mode: 'DSH managed store; no secret file copied',
    state_dir: fake.stateDir, global_parallel_limit: 2, remote_inference_tested: false,
  }
  fake.scenario({ doctor })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  assert.deepEqual(await agent.capabilities(), doctor)
  assert.equal(calls(fake).filter(call => call.cmd === 'doctor').length, 1)
})

test('validates root, task, limits and timeout before spawning the dispatcher', async t => {
  const fake = fakeDispatcher(t)
  assert.throws(() => new DshAgent('relative/root'), { code: 'ABSOLUTE_ROOT_REQUIRED' })
  assert.throws(() => new DshAgent(fake.root, { timeout: 0 }), { code: 'INVALID_TIMEOUT' })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  await assert.rejects(agent.run('   '), { code: 'AGENT_TASK_REQUIRED' })
  await assert.rejects(agent.run('valid', { maxOutput: 0 }), { code: 'INVALID_MAX_OUTPUT' })
  await assert.rejects(agent.run('valid', { maxOutput: Number.MAX_SAFE_INTEGER + 1 }), { code: 'INVALID_MAX_OUTPUT' })
  assert.equal(existsSync(fake.logPath), false)
  assert.equal(existsSync(join(fake.root, 'kb', 'agent-inputs')), false)
})

test('cancelling during submit removes the committed queued task without starting a worker',async t=>{
 const fake=fakeDispatcher(t);fake.scenario({submitDelayMs:250});const agent=new DshAgent(fake.root,{dispatcher:fake.dispatcher}),controller=new AbortController()
 const running=agent.run('cancel during durable submit',{signal:controller.signal});await waitFor(()=>existsSync(join(fake.stateDir,'state.json')));controller.abort();await assert.rejects(running,{code:'AGENT_CANCELLED'})
 const state=JSON.parse(readFileSync(join(fake.stateDir,'state.json'),'utf8'));assert.equal(state.status,'cancelled');assert.equal(calls(fake).filter(c=>c.cmd==='work').length,0)
})

 test('an exited claimant waits for the live external ledger owner', async t => {
  const fake = fakeDispatcher(t)
  fake.scenario({ status: 'running', text: 'external result' })
  const agent = new DshAgent(fake.root, { dispatcher: fake.dispatcher })
  const pending = agent.run('owned elsewhere')
  await waitFor(() => existsSync(join(fake.stateDir, 'state.json')))
  // The real dispatcher records the worker process in its durable ledger.
  await waitFor(() => calls(fake).some(c => c.cmd === 'work'))
  const statePath = join(fake.stateDir, 'state.json')
  await waitFor(() => JSON.parse(readFileSync(statePath, 'utf8')).status === 'running')
  const state = JSON.parse(readFileSync(statePath, 'utf8'))
  state.worker_pid = process.pid
  writeFileSync(statePath, JSON.stringify(state))
  await new Promise(resolve => setTimeout(resolve, 450))
  state.status = 'completed'
  writeFileSync(statePath, JSON.stringify(state))
  assert.equal((await pending).text, 'external result')
  assert.equal(calls(fake).some(c => c.cmd === 'cancel'), false)
 })

test('a worker exiting with a nonterminal task and no live ledger owner fails visibly', async t => {
 const fake=fakeDispatcher(t);fake.scenario({status:'running'})
 await assert.rejects(new DshAgent(fake.root,{dispatcher:fake.dispatcher}).run('orphaned'),{code:'DISPATCHER_WORK_EXITED'})
 assert.equal(calls(fake).some(c=>c.cmd==='cancel'),true)
})
