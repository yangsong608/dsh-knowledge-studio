import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../../shared/errors.ts'
import { contentHash } from '../../shared/schema.ts'
import type { Application } from '../application.ts'
import type { AnalysisMode } from '../providers/model-router.ts'
import { StudioMediaDownloader, type CaptureMode, type TimestampedKeyframe } from './media-downloader.ts'

export interface VisualFrameNote {
  timestampSec: number
  screenTitle: string
  ocrText: string
  uiOrCodeDetails: string
  keyTakeaway: string
}

export interface VideoAnalyzeV2Input {
  url?: string
  localVideoPath?: string
  title?: string
  transcript?: string
  analysisMode?: AnalysisMode
  captureMode?: CaptureMode
  recordDurationSec?: number
  domain?: 'ui' | 'product' | 'tech' | 'km'
  scope?: 'global' | 'project'
  maxKeyframes?: number
}

export interface VideoAnalyzeV2Result {
  jobId: string
  effectiveMode: AnalysisMode
  usedScrcpyFallback?: boolean
  playbackMode?: string
  title: string
  cardRef: { id: string; revision: number; contentHash: string }
  snapshotId: string
  keyframeCount: number
  visualNotes: VisualFrameNote[]
  githubRepos: string[]
  summary: string
}

function extractGithubRepos(text: string): string[] {
  const found = new Set<string>()
  for (const m of text.matchAll(/https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/gi)) {
    found.add(m[1]!.replace(/\.git$/i, ''))
  }
  return [...found]
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = cleaned.indexOf('{')
  const arrStart = cleaned.indexOf('[')
  const idx = arrStart >= 0 && (start < 0 || arrStart < start) ? arrStart : start
  if (idx < 0) return fallback
  const end = idx === arrStart ? cleaned.lastIndexOf(']') : cleaned.lastIndexOf('}')
  if (end <= idx) return fallback
  try {
    return JSON.parse(cleaned.slice(idx, end + 1)) as T
  } catch {
    return fallback
  }
}

export function formatVisualTimeline(notes: VisualFrameNote[]): string {
  if (!notes.length) return ''
  return notes.map(n => {
    const mm = String(Math.floor(n.timestampSec / 60)).padStart(2, '0')
    const ss = String(Math.floor(n.timestampSec % 60)).padStart(2, '0')
    const parts = [`### [${mm}:${ss}] ${n.screenTitle || '关键画面'}`]
    if (n.keyTakeaway) parts.push(`- **核心要点**：${n.keyTakeaway}`)
    if (n.uiOrCodeDetails) parts.push(`- **界面 / 代码 / 参数细节**：${n.uiOrCodeDetails}`)
    if (n.ocrText) parts.push(`- **画面文字**：${n.ocrText}`)
    return parts.join('\n')
  }).join('\n\n')
}

export class VideoPipelineV2 {
  readonly app: Application
  readonly downloader: StudioMediaDownloader

  constructor(app: Application, downloader = new StudioMediaDownloader()) {
    this.app = app
    this.downloader = downloader
  }

  async analyze(input: VideoAnalyzeV2Input, project?: string): Promise<VideoAnalyzeV2Result> {
    const jobId = `vidv2-${randomUUID().slice(0, 12)}`
    const settings = this.app.settings.snapshot()
    const requestedMode: AnalysisMode = input.analysisMode ?? settings.media.defaultAnalysisMode ?? 'auto'
    const domain = input.domain ?? 'ui'
    const scope = input.scope ?? settings.knowledge.defaultScope ?? 'global'
    if (scope === 'project' && !project) fail('PROJECT_CONTEXT_REQUIRED')

    const workDir = this.app.kb.layout.path(join('kb/raw', jobId))
    mkdirSync(workDir, { recursive: true })

    let title = input.title?.trim() || ''
    let description = ''
    let sourceUrl = input.url?.trim() || ''
    let localVideoPath = input.localVideoPath?.trim() || ''
    let durationSec = 60
    let usedScrcpyFallback = false
    let playbackMode: string | undefined

    if (!localVideoPath && sourceUrl) {
      const downloaded = await this.downloader.downloadVideo(sourceUrl, workDir, {
        captureMode: input.captureMode ?? 'hybrid',
        recordDurationSec: input.recordDurationSec,
      })
      localVideoPath = downloaded.localVideoPath
      sourceUrl = downloaded.sourceUrl
      title = title || downloaded.title
      description = downloaded.description
      durationSec = downloaded.durationSec
      usedScrcpyFallback = Boolean(downloaded.usedScrcpyFallback)
      playbackMode = downloaded.playbackMode
    } else if (localVideoPath && existsSync(localVideoPath)) {
      durationSec = await this.downloader.probeDuration(localVideoPath)
      title = title || localVideoPath.split('/').pop() || '本地视频'
    } else if (!input.transcript?.trim()) {
      fail('VIDEO_SOURCE_REQUIRED', { message: '请提供视频链接、本地视频文件或字幕文本。' })
    }

    let effectiveMode: AnalysisMode = requestedMode === 'visual-only' ? 'visual-only' : 'audio-visual'
    let transcript = input.transcript?.trim() || ''

    // Stage 1: Audio / Subtitle extraction (skipped in visual-only mode)
    if (requestedMode !== 'visual-only') {
      if (!transcript && sourceUrl) {
        const subs = await this.downloader.extractSubtitles(sourceUrl, workDir)
        if (subs.length) transcript = subs.map(s => s.text).join(' ')
      }
      if (!transcript && localVideoPath && existsSync(localVideoPath)) {
        const hasAudio = requestedMode === 'auto' ? await this.downloader.hasAudioStream(localVideoPath) : true
        if (!hasAudio) {
          effectiveMode = 'visual-only'
        } else {
          try {
            const audioPath = join(workDir, 'audio.wav')
            await this.downloader.extractAudio(localVideoPath, audioPath)
            const asrRes = await this.downloader.transcribeAudio(audioPath, settings.providers.asr)
            transcript = asrRes.text
          } catch {
            // ASR unavailable or failed; auto mode can upgrade to visual-only below
          }
        }
      }
      // Auto mode upgrades silent or BGM-only videos to deep visual-only analysis
      if (requestedMode === 'auto' && effectiveMode !== 'visual-only') {
        const cleanLen = transcript.replace(/\s+/g, '').length
        const durMin = Math.max(1, durationSec / 60)
        if (cleanLen < 30 || (durationSec > 60 && cleanLen / durMin < 15)) {
          effectiveMode = 'visual-only'
        }
      }
    }

    // Stage 2: Smart keyframe extraction & batched Vision LLM Map-Reduce (5 frames/batch)
    let keyframes: TimestampedKeyframe[] = []
    const visualNotes: VisualFrameNote[] = []
    if (localVideoPath && existsSync(localVideoPath)) {
      const cap = input.maxKeyframes ?? (effectiveMode === 'visual-only' ? 20 : 8)
      keyframes = await this.downloader.extractSmartVisualKeyframes(localVideoPath, join(workDir, 'frames'), { maxFrames: cap })
    }

    if (keyframes.length > 0 && (effectiveMode === 'visual-only' || settings.providers.vision.model)) {
      const batchSize = 5
      for (let i = 0; i < keyframes.length; i += batchSize) {
        const batch = keyframes.slice(i, i + batchSize)
        const tsList = batch.map((k, idx) => `图${idx + 1}: ${k.timestampSec}s`).join('，')
        const visionPrompt = [
          `你正在按时间顺序解析视频关键帧（${tsList}）。`,
          '请仔细阅读每张画面中的 UI 布局、配色/设计细节、代码/命令、文字标题与操作步骤，严格输出 JSON 数组（不要多余文字）：',
          '[{"timestampSec": 0, "screenTitle": "画面主题", "ocrText": "画面关键文字", "uiOrCodeDetails": "UI布局/设计令牌/代码或操作细节", "keyTakeaway": "本帧核心知识点"}]',
        ].join('\n')
        try {
          const res = await this.app.router.runVision(visionPrompt, batch.map(b => b.path))
          const parsed = parseJsonSafe<VisualFrameNote[]>(res.text, [])
          for (let j = 0; j < batch.length; j++) {
            const note = parsed[j]
            if (note) {
              visualNotes.push({
                timestampSec: batch[j]!.timestampSec,
                screenTitle: String(note.screenTitle ?? ''),
                ocrText: String(note.ocrText ?? ''),
                uiOrCodeDetails: String(note.uiOrCodeDetails ?? ''),
                keyTakeaway: String(note.keyTakeaway ?? ''),
              })
            }
          }
        } catch (err) {
          // In visual-only mode, missing vision model MUST fail loudly (VISION_MODEL_REQUIRED)
          if (effectiveMode === 'visual-only') throw err
        }
      }
    } else if (effectiveMode === 'visual-only' && keyframes.length === 0 && !transcript) {
      fail('VIDEO_NO_CONTENT', { message: '未能从该视频提取到有效关键帧或字幕，请检查视频文件完整性。' })
    }

    // Stage 3: Primary LLM Reduce into deep structured knowledge note
    const visualTimeline = formatVisualTimeline(visualNotes)
    const reducePrompt = [
      '你是资深产品与设计知识架构师。请根据以下视频解析材料，提炼一份高质量、可直接用于指导 UI/产品/DEMO 设计的深度中文知识笔记。',
      '严格输出 JSON：',
      '{"title":"简洁准确的中文标题","intent":"一句话说明何时应用这份知识","summary":"2-4句高密度总结","tags":["标签1","标签2","标签3"],"body":"完整的结构化 Markdown 笔记（含核心原则、设计/交互参数、页面结构、避坑要点与适用场景，建议 400-3000 字）"}',
      '',
      `视频标题：${title || '未命名视频'}`,
      `来源链接：${sourceUrl || '本地文件'}`,
      `解析模式：${effectiveMode}`,
      description ? `视频简介：${description.slice(0, 1000)}` : '',
      transcript ? `口播/字幕全文：\n${transcript.slice(0, 12000)}` : '',
      visualTimeline ? `画面时间线提取：\n${visualTimeline.slice(0, 12000)}` : '',
    ].filter(Boolean).join('\n\n')

    const llmRes = await this.app.router.runText(reducePrompt, { role: 'text' })
    const reduced = parseJsonSafe<{ title?: string; intent?: string; summary?: string; tags?: string[]; body?: string }>(llmRes.text, {})

    const finalTitle = (reduced.title?.trim() || title || '视频知识笔记').slice(0, 80)
    const finalIntent = (reduced.intent?.trim() || `来自视频《${finalTitle}》的实践方法与设计参考`).slice(0, 200)
    const finalSummary = reduced.summary?.trim() || finalIntent
    const bodySection = reduced.body?.trim() || [
      `## 核心总结\n${finalSummary}`,
      visualTimeline ? `## 画面解析记录（视觉提取）\n${visualTimeline}` : '',
      transcript ? `## 口播与字幕要点\n${transcript.slice(0, 4000)}` : '',
    ].filter(Boolean).join('\n\n')

    const rawSnapshotContent = [
      `# ${finalTitle}`,
      sourceUrl ? `Source: ${sourceUrl}` : '',
      `Analysis-Mode: ${effectiveMode}`,
      '',
      description ? `## Description\n${description}\n` : '',
      transcript ? `## Transcript\n${transcript}\n` : '',
      visualTimeline ? `## Visual Timeline\n${visualTimeline}\n` : '',
    ].filter(Boolean).join('\n')

    const snapshot = await this.app.kb.snapshot({
      type: 'text',
      text: rawSnapshotContent,
      fileName: `${jobId}.md`,
    }, scope === 'project' ? project : undefined)

    const githubRepos = extractGithubRepos(rawSnapshotContent + '\n' + bodySection)
    const cardId = `video-${jobId}`
    const cardDraft: any = {
      schemaVersion: 1,
      id: cardId,
      revision: 1,
      domain,
      level: 'L2',
      type: 'insight',
      scope,
      ...(scope === 'project' ? { projectId: project } : {}),
      title: finalTitle,
      intent: finalIntent,
      summary: finalSummary,
      body: bodySection.slice(0, 15500),
      confidence: 0.85,
      evidenceStrength: 'observed',
      evidence: [{ snapshotId: snapshot.id, locator: { kind: 'lines', value: `1-${Math.max(1, rawSnapshotContent.split('\n').length)}` } }],
      constraints: { sourceType: 'video', analysisMode: effectiveMode },
      relations: {},
      tags: Array.isArray(reduced.tags) && reduced.tags.length ? reduced.tags.slice(0, 8) : ['视频知识', effectiveMode],
      ...(sourceUrl ? { sourceUrl } : {}),
      githubRepos,
      analysisMode: effectiveMode,
      status: 'active',
      updated: new Date().toISOString().slice(0, 10),
    }
    cardDraft.contentHash = contentHash(cardDraft)
    const written = this.app.kb.write({
      cardDraft,
      expectedRevision: 0,
      operationId: `op-${jobId}`,
      project: scope === 'project' ? project : undefined,
    })

    writeFileSync(join(workDir, 'result.json'), JSON.stringify({
      jobId, effectiveMode, title: finalTitle, cardRef: { id: written.card.id, revision: written.card.revision, contentHash: written.card.contentHash },
      keyframeCount: keyframes.length, githubRepos,
    }, null, 2))

    return {
      jobId,
      effectiveMode,
      usedScrcpyFallback,
      ...(playbackMode ? { playbackMode } : {}),
      title: finalTitle,
      cardRef: { id: written.card.id, revision: written.card.revision, contentHash: written.card.contentHash },
      snapshotId: snapshot.id,
      keyframeCount: keyframes.length,
      visualNotes,
      githubRepos,
      summary: finalSummary,
    }
  }
}
