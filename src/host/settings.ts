import {comfyRequest,getH3Workflow,listH3Workflows,validateWorkflow,type ComfyMode,type ComfyOptions} from './comfyui-provider.ts'
import { createDefaultProvidersConfig, type AnalysisMode, type ProvidersConfig, type ProviderBackend, type EmbeddingBackend, type AsrBackend } from './providers/model-router.ts'
import { spawn, type ChildProcess } from 'node:child_process'
import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { fail } from '../shared/errors.ts'

/**
 * Workspace settings for the knowledge workbench.
 *
 * The constructor deliberately accepts either the application host or a raw
 * database plus root:
 *
 *   new StudioSettings(app)                    // app.kb.state.db is used
 *   new StudioSettings(db, root)               // db/root form
 *   new StudioSettings({ db, root })           // explicit db/root form
 *
 * `root` is kept for callers that need to bind settings to a workspace, but it
 * is never exposed by `snapshot()`: the UI receives no absolute storage paths.
 * The class does not own/close the database; the host owns it.
 */

export const SETTINGS_SCHEMA_VERSION = 1
export const DEFAULT_TEXT_MODEL = 'opencode-go/deepseek-v4.1-flash'
export const DEFAULT_MODELS_COMMAND = join(homedir(), '.local/bin/dsh-dispatch')

export const TASK_KINDS = [
  'analysis', 'ingest', 'discovery', 'requirements', 'product', 'coding', 'drama', 'review',
] as const

export type TaskKind = typeof TASK_KINDS[number]
export type SearchEngine = 'github' | 'public-web'
export type MediaExtractor = 'yt-dlp' | 'asr'
export type KnowledgeScope = 'global' | 'project'

export interface TextSettings {
  model: string
  byKind: Record<string, string>
}

export interface SearchApiSettings {
  endpoint: string
  apiKeyEnv: string
}

export interface SearchSettings {
  engine: SearchEngine
  api: SearchApiSettings
}

export interface VideoSettings {
  workflow?: Record<string,any>
  bindings?: Record<string,string>
  fps?: number
  provider: string
  baseUrl: string
  model: string
  apiKeyEnv: string
  /** ComfyUI only: direct native API or the H3 named-workflow gateway. */
  mode?: ComfyMode
  /** H3 gateway named workflow; no workflow JSON or node bindings are required. */
  workflowSlug?: string
  /** Explicit opt-in for an existing plain-HTTP gateway; default false. */
  allowInsecureHttp?: boolean
}

export interface AsrSettings {
  endpoint: string
  apiKeyEnv: string
  model: string
}

export interface MediaSettings {
  ocr?: boolean
  defaultAnalysisMode?: AnalysisMode
  extractor: MediaExtractor
  asr: AsrSettings
}

export interface SkillSettings {
  url: string
  enabled: boolean
  directions: string[]
}

export interface KnowledgeSettings {
  minConfidence: number
  defaultScope: KnowledgeScope
  autoConfirm: boolean
}

export interface StudioSettingsConfig {
  text: TextSettings
  providers?: ProvidersConfig
  search: SearchSettings
  video: VideoSettings
  media: MediaSettings
  prompts: Record<string, string>
  skills: SkillSettings[]
  knowledge: KnowledgeSettings
}

export interface SearchSettingsView extends SearchSettings {
  /** Flat aliases for simple form bindings. */
  endpoint: string
  apiEndpoint: string
  apiKeyEnv: string
  apiEnv: string
  apiConfigured: boolean
}

export interface VideoSettingsView extends VideoSettings {
  credentialAvailable: boolean
  configured: boolean
  available: false
  status: 'unconfigured' | 'configured_unverified'
}

export interface AsrSettingsView extends AsrSettings {
  configured: boolean
  available: false
}

export interface MediaSettingsView extends MediaSettings {
  /** Flat aliases kept for form bindings that do not use the nested ASR object. */
  endpoint: string
  apiKeyEnv: string
  model: string
  asrEndpoint: string
  asrApiKeyEnv: string
  asrEnv: string
  asrModel: string
  env: string
  configured: boolean
  available: false
  asrAvailable: false
  status: 'unconfigured' | 'configured_unverified'
  asr: AsrSettingsView
}

export interface StudioSettingsSnapshot {
  schemaVersion: number
  revision: number
  updatedAt: string | null
  text: TextSettings
  providers: ProvidersConfig
  search: SearchSettingsView
  video: VideoSettingsView
  media: MediaSettingsView
  prompts: Record<string, string>
  skills: SkillSettings[]
  knowledge: KnowledgeSettings
}

export interface ModelOption {
  provider: string
  model: string
  /** Locally configured/available in the sanitized DSH catalog, not a remote probe. */
  available: boolean
}

export interface ModelCatalog {
  default: string
  models: ModelOption[]
  source: 'dsh-dispatch' | 'fallback'
  remoteTested: false
  error?: {
    code: string
    message: string
  }
}

export interface ResolvedModel extends ModelOption {
  catalogSource: ModelCatalog['source']
  /** True when the built-in Flash route is allowed without a readable catalog. */
  defaultRoute: boolean
}

export interface StudioSettingsApp {
  kb: {
    state: { db: DatabaseSync }
    layout: { dataRoot: string }
  }
}

export interface StudioSettingsStore {
  db: DatabaseSync
  root?: string
}

export interface StudioSettingsOptions {
  root?: string
  /** Absolute/executable path to dsh-dispatch (spawned with shell:false). */
  modelsCommand?: string
  dispatcher?: string
  modelsArgs?: string[]
  modelsTimeoutMs?: number
  timeoutMs?: number
  modelsEnv?: NodeJS.ProcessEnv
  env?: NodeJS.ProcessEnv
}

type Source = StudioSettingsApp | StudioSettingsStore | DatabaseSync

interface StoredState {
  revision: number
  updatedAt: string | null
  config: StudioSettingsConfig
}

const MAX_URL = 2048
const MAX_PROMPT = 100_000
const MAX_SKILLS = 50
const MAX_DIRECTIONS = 50
const MAX_MODEL_OUTPUT = 4 * 1024 * 1024
const READ_ONLY_KEYS = new Set([
  'schemaVersion', 'revision', 'updatedAt', 'settings', 'defaults', 'version',
  'models', 'source', 'remoteTested', 'error', 'available', 'configured', 'status',
  'asrAvailable',
])
const COMPUTED_NESTED_KEYS = new Set(['configured', 'available', 'status','credentialAvailable'])
const DANGEROUS_KEYS = new Set([
  'apikey', 'api_key', 'api-key', 'secret', 'password', 'passwd', 'token',
  'accesstoken', 'access_token', 'authorization', 'cookie', 'set-cookie', 'headers',
  'credential', 'credentials', 'privatekey', 'private_key',
])
const RESERVED_KEYS = new Set(['__proto__', 'prototype', 'constructor'])
const SECRET_PATTERNS = [
  /(?:sk-|gh[pousr]_|github_pat_)[A-Za-z0-9_-]{12,}/,
  /AKIA[A-Z0-9]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:api[_-]?key|password|secret|token)\s*[:=]\s*["']?[A-Za-z0-9_\-+/=]{16,}/i,
  /Bearer\s+[A-Za-z0-9._~+/-]{20,}/i,
]
const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
const PROVIDER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const CATALOG_MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
const ENV_PATTERN = /^[A-Z_][A-Z0-9_]{0,127}$/
const PURPOSE_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/
const COMFY_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/

function isRecord(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key)
}

export function createDefaultSettings(): StudioSettingsConfig {
  return {
    text: { model: DEFAULT_TEXT_MODEL, byKind: {} },
    providers: createDefaultProvidersConfig(DEFAULT_TEXT_MODEL),
    search: { engine: 'github', api: { endpoint: '', apiKeyEnv: '' } },
    video: { provider: '', baseUrl: '', model: '', apiKeyEnv: '' },
    media: { ocr:true, defaultAnalysisMode: 'auto', extractor: 'yt-dlp', asr: { endpoint: '', apiKeyEnv: '', model: '' } },
    prompts: {},
    skills: [],
    knowledge: { minConfidence: 0.6, defaultScope: 'global', autoConfirm: true },
  }
}

function assertNoSensitive(value: unknown, path = 'settings', depth = 0): void {
  if (depth > 12) fail('INVALID_SETTINGS', { field: path })
  if (typeof value === 'string') {
    for (const pattern of SECRET_PATTERNS) if (pattern.test(value)) fail('SENSITIVE_INPUT', { field: path })
    return
  }
  if (Array.isArray(value)) {
    if (value.length > 200) fail('INVALID_SETTINGS', { field: path })
    for (let index = 0; index < value.length; index++) assertNoSensitive(value[index], `${path}[${index}]`, depth + 1)
    return
  }
  if (!isRecord(value)) return
  const keys = Object.keys(value)
  if (keys.length > 200) fail('INVALID_SETTINGS', { field: path })
  for (const key of keys) {
    const normalized = key.toLowerCase()
    if (DANGEROUS_KEYS.has(normalized) || SECRET_PATTERNS.some(pattern => pattern.test(key))) {
      fail('SENSITIVE_INPUT', { field: path })
    }
    assertNoSensitive(value[key], `${path}.${key}`, depth + 1)
  }
}

function text(value: unknown, field: string, max = 2000): string {
  if (typeof value !== 'string') fail('INVALID_SETTINGS', { field })
  const trimmed = value.trim()
  if (Buffer.byteLength(trimmed) > max) fail('INVALID_SETTINGS', { field })
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(trimmed)) fail('INVALID_SETTINGS', { field })
  return trimmed
}

function promptText(value: unknown, field: string): string {
  if (typeof value !== 'string') fail('INVALID_SETTINGS', { field })
  if (Buffer.byteLength(value) > MAX_PROMPT) fail('INVALID_SETTINGS', { field })
  if (value.includes('\u0000')) fail('INVALID_SETTINGS', { field })
  return value
}

function urlValue(value: unknown, field: string, allowEmpty = true): string {
  const raw = text(value, field, MAX_URL)
  if (!raw) {
    if (allowEmpty) return ''
    fail('INVALID_URL', { field })
  }
  if (!/^https?:\/\//i.test(raw)) fail('INVALID_URL', { field })
  let parsed: URL
  try { parsed = new URL(raw) } catch { fail('INVALID_URL', { field }) }
  if (!['http:', 'https:'].includes(parsed.protocol)) fail('INVALID_URL', { field })
  if (!parsed.hostname) fail('INVALID_URL', { field })
  if (parsed.username || parsed.password) fail('INVALID_URL', { field })
  if (parsed.search || parsed.hash) fail('INVALID_URL', { field })
  return raw
}

function envValue(value: unknown, field: string): string {
  const raw = text(value, field, 128)
  if (!raw) return ''
  if (!ENV_PATTERN.test(raw)) fail('INVALID_ENV', { field })
  return raw
}

function modelValue(value: unknown, field: string): string {
  const raw = text(value, field, 200)
  if (!raw || !MODEL_PATTERN.test(raw)) fail('INVALID_MODEL', { field })
  return raw
}

function purposeKey(value: string, field: string): string {
  if (!PURPOSE_PATTERN.test(value) || RESERVED_KEYS.has(value.toLowerCase())) fail('INVALID_SETTINGS', { field })
  return value
}

function readOnlyOrUnknown(key: string, field: string): void {
  if (READ_ONLY_KEYS.has(key)) return
  fail('INVALID_SETTINGS', { field })
}

function applyText(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'text' })
  for (const [key, item] of Object.entries(value)) {
    if (key === 'model') target.text.model = modelValue(item, 'text.model')
    else if (key === 'byKind') {
      if (!isRecord(item)) fail('INVALID_SETTINGS', { field: 'text.byKind' })
      for (const [kind, model] of Object.entries(item)) {
        const name = purposeKey(kind, `text.byKind.${kind}`)
        if (model === '') { delete target.text.byKind[name]; continue }
        target.text.byKind[name] = modelValue(model, `text.byKind.${name}`)
      }
    } else readOnlyOrUnknown(key, `text.${key}`)
  }
}

function applySearch(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'search' })
  if (hasOwn(value, 'api')) {
    if (!isRecord(value.api)) fail('INVALID_SETTINGS', { field: 'search.api' })
    for (const [key, item] of Object.entries(value.api)) {
      if (key === 'endpoint') target.search.api.endpoint = urlValue(item, 'search.api.endpoint')
      else if (key === 'apiKeyEnv') target.search.api.apiKeyEnv = envValue(item, 'search.api.apiKeyEnv')
      else if (key === 'env') target.search.api.apiKeyEnv = envValue(item, 'search.api.env')
      else if (!COMPUTED_NESTED_KEYS.has(key)) fail('INVALID_SETTINGS', { field: `search.api.${key}` })
    }
  }
  for (const [key, item] of Object.entries(value)) {
    if (key === 'api') continue
    if (key === 'engine') {
      const raw = text(item, 'search.engine', 32).toLowerCase()
      if (raw !== 'github' && raw !== 'public-web' && raw !== 'public_web') fail('INVALID_SETTINGS', { field: 'search.engine' })
      target.search.engine = raw === 'public_web' ? 'public-web' : raw
    } else if (key === 'endpoint') target.search.api.endpoint = urlValue(item, 'search.endpoint')
    else if (key === 'apiEndpoint') target.search.api.endpoint = urlValue(item, 'search.apiEndpoint')
    else if (key === 'apiBaseUrl') target.search.api.endpoint = urlValue(item, 'search.apiBaseUrl')
    else if (key === 'apiKeyEnv') target.search.api.apiKeyEnv = envValue(item, 'search.apiKeyEnv')
    else if (key === 'apiEnv') target.search.api.apiKeyEnv = envValue(item, 'search.apiEnv')
    else if (!READ_ONLY_KEYS.has(key)) fail('INVALID_SETTINGS', { field: `search.${key}` })
  }
}

function applyVideo(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'video' })
  const explicitEmpty = hasOwn(value, 'provider') && value.provider === ''
  if (explicitEmpty) {
    target.video = { provider: '', baseUrl: '', model: '', apiKeyEnv: '' }
    return
  }
  for (const [key, item] of Object.entries(value)) {
    if (key === 'provider') target.video.provider = text(item, 'video.provider', 100)
    else if (key === 'baseUrl') target.video.baseUrl = urlValue(item, 'video.baseUrl')
    else if (key === 'model') target.video.model = text(item, 'video.model', 200)
    else if (key === 'apiKeyEnv') target.video.apiKeyEnv = envValue(item, 'video.apiKeyEnv')
    else if (key === 'workflow') target.video.workflow = item == null ? undefined : validateWorkflow(item)
    else if (key === 'bindings') { if(!isRecord(item)||Object.entries(item).some(([k,v])=>!['prompt','seconds','frames','fps','width','height','seed'].includes(k)||typeof v!=='string'||!/^[\w-]+\/[\w-]+$/.test(v)))fail('COMFY_BINDING_INVALID');target.video.bindings=clone(item) as Record<string,string> }
    else if (key === 'fps') { if(typeof item!=='number'||!Number.isInteger(item)||item<1||item>60)fail('INVALID_SETTINGS',{field:'video.fps'});target.video.fps=item }
    else if (key === 'mode') { const raw=text(item,'video.mode',16).toLowerCase(); if(raw!=='native'&&raw!=='h3')fail('INVALID_SETTINGS',{field:'video.mode'}); target.video.mode=raw }
    else if (key === 'workflowSlug') { const raw=text(item,'video.workflowSlug',64); if(!raw){delete target.video.workflowSlug}else{if(!COMFY_SLUG_PATTERN.test(raw))fail('COMFY_H3_WORKFLOW_REQUIRED',{field:'video.workflowSlug',message:'命名工作流标识只能使用小写字母、数字、下划线或短横线（最长 64 个字符）。'});target.video.workflowSlug=raw} }
    else if (key === 'allowInsecureHttp') { if(typeof item!=='boolean')fail('INVALID_SETTINGS',{field:'video.allowInsecureHttp'});target.video.allowInsecureHttp=item }
    else if (!READ_ONLY_KEYS.has(key)) fail('INVALID_SETTINGS', { field: `video.${key}` })
  }
}

function applyMedia(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'media' })
  if (hasOwn(value, 'asr')) {
    if (!isRecord(value.asr)) fail('INVALID_SETTINGS', { field: 'media.asr' })
    for (const [key, item] of Object.entries(value.asr)) {
      if (key === 'endpoint') target.media.asr.endpoint = urlValue(item, 'media.asr.endpoint')
      else if (key === 'apiKeyEnv') target.media.asr.apiKeyEnv = envValue(item, 'media.asr.apiKeyEnv')
      else if (key === 'env') target.media.asr.apiKeyEnv = envValue(item, 'media.asr.env')
      else if (key === 'model') target.media.asr.model = text(item, 'media.asr.model', 200)
      else if (!COMPUTED_NESTED_KEYS.has(key)) fail('INVALID_SETTINGS', { field: `media.asr.${key}` })
    }
  }
  for (const [key, item] of Object.entries(value)) {
    if (key === 'asr') continue
    if (key === 'ocr') {if(typeof item!=='boolean')fail('INVALID_SETTINGS',{field:'media.ocr'});target.media.ocr=item}
    else if (key === 'extractor') {
      const raw = text(item, 'media.extractor', 32).toLowerCase()
      if (raw !== 'yt-dlp' && raw !== 'asr') fail('INVALID_SETTINGS', { field: 'media.extractor' })
      target.media.extractor = raw
    } else if (key === 'endpoint') target.media.asr.endpoint = urlValue(item, 'media.endpoint')
    else if (key === 'asrEndpoint') target.media.asr.endpoint = urlValue(item, 'media.asrEndpoint')
    else if (key === 'apiKeyEnv') target.media.asr.apiKeyEnv = envValue(item, 'media.apiKeyEnv')
    else if (key === 'env') target.media.asr.apiKeyEnv = envValue(item, 'media.env')
    else if (key === 'asrEnv') target.media.asr.apiKeyEnv = envValue(item, 'media.asrEnv')
    else if (key === 'asrApiKeyEnv') target.media.asr.apiKeyEnv = envValue(item, 'media.asrApiKeyEnv')
    else if (key === 'defaultAnalysisMode') {
      const m = text(item, 'media.defaultAnalysisMode', 32)
      if (!['auto', 'audio-visual', 'visual-only'].includes(m)) fail('INVALID_SETTINGS', { field: 'media.defaultAnalysisMode' })
      target.media.defaultAnalysisMode = m as AnalysisMode
    }
    else if (key === 'model') target.media.asr.model = text(item, 'media.model', 200)
    else if (key === 'asrModel') target.media.asr.model = text(item, 'media.asrModel', 200)
    else if (!READ_ONLY_KEYS.has(key)) fail('INVALID_SETTINGS', { field: `media.${key}` })
  }
}

function applyPrompts(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'prompts' })
  for (const [key, item] of Object.entries(value)) {
    const purpose = purposeKey(key, `prompts.${key}`)
    target.prompts[purpose] = promptText(item, `prompts.${purpose}`)
  }
}

function applySkills(target: StudioSettingsConfig, value: unknown): void {
  if (!Array.isArray(value)) fail('INVALID_SETTINGS', { field: 'skills' })
  if (value.length > MAX_SKILLS) fail('INVALID_SETTINGS', { field: 'skills' })
  const skills: SkillSettings[] = []
  for (const [index, item] of value.entries()) {
    if (!isRecord(item)) fail('INVALID_SETTINGS', { field: `skills[${index}]` })
    let url = '', enabled = true, directions: string[] = []
    for (const [key, entry] of Object.entries(item)) {
      if (key === 'url') url = urlValue(entry, `skills[${index}].url`, false)
      else if (key === 'enabled') {
        if (typeof entry !== 'boolean') fail('INVALID_SETTINGS', { field: `skills[${index}].enabled` })
        enabled = entry
      } else if (key === 'directions') {
        const source = typeof entry === 'string' ? [entry] : entry
        if (!Array.isArray(source) || source.length > MAX_DIRECTIONS) fail('INVALID_SETTINGS', { field: `skills[${index}].directions` })
        directions = source.map((direction, directionIndex) => text(direction, `skills[${index}].directions[${directionIndex}]`, 200))
        directions = directions.filter(Boolean)
      } else if (!COMPUTED_NESTED_KEYS.has(key)) fail('INVALID_SETTINGS', { field: `skills[${index}].${key}` })
    }
    if (!url) fail('INVALID_URL', { field: `skills[${index}].url` })
    skills.push({ url, enabled, directions })
  }
  target.skills = skills
}

function applyKnowledge(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'knowledge' })
  for (const [key, item] of Object.entries(value)) {
    if (key === 'minConfidence') {
      if (typeof item !== 'number' || !Number.isFinite(item) || item < 0 || item > 1) fail('INVALID_SETTINGS', { field: 'knowledge.minConfidence' })
      target.knowledge.minConfidence = item
    } else if (key === 'defaultScope') {
      const raw = text(item, 'knowledge.defaultScope', 16)
      if (raw !== 'global' && raw !== 'project') fail('INVALID_SETTINGS', { field: 'knowledge.defaultScope' })
      target.knowledge.defaultScope = raw
    } else if (key === 'autoConfirm') {
      if (typeof item !== 'boolean') fail('INVALID_SETTINGS', { field: 'knowledge.autoConfirm' })
      target.knowledge.autoConfirm = item
    } else fail('INVALID_SETTINGS', { field: `knowledge.${key}` })
  }
}

function applyProviders(target: StudioSettingsConfig, value: unknown): void {
  if (!isRecord(value)) fail('INVALID_SETTINGS', { field: 'providers' })
  const current = target.providers ?? createDefaultProvidersConfig(target.text.model)
  const backends: ProviderBackend[] = ['dsh-llm', 'openai-compatible', 'ollama', 'dsh-dispatch']
  const embBackends: EmbeddingBackend[] = ['local-hash', 'openai-compatible', 'ollama']
  const asrBackends: AsrBackend[] = ['openai-compatible', 'local-whisper']
  for (const role of ['text', 'vision', 'code'] as const) {
    if (!hasOwn(value, role) || value[role] === undefined) continue
    const raw = value[role]
    if (!isRecord(raw)) fail('INVALID_SETTINGS', { field: `providers.${role}` })
    const slot = { ...current[role] }
    if (hasOwn(raw, 'backend')) {
      const b = text(raw.backend, `providers.${role}.backend`, 32) as ProviderBackend
      if (!backends.includes(b)) fail('INVALID_SETTINGS', { field: `providers.${role}.backend` })
      slot.backend = b
    }
    if (hasOwn(raw, 'model')) slot.model = text(raw.model, `providers.${role}.model`, 200)
    if (hasOwn(raw, 'baseUrl')) slot.baseUrl = raw.baseUrl ? urlValue(raw.baseUrl, `providers.${role}.baseUrl`, false) : ''
    if (hasOwn(raw, 'apiKeyEnv')) slot.apiKeyEnv = envValue(raw.apiKeyEnv, `providers.${role}.apiKeyEnv`)
    current[role] = slot
  }
  if (hasOwn(value, 'embedding') && value.embedding !== undefined) {
    const raw = value.embedding
    if (!isRecord(raw)) fail('INVALID_SETTINGS', { field: 'providers.embedding' })
    const emb = { ...current.embedding }
    if (hasOwn(raw, 'backend')) {
      const b = text(raw.backend, 'providers.embedding.backend', 32) as EmbeddingBackend
      if (!embBackends.includes(b)) fail('INVALID_SETTINGS', { field: 'providers.embedding.backend' })
      emb.backend = b
    }
    if (hasOwn(raw, 'model')) emb.model = text(raw.model, 'providers.embedding.model', 200)
    if (hasOwn(raw, 'baseUrl')) emb.baseUrl = raw.baseUrl ? urlValue(raw.baseUrl, 'providers.embedding.baseUrl', false) : ''
    if (hasOwn(raw, 'apiKeyEnv')) emb.apiKeyEnv = envValue(raw.apiKeyEnv, 'providers.embedding.apiKeyEnv')
    if (hasOwn(raw, 'dimensions') && raw.dimensions !== undefined) {
      const dims = Number(raw.dimensions)
      if (!Number.isInteger(dims) || dims < 32 || dims > 4096) fail('INVALID_SETTINGS', { field: 'providers.embedding.dimensions' })
      emb.dimensions = dims
    }
    current.embedding = emb
  }
  if (hasOwn(value, 'asr') && value.asr !== undefined) {
    const raw = value.asr
    if (!isRecord(raw)) fail('INVALID_SETTINGS', { field: 'providers.asr' })
    const asr = { ...current.asr }
    if (hasOwn(raw, 'backend')) {
      const b = text(raw.backend, 'providers.asr.backend', 32) as AsrBackend
      if (!asrBackends.includes(b)) fail('INVALID_SETTINGS', { field: 'providers.asr.backend' })
      asr.backend = b
    }
    if (hasOwn(raw, 'endpoint')) asr.endpoint = raw.endpoint ? urlValue(raw.endpoint, 'providers.asr.endpoint', false) : ''
    if (hasOwn(raw, 'model')) asr.model = text(raw.model, 'providers.asr.model', 200)
    if (hasOwn(raw, 'apiKeyEnv')) asr.apiKeyEnv = envValue(raw.apiKeyEnv, 'providers.asr.apiKeyEnv')
    if (hasOwn(raw, 'whisperCommand')) asr.whisperCommand = text(raw.whisperCommand, 'providers.asr.whisperCommand', 300)
    current.asr = asr
  }
  target.providers = current
}

export function normalizeSettings(input: unknown, base: StudioSettingsConfig = createDefaultSettings()): StudioSettingsConfig {
  assertNoSensitive(input)
  if (!isRecord(input)) fail('INVALID_SETTINGS')
  const next = clone(base)
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue
    if (key === 'text') applyText(next, value)
    else if (key === 'providers') applyProviders(next, value)
    else if (key === 'search') applySearch(next, value)
    else if (key === 'video') applyVideo(next, value)
    else if (key === 'media') applyMedia(next, value)
    else if (key === 'prompts') applyPrompts(next, value)
    else if (key === 'skills') applySkills(next, value)
    else if (key === 'knowledge') applyKnowledge(next, value)
    else readOnlyOrUnknown(key, key)
  }
  if (!next.text.model) fail('INVALID_MODEL', { field: 'text.model' })
  if (!next.video.provider) {
    if (next.video.baseUrl || next.video.model || next.video.apiKeyEnv || next.video.workflowSlug) {
      fail('INVALID_SETTINGS', { field: 'video', reason: 'provider_required' })
    }
  } else {
    if(!['seedance','minimax','comfyui'].includes(next.video.provider))fail('INVALID_SETTINGS',{field:'video.provider'})
    if (!next.video.baseUrl) fail('INVALID_SETTINGS', { field: 'video.baseUrl', reason: 'required' })
    if (next.video.provider==='comfyui') {
      const mode=next.video.mode??'native'
      next.video.mode=mode
      next.video.allowInsecureHttp=next.video.allowInsecureHttp===true
      if (mode==='h3') {
        next.video.fps=24
        if (!next.video.workflowSlug) fail('COMFY_H3_WORKFLOW_REQUIRED', { field: 'video.workflowSlug', message: 'H3 网关模式需要填写命名工作流标识；不需要导入工作流 JSON。' })
        if (!next.video.apiKeyEnv) fail('COMFY_H3_CREDENTIAL_REQUIRED', { field: 'video.apiKeyEnv', message: 'H3 网关模式需要填写密钥环境变量名；密钥只从 process.env 读取。' })
      } else if (!next.video.model) fail('INVALID_SETTINGS', { field: 'video.model', reason: 'required' })
    } else {
      delete next.video.mode
      delete next.video.workflowSlug
      delete next.video.allowInsecureHttp
      delete next.video.workflow
      delete next.video.bindings
      delete next.video.fps
      if (!next.video.model) fail('INVALID_SETTINGS', { field: 'video.model', reason: 'required' })
    }
  }
  return next
}

function validateStored(value: unknown): StudioSettingsConfig {
  try {
    return normalizeSettings(value, createDefaultSettings())
  } catch {
    fail('SETTINGS_CORRUPT')
  }
}

function computeVideo(config: StudioSettingsConfig): VideoSettingsView {
  const comfy=config.video.provider==='comfyui'
  const mode=comfy?(config.video.mode??'native'):undefined
  const configured=Boolean(config.video.provider&&config.video.baseUrl&&(mode==='h3'
    ?Boolean(config.video.workflowSlug&&config.video.apiKeyEnv)
    :Boolean(config.video.model&&(comfy?config.video.workflow&&config.video.bindings?.prompt:true))))
  const credentialAvailable=comfy
    ?(mode==='h3'?Boolean(config.video.apiKeyEnv&&process.env[config.video.apiKeyEnv]):!config.video.apiKeyEnv||Boolean(process.env[config.video.apiKeyEnv]))
    :Boolean(config.video.apiKeyEnv&&process.env[config.video.apiKeyEnv])
  const view:any={
    ...clone(config.video),
    credentialAvailable,
    configured,
    available: false,
    status: configured ? 'configured_unverified' : 'unconfigured',
  }
  if(comfy)view.mode=mode
  return view
}

function computeMedia(config: StudioSettingsConfig): MediaSettingsView {
  const configured = Boolean(config.media.asr.endpoint && config.media.asr.model)
  return {
    ocr:config.media.ocr??true,
    defaultAnalysisMode: config.media.defaultAnalysisMode ?? 'auto',
    extractor: config.media.extractor,
    asr: {
      ...clone(config.media.asr),
      configured,
      available: false,
    },
    endpoint: config.media.asr.endpoint,
    apiKeyEnv: config.media.asr.apiKeyEnv,
    model: config.media.asr.model,
    asrEndpoint: config.media.asr.endpoint,
    asrApiKeyEnv: config.media.asr.apiKeyEnv,
    asrEnv: config.media.asr.apiKeyEnv,
    asrModel: config.media.asr.model,
    env: config.media.asr.apiKeyEnv,
    configured,
    available: false,
    asrAvailable: false,
    status: configured ? 'configured_unverified' : 'unconfigured',
  }
}

function computeSearch(config: StudioSettingsConfig): SearchSettingsView {
  return {
    ...clone(config.search),
    endpoint: config.search.api.endpoint,
    apiEndpoint: config.search.api.endpoint,
    apiKeyEnv: config.search.api.apiKeyEnv,
    apiEnv: config.search.api.apiKeyEnv,
    apiConfigured: Boolean(config.search.api.endpoint),
  }
}

function splitModel(model: string): { provider: string; model: string } {
  const slash = model.indexOf('/')
  return { provider: model.slice(0, slash), model: model.slice(slash + 1) }
}

function fallbackCatalog(error?: { code: string; message: string }): ModelCatalog {
  const { provider, model } = splitModel(DEFAULT_TEXT_MODEL)
  return {
    default: DEFAULT_TEXT_MODEL,
    models: [{ provider, model, available: true }],
    source: 'fallback',
    remoteTested: false,
    ...(error ? { error } : {}),
  }
}

function addOption(list: ModelOption[], provider: unknown, model: unknown, available: unknown): void {
  if (typeof provider !== 'string' || typeof model !== 'string') return
  const p = provider.trim(), m = model.trim()
  if (!PROVIDER_PATTERN.test(p) || !CATALOG_MODEL_PATTERN.test(m)) return
  if (SECRET_PATTERNS.some(pattern => pattern.test(p) || pattern.test(m))) return
  if (list.some(item => item.provider === p && item.model === m)) return
  list.push({ provider: p, model: m, available: available !== false })
}

function sanitizeCatalog(raw: unknown): ModelOption[] {
  const list: ModelOption[] = []
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!isRecord(entry)) continue
      addOption(list, entry.provider, entry.model ?? entry.id, entry.available)
    }
    return list
  }
  if (!isRecord(raw)) return list
  const providers = raw.providers
  if (Array.isArray(raw.models)) {
    for (const entry of raw.models) {
      if (!isRecord(entry)) continue
      addOption(list, entry.provider, entry.model ?? entry.id, entry.available)
    }
  } else if (Array.isArray(raw.catalog)) {
    for (const entry of raw.catalog) {
      if (!isRecord(entry)) continue
      addOption(list, entry.provider, entry.model ?? entry.id, entry.available)
    }
  } else if (Array.isArray(providers)) {
    for (const provider of providers) {
      if (!isRecord(provider)) continue
      const id = provider.id ?? provider.provider
      const models = provider.models
      if (!Array.isArray(models)) continue
      for (const model of models) {
        if (!isRecord(model)) continue
        addOption(list, id, model.id ?? model.model, model.available)
      }
    }
  } else if (isRecord(providers)) {
    for (const [provider, models] of Object.entries(providers)) {
      if (Array.isArray(models)) {
        for (const model of models) {
          if (!isRecord(model)) continue
          addOption(list, provider, model.id ?? model.model, model.available)
        }
      } else if (isRecord(models) && Array.isArray(models.models)) {
        for (const model of models.models) {
          if (!isRecord(model)) continue
          addOption(list, provider, model.id ?? model.model, model.available)
        }
      }
    }
  }
  return list
}

function commandValue(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) fail('INVALID_ARGUMENTS', { field })
  return value.trim()
}

export class StudioSettings {
  readonly root?: string
  readonly db: DatabaseSync
  private readonly modelsCommand: string
  private readonly modelsArgs: string[]
  private readonly modelsTimeoutMs: number
  private readonly modelsEnv: NodeJS.ProcessEnv
  private state: StoredState

  constructor(source: Source, options: StudioSettingsOptions | string = {}) {
    const opts: StudioSettingsOptions = typeof options === 'string' ? { root: options } : (options ?? {})
    const candidate = source as any
    let db: DatabaseSync | undefined
    let root: string | undefined = opts.root
    if (candidate?.kb?.state?.db?.prepare) {
      db = candidate.kb.state.db as DatabaseSync
      if (root === undefined && typeof candidate.kb.layout?.dataRoot === 'string') root = candidate.kb.layout.dataRoot
    } else if (candidate?.db?.prepare) {
      db = candidate.db as DatabaseSync
      if (root === undefined && typeof candidate.root === 'string') root = candidate.root
    } else if (typeof candidate?.prepare === 'function' && typeof candidate?.exec === 'function') {
      db = candidate as DatabaseSync
    }
    if (!db) fail('INVALID_ARGUMENTS', { field: 'db' })
    if (root !== undefined && (typeof root !== 'string' || !isAbsolute(root))) fail('ABSOLUTE_ROOT_REQUIRED')
    this.root = root
    this.db = db
    this.modelsCommand = commandValue(
      opts.modelsCommand ?? opts.dispatcher ?? process.env.DSH_DISPATCH_MODELS
        ?? process.env.DSH_DISPATCH ?? DEFAULT_MODELS_COMMAND,
      'modelsCommand',
    )
    if (opts.modelsArgs !== undefined && !Array.isArray(opts.modelsArgs)) fail('INVALID_ARGUMENTS', { field: 'modelsArgs' })
    this.modelsArgs = [...(opts.modelsArgs ?? ['models'])]
    if (this.modelsArgs.some(arg => typeof arg !== 'string')) fail('INVALID_ARGUMENTS', { field: 'modelsArgs' })
    const timeout = opts.modelsTimeoutMs ?? opts.timeoutMs ?? 15_000
    if (!Number.isFinite(timeout) || timeout <= 0) fail('INVALID_ARGUMENTS', { field: 'modelsTimeoutMs' })
    this.modelsTimeoutMs = timeout
    if (opts.modelsEnv !== undefined && !isRecord(opts.modelsEnv)) fail('INVALID_ARGUMENTS', { field: 'modelsEnv' })
    if (opts.env !== undefined && !isRecord(opts.env)) fail('INVALID_ARGUMENTS', { field: 'env' })
    this.modelsEnv = { ...(opts.modelsEnv ?? opts.env ?? {}) }
    this.db.exec(`CREATE TABLE IF NOT EXISTS studio_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      revision INTEGER NOT NULL CHECK (revision >= 0),
      settings_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`)
    this.state = this.loadState()
  }

  get revision(): number { this.refreshState(); return this.state.revision }
  get updatedAt(): string | null { this.refreshState(); return this.state.updatedAt }
  get settings(): StudioSettingsSnapshot { return this.snapshot() }
  get text(): TextSettings { return this.snapshot().text }
  get search(): SearchSettingsView { return this.snapshot().search }
  get video(): VideoSettingsView { return this.snapshot().video }
  get media(): MediaSettingsView { return this.snapshot().media }
  get prompts(): Record<string, string> { return this.snapshot().prompts }
  get skills(): SkillSettings[] { return this.snapshot().skills }
  get knowledge(): KnowledgeSettings { return this.snapshot().knowledge }

  /** Synchronous, detached, and safe: no credentials or filesystem roots. */
  snapshot(): StudioSettingsSnapshot {
    this.refreshState()
    return {
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      revision: this.state.revision,
      updatedAt: this.state.updatedAt,
      text: clone(this.state.config.text),
      providers: clone(this.state.config.providers ?? createDefaultProvidersConfig(this.state.config.text.model)),
      search: computeSearch(this.state.config),
      video: computeVideo(this.state.config),
      media: computeMedia(this.state.config),
      prompts: clone(this.state.config.prompts),
      skills: clone(this.state.config.skills),
      knowledge: clone(this.state.config.knowledge),
    }
  }

  async call(action: string, args: unknown = {}): Promise<any> {
    if (typeof action !== 'string' || !action) fail('INVALID_ACTION')
    if (args === undefined || args === null) args = {}
    if (!isRecord(args)) fail('INVALID_ARGUMENTS')
    if (action === 'studio.settings.get') return this.result()
    if (action === 'studio.settings.save') return this.save(args)
    if (action === 'studio.settings.models') return this.models()
    if (action === 'studio.settings.comfy.inspect') return this.inspectVideo(args)
    fail('INVALID_ACTION')
  }

  /** Read-only ComfyUI/H3 probe. It only issues GET requests and never creates a generation job. */
  private async inspectVideo(args: Record<string, any>): Promise<any> {
    const saved=this.snapshot().video
    const baseUrl=hasOwn(args,'baseUrl')?urlValue(args.baseUrl,'video.baseUrl',false):saved.baseUrl
    if(!baseUrl)fail('COMFY_NOT_CONFIGURED',{message:'请先填写 ComfyUI 或 H3 网关地址。'})
    const rawMode=hasOwn(args,'mode')?text(args.mode,'video.mode',16).toLowerCase():(saved.mode??'native')
    if(rawMode!=='native'&&rawMode!=='h3')fail('INVALID_SETTINGS',{field:'video.mode'})
    const mode:ComfyMode=rawMode
    const apiKeyEnv=hasOwn(args,'apiKeyEnv')?envValue(args.apiKeyEnv,'video.apiKeyEnv'):saved.apiKeyEnv
    let allowInsecureHttp=saved.allowInsecureHttp===true
    if(hasOwn(args,'allowInsecureHttp')){
      if(typeof args.allowInsecureHttp!=='boolean')fail('INVALID_SETTINGS',{field:'video.allowInsecureHttp'})
      allowInsecureHttp=args.allowInsecureHttp
    }
    let workflowSlug=saved.workflowSlug
    if(hasOwn(args,'workflowSlug')){
      const raw=text(args.workflowSlug,'video.workflowSlug',64)
      if(raw&&!COMFY_SLUG_PATTERN.test(raw))fail('COMFY_H3_WORKFLOW_REQUIRED',{field:'video.workflowSlug',message:'命名工作流标识只能使用小写字母、数字、下划线或短横线（最长 64 个字符）。'})
      workflowSlug=raw||undefined
    }
    const options:ComfyOptions={baseUrl,apiKeyEnv:apiKeyEnv||undefined,allowInsecureHttp,mode}
    const signal=AbortSignal.timeout(15000)
    if(mode==='h3'){
      if(!apiKeyEnv)fail('COMFY_H3_CREDENTIAL_REQUIRED',{field:'video.apiKeyEnv',message:'H3 网关需要密钥环境变量名；密钥只从 process.env 读取。'})
      if(!process.env[apiKeyEnv])fail('COMFY_CREDENTIAL_MISSING',{env:apiKeyEnv,message:'宿主环境缺少该密钥环境变量，无法只读读取网关工作流。'})
      const health=await comfyRequest(options,'health',{signal,auth:false})
      if(!isRecord(health))fail('COMFY_H3_RESPONSE_INVALID',{message:'H3 网关的健康检查响应无效。'})
      const workflows=await listH3Workflows(options,signal)
      const diagnostics:string[]=['只读探测仅执行 GET，不会创建生成任务。']
      let selected=null
      if(workflowSlug){
        try{selected=await getH3Workflow(options,workflowSlug,signal)}
        catch(error){
          if((error as any)?.code==='COMFY_H3_WORKFLOW_NOT_FOUND'||((error as any)?.code==='COMFY_HTTP_ERROR'&&(error as any)?.details?.status===404))diagnostics.push('已保存的工作流 '+workflowSlug+' 不存在或已停用，请从下方重新选择。')
          else throw error
        }
      }
      if(!workflows.length)diagnostics.push('网关当前没有启用的命名工作流。')
      if(selected){
        diagnostics.push('已选定 '+selected.slug+'；提交时只发送该工作流声明的输入。')
        if(Object.hasOwn(selected.inputs,'timeline_data'))diagnostics.push('时间线输入会按当前分镜构建；无法安全映射的必填或关键输入会在提交前阻断。')
      }
      if(allowInsecureHttp)diagnostics.push('当前视频配置显式允许明文 HTTP；Bearer 凭据会以明文传输，仅限可信网络。')
      return {
        mode, service:typeof health.service==='string'?health.service.slice(0,200):'', version:typeof health.version==='string'?health.version.slice(0,100):'',
        baseUrl, workflows, selected, diagnostics, remoteTested:true,
      }
    }
    const [stats,info]=await Promise.all([comfyRequest(options,'system_stats',{signal}),comfyRequest(options,'object_info',{signal})])
    if(!isRecord(stats)||!isRecord(info))fail('COMFY_RESPONSE_INVALID')
    return {
      mode:'native',
      devices:(Array.isArray(stats.devices)?stats.devices:[]).map((x:any)=>({name:x?.name,vramTotal:x?.vram_total})),
      nodeCount:Object.keys(info).length,
      models:{diffusion:info.UNETLoader?.input?.required?.unet_name?.[0]??[],text:info.CLIPLoader?.input?.required?.clip_name?.[0]??[],vae:info.VAELoader?.input?.required?.vae_name?.[0]??[]},
      videoNodes:Object.keys(info).filter(x=>/video|wan|ltx|minimaxh3/i.test(x)).slice(0,60),
      diagnostics:['只读探测仅执行 GET，不会创建生成任务。'],
      remoteTested:true,
    }
  }

  /** Persist a partial/full config with an explicit CAS revision. */
  async save(args: Record<string, any>): Promise<any> {
    const expectedRevision = args.expectedRevision ?? args.revision
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) fail('REVISION_REQUIRED')
    let patch: unknown
    if (args.settings !== undefined) patch = args.settings
    else if (args.patch !== undefined) patch = args.patch
    else if (args.config !== undefined) patch = args.config
    else {
      const {
        expectedRevision: _expected, revision: _revision, settings: _settings, patch: _patch, config: _config,
        project: _project, projectId: _projectId, action: _action, requestId: _requestId, ...rest
      } = args
      patch = rest
    }
    if (!isRecord(patch)) fail('INVALID_SETTINGS')
    assertNoSensitive(patch)
    this.refreshState()
    const next = normalizeSettings(patch, this.state.config)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const row = this.db.prepare('SELECT revision FROM studio_settings WHERE id = 1').get() as { revision?: number } | undefined
      const actual = row ? Number(row.revision) : 0
      if (actual !== expectedRevision) fail('REVISION_CONFLICT', { expected: expectedRevision, actual })
      const revision = actual + 1
      const updatedAt = new Date().toISOString()
      this.db.prepare(`INSERT INTO studio_settings (id, revision, settings_json, updated_at)
        VALUES (1, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET revision = excluded.revision,
          settings_json = excluded.settings_json, updated_at = excluded.updated_at`)
        .run(revision, JSON.stringify(next), updatedAt)
      this.db.exec('COMMIT')
      this.state = { revision, updatedAt, config: next }
    } catch (error) {
      try { this.db.exec('ROLLBACK') } catch { /* retain the original CAS/validation failure */ }
      throw error
    }
    return this.result()
  }

  /** Sanitized DSH model catalog. Spawns without a shell and never exposes provider secrets. */
  async models(): Promise<ModelCatalog> {
    const output = await this.spawnModels()
    if (!output.ok) return fallbackCatalog(output.error)
    const models = sanitizeCatalog(output.value)
    if (!models.length) return fallbackCatalog({ code: 'MODEL_CATALOG_EMPTY', message: '模型目录为空，已使用默认 Flash。' })
    const rawDefault = isRecord(output.value) && typeof output.value.default === 'string' ? output.value.default.trim() : ''
    const defaultModel = MODEL_PATTERN.test(rawDefault) && !SECRET_PATTERNS.some(pattern => pattern.test(rawDefault))
      ? rawDefault
      : DEFAULT_TEXT_MODEL
    return {
      default: defaultModel,
      models,
      source: 'dsh-dispatch',
      remoteTested: false,
    }
  }

  async listModels(): Promise<ModelCatalog> { return this.models() }

  async resolveModel(model: string, catalog?: ModelCatalog): Promise<ResolvedModel> {
    if (!MODEL_PATTERN.test(model)) fail('INVALID_MODEL', { field: 'model' })
    const current = catalog ?? await this.models()
    const parts = splitModel(model)
    const found = current.models.find(item => item.provider === parts.provider && item.model === parts.model)
    if (found?.available) return { ...found, catalogSource: current.source, defaultRoute: model === DEFAULT_TEXT_MODEL }
    // The built-in Flash route is the shipped offline baseline. It is accepted
    // even when the local catalog cannot be read; custom routes are not.
    if (model === DEFAULT_TEXT_MODEL && current.source === 'fallback') {
      return { ...parts, available: true, catalogSource: current.source, defaultRoute: true }
    }
    if (current.source === 'fallback') fail('MODEL_CATALOG_UNAVAILABLE', { model })
    fail('MODEL_NOT_AVAILABLE', { model })
  }

  private result(): any {
    const settings = this.snapshot()
    return { ...settings, settings }
  }

  private loadState(): StoredState {
    const row = this.db.prepare('SELECT revision, settings_json, updated_at FROM studio_settings WHERE id = 1').get() as
      { revision?: number; settings_json?: string; updated_at?: string } | undefined
    if (!row) return { revision: 0, updatedAt: null, config: createDefaultSettings() }
    const revision = Number(row.revision)
    if (!Number.isSafeInteger(revision) || revision < 0) fail('SETTINGS_CORRUPT')
    let parsed: unknown
    try { parsed = JSON.parse(String(row.settings_json)) } catch { fail('SETTINGS_CORRUPT') }
    return {
      revision,
      updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
      config: validateStored(parsed),
    }
  }

  /** Keep multiple StudioSettings instances on the same database coherent. */
  private refreshState(): void {
    const row = this.db.prepare('SELECT revision FROM studio_settings WHERE id = 1').get() as { revision?: number } | undefined
    const revision = row ? Number(row.revision) : 0
    if (revision !== this.state.revision) this.state = this.loadState()
  }

  private spawnModels(): Promise<{ ok: true; value: unknown } | { ok: false; error: { code: string; message: string } }> {
    return new Promise(resolve => {
      let settled = false
      let stdout = '', stderr = '', timedOut = false, overflow = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const finish = (result: { ok: true; value: unknown } | { ok: false; error: { code: string; message: string } }): void => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        resolve(result)
      }
      let child: ChildProcess
      try {
        child = spawn(this.modelsCommand, this.modelsArgs, {
          shell: false,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env, ...this.modelsEnv, NO_COLOR: '1' },
        })
      } catch {
        finish({ ok: false, error: { code: 'MODEL_CATALOG_UNAVAILABLE', message: '模型目录不可用，已使用默认 Flash。' } })
        return
      }
      timer = setTimeout(() => {
        timedOut = true
        try { child.kill('SIGKILL') } catch { /* already exited */ }
      }, this.modelsTimeoutMs)
      timer.unref()
      child.stdout?.setEncoding('utf8')
      child.stderr?.setEncoding('utf8')
      child.stdout?.on('data', (chunk: string) => {
        if (overflow) return
        stdout += chunk
        if (stdout.length > MAX_MODEL_OUTPUT) {
          overflow = true
          try { child.kill('SIGKILL') } catch { /* already exited */ }
        }
      })
      child.stderr?.on('data', (chunk: string) => {
        if (stderr.length < 64 * 1024) stderr += chunk
      })
      child.once('error', () => {
        finish({ ok: false, error: { code: 'MODEL_CATALOG_UNAVAILABLE', message: '模型目录不可用，已使用默认 Flash。' } })
      })
      child.once('close', code => {
        if (timedOut) return finish({ ok: false, error: { code: 'MODEL_CATALOG_TIMEOUT', message: '模型目录读取超时，已使用默认 Flash。' } })
        if (overflow) return finish({ ok: false, error: { code: 'MODEL_CATALOG_TOO_LARGE', message: '模型目录响应过大，已使用默认 Flash。' } })
        if (code !== 0) return finish({ ok: false, error: { code: 'MODEL_CATALOG_UNAVAILABLE', message: '模型目录不可用，已使用默认 Flash。' } })
        try {
          return finish({ ok: true, value: JSON.parse(stdout) })
        } catch {
          return finish({ ok: false, error: { code: 'MODEL_CATALOG_INVALID', message: '模型目录格式无效，已使用默认 Flash。' } })
        }
      })
    })
  }
}
