import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { fail } from '../../shared/errors.ts'

const execFileAsync = promisify(execFile)

export type MediaPlatform = 'douyin' | 'bilibili' | 'web' | 'local'
export type CleanPlaybackMode = 'fullscreen' | 'clear-screen' | 'none'

export interface AndroidDeviceInfo {
  serial: string
  state: string
  model?: string
}

/**
 * Ensure Homebrew and ~/.local/bin are present in PATH under macOS GUI hosts (DSH Desktop),
 * so adb / scrcpy / ffmpeg / ffprobe / yt-dlp are always discoverable.
 */
export function buildChildProcessEnv(base: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const extra = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(os.homedir(), '.local', 'bin'),
  ]
  const current = base.PATH ?? ''
  const parts = current.split(path.delimiter).filter(Boolean)
  for (const dir of extra) {
    if (!parts.includes(dir)) parts.push(dir)
  }
  return { ...base, PATH: parts.join(path.delimiter) }
}

export function resolveBinaryPath(cmd: string): string {
  if (!cmd || path.isAbsolute(cmd) || cmd.includes(path.sep)) return cmd
  const dirs = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    path.join(os.homedir(), '.local', 'bin'),
  ]
  for (const dir of dirs) {
    const candidate = path.join(dir, cmd)
    if (fs.existsSync(candidate)) return candidate
  }
  return cmd
}

export function findUiNodeCenter(
  xml: string,
  pattern: RegExp,
): { x: number; y: number; label: string } | null {
  const nodes = xml.match(/<node\b[^>]+>/g)
  if (!nodes) return null
  for (const node of nodes) {
    const text = node.match(/\btext="([^"]*)"/)?.[1]?.trim() ?? ''
    const desc = node.match(/\bcontent-desc="([^"]*)"/)?.[1]?.trim() ?? ''
    const matchedLabel = (text && pattern.test(text))
      ? text
      : (desc && pattern.test(desc))
        ? desc
        : ''
    if (!matchedLabel) continue
    const b = node.match(/\bbounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
    if (!b) continue
    const x1 = Number(b[1])
    const y1 = Number(b[2])
    const x2 = Number(b[3])
    const y2 = Number(b[4])
    if (x2 <= x1 || y2 <= y1) continue
    return {
      x: Math.round((x1 + x2) / 2),
      y: Math.round((y1 + y2) / 2),
      label: matchedLabel,
    }
  }
  return null
}

const APP_PACKAGES: Partial<Record<MediaPlatform, { pkg: string }>> = {
  douyin: { pkg: 'com.ss.android.ugc.aweme' },
  bilibili: { pkg: 'tv.danmaku.bili' },
}

export class AdbScrcpyAndroidDriver {
  private readonly adbPath: string
  private readonly scrcpyPath: string
  private readonly ffmpegPath: string
  private readonly deviceSerial?: string
  private readonly env: NodeJS.ProcessEnv

  constructor(options: { adbPath?: string; scrcpyPath?: string; ffmpegPath?: string; deviceSerial?: string; env?: NodeJS.ProcessEnv } = {}) {
    this.adbPath = resolveBinaryPath(options.adbPath || 'adb')
    this.scrcpyPath = resolveBinaryPath(options.scrcpyPath || 'scrcpy')
    this.ffmpegPath = resolveBinaryPath(options.ffmpegPath || 'ffmpeg')
    this.deviceSerial = options.deviceSerial
    this.env = buildChildProcessEnv(options.env)
  }

  private adbArgs(args: string[]): string[] {
    return this.deviceSerial ? ['-s', this.deviceSerial, ...args] : args
  }

  async listDevices(): Promise<AndroidDeviceInfo[]> {
    try {
      const { stdout } = await execFileAsync(this.adbPath, ['devices', '-l'], { timeout: 8000, env: this.env })
      const lines = stdout.split(/\r?\n/).slice(1)
      const devices: AndroidDeviceInfo[] = []
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const parts = trimmed.split(/\s+/)
        const serial = parts[0]
        const state = parts[1]
        if (!serial || !state) continue
        const modelMatch = trimmed.match(/model:(\S+)/)
        devices.push({ serial, state, model: modelMatch?.[1] })
      }
      return devices
    } catch {
      return []
    }
  }

  async ensureOnlineDevice(): Promise<AndroidDeviceInfo> {
    const devices = await this.listDevices()
    const online = devices.find(d => d.state === 'device' && (!this.deviceSerial || d.serial === this.deviceSerial))
    if (!online) {
      let adbInstalled = false
      try {
        await execFileAsync(this.adbPath, ['version'], { timeout: 4000, env: this.env })
        adbInstalled = true
      } catch {
        adbInstalled = false
      }
      if (adbInstalled) {
        fail('ANDROID_DEVICE_UNAVAILABLE', {
          message: '抖音链接需要登录态，已尝试降级到安卓录屏，但未检测到已连接的安卓手机（请用数据线连接手机并开启「USB 调试」，或改用本地 MP4 / 字幕粘贴）。',
        })
      }
      fail('ANDROID_DEVICE_UNAVAILABLE', {
        message: '未检测到 adb / scrcpy 工具（可执行 brew install android-platform-tools scrcpy 并连接安卓手机，或改用本地 MP4 / 字幕粘贴）。',
      })
    }
    return online
  }

  async wakeScreen(): Promise<void> {
    await execFileAsync(
      this.adbPath,
      this.adbArgs(['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP']),
      { timeout: 5000, env: this.env },
    ).catch(() => undefined)
  }

  async openUrlOnDevice(url: string, platform?: MediaPlatform): Promise<void> {
    await this.ensureOnlineDevice()
    await this.wakeScreen()

    let targetUri = url
    let pkg: string | undefined
    const dyId = url.match(/douyin\.com\/(?:share\/)?(?:video|note)\/(\d+)/i)?.[1] ?? url.match(/modal_id=(\d+)/i)?.[1]
    const bvId = url.match(/(BV[0-9A-Za-z]+)/)?.[1]
    if (dyId) {
      targetUri = `snssdk1128://aweme/detail/${dyId}`
      pkg = APP_PACKAGES.douyin?.pkg
    } else if (bvId) {
      targetUri = `bilibili://video/${bvId}`
      pkg = APP_PACKAGES.bilibili?.pkg
    } else if (platform && /^snssdk1128:|^bilibili:/i.test(url)) {
      pkg = APP_PACKAGES[platform]?.pkg
    }

    const args = ['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', targetUri]
    if (pkg) args.push('-p', pkg)
    await execFileAsync(this.adbPath, this.adbArgs(args), { timeout: 10000, env: this.env })
  }

  private async captureCenterFingerprint(): Promise<Buffer | null> {
    try {
      const { stdout: pngBuf } = await execFileAsync(
        this.adbPath,
        this.adbArgs(['exec-out', 'screencap', '-p']),
        { timeout: 5000, encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, env: this.env },
      )
      if (!pngBuf || pngBuf.length < 100) return null
      return await new Promise<Buffer | null>((resolve) => {
        const ff = spawn(
          this.ffmpegPath,
          [
            '-loglevel', 'error',
            '-f', 'png_pipe', '-i', 'pipe:0',
            '-vf', 'crop=iw*0.6:ih*0.4:iw*0.2:ih*0.3,scale=16:16,format=gray',
            '-f', 'rawvideo', 'pipe:1',
          ],
          { env: this.env },
        )
        const chunks: Buffer[] = []
        ff.stdout.on('data', (c: Buffer) => chunks.push(c))
        ff.on('error', () => resolve(null))
        ff.on('close', () => {
          const out = Buffer.concat(chunks)
          resolve(out.length === 256 ? out : null)
        })
        ff.stdin.end(pngBuf)
      })
    } catch {
      return null
    }
  }

  private fingerprintDiff(a: Buffer, b: Buffer): number {
    const len = Math.min(a.length, b.length)
    if (len === 0) return 255
    let sum = 0
    for (let i = 0; i < len; i++) sum += Math.abs(a[i]! - b[i]!)
    return sum / len
  }

  private async getScreenSize(): Promise<{ width: number; height: number }> {
    try {
      const { stdout } = await execFileAsync(this.adbPath, this.adbArgs(['shell', 'wm', 'size']), { timeout: 4000, env: this.env })
      const m = stdout.match(/(\d+)\s*x\s*(\d+)/i)
      if (m) return { width: Number(m[1]), height: Number(m[2]) }
    } catch { /* fallback */ }
    return { width: 1080, height: 2400 }
  }

  private async dumpUiXml(): Promise<string | null> {
    const remotePath = '/sdcard/ks_ui_dump.xml'
    try {
      await execFileAsync(this.adbPath, this.adbArgs(['shell', 'uiautomator', 'dump', remotePath]), { timeout: 6000, env: this.env })
      const { stdout } = await execFileAsync(this.adbPath, this.adbArgs(['shell', 'cat', remotePath]), { timeout: 5000, maxBuffer: 4 * 1024 * 1024, env: this.env })
      void execFileAsync(this.adbPath, this.adbArgs(['shell', 'rm', '-f', remotePath]), { timeout: 3000, env: this.env }).catch(() => undefined)
      return stdout
    } catch {
      return null
    }
  }

  async tryEnableCleanPlayback(platform: MediaPlatform): Promise<CleanPlaybackMode> {
    if (platform !== 'douyin' && platform !== 'bilibili') return 'none'
    try {
      const initialXml = await this.dumpUiXml()
      if (initialXml) {
        const fsNode = findUiNodeCenter(initialXml, /^(?:全屏观看|全屏播放|进入全屏)$/)
        if (fsNode) {
          await execFileAsync(this.adbPath, this.adbArgs(['shell', 'input', 'tap', String(fsNode.x), String(fsNode.y)]), { timeout: 4000, env: this.env })
          await new Promise(resolve => setTimeout(resolve, 600))
          return 'fullscreen'
        }
      }
      if (platform === 'douyin') {
        const { width, height } = await this.getScreenSize()
        const pressX = Math.round(width * 0.5)
        const pressY = Math.round(height * 0.4)
        await execFileAsync(
          this.adbPath,
          this.adbArgs(['shell', 'input', 'swipe', String(pressX), String(pressY), String(pressX), String(pressY), '700']),
          { timeout: 5000, env: this.env },
        )
        await new Promise(resolve => setTimeout(resolve, 700))
        const menuXml = await this.dumpUiXml()
        const clearNode = menuXml ? findUiNodeCenter(menuXml, /清屏播放|清屏模式|纯净模式/) : null
        if (clearNode) {
          await execFileAsync(this.adbPath, this.adbArgs(['shell', 'input', 'tap', String(clearNode.x), String(clearNode.y)]), { timeout: 4000, env: this.env })
          await new Promise(resolve => setTimeout(resolve, 500))
          return 'clear-screen'
        }
        await execFileAsync(this.adbPath, this.adbArgs(['shell', 'input', 'keyevent', 'KEYCODE_BACK']), { timeout: 4000, env: this.env }).catch(() => undefined)
        await new Promise(resolve => setTimeout(resolve, 300))
      }
    } catch { /* silent fallback */ }
    return 'none'
  }

  async recordVideoWithScrcpy(input: {
    platform: MediaPlatform
    outputPath: string
    durationSec?: number
    openUrl?: string
    autoStopOnLoop?: boolean
    cleanPlayback?: boolean
  }): Promise<{
    localVideoPath: string
    durationSec: number
    stoppedByLoop: boolean
    playbackMode: CleanPlaybackMode
  }> {
    await this.ensureOnlineDevice()
    fs.mkdirSync(path.dirname(input.outputPath), { recursive: true })
    if (input.openUrl) {
      await this.openUrlOnDevice(input.openUrl, input.platform).catch(() => undefined)
      await new Promise(resolve => setTimeout(resolve, 2500))
    }

    const playbackMode: CleanPlaybackMode = input.cleanPlayback !== false
      ? await this.tryEnableCleanPlayback(input.platform)
      : 'none'

    const sec = Math.min(Math.max(input.durationSec ?? 90, 5), 600)
    const args: string[] = [
      ...(this.deviceSerial ? ['--serial', this.deviceSerial] : []),
      '--no-window',
      '--no-playback',
      '--audio-source=output',
      `--time-limit=${sec}`,
      `--record=${input.outputPath}`,
    ]

    const autoLoop = input.autoStopOnLoop !== false && sec >= 15
    const startedAt = Date.now()
    let stoppedByLoop = false

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(this.scrcpyPath, args, { env: this.env })
        let stderr = ''
        let settled = false
        let loopTimer: ReturnType<typeof setInterval> | null = null

        const cleanup = () => {
          if (loopTimer) { clearInterval(loopTimer); loopTimer = null }
        }
        const killTimer = setTimeout(() => {
          if (!settled) child.kill('SIGINT')
        }, (sec + 30) * 1000)

        child.stderr.on('data', (c: Buffer) => { stderr += c.toString('utf8') })
        child.on('error', (err) => {
          if (settled) return
          settled = true; clearTimeout(killTimer); cleanup(); reject(err)
        })
        child.on('close', (code) => {
          if (settled) return
          settled = true; clearTimeout(killTimer); cleanup()
          if (stoppedByLoop || code === 0 || (fs.existsSync(input.outputPath) && fs.statSync(input.outputPath).size > 10_000)) {
            resolve()
          } else {
            reject(new Error(stderr.trim() || `scrcpy exited with code ${code}`))
          }
        })

        if (autoLoop) {
          let refFp: Buffer | null = null
          let consecutiveHits = 0
          let checking = false

          setTimeout(() => {
            if (!settled) void this.captureCenterFingerprint().then(fp => { refFp = fp })
          }, 4000)

          loopTimer = setInterval(async () => {
            if (settled || checking || !refFp) return
            const elapsedSec = (Date.now() - startedAt) / 1000
            if (elapsedSec < 12) return
            checking = true
            try {
              const cur = await this.captureCenterFingerprint()
              if (cur && refFp) {
                const diff = this.fingerprintDiff(refFp, cur)
                if (diff < 12) {
                  consecutiveHits++
                  if (consecutiveHits >= 2) {
                    stoppedByLoop = true
                    cleanup()
                    child.kill('SIGINT')
                  }
                } else {
                  consecutiveHits = 0
                }
              }
            } finally {
              checking = false
            }
          }, 2500)
        }
      })

      const actualSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
      return {
        localVideoPath: input.outputPath,
        durationSec: Math.min(actualSec, sec),
        stoppedByLoop,
        playbackMode,
      }
    } catch (cause) {
      fail('RECORD_FAILED', { message: `scrcpy 录屏失败：${cause instanceof Error ? cause.message : String(cause)}` })
    }
  }
}
