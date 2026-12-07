import { isAbsolute, resolve } from 'node:path'
import { DshAgent, type AgentRunner, type DshAgentOptions } from './agent.ts'
import {
  DEFAULT_TEXT_MODEL,
  type StudioSettings,
  type StudioSettingsSnapshot,
} from './settings.ts'
import { fail } from '../shared/errors.ts'

export interface ConfiguredAgentOptions extends DshAgentOptions {
  /**
   * Explicit offline/test delegate. It is used only when the local DSH model
   * catalog is unreadable; an explicitly injected fallback keeps offline tests
   * possible. Production integration passes no fallback, so failures stay
   * visible and a readable catalog that lacks the route never silently switches.
   */
  fallback?: AgentRunner
  /** Test seam; production uses `new DshAgent(root, options)`. */
  createAgent?: (root: string, options: DshAgentOptions) => AgentRunner
}

interface Route {
  kind: string
  model: string
  prompt: string
}

const KIND_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/

function isAgent(value: unknown): value is AgentRunner {
  return value !== null && typeof value === 'object' && typeof (value as AgentRunner).run === 'function'
}

function normalizeKind(kind: unknown): string {
  if (kind === undefined || kind === null) return 'analysis'
  if (typeof kind !== 'string') fail('INVALID_KIND')
  const normalized = kind.trim().toLowerCase()
  if (!KIND_PATTERN.test(normalized)) fail('INVALID_KIND')
  return normalized
}

function pickPrompt(prompts: Record<string, string>, kind: string): string {
  if (Object.prototype.hasOwnProperty.call(prompts, kind)) return prompts[kind] ?? ''
  const key = Object.keys(prompts).find(item => item.toLowerCase() === kind)
  return key === undefined ? '' : prompts[key] ?? ''
}

function pickOverride(byKind: Record<string, string>, kind: string): string | undefined {
  if (Object.prototype.hasOwnProperty.call(byKind, kind)) return byKind[kind]
  const key = Object.keys(byKind).find(item => item.toLowerCase() === kind)
  return key === undefined ? undefined : byKind[key]
}

function selectRoute(snapshot: StudioSettingsSnapshot, kind: string): Route {
  const override = pickOverride(snapshot.text.byKind, kind)
  const model = override?.trim() || snapshot.text.model?.trim() || DEFAULT_TEXT_MODEL
  return { kind, model, prompt: pickPrompt(snapshot.prompts, kind) }
}

/**
 * Settings-aware AgentRunner.
 *
 * Every run takes a fresh synchronous settings snapshot, resolves the route for
 * the task kind, validates the route against the sanitized DSH model catalog,
 * then starts one DshAgent with that model. The task keeps all caller options
 * (signal/onTask/maxOutput) and is only annotated with the settings revision and
 * the matching purpose prompt; no output budgets or truncation are introduced.
 *
 * Application integration: when the host receives `options.agent`, keep that
 * test double unchanged. ConfiguredAgent is used only when no agent was
 * injected, e.g. `const agent = options.agent ?? new ConfiguredAgent(root,
 * settings, { dispatcher: options.agentOptions?.dispatcher })`.
 */
export class ConfiguredAgent implements AgentRunner {
  readonly root: string
  readonly settings: StudioSettings
  private readonly fallback?: AgentRunner
  private readonly agentOptions: DshAgentOptions
  private readonly createAgent: (root: string, options: DshAgentOptions) => AgentRunner

  constructor(
    root: string,
    settings: StudioSettings,
    fallbackOrOptions: AgentRunner | ConfiguredAgentOptions = {},
    maybeOptions: ConfiguredAgentOptions = {},
  ) {
    if (typeof root !== 'string' || !isAbsolute(root)) fail('ABSOLUTE_ROOT_REQUIRED')
    if (!settings || typeof settings.snapshot !== 'function'
      || typeof settings.models !== 'function' || typeof settings.resolveModel !== 'function') {
      fail('INVALID_ARGUMENTS', { field: 'settings' })
    }
    this.root = resolve(root)
    this.settings = settings
    let options: ConfiguredAgentOptions
    if (isAgent(fallbackOrOptions)) {
      this.fallback = fallbackOrOptions
      options = maybeOptions ?? {}
    } else {
      options = fallbackOrOptions ?? {}
      if (options.fallback !== undefined) {
        if (!isAgent(options.fallback)) fail('INVALID_ARGUMENTS', { field: 'fallback' })
        this.fallback = options.fallback
      }
    }
    if (options.createAgent !== undefined && typeof options.createAgent !== 'function') {
      fail('INVALID_ARGUMENTS', { field: 'createAgent' })
    }
    this.agentOptions = {
      ...(options.dispatcher === undefined ? {} : { dispatcher: options.dispatcher }),
      ...(options.timeout === undefined ? {} : { timeout: options.timeout }),
    }
    this.createAgent = options.createAgent ?? ((agentRoot, agentOptions) => new DshAgent(agentRoot, agentOptions))
  }

  async run(task: string, options: {
    kind?: string
    signal?: AbortSignal
    maxOutput?: number
    onTask?: (id: string) => void
  } = {}): Promise<{ taskId: string; sessionId?: string; text: string; eventsPath?: string }> {
    if (typeof task !== 'string' || !task.trim()) fail('AGENT_TASK_REQUIRED')
    const kind = normalizeKind(options.kind)
    const snapshot = this.settings.snapshot()
    const route = selectRoute(snapshot, kind)
    const catalog = await this.settings.models()
    let model = route.model
    let agent: AgentRunner
    if (this.fallback && catalog.source === 'fallback') {
      // The injected delegate is the explicit offline/test escape hatch when
      // the local catalog cannot be read. It is never used with a readable
      // catalog, so a missing route still fails loudly.
      agent = this.fallback
    } else {
      try {
        const resolved = await this.settings.resolveModel(model, catalog)
        model = `${resolved.provider}/${resolved.model}`
        agent = this.createAgent(this.root, { ...this.agentOptions, model })
      } catch (error) {
        if ((error as { code?: string }).code === 'MODEL_CATALOG_UNAVAILABLE' && this.fallback) {
          agent = this.fallback
        } else {
          throw error
        }
      }
    }
    const annotated = this.annotate(task, snapshot, route, model)
    return agent.run(annotated, {...options,kind:['analysis','coding','review','vision','complex'].includes(kind)?kind:'analysis'})
  }

  async capabilities(): Promise<any> {
    const snapshot = this.settings.snapshot()
    const model = snapshot.text.model?.trim() || DEFAULT_TEXT_MODEL
    let agent: AgentRunner
    const catalog = await this.settings.models()
    if (this.fallback && catalog.source === 'fallback') {
      agent = this.fallback
    } else {
      try {
        const resolved = await this.settings.resolveModel(model, catalog)
        agent = this.createAgent(this.root, { ...this.agentOptions, model: `${resolved.provider}/${resolved.model}` })
      } catch (error) {
        if ((error as { code?: string }).code === 'MODEL_CATALOG_UNAVAILABLE' && this.fallback) agent = this.fallback
        else throw error
      }
    }
    if (typeof agent.capabilities !== 'function') {
      return { available: false, model, error: { code: 'CAPABILITIES_UNAVAILABLE', message: '注入的 AgentRunner 未提供 capabilities()。' } }
    }
    const result = await agent.capabilities()
    return { ...(result && typeof result === 'object' ? result : {}), model }
  }

  private annotate(task: string, snapshot: StudioSettingsSnapshot, route: Route, model: string): string {
    const lines = [
      '',
      '---',
      `知识工作台配置版本：${snapshot.revision}`,
      `文本模型：${model}`,
      `任务用途：${route.kind}`,
    ]
    if (route.prompt) lines.push(`用途提示词（${route.kind}）：`, route.prompt)
    return task + '\n' + lines.join('\n')
  }
}
