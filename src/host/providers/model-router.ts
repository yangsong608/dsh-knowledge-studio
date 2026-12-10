import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { fail, StudioError } from '../../shared/errors.ts'
import type { AgentRunner } from '../agent.ts'

export type ProviderBackend = 'dsh-llm' | 'openai-compatible' | 'ollama' | 'dsh-dispatch'
export type EmbeddingBackend = 'local-hash' | 'openai-compatible' | 'ollama'
export type AsrBackend = 'openai-compatible' | 'local-whisper'
export type AnalysisMode = 'auto' | 'audio-visual' | 'visual-only'

export interface ModelSlotConfig {
  backend: ProviderBackend
  model: string
  baseUrl?: string
  apiKeyEnv?: string
}

export interface EmbeddingSlotConfig {
  backend: EmbeddingBackend
  model?: string
  baseUrl?: string
  apiKeyEnv?: string
  dimensions?: number
}

export interface AsrSlotConfig {
  backend: AsrBackend
  endpoint?: string
  model?: string
  apiKeyEnv?: string
  whisperCommand?: string
}

export interface ProvidersConfig {
  text: ModelSlotConfig
  vision: ModelSlotConfig
  code: ModelSlotConfig
  embedding: EmbeddingSlotConfig
  asr: AsrSlotConfig
}

export interface DshModelSelection {
  provider?: string
  model?: string
}

export interface DshProviderInfo {
  id: string
  name: string
}

export interface DshModelInfo {
  id: string
  name: string
  description?: string
}

export interface DshLlmServiceLike {
  listProviders?(): readonly DshProviderInfo[]
  listModels?(providerId: string): Promise<readonly DshModelInfo[]>
  prepareCall?(
    model?: DshModelSelection,
    extra?: unknown,
  ): Promise<{
    config: Record<string, unknown>
    stream(options: Record<string, unknown>): AsyncIterable<{
      type?: string
      text?: string
      reason?: { kind?: string; failure?: { message?: string } }
    }>
  }>
}

export interface DshDefaultModelLike {
  currentSelection?(): { provider?: string; model?: string }
}

export interface EmbeddingProvider {
  readonly name: string
  readonly dimensions: number
  embed(text: string): Promise<Float32Array>
}

export function createDefaultProvidersConfig(defaultTextModel = 'opencode-go/deepseek-v4.1-flash'): ProvidersConfig {
  return {
    text: { backend: 'dsh-llm', model: defaultTextModel, baseUrl: '', apiKeyEnv: '' },
    vision: { backend: 'dsh-llm', model: '', baseUrl: '', apiKeyEnv: '' },
    code: { backend: 'dsh-llm', model: defaultTextModel, baseUrl: '', apiKeyEnv: '' },
    embedding: { backend: 'local-hash', model: '', baseUrl: '', apiKeyEnv: '', dimensions: 256 },
    asr: { backend: 'openai-compatible', endpoint: '', model: '', apiKeyEnv: '', whisperCommand: '' },
  }
}

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export class LocalHashEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'local-hash'
  readonly dimensions: number

  constructor(dimensions = 256) {
    this.dimensions = Math.max(dimensions, 32)
  }

  async embed(text: string): Promise<Float32Array> {
    const vec = new Float32Array(this.dimensions)
    const clean = text.toLowerCase().replace(/\s+/g, ' ').trim()
    if (!clean) return vec

    const features: string[] = []
    const words = clean.match(/[a-z0-9_/-]{2,}/g) ?? []
    for (const w of words) features.push(`w:${w}`)

    const cjkChars = clean.match(/[\u4e00-\u9fff]/g) ?? []
    for (let i = 0; i < cjkChars.length; i++) {
      features.push(`c1:${cjkChars[i]}`)
      if (i + 1 < cjkChars.length) {
        features.push(`c2:${cjkChars[i]}${cjkChars[i + 1]}`)
      }
    }

    for (const f of features) {
      const h = fnv1a32(f)
      const idx = h % this.dimensions
      const sign = (h & 1) === 0 ? 1 : -1
      vec[idx] = (vec[idx] ?? 0) + sign
    }

    let norm = 0
    for (let i = 0; i < vec.length; i++) norm += vec[i]! * vec[i]!
    norm = Math.sqrt(norm)
    if (norm > 0) {
      for (let i = 0; i < vec.length; i++) vec[i] = vec[i]! / norm
    }
    return vec
  }
}

export class OpenAiCompatibleEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'openai-compatible'
  readonly dimensions: number
  private readonly baseUrl: string
  private readonly model: string
  private readonly apiKeyEnv?: string
  private readonly fetcher: typeof fetch

  constructor(options: { baseUrl: string; model: string; apiKeyEnv?: string; dimensions?: number; fetcher?: typeof fetch }) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '')
    this.model = options.model
    this.apiKeyEnv = options.apiKeyEnv
    this.dimensions = Math.max(options.dimensions ?? 1024, 32)
    this.fetcher = options.fetcher ?? fetch
  }

  async embed(text: string): Promise<Float32Array> {
    const endpoint = this.baseUrl.endsWith('/embeddings') ? this.baseUrl : `${this.baseUrl}/embeddings`
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (this.apiKeyEnv) {
      const key = process.env[this.apiKeyEnv]
      if (!key) fail('EMBEDDING_CREDENTIAL_MISSING', { env: this.apiKeyEnv })
      headers.authorization = `Bearer ${key}`
    }
    const res = await this.fetcher(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: this.model, input: text.slice(0, 8000) }),
    })
    if (!res.ok) fail('EMBEDDING_HTTP_ERROR', { status: res.status })
    const data = await res.json() as { data?: Array<{ embedding?: number[] }> }
    const arr = data?.data?.[0]?.embedding
    if (!Array.isArray(arr) || arr.length === 0) fail('EMBEDDING_RESPONSE_INVALID')
    return Float32Array.from(arr)
  }
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'ollama'
  readonly dimensions: number
  private readonly baseUrl: string
  private readonly model: string
  private readonly fetcher: typeof fetch

  constructor(options: { baseUrl?: string; model: string; dimensions?: number; fetcher?: typeof fetch }) {
    this.baseUrl = (options.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '')
    this.model = options.model
    this.dimensions = Math.max(options.dimensions ?? 768, 32)
    this.fetcher = options.fetcher ?? fetch
  }

  async embed(text: string): Promise<Float32Array> {
    const res = await this.fetcher(`${this.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model, input: text.slice(0, 8000) }),
    })
    if (!res.ok) fail('EMBEDDING_HTTP_ERROR', { status: res.status })
    const data = await res.json() as { embeddings?: number[][]; embedding?: number[] }
    const arr = data.embeddings?.[0] ?? data.embedding
    if (!Array.isArray(arr) || arr.length === 0) fail('EMBEDDING_RESPONSE_INVALID')
    return Float32Array.from(arr)
  }
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length === 0 || a.length !== b.length) return 0
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) {
    const va = a[i]!
    const vb = b[i]!
    dot += va * vb
    na += va * va
    nb += vb * vb
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb)
  return denom > 0 ? dot / denom : 0
}

export function encodeVector(vec: Float32Array): Buffer {
  return Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength)
}

export function decodeVector(buf: Uint8Array): Float32Array {
  const copy = new Uint8Array(buf.byteLength)
  copy.set(buf)
  return new Float32Array(copy.buffer)
}

function parseProviderModel(spec: string): DshModelSelection | undefined {
  const trimmed = spec.trim()
  if (!trimmed) return undefined
  const idx = trimmed.indexOf('/')
  if (idx > 0) return { provider: trimmed.slice(0, idx), model: trimmed.slice(idx + 1) }
  return { model: trimmed }
}

function imageToDataUrl(imagePath: string): { mime: string; base64: string; dataUrl: string } {
  if (imagePath.startsWith('data:image/')) {
    const m = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(imagePath)
    if (!m) fail('INVALID_IMAGE_DATA_URL')
    return { mime: m[1]!, base64: m[2]!, dataUrl: imagePath }
  }
  const ext = extname(imagePath).toLowerCase()
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
    : ext === '.webp' ? 'image/webp'
      : ext === '.gif' ? 'image/gif'
        : 'image/png'
  const base64 = readFileSync(imagePath).toString('base64')
  return { mime, base64, dataUrl: `data:${mime};base64,${base64}` }
}

export interface ModelRouterOptions {
  getProviders: () => ProvidersConfig
  getDshLlm?: () => DshLlmServiceLike | undefined
  getDshDefaultModel?: () => DshDefaultModelLike | undefined
  dispatchFallback?: AgentRunner
  fetcher?: typeof fetch
}

export interface RunTextOptions {
  role?: 'text' | 'code'
  kind?: string
  system?: string
  signal?: AbortSignal
  maxOutput?: number
  onTask?: (id: string) => void
}

export interface RunVisionOptions {
  system?: string
  signal?: AbortSignal
  maxOutput?: number
}

export class ModelRouter {
  private readonly getProviders: () => ProvidersConfig
  private readonly getDshLlm?: () => DshLlmServiceLike | undefined
  private readonly getDshDefaultModel?: () => DshDefaultModelLike | undefined
  private readonly dispatchFallback?: AgentRunner
  private readonly fetcher: typeof fetch

  constructor(options: ModelRouterOptions) {
    this.getProviders = options.getProviders
    this.getDshLlm = options.getDshLlm
    this.getDshDefaultModel = options.getDshDefaultModel
    this.dispatchFallback = options.dispatchFallback
    this.fetcher = options.fetcher ?? fetch
  }

  embeddingProvider(): EmbeddingProvider {
    const cfg = this.getProviders().embedding
    if (cfg.backend === 'openai-compatible' && cfg.baseUrl && cfg.model) {
      return new OpenAiCompatibleEmbeddingProvider({
        baseUrl: cfg.baseUrl,
        model: cfg.model,
        apiKeyEnv: cfg.apiKeyEnv || undefined,
        dimensions: cfg.dimensions,
        fetcher: this.fetcher,
      })
    }
    if (cfg.backend === 'ollama' && cfg.model) {
      return new OllamaEmbeddingProvider({
        baseUrl: cfg.baseUrl || undefined,
        model: cfg.model,
        dimensions: cfg.dimensions,
        fetcher: this.fetcher,
      })
    }
    return new LocalHashEmbeddingProvider(cfg.dimensions ?? 256)
  }

  async embed(text: string): Promise<Float32Array> {
    return this.embeddingProvider().embed(text)
  }

  async runText(prompt: string, options: RunTextOptions = {}): Promise<{ taskId: string; text: string; backend: ProviderBackend; model: string }> {
    const role = options.role ?? (options.kind === 'coding' ? 'code' : 'text')
    const providers = this.getProviders()
    const slot = providers[role]
    const taskId = `llm-${randomUUID()}`
    options.onTask?.(taskId)

    if (slot.backend === 'dsh-llm') {
      const llm = this.getDshLlm?.()
      if (llm && typeof llm.prepareCall === 'function') {
        try {
          const text = await this.callDshLlm(llm, slot.model, prompt, options.system, [], options.signal)
          return { taskId, text, backend: 'dsh-llm', model: slot.model || 'dsh-default' }
        } catch (err) {
          const msg = String((err as any)?.details?.message ?? (err as any)?.message ?? '')
          if (this.dispatchFallback && /MissingSessionID|x-opencode-session|LLM_CALL_FAILED/i.test(msg)) {
            const fullPrompt = options.system ? `${options.system}\n\n${prompt}` : prompt
            const res = await this.dispatchFallback.run(fullPrompt, {
              kind: options.kind ?? (role === 'code' ? 'coding' : 'analysis'),
              signal: options.signal,
              maxOutput: options.maxOutput,
              onTask: options.onTask,
            })
            return { taskId: res.taskId, text: res.text, backend: 'dsh-dispatch', model: slot.model }
          }
          throw err
        }
      }
      if (this.dispatchFallback) {
        const fullPrompt = options.system ? `${options.system}\n\n${prompt}` : prompt
        const res = await this.dispatchFallback.run(fullPrompt, {
          kind: options.kind ?? (role === 'code' ? 'coding' : 'analysis'),
          signal: options.signal,
          maxOutput: options.maxOutput,
          onTask: options.onTask,
        })
        return { taskId: res.taskId, text: res.text, backend: 'dsh-dispatch', model: slot.model }
      }
      fail('LLM_BACKEND_UNAVAILABLE', { message: '当前未连接到 DSH 宿主 ctx.llm，请在设置中配置 OpenAI 兼容 API、Ollama 或启用 dsh-dispatch。' })
    }

    if (slot.backend === 'openai-compatible') {
      const text = await this.callOpenAi(slot, prompt, options.system, [], options.signal, options.maxOutput)
      return { taskId, text, backend: 'openai-compatible', model: slot.model }
    }

    if (slot.backend === 'ollama') {
      const text = await this.callOllama(slot, prompt, options.system, [], options.signal)
      return { taskId, text, backend: 'ollama', model: slot.model }
    }

    if (!this.dispatchFallback) fail('LLM_BACKEND_UNAVAILABLE', { message: 'dsh-dispatch 后端不可用。' })
    const fullPrompt = options.system ? `${options.system}\n\n${prompt}` : prompt
    const res = await this.dispatchFallback.run(fullPrompt, {
      kind: options.kind ?? (role === 'code' ? 'coding' : 'analysis'),
      signal: options.signal,
      maxOutput: options.maxOutput,
      onTask: options.onTask,
    })
    return { taskId: res.taskId, text: res.text, backend: 'dsh-dispatch', model: slot.model }
  }

  async runVision(prompt: string, imagePaths: string[], options: RunVisionOptions = {}): Promise<{ taskId: string; text: string; backend: ProviderBackend; model: string }> {
    if (!imagePaths.length) fail('VISION_IMAGES_REQUIRED')
    const slot = this.getProviders().vision
    const taskId = `vision-${randomUUID()}`

    if (slot.backend === 'dsh-dispatch') {
      fail('VISION_MODEL_REQUIRED', {
        message: 'dsh-dispatch 文本调度模式不支持直接多图视觉解析。请在设置 -> 视觉模型中配置支持图像的 DSH ctx.llm、OpenAI 兼容 API（如 GPT-4o / Qwen-VL / Gemini）或本地 Ollama 视觉模型。',
      })
    }

    if (slot.backend === 'dsh-llm') {
      const llm = this.getDshLlm?.()
      if (!llm || typeof llm.prepareCall !== 'function') {
        fail('VISION_MODEL_REQUIRED', {
          message: '当前未连接到 DSH ctx.llm，无法进行多模态画面/截图解析。请在设置 -> 视觉模型中配置 OpenAI 兼容视觉 API 或本地 Ollama（如 qwen2.5vl / llava）。',
        })
      }
      const text = await this.callDshLlm(llm, slot.model, prompt, options.system, imagePaths, options.signal)
      return { taskId, text, backend: 'dsh-llm', model: slot.model || 'dsh-default' }
    }

    if (slot.backend === 'openai-compatible') {
      if (!slot.baseUrl || !slot.model) {
        fail('VISION_MODEL_REQUIRED', { message: '请先在设置 -> 视觉模型中填写 OpenAI 兼容视觉接口地址与模型名称。' })
      }
      const text = await this.callOpenAi(slot, prompt, options.system, imagePaths, options.signal, options.maxOutput)
      return { taskId, text, backend: 'openai-compatible', model: slot.model }
    }

    if (slot.backend === 'ollama') {
      if (!slot.model) {
        fail('VISION_MODEL_REQUIRED', { message: '请先在设置 -> 视觉模型中填写 Ollama 视觉模型名称（例如 qwen2.5vl:7b）。' })
      }
      const text = await this.callOllama(slot, prompt, options.system, imagePaths, options.signal)
      return { taskId, text, backend: 'ollama', model: slot.model }
    }

    fail('VISION_MODEL_REQUIRED', { message: '未配置可用的视觉模型。' })
  }

  async probeSlot(slotName: 'text' | 'vision' | 'code' | 'embedding'): Promise<{ ok: boolean; backend: string; model: string; latencyMs: number; message: string }> {
    const started = Date.now()
    const providers = this.getProviders()
    try {
      if (slotName === 'embedding') {
        const provider = this.embeddingProvider()
        const vec = await provider.embed('设计系统与组件规范测试')
        return {
          ok: vec.length > 0,
          backend: provider.name,
          model: providers.embedding.model || provider.name,
          latencyMs: Date.now() - started,
          message: `向量生成成功（维度 ${vec.length}）`,
        }
      }
      if (slotName === 'vision') {
        const slot = providers.vision
        if (slot.backend === 'dsh-dispatch') {
          return { ok: false, backend: slot.backend, model: slot.model, latencyMs: Date.now() - started, message: 'dsh-dispatch 不支持直接视觉解析，请改用 DSH ctx.llm / OpenAI API / Ollama。' }
        }
        // 1x1 transparent PNG probe
        const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        const res = await this.runVision('只回复 OK', [pixel])
        return { ok: Boolean(res.text.trim()), backend: res.backend, model: res.model, latencyMs: Date.now() - started, message: '视觉模型连通性测试通过' }
      }
      const res = await this.runText('只输出严格 JSON：{"status":"ready"}', { role: slotName })
      const ok = /ready/i.test(res.text)
      return {
        ok,
        backend: res.backend,
        model: res.model,
        latencyMs: Date.now() - started,
        message: ok ? '连通性测试通过' : '模型已响应，但输出格式未包含 ready',
      }
    } catch (error) {
      const msg = error instanceof StudioError ? (String((error.details as any)?.message ?? '') || error.code) : String((error as Error)?.message ?? error)
      const slot = slotName === 'embedding' ? providers.embedding : providers[slotName]
      return {
        ok: false,
        backend: slot.backend,
        model: slot.model || '',
        latencyMs: Date.now() - started,
        message: msg,
      }
    }
  }

  private async callDshLlm(
    llm: DshLlmServiceLike,
    modelSpec: string,
    prompt: string,
    system: string | undefined,
    imagePaths: string[],
    signal?: AbortSignal,
  ): Promise<string> {
    let selection = parseProviderModel(modelSpec)
    const providers = typeof llm.listProviders === 'function' ? llm.listProviders() : []
    if (selection?.provider && providers.length > 0 && !providers.some(p => p.id === selection!.provider)) {
      selection = undefined
    }
    if (!selection) {
      selection = this.getDshDefaultModel?.()?.currentSelection?.()
    }
    const sessionId = `ks-${randomUUID()}`
    const tryCall = async (sel: DshModelSelection | undefined): Promise<string> => {
      const prepared = await llm.prepareCall!(sel)
      const content: any[] = [{ type: 'text', text: prompt }]
      for (const imgPath of imagePaths) {
        const img = imageToDataUrl(imgPath)
        content.push({ type: 'image', data: img.base64, mimeType: img.mime })
      }
      const messages = [{ role: 'user', content }]
      let output = ''
      for await (const chunk of prepared.stream({
        ...(prepared.config ?? {}),
        sessionId,
        ...(system ? { system } : {}),
        messages,
        ...(signal ? { signal } : {}),
      })) {
        if ((chunk.type === 'text-delta' || chunk.type === 'text') && typeof chunk.text === 'string') {
          output += chunk.text
        } else if (
          chunk.type === 'error'
          || (chunk.type === 'finish' && (chunk.reason?.kind === 'error' || chunk.reason?.kind === 'aborted'))
          || chunk.reason?.failure
        ) {
          const errMsg = chunk.reason?.failure?.message ?? 'DSH LLM 调用失败'
          if (imagePaths.length > 0 && /image|vision|multimodal|unsupported/i.test(errMsg)) {
            fail('VISION_MODEL_REQUIRED', { message: `当前视觉模型不支持图像输入：${errMsg}` })
          }
          fail('LLM_CALL_FAILED', { message: errMsg })
        }
      }
      if (!output.trim()) fail('LLM_EMPTY_RESPONSE', { message: '模型未返回任何内容，请重试。' })
      return output.trim()
    }

    try {
      return await tryCall(selection)
    } catch (firstErr) {
      const msg = String((firstErr as any)?.details?.message ?? (firstErr as any)?.message ?? '')
      if (/MissingSessionID|x-opencode-session/i.test(msg) && typeof llm.listProviders === 'function' && typeof llm.listModels === 'function') {
        for (const p of llm.listProviders()) {
          if (p.id === selection?.provider || /opencode/i.test(p.id)) continue
          try {
            const models = await llm.listModels(p.id)
            const picked = models.find(m => /chat|flash|fast/i.test(m.id) && !/reasoner|r1/i.test(m.id)) ?? models[0]
            if (picked?.id) {
              return await tryCall({ provider: p.id, model: picked.id })
            }
          } catch { /* try next provider */ }
        }
      }
      throw firstErr
    }
  }

  private async callOpenAi(
    slot: ModelSlotConfig,
    prompt: string,
    system: string | undefined,
    imagePaths: string[],
    signal?: AbortSignal,
    maxOutput?: number,
  ): Promise<string> {
    if (!slot.baseUrl || !slot.model) fail('LLM_NOT_CONFIGURED', { message: '请先填写 OpenAI 兼容接口地址和模型名称。' })
    const base = slot.baseUrl.replace(/\/+$/, '')
    const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (slot.apiKeyEnv) {
      const key = process.env[slot.apiKeyEnv]
      if (!key) fail('LLM_CREDENTIAL_MISSING', { env: slot.apiKeyEnv, message: `宿主环境缺少密钥环境变量 ${slot.apiKeyEnv}` })
      headers.authorization = `Bearer ${key}`
    }
    const userContent: any = imagePaths.length > 0
      ? [
          { type: 'text', text: prompt },
          ...imagePaths.map(p => ({ type: 'image_url', image_url: { url: imageToDataUrl(p).dataUrl } })),
        ]
      : prompt
    const messages = [
      ...(system ? [{ role: 'system', content: system }] : []),
      { role: 'user', content: userContent },
    ]
    const res = await this.fetcher(endpoint, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: slot.model,
        messages,
        ...(maxOutput ? { max_tokens: maxOutput } : {}),
      }),
    })
    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      if (imagePaths.length > 0 && /image|vision|multimodal/i.test(errText)) {
        fail('VISION_MODEL_REQUIRED', { status: res.status, message: `该模型不支持图像输入：${errText.slice(0, 300)}` })
      }
      fail('LLM_HTTP_ERROR', { status: res.status, message: errText.slice(0, 300) || `HTTP ${res.status}` })
    }
    const data = await res.json() as { choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }> }
    const raw = data?.choices?.[0]?.message?.content
    if (typeof raw === 'string') return raw.trim()
    if (Array.isArray(raw)) return raw.map(part => part.text ?? '').join('').trim()
    fail('LLM_RESPONSE_INVALID')
  }

  private async callOllama(
    slot: ModelSlotConfig,
    prompt: string,
    system: string | undefined,
    imagePaths: string[],
    signal?: AbortSignal,
  ): Promise<string> {
    if (!slot.model) fail('LLM_NOT_CONFIGURED', { message: '请先填写 Ollama 模型名称。' })
    const base = (slot.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '')
    const messages: any[] = [
      ...(system ? [{ role: 'system', content: system }] : []),
      {
        role: 'user',
        content: prompt,
        ...(imagePaths.length > 0 ? { images: imagePaths.map(p => imageToDataUrl(p).base64) } : {}),
      },
    ]
    const res = await this.fetcher(`${base}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({ model: slot.model, messages, stream: false }),
    })
    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      if (imagePaths.length > 0 && /image|vision|multimodal|missing.*projector/i.test(errText)) {
        fail('VISION_MODEL_REQUIRED', { status: res.status, message: `Ollama 模型不支持图像输入：${errText.slice(0, 300)}` })
      }
      fail('LLM_HTTP_ERROR', { status: res.status, message: errText.slice(0, 300) || `HTTP ${res.status}` })
    }
    const data = await res.json() as { message?: { content?: string } }
    if (typeof data?.message?.content !== 'string') fail('LLM_RESPONSE_INVALID')
    return data.message.content.trim()
  }
}
