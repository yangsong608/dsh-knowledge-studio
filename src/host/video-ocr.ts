import {spawn} from 'node:child_process'
import {
  chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync,
  realpathSync, rmSync, statSync,
} from 'node:fs'
import {isIP} from 'node:net'
import {isAbsolute, join} from 'node:path'
import {StudioError, fail} from '../shared/errors.ts'
import {within} from './paths.ts'
import {recognizeImage} from './vision-native.ts'
import type {VideoExec, VideoExecOptions, VideoExecResult} from './video-knowledge.ts'

export interface VideoOcrLine {
  text: string
  timeStartMs: number
  timeEndMs?: number
}

export interface VideoOcrResult {
  lines: VideoOcrLine[]
  warnings: string[]
  sampledFrames: number
}

export interface ExtractVideoFramesOptions {
  url: string
  directory: string
  signal?: AbortSignal
  exec: VideoExec
  ytDlpPath?: string
  /** Post-download hard limit. The yt-dlp guard remains the required 80M. */
  maxBytes?: number
}

export interface OcrLocalVideoOptions {
  videoPath: string
  directory: string
  signal?: AbortSignal
  /** Test/embedding hook; production extractVideoFrames always receives exec explicitly. */
  exec?: VideoExec
  maxBytes?: number
}

const DOUYIN_HOSTS = new Set(['douyin.com', 'www.douyin.com', 'm.douyin.com', 'v.douyin.com'])
const VIDEO_SOURCE = /^ocr-source\.(mp4|mkv|webm|mov|m4v|flv|avi|ts|3gp)$/i
const FRAME_FILE = /^frame-(\d{9})\.png$/
const MAX_URL_LENGTH = 2_048
const DEFAULT_MAX_BYTES = 80 * 1024 * 1024
const MAX_ALLOWED_BYTES = 200 * 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 180_000
const FRAME_TIMEOUT_MS = 120_000
const OCR_TIMEOUT_MS = 180_000
const MAX_EXEC_OUTPUT_BYTES = 2 * 1024 * 1024
const FRAME_INTERVAL_SECONDS = 5
const FRAME_INTERVAL_MS = FRAME_INTERVAL_SECONDS * 1_000
const MAX_FRAMES = 24
const MAX_SECONDS = 120
const FFMPEG = 'ffmpeg'
const SOURCE_TEMPLATE = 'ocr-source.%(ext)s'
const SAMPLING_WARNING = 'OCR 仅按每 5 秒一帧、最多 24 帧、前 120 秒采样画面；画外音、转场、遮挡和 5 秒内的短暂文字可能漏检，结果不是完整或无误字幕。'
const CONFIDENCE_WARNING = '画面文字由 Vision OCR 识别，可能存在误识别、漏字或断行；引用前需人工核对原视频。'

interface FrameFile {
  name: string
  path: string
  number: number
  startMs: number
  endMs: number
}

const isObject = (value: unknown): value is Record<string, any> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function cancelled(): StudioError {
  const error = new StudioError('VIDEO_CANCELLED')
  error.name = 'AbortError'
  return error
}

function isCancelled(error: unknown): boolean {
  return error instanceof StudioError && (error.code === 'VIDEO_CANCELLED' || error.code === 'VIDEO_OCR_TIMEOUT')
    || error instanceof Error && error.name === 'AbortError'
}

function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw cancelled()
}

function boundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.trunc(value))) : fallback
}

function cleanDetail(value: string, limit = 500): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(-limit)
}

function resultDetail(result: VideoExecResult): string {
  const stderr = cleanDetail(result.stderr ?? '')
  return (result.timedOut ? 'timeout' : 'exit ' + result.code) + (stderr ? '；' + stderr : '')
}

function errorDetail(error: unknown): string {
  if (error instanceof StudioError) {
    try {
      return error.code + (error.details === undefined ? '' : '：' + cleanDetail(JSON.stringify(error.details)))
    } catch { return error.code }
  }
  return cleanDetail(error instanceof Error ? error.message : String(error))
}

function assertDouyinUrl(raw: unknown): URL {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > MAX_URL_LENGTH) fail('VIDEO_OCR_INVALID_URL')
  if (/[\s\u0000-\u001f\u007f;`<>\\$|]/.test(raw)) fail('VIDEO_OCR_INVALID_URL', {reason: 'unsafe_characters'})
  let url: URL
  try { url = new URL(raw) } catch { fail('VIDEO_OCR_INVALID_URL') }
  if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443') {
    fail('VIDEO_OCR_LINK_NOT_ALLOWED', {reason: 'credentials_or_scheme'})
  }
  const host = url.hostname.toLowerCase()
  if (isIP(host) || !DOUYIN_HOSTS.has(host)) fail('VIDEO_OCR_LINK_NOT_ALLOWED', {reason: 'host'})
  if ([...url.searchParams.keys()].some(key => {
    const lower = key.toLowerCase()
    return /cookie|password|secret|authorization|access_token|api_key|sessionid|session_id/.test(lower)
      || lower !== 'share_token' && /token/.test(lower)
  })) fail('VIDEO_OCR_SENSITIVE_INPUT')
  url.hash = ''
  return url
}

function prepareDirectory(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 4_096 || /[\u0000-\u001f\u007f]/.test(value)) {
    fail('VIDEO_OCR_INVALID_DIRECTORY')
  }
  if (!isAbsolute(value)) fail('VIDEO_OCR_INVALID_DIRECTORY', {reason: 'not_absolute'})
  try {
    mkdirSync(value, {recursive: true, mode: 0o700})
    if (!statSync(value).isDirectory()) fail('VIDEO_OCR_INVALID_DIRECTORY', {reason: 'not_directory'})
    const real = realpathSync(value)
    chmodSync(real, 0o700)
    return real
  } catch (error) {
    if (error instanceof StudioError) throw error
    fail('VIDEO_OCR_INVALID_DIRECTORY', {reason: errorDetail(error)})
  }
}

function validateLocalVideo(pathValue: unknown, maxBytes: number): {path: string; size: number} {
  if (typeof pathValue !== 'string' || !pathValue.trim() || !isAbsolute(pathValue) || pathValue.length > 4_096
    || /[\u0000-\u001f\u007f]/.test(pathValue)) fail('VIDEO_OCR_INVALID_VIDEO')
  let stats
  try { stats = lstatSync(pathValue) } catch (error) { fail('VIDEO_OCR_INVALID_VIDEO', {reason: errorDetail(error)}) }
  if (!stats.isFile() || stats.isSymbolicLink()) fail('VIDEO_OCR_INVALID_VIDEO', {reason: 'not_regular_file'})
  if (stats.size <= 0) fail('VIDEO_OCR_INVALID_VIDEO', {reason: 'empty'})
  if (stats.size > maxBytes) fail('VIDEO_OCR_TOO_LARGE', {limit: maxBytes})
  return {path: realpathSync(pathValue), size: stats.size}
}

function removeEntry(directory: string, name: string, recursive = false): void {
  const path = join(directory, name)
  try {
    const stats = lstatSync(path)
    if (stats.isDirectory() && !stats.isSymbolicLink() && !recursive) return
    rmSync(path, {recursive: stats.isDirectory() && !stats.isSymbolicLink(), force: true})
  } catch { /* best effort cleanup */ }
}

function removeStale(directory: string, match: (name: string) => boolean, recursive = false): void {
  for (const name of readdirSync(directory)) if (match(name)) removeEntry(directory, name, recursive)
}

function cleanupRuntime(directory: string): void {
  removeStale(directory, name => name.startsWith('.ocr-swift-'), true)
}

function childEnvironment(): NodeJS.ProcessEnv {
  const allowed = [
    'PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LANG', 'LC_ALL', 'LC_CTYPE',
    'SSL_CERT_FILE', 'SSL_CERT_DIR', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
    'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy', 'DEVELOPER_DIR', 'SDKROOT',
    'SWIFT_EXEC', 'XCODE_SELECT',
  ]
  const env: NodeJS.ProcessEnv = {}
  for (const key of allowed) {
    const value = process.env[key]
    if (typeof value === 'string') env[key] = value
  }
  return env
}

/** Local default exec is shell-free and strips credential-like environment entries. */
function defaultExec(command: string, args: string[], options: VideoExecOptions): Promise<VideoExecResult> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) return reject(cancelled())
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(command, args, {
        shell: false,
        cwd: options.cwd,
        env: childEnvironment(),
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      return reject(new StudioError('VIDEO_OCR_TOOL_UNAVAILABLE', {tool: command, reason: errorDetail(error)}))
    }
    let stdout = ''
    let stderr = ''
    let bytes = 0
    let settled = false
    let timedOut = false
    const finish = (action: () => void): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      action()
    }
    const kill = (): void => { try { child.kill('SIGKILL') } catch { /* already exited */ } }
    const onAbort = (): void => { kill(); finish(() => reject(cancelled())) }
    const timer = setTimeout(() => { timedOut = true; kill() }, Math.max(1_000, options.timeoutMs))
    timer.unref()
    options.signal?.addEventListener('abort', onAbort, {once: true})
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      bytes += Buffer.byteLength(chunk)
      if (bytes > options.maxBytes) { kill(); finish(() => reject(new StudioError('VIDEO_OCR_OUTPUT_TOO_LARGE'))); return }
      stdout += chunk
    })
    child.stderr?.on('data', (chunk: string) => {
      bytes += Buffer.byteLength(chunk)
      if (bytes > options.maxBytes) { kill(); finish(() => reject(new StudioError('VIDEO_OCR_OUTPUT_TOO_LARGE'))); return }
      stderr = (stderr + chunk).slice(-8_000)
    })
    child.on('error', (error: NodeJS.ErrnoException) => {
      finish(() => reject(error.code === 'ENOENT'
        ? new StudioError('VIDEO_OCR_TOOL_UNAVAILABLE', {tool: command})
        : new StudioError('VIDEO_OCR_TOOL_FAILED', {tool: command, code: error.code})))
    })
    child.on('close', (code, signal) => {
      finish(() => resolve({code: code ?? -1, stdout, stderr, timedOut, signal}))
    })
  })
}

/** Runs an injected exec with cancellation and a deadline that also works when exec ignores its signal. */
function invoke(
  exec: VideoExec,
  command: string,
  args: string[],
  options: VideoExecOptions,
  timeoutMs: number,
  timeoutCode: string,
): Promise<VideoExecResult> {
  if (options.signal?.aborted) return Promise.reject(cancelled())
  const controller = new AbortController()
  let timedOut = false
  let timer: NodeJS.Timeout | undefined
  const onCallerAbort = (): void => controller.abort()
  options.signal?.addEventListener('abort', onCallerAbort, {once: true})
  return new Promise<VideoExecResult>((resolve, reject) => {
    let settled = false
    const finish = (action: () => void): void => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      options.signal?.removeEventListener('abort', onCallerAbort)
      controller.signal.removeEventListener('abort', onAbort)
      action()
    }
    const onAbort = (): void => {
      finish(() => reject(timedOut ? new StudioError(timeoutCode) : cancelled()))
    }
    controller.signal.addEventListener('abort', onAbort, {once: true})
    timer = setTimeout(() => { timedOut = true; controller.abort() }, Math.max(1_000, timeoutMs))
    timer.unref()
    let task: Promise<VideoExecResult>
    try {
      task = exec(command, args, {...options, signal: controller.signal})
    } catch (error) {
      finish(() => reject(error))
      return
    }
    task.then(result => {
      if (timedOut) { finish(() => reject(new StudioError(timeoutCode))); return }
      finish(() => resolve(result))
    }, error => {
      finish(() => reject(timedOut ? new StudioError(timeoutCode) : error))
    })
  })
}

async function runChecked(
  exec: VideoExec,
  command: string,
  args: string[],
  options: VideoExecOptions,
  timeoutMs: number,
  failureCode: string,
  timeoutCode: string,
): Promise<VideoExecResult> {
  let result: VideoExecResult
  try {
    result = await invoke(exec, command, args, options, timeoutMs, timeoutCode)
  } catch (error) {
    if (error instanceof StudioError && (error.code === 'VIDEO_CANCELLED' || error.code === timeoutCode)) throw error
    fail(failureCode, {reason: errorDetail(error)})
  }
  throwIfCancelled(options.signal)
  if (result.timedOut) fail(timeoutCode)
  if (result.code !== 0) fail(failureCode, {reason: resultDetail(result)})
  return result
}

function findDownloaded(directory: string, maxBytes: number): {path: string; size: number; multiple: boolean} {
  const names = readdirSync(directory).filter(name => VIDEO_SOURCE.test(name))
  if (!names.length) fail('VIDEO_OCR_DOWNLOAD_FAILED', {reason: 'no video file produced'})
  const files: {path: string; size: number}[] = []
  for (const name of names) {
    let path: string
    try { path = within(directory, join(directory, name)) } catch { fail('VIDEO_OCR_DOWNLOAD_FAILED', {reason: 'output outside directory'}) }
    const stats = lstatSync(path)
    if (!stats.isFile() || stats.isSymbolicLink()) fail('VIDEO_OCR_DOWNLOAD_FAILED', {reason: 'output is not a regular file'})
    if (!Number.isSafeInteger(stats.size) || stats.size <= 0) fail('VIDEO_OCR_DOWNLOAD_FAILED', {reason: 'empty video'})
    if (stats.size > maxBytes) fail('VIDEO_OCR_TOO_LARGE', {limit: maxBytes})
    files.push({path, size: stats.size})
  }
  files.sort((left, right) => right.size - left.size)
  const selected = files[0]!
  for (const extra of files.slice(1)) { try { rmSync(extra.path, {force: true}) } catch { /* best effort */ } }
  try { chmodSync(selected.path, 0o600) } catch { /* best effort */ }
  return {path: selected.path, size: selected.size, multiple: files.length > 1}
}

function listFrames(directory: string): FrameFile[] {
  const frames: FrameFile[] = []
  for (const name of readdirSync(directory)) {
    const match = FRAME_FILE.exec(name)
    if (!match) continue
    const number = Number(match[1])
    if (!Number.isInteger(number) || number < 0 || number >= MAX_SECONDS * 1000) continue
    let path: string
    try { path = within(directory, join(directory, name)) } catch { fail('VIDEO_OCR_FRAME_FAILED', {reason: 'frame outside directory'}) }
    const stats = lstatSync(path)
    if (!stats.isFile() || stats.isSymbolicLink() || stats.size <= 0) fail('VIDEO_OCR_FRAME_FAILED', {reason: 'unsafe or empty frame'})
    const startMs = number
    frames.push({name, path, number, startMs, endMs: startMs})
  }
  frames.sort((left, right) => left.number - right.number)
  return frames
}

async function extractFrames(
  directory: string,
  sourcePath: string,
  exec: VideoExec,
  signal?: AbortSignal,
): Promise<FrameFile[]> {
  removeStale(directory, name => FRAME_FILE.test(name))
  const output = within(directory, join(directory, 'frame-%09d.png'))
  await runChecked(exec, FFMPEG, [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-ss', '0', '-t', String(MAX_SECONDS),
    '-i', sourcePath,
    '-vf', "select='isnan(prev_selected_t)+gte(t-prev_selected_t,5)',scale=1280:720:force_original_aspect_ratio=decrease",
    '-frames:v', String(MAX_FRAMES),
    '-fps_mode', 'vfr', '-enc_time_base', '1:1000', '-frame_pts', '1',
    output,
  ], {timeoutMs: FRAME_TIMEOUT_MS, maxBytes: MAX_EXEC_OUTPUT_BYTES, signal, cwd: directory},
  FRAME_TIMEOUT_MS, 'VIDEO_OCR_FRAME_FAILED', 'VIDEO_OCR_FRAME_TIMEOUT')
  throwIfCancelled(signal)
  const frames = listFrames(directory)
  if (!frames.length || frames.length>MAX_FRAMES) fail('VIDEO_OCR_FRAME_FAILED', {reason: 'no frames produced'})
  return frames
}

async function recognizeFrames(directory: string, frames: FrameFile[], exec: VideoExec, signal?: AbortSignal): Promise<string> {
  const results=[]
  for(const frame of frames){
    throwIfCancelled(signal)
    const lines=await recognizeImage(frame.path,directory,signal??AbortSignal.timeout(OCR_TIMEOUT_MS),exec)
    results.push({file:frame.name,texts:lines.map(x=>x.text)})
  }
  return JSON.stringify(results)
}

function normalizeText(value: string): string {
  let text = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length > 1_000) text = text.slice(0, 1_000).trim()
  return text
}

function parseOcr(stdout: string, frames: FrameFile[]): Map<string, string[]> {
  let parsed: unknown
  try { parsed = JSON.parse(stdout) } catch { fail('VIDEO_OCR_OUTPUT_INVALID', {reason: 'invalid_json'}) }
  if (!Array.isArray(parsed)) fail('VIDEO_OCR_OUTPUT_INVALID', {reason: 'not_array'})
  const known = new Set(frames.map(frame => frame.name))
  const byFile = new Map<string, string[]>()
  for (const item of parsed) {
    if (!isObject(item) || typeof item.file !== 'string' || !Array.isArray(item.texts)) {
      fail('VIDEO_OCR_OUTPUT_INVALID', {reason: 'invalid_entry'})
    }
    if (!known.has(item.file) || byFile.has(item.file)) fail('VIDEO_OCR_OUTPUT_INVALID', {reason: 'unexpected_frame'})
    const texts: string[] = []
    const seen = new Set<string>()
    for (const value of item.texts) {
      if (typeof value !== 'string') fail('VIDEO_OCR_OUTPUT_INVALID', {reason: 'non_string_text'})
      const text = normalizeText(value)
      if (text && !seen.has(text)) { seen.add(text); texts.push(text) }
    }
    byFile.set(item.file, texts)
  }
  for (const frame of frames) if (!byFile.has(frame.name)) fail('VIDEO_OCR_OUTPUT_INVALID', {reason: 'missing_frame', file: frame.name})
  return byFile
}

function buildLines(frames: FrameFile[], texts: Map<string, string[]>): VideoOcrLine[] {
  const lines: VideoOcrLine[] = []
  const active = new Map<string, VideoOcrLine>()
  for (const frame of frames) {
    const seen = new Set<string>()
    for (const text of texts.get(frame.name) ?? []) {
      if (seen.has(text)) continue
      seen.add(text)
      const previous = active.get(text)
      if (previous && frame.startMs <= (previous.timeEndMs ?? previous.timeStartMs) + FRAME_INTERVAL_MS) {
        previous.timeEndMs = Math.max(previous.timeEndMs ?? previous.timeStartMs, frame.endMs)
        continue
      }
      const line: VideoOcrLine = {text, timeStartMs: frame.startMs, timeEndMs: frame.endMs}
      active.set(text, line)
      lines.push(line)
    }
  }
  return lines.sort((left, right) => left.timeStartMs - right.timeStartMs || left.text.localeCompare(right.text))
}

async function scanVideo(
  directory: string,
  sourcePath: string,
  exec: VideoExec,
  signal?: AbortSignal,
): Promise<VideoOcrResult> {
  cleanupRuntime(directory)
  const frames = await extractFrames(directory, sourcePath, exec, signal)
  const stdout = await recognizeFrames(directory, frames, exec, signal)
  const texts = parseOcr(stdout, frames)
  const lines = buildLines(frames, texts)
  const warnings = [SAMPLING_WARNING, CONFIDENCE_WARNING]
  if (frames.length < MAX_FRAMES) {
    warnings.push('本次仅抽样 ' + frames.length + ' 帧（上限 24 帧/前 120 秒）；未抽样片段不能据此判断没有文字。')
  }
  if (!lines.length) warnings.push('抽样帧中未识别到文字；这不代表视频没有字幕或画面文字。')
  return {lines, warnings, sampledFrames: frames.length}
}

/** Downloads a validated public Douyin URL, samples up to 24 frames/120s and OCRs them locally. */
export async function extractVideoFrames(options: ExtractVideoFramesOptions): Promise<VideoOcrResult> {
  if (!isObject(options)) fail('VIDEO_OCR_INVALID_ARGUMENTS')
  if (typeof options.exec !== 'function') fail('VIDEO_OCR_INVALID_ARGUMENTS', {reason: 'exec'})
  const url = assertDouyinUrl(options.url)
  const directory = prepareDirectory(options.directory)
  const exec = options.exec
  const maxBytes = boundedNumber(options.maxBytes, DEFAULT_MAX_BYTES, 1_024, MAX_ALLOWED_BYTES)
  const ytDlp = typeof options.ytDlpPath === 'string' && options.ytDlpPath.trim() ? options.ytDlpPath.trim() : 'yt-dlp'
  throwIfCancelled(options.signal)
  removeStale(directory, name => name.startsWith('ocr-source.'))
  cleanupRuntime(directory)
  const output = within(directory, join(directory, SOURCE_TEMPLATE))
  let warnings: string[] = []
  try {
    await runChecked(exec, ytDlp, [
      '--ignore-config', '--no-playlist', '--no-warnings', '--no-cache-dir', '--no-part',
      '--socket-timeout', '15', '--retries', '2',
      '--max-filesize', '80M',
      '--format', 'best[height<=720]/best',
      '--output', output,
      '--', url.href,
    ], {timeoutMs: DOWNLOAD_TIMEOUT_MS, maxBytes: MAX_EXEC_OUTPUT_BYTES, signal: options.signal, cwd: directory},
    DOWNLOAD_TIMEOUT_MS, 'VIDEO_OCR_DOWNLOAD_FAILED', 'VIDEO_OCR_DOWNLOAD_TIMEOUT')
    throwIfCancelled(options.signal)
    const source = findDownloaded(directory, maxBytes)
    if (source.multiple) warnings.push('下载目录出现多个候选视频文件，已选择最大的一个并删除其余文件。')
    const result = await scanVideo(directory, source.path, exec, options.signal)
    return {...result, warnings: [...warnings, ...result.warnings]}
  } finally {
    removeStale(directory, name => name.startsWith('ocr-source.'))
    cleanupRuntime(directory)
    removeStale(directory, name => name === 'vision-ocr.swift')
  }
}

/** Local-only helper used by tests and embedding; never downloads or uses the network. */
export async function ocrLocalVideo(options: OcrLocalVideoOptions): Promise<VideoOcrResult> {
  if (!isObject(options)) fail('VIDEO_OCR_INVALID_ARGUMENTS')
  const maxBytes = boundedNumber(options.maxBytes, DEFAULT_MAX_BYTES, 1_024, MAX_ALLOWED_BYTES)
  const video = validateLocalVideo(options.videoPath, maxBytes)
  const directory = prepareDirectory(options.directory)
  const exec = typeof options.exec === 'function' ? options.exec : defaultExec
  throwIfCancelled(options.signal)
  return scanVideo(directory, video.path, exec, options.signal)
}
