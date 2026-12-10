import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import { fail } from '../../shared/errors.ts'
import type { AsrSlotConfig } from '../providers/model-router.ts'
import { AdbScrcpyAndroidDriver, buildChildProcessEnv, resolveBinaryPath, type CleanPlaybackMode } from './android-driver.ts'

const execFileAsync = promisify(execFile)

export type CaptureMode = 'hybrid' | 'direct-url' | 'scrcpy-only'

export interface ParsedShareLink {
  platform: 'douyin' | 'bilibili' | 'web'
  url: string
  externalVideoId: string
  titleHint: string
  accountHint: string
}

export interface TimestampedKeyframe {
  path: string
  timestampSec: number
}

export interface AsrSegment {
  start: number
  end: number
  text: string
}

export interface DownloadedVideo {
  title: string
  description: string
  author?: string
  platform: 'douyin' | 'bilibili' | 'web' | 'local'
  sourceUrl: string
  localVideoPath: string
  durationSec: number
  usedScrcpyFallback?: boolean
  playbackMode?: CleanPlaybackMode
}

export function detectPlatform(url: string): 'douyin' | 'bilibili' | 'web' {
  if (/douyin\.com|iesdouyin\.com/i.test(url)) return 'douyin'
  if (/bilibili\.com|b23\.tv/i.test(url)) return 'bilibili'
  return 'web'
}

/**
 * Parse raw Douyin / Bilibili share text or direct URL into clean URL, author hint, and title hint.
 * Ported from dsh-video-kb.
 */
export function parseShareInput(raw: string): ParsedShareLink {
  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/)
  const url = urlMatch ? urlMatch[0].replace(/[.,;!?，。；！？)]+$/, '') : ''
  if (!url) fail('INVALID_INPUT', { message: `无法从输入中解析出有效视频链接：${raw.slice(0, 80)}` })

  const platform = detectPlatform(url)
  let externalVideoId = ''
  if (platform === 'bilibili') {
    const bv = url.match(/(BV[0-9A-Za-z]+)/)
    const av = url.match(/av(\d+)/i)
    externalVideoId = bv?.[1] ?? (av ? `av${av[1]}` : '')
  } else if (platform === 'douyin') {
    const dy = url.match(/(?:video|note)\/(\d+)/) ?? url.match(/modal_id=(\d+)/)
    externalVideoId = dy?.[1] ?? ''
  }
  if (!externalVideoId) {
    externalVideoId = createHash('sha1').update(url).digest('hex').slice(0, 12)
  }

  const dyAuthorMatch = raw.match(/【([^【】]{1,40}?)的作品】/)
  const accountHint = dyAuthorMatch?.[1]?.trim() || ''

  let titleHint = raw
    .replace(url, ' ')
    .replace(/^\s*\d+(?:\.\d+)?\s*复制打开抖音[，,\s]*(?:看看)?/u, '')
    .replace(/【[^【】]{1,40}?的作品】/u, '')
    .replace(/\b[A-Za-z]{2,6}:\/\b/g, ' ')
    .replace(/\b[A-Za-z0-9]@[A-Za-z0-9._-]{2,8}\b/g, ' ')
    .replace(/(?:^|\s):\d{1,2}[ap]m\b/gi, ' ')
    .replace(/\b\d{2}\/\d{2}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)

  if (!titleHint) titleHint = raw.replace(url, '').replace(/\s+/g, ' ').trim().slice(0, 120)
  return { platform, url, externalVideoId, titleHint, accountHint }
}

export async function resolveShortShareUrl(parsed: ParsedShareLink): Promise<ParsedShareLink> {
  if (!/v\.douyin\.com|b23\.tv/i.test(parsed.url)) return parsed
  try {
    const resp = await fetch(parsed.url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      signal: AbortSignal.timeout(8000),
    })
    const finalUrl = resp.url
    if (finalUrl && finalUrl !== parsed.url) {
      const reparsed = parseShareInput(finalUrl)
      return {
        ...parsed,
        url: finalUrl,
        externalVideoId: reparsed.externalVideoId || parsed.externalVideoId,
      }
    }
  } catch { /* keep short url */ }
  return parsed
}

export function parseShowinfoTimestamps(stderr: string): number[] {
  const result: number[] = []
  const re = /pts_time:\s*(\d+(?:\.\d+)?)/g
  for (const m of stderr.matchAll(re)) {
    const val = Number.parseFloat(m[1] ?? '')
    if (Number.isFinite(val)) result.push(Math.round(val * 100) / 100)
  }
  return result
}

export function planGapFillTimestamps(
  existingSec: number[],
  durationSec: number,
  maxFrames: number,
): number[] {
  const dur = Math.max(durationSec, 1)
  const cap = Math.max(1, maxFrames)
  const sorted = [...new Set(existingSec.filter(t => Number.isFinite(t) && t >= 0 && t < dur))].sort((a, b) => a - b)

  if (sorted.length === 0) {
    const count = Math.min(cap, Math.max(3, Math.ceil(dur / 8)))
    const step = dur / count
    const fills: number[] = []
    for (let i = 0; i < count; i++) {
      const ts = Math.round((i * step + Math.min(1, step * 0.25)) * 10) / 10
      if (ts < dur) fills.push(ts)
    }
    return fills
  }

  const maxGap = Math.max(8, dur / cap)
  const anchors = [0, ...sorted, dur]
  const fills: number[] = []
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i]!
    const b = anchors[i + 1]!
    const gap = b - a
    if (gap > maxGap * 1.2) {
      const subdivisions = Math.max(1, Math.floor(gap / maxGap))
      const step = gap / (subdivisions + 1)
      for (let k = 1; k <= subdivisions; k++) {
        const ts = Math.round((a + step * k) * 10) / 10
        if (ts > 0.2 && ts < dur - 0.2) fills.push(ts)
      }
    }
  }
  return fills
}

export function deduplicateFrameFingerprints<T>(
  items: Array<{ item: T; fingerprint: Uint8Array }>,
  madThreshold = 6,
): T[] {
  const kept: Array<{ item: T; fingerprint: Uint8Array }> = []
  for (const entry of items) {
    const prev = kept[kept.length - 1]
    if (!prev || prev.fingerprint.length === 0 || entry.fingerprint.length === 0) {
      kept.push(entry)
      continue
    }
    const len = Math.min(prev.fingerprint.length, entry.fingerprint.length)
    let diffSum = 0
    for (let i = 0; i < len; i++) diffSum += Math.abs(prev.fingerprint[i]! - entry.fingerprint[i]!)
    if (diffSum / len >= madThreshold) kept.push(entry)
  }
  return kept.map(k => k.item)
}

export class StudioMediaDownloader {
  private readonly env: NodeJS.ProcessEnv
  private readonly ffmpegPath: string
  private readonly ffprobePath: string
  private readonly ytDlpPath: string
  readonly android: AdbScrcpyAndroidDriver

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.env = buildChildProcessEnv(env)
    this.ffmpegPath = resolveBinaryPath('ffmpeg')
    this.ffprobePath = resolveBinaryPath('ffprobe')
    this.ytDlpPath = resolveBinaryPath('yt-dlp')
    this.android = new AdbScrcpyAndroidDriver({ env: this.env })
  }

  async probeDuration(videoPath: string): Promise<number> {
    try {
      const { stdout } = await execFileAsync(this.ffprobePath, [
        '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', videoPath,
      ], { env: this.env, timeout: 15000 })
      const val = Number.parseFloat(stdout.trim())
      return Number.isFinite(val) && val > 0 ? Math.round(val) : 60
    } catch {
      return 60
    }
  }

  async hasAudioStream(videoPath: string): Promise<boolean> {
    try {
      const { stdout } = await execFileAsync(this.ffprobePath, [
        '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', videoPath,
      ], { env: this.env, timeout: 15000 })
      return stdout.trim().length > 0
    } catch {
      return true
    }
  }

  async extractAudio(videoPath: string, outputAudioPath: string): Promise<string> {
    mkdirSync(join(outputAudioPath, '..'), { recursive: true })
    await execFileAsync(this.ffmpegPath, [
      '-y', '-i', videoPath, '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', outputAudioPath,
    ], { env: this.env, timeout: 120000 })
    return outputAudioPath
  }

  async computeFrameFingerprint(imagePath: string): Promise<Uint8Array> {
    try {
      const { stdout } = await execFileAsync(this.ffmpegPath, [
        '-v', 'error', '-i', imagePath, '-vf', 'scale=16:16,format=gray', '-f', 'rawvideo', '-',
      ], { env: this.env, encoding: 'buffer', maxBuffer: 65536, timeout: 10000 })
      return new Uint8Array(stdout)
    } catch {
      return new Uint8Array(0)
    }
  }

  async extractSmartVisualKeyframes(
    videoPath: string,
    outputDir: string,
    options: { maxFrames?: number; sceneThreshold?: number } = {},
  ): Promise<TimestampedKeyframe[]> {
    mkdirSync(outputDir, { recursive: true })
    const maxFrames = Math.min(Math.max(options.maxFrames ?? 20, 3), 48)
    const threshold = options.sceneThreshold ?? 0.28
    const durationSec = await this.probeDuration(videoPath)

    const sceneDir = join(outputDir, 'scene')
    mkdirSync(sceneDir, { recursive: true })
    let sceneTimestamps: number[] = []
    try {
      const { stderr } = await execFileAsync(this.ffmpegPath, [
        '-y', '-i', videoPath,
        '-vf', `select='gt(scene,${threshold})',showinfo`,
        '-vsync', 'vfr',
        '-frames:v', String(maxFrames),
        join(sceneDir, 'scene-%03d.jpg'),
      ], { env: this.env, maxBuffer: 4 * 1024 * 1024, timeout: 120000 })
      sceneTimestamps = parseShowinfoTimestamps(stderr)
    } catch {
      sceneTimestamps = []
    }

    const candidates: TimestampedKeyframe[] = []
    if (existsSync(sceneDir)) {
      const files = readdirSync(sceneDir).filter(f => f.endsWith('.jpg')).sort()
      files.forEach((f, idx) => {
        candidates.push({
          path: join(sceneDir, f),
          timestampSec: sceneTimestamps[idx] ?? Math.round((idx / Math.max(files.length, 1)) * durationSec),
        })
      })
    }

    const gapFills = planGapFillTimestamps(candidates.map(c => c.timestampSec), durationSec, maxFrames)
    const remainingSlots = Math.max(0, maxFrames - candidates.length)
    const fillsToExtract = gapFills.slice(0, remainingSlots)
    for (let i = 0; i < fillsToExtract.length; i++) {
      const ts = fillsToExtract[i]!
      const outPath = join(outputDir, `fill-${String(i + 1).padStart(3, '0')}.jpg`)
      try {
        await execFileAsync(this.ffmpegPath, [
          '-y', '-ss', String(ts), '-i', videoPath, '-frames:v', '1', '-q:v', '3', outPath,
        ], { env: this.env, timeout: 20000 })
        if (existsSync(outPath) && statSync(outPath).size > 0) {
          candidates.push({ path: outPath, timestampSec: ts })
        }
      } catch {
        // skip unreadable timestamp
      }
    }

    candidates.sort((a, b) => a.timestampSec - b.timestampSec)
    const withFp = await Promise.all(candidates.map(async item => ({
      item,
      fingerprint: await this.computeFrameFingerprint(item.path),
    })))
    return deduplicateFrameFingerprints(withFp, 6).slice(0, maxFrames)
  }

  async extractSubtitles(rawUrl: string, outputDir: string): Promise<AsrSegment[]> {
    mkdirSync(outputDir, { recursive: true })
    let targetUrl = rawUrl
    try { targetUrl = parseShareInput(rawUrl).url } catch {}
    try {
      await execFileAsync(this.ytDlpPath, [
        '--skip-download', '--write-subs', '--write-auto-subs',
        '--sub-langs', 'zh-Hans,zh,zh-CN,ai-zh,en',
        '--sub-format', 'vtt/srt',
        '-o', join(outputDir, 'sub.%(ext)s'),
        targetUrl,
      ], { env: this.env, timeout: 45000 })
      const files = readdirSync(outputDir).filter(f => /\.(vtt|srt)$/i.test(f))
      if (!files.length) return []
      const raw = readFileSync(join(outputDir, files[0]!), 'utf8')
      return parseSubtitleText(raw)
    } catch {
      return []
    }
  }

  async downloadVideo(
    rawUrl: string,
    outputDir: string,
    options: { captureMode?: CaptureMode; recordDurationSec?: number; autoStopOnLoop?: boolean } = {},
  ): Promise<DownloadedVideo> {
    mkdirSync(outputDir, { recursive: true })
    const parsed = await resolveShortShareUrl(parseShareInput(rawUrl))
    const captureMode: CaptureMode = options.captureMode ?? 'hybrid'

    if (captureMode !== 'scrcpy-only') {
      try {
        const outTemplate = join(outputDir, 'video.%(ext)s')
        const { stdout } = await execFileAsync(this.ytDlpPath, [
          '--no-playlist',
          '-f', 'bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[ext=mp4]/best',
          '--merge-output-format', 'mp4',
          '--print-json',
          '-o', outTemplate,
          parsed.url,
        ], { env: this.env, maxBuffer: 10 * 1024 * 1024, timeout: 180000 })
        let meta: any = {}
        try { meta = JSON.parse(stdout.trim().split('\n').pop() || '{}') } catch {}
        const files = readdirSync(outputDir).filter(f => /\.(mp4|mkv|webm|mov)$/i.test(f))
        if (files.length) {
          const localVideoPath = join(outputDir, files[0]!)
          const durationSec = Number(meta.duration) || await this.probeDuration(localVideoPath)
          return {
            title: String(meta.title || parsed.titleHint || basename(localVideoPath)),
            description: String(meta.description || ''),
            author: String(meta.uploader || parsed.accountHint || ''),
            platform: parsed.platform,
            sourceUrl: parsed.url,
            localVideoPath,
            durationSec,
            usedScrcpyFallback: false,
          }
        }
      } catch (ytErr) {
        if (captureMode === 'direct-url') {
          fail('VIDEO_DOWNLOAD_FAILED', {
            message: `yt-dlp 下载失败（${ytErr instanceof Error ? ytErr.message.slice(0, 160) : String(ytErr)}）。抖音链接建议保持「自动/混合采集」并连接安卓手机自动录屏，或改用本地 MP4。`,
          })
        }
      }
    }

    const outPath = join(outputDir, `${parsed.platform}-${parsed.externalVideoId}-scrcpy.mp4`)
    const rec = await this.android.recordVideoWithScrcpy({
      platform: parsed.platform,
      outputPath: outPath,
      durationSec: options.recordDurationSec ?? 90,
      openUrl: parsed.url,
      autoStopOnLoop: options.autoStopOnLoop !== false,
    })
    return {
      title: parsed.titleHint || `${parsed.accountHint || parsed.platform} 视频`,
      description: parsed.accountHint ? `作者：${parsed.accountHint}` : '',
      author: parsed.accountHint || undefined,
      platform: parsed.platform,
      sourceUrl: parsed.url,
      localVideoPath: rec.localVideoPath,
      durationSec: rec.durationSec,
      usedScrcpyFallback: captureMode !== 'scrcpy-only',
      playbackMode: rec.playbackMode,
    }
  }

  async transcribeAudio(audioPath: string, asr: AsrSlotConfig, fetcher: typeof fetch = fetch): Promise<{ text: string; segments: AsrSegment[] }> {
    if (asr.backend === 'local-whisper' && asr.whisperCommand) {
      const { stdout } = await execFileAsync(asr.whisperCommand, [audioPath], { env: this.env, maxBuffer: 8 * 1024 * 1024, timeout: 300000 })
      return { text: stdout.trim(), segments: [] }
    }
    if (!asr.endpoint || !asr.model) return { text: '', segments: [] }
    const headers: Record<string, string> = {}
    if (asr.apiKeyEnv) {
      const key = process.env[asr.apiKeyEnv]
      if (!key) fail('ASR_CREDENTIAL_MISSING', { env: asr.apiKeyEnv })
      headers.authorization = `Bearer ${key}`
    }
    const form = new FormData()
    const bytes = readFileSync(audioPath)
    form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'audio.wav')
    form.append('model', asr.model)
    form.append('response_format', 'verbose_json')
    const res = await fetcher(asr.endpoint, { method: 'POST', headers, body: form })
    if (!res.ok) fail('ASR_HTTP_ERROR', { status: res.status })
    const data = await res.json() as { text?: string; segments?: Array<{ start?: number; end?: number; text?: string }> }
    const segments = Array.isArray(data.segments)
      ? data.segments.map(s => ({ start: Number(s.start ?? 0), end: Number(s.end ?? 0), text: String(s.text ?? '').trim() })).filter(s => s.text)
      : []
    return { text: String(data.text ?? segments.map(s => s.text).join(' ')).trim(), segments }
  }
}

export function parseSubtitleText(raw: string): AsrSegment[] {
  const lines = raw.replace(/\r/g, '').split('\n')
  const segments: AsrSegment[] = []
  const timeRe = /(\d{1,2}:)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{1,2}:)?(\d{2}):(\d{2})[.,](\d{3})/
  const toSec = (h: string | undefined, m: string, s: string) => (h ? Number.parseInt(h, 10) * 3600 : 0) + Number.parseInt(m, 10) * 60 + Number.parseInt(s, 10)
  for (let i = 0; i < lines.length; i++) {
    const m = timeRe.exec(lines[i]!)
    if (!m) continue
    const start = toSec(m[1], m[2]!, m[3]!)
    const end = toSec(m[5], m[6]!, m[7]!)
    const textLines: string[] = []
    for (let j = i + 1; j < lines.length && lines[j]!.trim() !== ''; j++) {
      const cleaned = lines[j]!.replace(/<[^>]+>/g, '').trim()
      if (cleaned) textLines.push(cleaned)
      i = j
    }
    const text = textLines.join(' ').trim()
    if (text) segments.push({ start, end, text })
  }
  return segments
}
