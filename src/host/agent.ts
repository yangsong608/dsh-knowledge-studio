import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { fail, StudioError } from '../shared/errors.ts'

export interface AgentRunner {
  run(task: string, options?: {
    kind?: string
    signal?: AbortSignal
    maxOutput?: number
    onTask?: (id: string) => void
  }): Promise<{ taskId: string; sessionId?: string; text: string; eventsPath?: string }>
  capabilities?(): Promise<any>
}

export interface DshAgentOptions {
  dispatcher?: string
  model?: string
  timeout?: number
}

interface WorkProcess {
  child: ChildProcess
  done: Promise<void>
  closed: boolean
  code: number | null
  signalName: NodeJS.Signals | null
  stdout: string
  stderr: string
  error?: Error
  stopped: boolean
}

const DEFAULT_MODEL = 'opencode-go/deepseek-v4.1-flash'
const DEFAULT_TIMEOUT = 1800
const MAX_CAPTURE = 1_000_000
const POLL_MS = 100
const SHOW_RETRIES = 3
const SHOW_BACKOFF_MS = [100, 200, 400]
const TERMINAL = new Set(['completed', 'failed', 'cancelled', 'timed_out', 'blocked', 'interrupted'])

function cancelled(): StudioError {
  const error = new StudioError('AGENT_CANCELLED')
  error.name = 'AbortError'
  return error
}

function isCancelled(error: unknown): boolean {
  return error instanceof StudioError && error.code === 'AGENT_CANCELLED'
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw cancelled()
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolveDelay, reject) => {
    if (signal?.aborted) return reject(cancelled())
    const onAbort = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(cancelled())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolveDelay()
    }, ms)
    // An external dispatcher can own the task after our work process exits.
    // Keep this wait referenced so a standalone caller survives until completion.
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function append(current: string, chunk: string): string {
  if (current.length >= MAX_CAPTURE) return current
  return (current + chunk).slice(0, MAX_CAPTURE)
}

function dispatcherFailure(command: string, code: number | null, stdout: string, stderr: string): StudioError {
  let detail = stderr.trim().slice(-2000)
  try {
    const parsed = JSON.parse(stdout)
    if (parsed && typeof parsed.error === 'string') detail = parsed.error
  } catch { /* The dispatcher did not return its documented JSON error. */ }
  return new StudioError('DISPATCHER_FAILED', { command, code, detail })
}

function outputInvalid(command: string): never {
  return fail('DISPATCHER_OUTPUT_INVALID', { command })
}

/**
 * Runs one-shot DSH tasks through the persistent local dsh-dispatch ledger.
 * The workspace root is durable state, not the process working directory.
 */
export class DshAgent implements AgentRunner {
  readonly root: string
  private readonly dispatcher: string
  private readonly model: string
  private readonly timeout: number

  constructor(root: string, options: DshAgentOptions = {}) {
    if (typeof root !== 'string' || !isAbsolute(root)) fail('ABSOLUTE_ROOT_REQUIRED')
    if (options.dispatcher !== undefined && (typeof options.dispatcher !== 'string' || !options.dispatcher.trim())) fail('INVALID_DISPATCHER')
    if (options.model !== undefined && (typeof options.model !== 'string' || !options.model.trim())) fail('INVALID_MODEL')
    const timeout = options.timeout ?? DEFAULT_TIMEOUT
    if (!Number.isFinite(timeout) || timeout <= 0) fail('INVALID_TIMEOUT')
    this.root = resolve(root)
    this.dispatcher = options.dispatcher ?? join(homedir(),'.local/bin/dsh-dispatch')
    this.model = options.model ?? DEFAULT_MODEL
    this.timeout = timeout
  }

  async run(task: string, options: {
    kind?: string
    signal?: AbortSignal
    maxOutput?: number
    onTask?: (id: string) => void
  } = {}): Promise<{ taskId: string; sessionId?: string; text: string }> {
    if (typeof task !== 'string' || !task.trim()) fail('AGENT_TASK_REQUIRED')
    const maxOutput = options.maxOutput
    if (maxOutput !== undefined && (!Number.isSafeInteger(maxOutput) || maxOutput < 1)) fail('INVALID_MAX_OUTPUT')
    throwIfAborted(options.signal)

    const taskFile = this.writeTaskFile(task)
    const submitted = await this.jsonCommand([
      'submit', '--task-file', taskFile, '--cwd', this.root,
      '--model', this.model, '--kind', ['analysis','coding','review','vision','complex'].includes(options.kind??'analysis')?(options.kind??'analysis'):'analysis',
      '--timeout', String(this.timeout), ...(maxOutput === undefined ? [] : ['--max-output', String(maxOutput)]),
    ])

    const taskId = typeof submitted?.id === 'string' && submitted.id
      ? submitted.id
      : typeof submitted?.taskId === 'string' && submitted.taskId ? submitted.taskId : undefined
    if (!taskId) outputInvalid('submit')
    // Submit commits durable state. Finish receiving its id before honouring an
    // abort, so cancellation cannot strand a queued task between commit and reply.
    if (options.signal?.aborted) {
      await this.jsonCommand(['cancel', taskId])
      throw cancelled()
    }
    options.onTask?.(taskId)

    const work = this.startWork(taskId)
    try {
      const state = await this.waitForTerminal(taskId, work, options.signal)
      await this.stopWork(work)
      throwIfAborted(options.signal)
      return this.validateResult(taskId, state)
    } catch (error) {
      try { await this.jsonCommand(['cancel',taskId]) } catch { /* Retain original failure and ledger for diagnosis. */ }
      await this.stopWork(work)
      throw error
    }
  }

  async capabilities(): Promise<any> {
    return this.jsonCommand(['doctor'])
  }

  private writeTaskFile(task: string): string {
    const directory = join(this.root, 'kb', 'agent-inputs')
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const path = join(directory, `task-${randomUUID()}.txt`)
    writeFileSync(path, task, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    chmodSync(path, 0o600)
    return path
  }

  private jsonCommand(args: string[], signal?: AbortSignal): Promise<any> {
    return new Promise((resolveCommand, reject) => {
      if (signal?.aborted) return reject(cancelled())
      const child = spawn(this.dispatcher, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
      child.stdout?.setEncoding('utf8')
      child.stderr?.setEncoding('utf8')
      let stdout = '', stderr = '', aborted = false, settled = false, timedOut = false
      let spawnError: Error | undefined
      const timeoutMs = Math.max(1000, Math.min(30_000, this.timeout * 1000))
      const timer = setTimeout(() => {
        timedOut = true
        child.kill('SIGKILL')
      }, timeoutMs)

      const onAbort = () => {
        if (aborted || settled) return
        aborted = true
        child.kill('SIGTERM')
        const force = setTimeout(() => {
          if (!settled) child.kill('SIGKILL')
        }, 2000)
        force.unref()
      }
      signal?.addEventListener('abort', onAbort, { once: true })

      child.stdout?.on('data', (chunk: string) => { stdout = append(stdout, chunk) })
      child.stderr?.on('data', (chunk: string) => { stderr = append(stderr, chunk) })
      child.once('error', error => { spawnError = error })
      child.once('close', code => {
        settled = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
        if (aborted || signal?.aborted) return reject(cancelled())
        if (timedOut) return reject(new StudioError('DISPATCHER_TIMEOUT', { command: args[0] }))
        if (spawnError) return reject(new StudioError('DISPATCHER_UNAVAILABLE', { command: args[0], message: spawnError.message }))
        if (code !== 0) return reject(dispatcherFailure(args[0]!, code, stdout, stderr))
        try {
          return resolveCommand(JSON.parse(stdout))
        } catch {
          return reject(new StudioError('DISPATCHER_OUTPUT_INVALID', { command: args[0], detail: stdout.slice(-2000) }))
        }
      })
    })
  }

  private startWork(taskId: string): WorkProcess {
    const child = spawn(this.dispatcher, ['work', '--once', '--task', taskId], { shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    let resolveDone: () => void = () => {}
    const done = new Promise<void>(resolve => { resolveDone = resolve })
    const work: WorkProcess = {
      child, done, closed: false, code: null, signalName: null, stdout: '', stderr: '', stopped: false,
    }
    child.stdout?.on('data', (chunk: string) => { work.stdout = append(work.stdout, chunk) })
    child.stderr?.on('data', (chunk: string) => { work.stderr = append(work.stderr, chunk) })
    child.once('error', error => { work.error = error; resolveDone() })
    child.once('close', (code, signalName) => {
      work.closed = true
      work.code = code
      work.signalName = signalName
      resolveDone()
    })
    return work
  }

  private externalWorkerAlive(state: any, work: WorkProcess): boolean {
    const pid = Number(state?.worker_pid)
    if (!Number.isInteger(pid) || pid <= 0 || pid === work.child.pid || !['running', 'queued'].includes(state?.status)) return false
    try { process.kill(pid, 0); return true } catch { return false }
  }

  private async waitForTerminal(taskId: string, work: WorkProcess, signal?: AbortSignal): Promise<any> {
    const deadline = Date.now() + this.timeout * 1000 + 30_000
    let last: any, showFailures = 0
    while (true) {
      throwIfAborted(signal)
      if (Date.now() > deadline) fail('AGENT_TIMEOUT', { taskId })
      try {
        last = await this.jsonCommand(['show', taskId], signal)
        showFailures = 0
      } catch (error) {
        if (isCancelled(error)) throw error
        throwIfAborted(signal)
        if (work.error) fail('DISPATCHER_UNAVAILABLE', { command: 'work', message: work.error.message })
        if (work.closed && !this.externalWorkerAlive(last, work)) {
          // The scheduler may have written its final state before a transient read failed.
          try {
            const final = await this.jsonCommand(['show', taskId], signal)
            if (typeof final?.status === 'string' && TERMINAL.has(final.status)) return final
            if (this.externalWorkerAlive(final, work)) { last = final; await delay(POLL_MS, signal); continue }
          } catch (finalError) {
            if (isCancelled(finalError)) throw finalError
            throwIfAborted(signal)
          }
          fail('DISPATCHER_WORK_EXITED', { taskId, code: work.code, status: last?.status, stderr: work.stderr.slice(-2000) })
        }
        showFailures++
        if (showFailures > SHOW_RETRIES) {
          const cause = error instanceof StudioError ? error.code : 'DISPATCHER_FAILED'
          fail('DISPATCHER_SHOW_FAILED', {
            taskId, attempts: showFailures, status: last?.status, cause,
            ...(error instanceof StudioError && error.details !== undefined ? { causeDetails: error.details } : {}),
          })
        }
        const backoff = SHOW_BACKOFF_MS[Math.min(showFailures - 1, SHOW_BACKOFF_MS.length - 1)]!
        await delay(backoff, signal)
        continue
      }
      if (typeof last?.status === 'string' && TERMINAL.has(last.status)) return last
      if (work.error) {
        throwIfAborted(signal)
        fail('DISPATCHER_UNAVAILABLE', { command: 'work', message: work.error.message })
      }
      if (work.closed && !this.externalWorkerAlive(last, work)) {
        // The scheduler may exit just after writing its final state; make one last read.
        throwIfAborted(signal)
        try {
          const final = await this.jsonCommand(['show', taskId], signal)
          if (typeof final?.status === 'string' && TERMINAL.has(final.status)) return final
            if (this.externalWorkerAlive(final, work)) { last = final; await delay(POLL_MS, signal); continue }
        } catch { /* The scheduler is already gone; report its exit below. */ }
        throwIfAborted(signal)
        fail('DISPATCHER_WORK_EXITED', { taskId, code: work.code, status: last?.status, stderr: work.stderr.slice(-2000) })
      }
      await delay(POLL_MS, signal)
    }
  }

  private async stopWork(work: WorkProcess): Promise<void> {
    if (work.stopped) return
    work.stopped = true
    if (work.closed) return
    try { work.child.kill('SIGTERM') } catch { /* Already exited. */ }
    if (await this.waitClosed(work, 5000)) return
    try { work.child.kill('SIGKILL') } catch { /* Already exited. */ }
    await this.waitClosed(work, 2000)
  }

  private waitClosed(work: WorkProcess, ms: number): Promise<boolean> {
    return new Promise(resolveWait => {
      const timer = setTimeout(() => resolveWait(false), ms)
      timer.unref()
      void work.done.then(() => { clearTimeout(timer); resolveWait(true) })
    })
  }

  private validateResult(taskId: string, state: any): { taskId: string; sessionId?: string; text: string; eventsPath?: string } {
    if (state?.status !== 'completed' || state?.exit_code !== 0) {
      fail('TASK_NOT_COMPLETED', { taskId, status: state?.status, exitCode: state?.exit_code, error: state?.error ?? null })
    }
    const resultPath = state?.result_path
    if (typeof resultPath !== 'string' || !isAbsolute(resultPath)) fail('TASK_RESULT_INVALID', { taskId, reason: 'result_path' })
    let text: string
    try {
      text = readFileSync(resultPath, 'utf8')
    } catch {
      fail('TASK_RESULT_INVALID', { taskId, reason: 'unreadable_result' })
    }
    if (!text.trim()) fail('TASK_RESULT_INVALID', { taskId, reason: 'empty_result' })
    const sessionId = typeof state?.session_id === 'string' && state.session_id ? state.session_id : undefined
    return { taskId, ...(sessionId ? { sessionId } : {}), text, ...(typeof state.events_path==='string'?{eventsPath:state.events_path}:{}) }
  }
}
