import {test, type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Application} from '../src/host/application.ts'
import type {AgentRunner} from '../src/host/agent.ts'
import {StudioError} from '../src/shared/errors.ts'
import {toRef} from '../src/host/workflow.ts'
import {
  VideoKnowledge,
  parseSubtitles,
  dedupeSubtitleCues,
  type VideoExec,
  type VideoKnowledgeOptions,
  type VideoKnowledgeSettings,
  type VideoSettingsSnapshot,
} from '../src/host/video-knowledge.ts'

type RunOptions = Parameters<AgentRunner['run']>[1]
const TERMINAL = new Set(['completed', 'partial', 'failed', 'cancelled', 'interrupted', 'needs_input'])
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

class FakeAgent implements AgentRunner {
  readonly calls: {prompt: string; options: RunOptions}[] = []
  private readonly handler: (prompt: string, options: RunOptions, call: number) => Promise<string> | string
  constructor(handler: (prompt: string, options: RunOptions, call: number) => Promise<string> | string = () => '{"drafts":[]}') {
    this.handler = handler
  }
  async run(task: string, options: RunOptions = {}): Promise<{taskId: string; sessionId?: string; text: string}> {
    this.calls.push({prompt: task, options})
    const call = this.calls.length, taskId = 'agent-' + call
    options.onTask?.(taskId)
    if (options.signal?.aborted) {
      const error = new StudioError('AGENT_CANCELLED')
      error.name = 'AbortError'
      throw error
    }
    const text = await this.handler(task, options, call)
    return {taskId, sessionId: 'session-' + call, text}
  }
}

function response(drafts: unknown[], reason?: string): string {
  return JSON.stringify({drafts, ...(reason ? {reason} : {})})
}

function sourceId(prompt: string): string {
  const match = /来源快照:\s*(src-[a-z0-9]+)/.exec(prompt)
  assert.ok(match, 'experience prompt must contain its trusted snapshot id')
  return match[1]!
}

function numberedLine(prompt: string, needle: string): string {
  const line = prompt.split('\n').find(item => item.includes(needle))
  const match = line ? /^(\d+):/.exec(line) : undefined
  return match ? match[1] + '-' + match[1] : '1-1'
}

function modelDraft(prompt: string): Record<string, unknown> {
  return {
    title: '侧栏导航的适用条件',
    intent: '入口较多时如何选择导航结构',
    claim: '入口较多且需要持续可见时，侧栏比顶栏更合适。',
    conditions: '桌面端、入口数量较多、需要同时看到当前分组。',
    counterexample: '入口很少时侧栏会浪费横向空间。',
    confidence: 0.82,
    evidence: [{snapshotId: sourceId(prompt), locator: {kind: 'lines', value: numberedLine(prompt, '入口较多时')}}],
  }
}

function metadata(extra: Record<string, unknown> = {}): any {
  return {
    id: 'video-123', title: '导航设计复盘', uploader: '测试作者', duration: 95,
    description: '这条视频讨论桌面控制台的导航结构。',
    webpage_url: 'https://www.douyin.com/video/123',
    subtitles: {}, automatic_captions: {}, ...extra,
  }
}

interface ExecCall {command: string; args: string[]}

interface ExecHarness {
  calls: ExecCall[]
  exec: VideoExec
}

function makeExec(input: {
  metadata?: any
  failMetadata?: boolean
  subtitleVtt?: string
  audio?: boolean
  block?: boolean
}): ExecHarness {
  const calls: ExecCall[] = []
  const exec: VideoExec = async (command, args, options) => {
    calls.push({command, args})
    if (input.block) {
      // Deliberately ignore the abort signal: VideoKnowledge must still race the
      // dependency against cancellation and its timeout.
      return new Promise(() => undefined)
    }
    if (args.includes('-J')) {
      if (input.failMetadata) return {code: 1, stdout: '', stderr: 'simulated metadata failure'}
      return {code: 0, stdout: JSON.stringify(input.metadata ?? metadata()), stderr: ''}
    }
    if (args.includes('--write-subs') || args.includes('--write-auto-subs')) {
      const index = args.indexOf('-o')
      if (index >= 0 && input.subtitleVtt) {
        const template = args[index + 1]!
        const path = template.replace('%(ext)s', 'zh-CN.vtt')
        writeFileSync(path, input.subtitleVtt, {mode: 0o600})
      }
      return {code: 0, stdout: '', stderr: ''}
    }
    if (args.includes('-f')) {
      const index = args.indexOf('-o')
      if (index >= 0 && input.audio) {
        const template = args[index + 1]!
        writeFileSync(template.replace('%(ext)s', 'm4a'), Buffer.from('fake-audio'), {mode: 0o600})
      }
      return {code: 0, stdout: '', stderr: ''}
    }
    return {code: 0, stdout: '', stderr: ''}
  }
  return {calls, exec}
}

function snapshotSettings(overrides: Partial<VideoSettingsSnapshot> = {}): VideoKnowledgeSettings {
  return {snapshot: () => ({media: {}, knowledge: {autoConfirm: false}, search: {engine: 'none'}, ...overrides})}
}

function project(app: Application, id: string): any {
  return app.flow.project('create', {
    id, positioning: id + ' 工作台', audience: '运营人员',
    constraints: {platform: 'desktop', entries: 7, minWidth: 1280, hard: []},
    tokens: {background: '#f8fafc', surface: '#ffffff', text: '#17212b', accent: '#165d4a', spacing: 16, radius: 6, font: 'system-ui, sans-serif', motion: 100},
    refs: [],
  })
}

interface Harness {
  root: string
  app: Application
  agent: FakeAgent
  vk: VideoKnowledge
  exec: ExecHarness
}

function setup(t: TestContext, options: {
  agent?: FakeAgent
  metadata?: any
  failMetadata?: boolean
  subtitleVtt?: string
  audio?: boolean
  block?: boolean
  settings?: VideoKnowledgeSettings
  vkOptions?: Partial<VideoKnowledgeOptions>
  fetcher?: typeof fetch
} = {}): Harness {
  const root = mkdtempSync(join(tmpdir(), 'dsh-video-'))
  const agent = options.agent ?? new FakeAgent(prompt => response([modelDraft(prompt)]))
  const app = new Application(root, {autoRebuild: false, agent, ...(options.fetcher ? {fetcher: options.fetcher} : {})})
  const exec = makeExec({metadata: options.metadata, failMetadata: options.failMetadata, subtitleVtt: options.subtitleVtt, audio: options.audio, block: options.block})
  const vk = new VideoKnowledge(app, agent, options.settings ?? snapshotSettings(), {
    exec: exec.exec,
    ...(options.fetcher ? {fetcher: options.fetcher} : {}),
    pollMs: 5, searchWaitMs: 5_000, experienceWaitMs: 15_000,
    ingestMentionedRepos: false,
    ...(options.vkOptions ?? {}),
  })
  t.after(() => {
    try { vk.stop() } catch { /* already stopped */ }
    try { app.close() } catch { /* already closed */ }
    rmSync(root, {recursive: true, force: true})
  })
  return {root, app, agent, vk, exec}
}

async function waitJob(vk: VideoKnowledge, id: string, projectId?: string, timeout = 8_000): Promise<any> {
  const end = Date.now() + timeout
  for (;;) {
    const job = await vk.call('studio.video.get', {id}, projectId)
    if (TERMINAL.has(String(job.status))) return job
    if (Date.now() > end) throw new Error('timed out waiting for video job ' + id + ': ' + job.status)
    await sleep(10)
  }
}

function errorCode(expected: string) {
  return (error: unknown): boolean => {
    assert.equal((error as any)?.code, expected)
    return true
  }
}

test('share text, transcript resources, line/time locators and review-only drafts are real', async t => {
  const transcript = [
    '今天我们推荐 GitHub 项目 acme/nav-kit 的导航结构。',
    '第二个仓库 https://github.com/acme/design-system 也值得看。',
    '实现时使用 skill: frontend-design, webapp-testing 做原型。',
  ].join('\n')
  const harness = setup(t, {metadata: metadata(), settings: snapshotSettings({search: {engine: 'none'}})})
  const job = await harness.vk.call('studio.video.ingest', {
    shareText: '复制打开抖音，看看 https://v.douyin.com/AbCdEf/ 这个视频',
    domain: 'ui', scope: 'global', transcript, timeRange: {start: 12, end: 30},
  })
  assert.equal(job.status, 'queued')
  const done = await waitJob(harness.vk, job.id)
  assert.equal(done.status, 'completed')
  assert.equal(done.evidence.transcriptSource, 'user_transcript')
  assert.equal(done.evidence.notCompleteVideo, true)
  assert.equal(done.evidence.url, 'https://www.douyin.com/video/123')

  const mentioned = done.resources.mentioned as any[]
  const nav = mentioned.find(item => item.type === 'github' && item.key === 'acme/nav-kit')
  const design = mentioned.find(item => item.type === 'github' && item.key === 'acme/design-system')
  const skill = mentioned.find(item => item.type === 'skill' && item.key === 'frontend-design')
  const skill2 = mentioned.find(item => item.type === 'skill' && item.key === 'webapp-testing')
  assert.ok(nav, 'explicit owner/repo mention must be retained')
  assert.ok(design, 'explicit GitHub URL must be retained')
  assert.ok(skill, 'skill name must be retained')
  assert.ok(skill2, 'comma-separated skill names must all be retained')
  assert.equal(nav.url, 'https://github.com/acme/nav-kit')
  assert.equal(nav.mentions[0].sourceUrl, 'https://www.douyin.com/video/123')
  assert.match(nav.mentions[0].locator.value, /^\d+-\d+$/)
  assert.equal(nav.mentions[0].locator.timeStartMs, 12_000)
  assert.equal(nav.mentions[0].locator.timeEndMs, 30_000)
  assert.ok(done.resources.directions.includes('frontend-design'))

  const snapshot = await harness.app.kb.sources.read(done.experience.snapshotId)
  assert.match(snapshot.text, /不是完整视频/)
  assert.match(snapshot.text, /acme\/nav-kit/)
  assert.match(snapshot.text, /frontend-design/)
  const snapshotLines = snapshot.text.split('\n')
  const navLine = Number(nav.mentions[0].locator.value.split('-')[0])
  assert.match(snapshotLines[navLine - 1] ?? '', /acme\/nav-kit/)
  assert.equal(done.drafts.length, 1)
  assert.equal(done.drafts[0].status, 'needs_review')
  assert.equal(harness.app.kb.store.list().cards.length, 0, 'autoConfirm=false must not write cards')
  assert.equal(harness.agent.calls.length, 1)
  assert.ok(harness.exec.calls.some(call => call.args.includes('-J') && call.args.includes('--ignore-config')))
  assert.ok(harness.exec.calls.every(call => !call.args.some(arg => /cookies-from-browser|--cookies\b/i.test(arg))), 'cookies are never requested')
})

test('subtitle parsing strips tags and deduplicates overlapping rolling captions', () => {
  const vtt = [
    'WEBVTT', '',
    '00:00:01.000 --> 00:00:03.000',
    '<c>入口较多时使用侧栏</c>', '',
    '00:00:02.000 --> 00:00:04.500',
    '入口较多时使用侧栏', '',
    '00:00:06.000 --> 00:00:08.000',
    '入口较少时使用顶栏', '',
  ].join('\n')
  const cues = parseSubtitles(vtt)
  assert.equal(cues.length, 3)
  assert.equal(cues[0]!.text, '入口较多时使用侧栏')
  const deduped = dedupeSubtitleCues(cues)
  assert.equal(deduped.length, 2)
  assert.equal(deduped[0]!.startMs, 1_000)
  assert.equal(deduped[0]!.endMs, 4_500)
  assert.equal(deduped[1]!.text, '入口较少时使用顶栏')
})

test('downloaded subtitles are preferred over ASR and become the evidence body', async t => {
  const vtt = `WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n入口较多时使用侧栏\n`
  const harness = setup(t, {
    metadata: metadata({subtitles: {'zh-CN': [{ext: 'vtt'}]}, automatic_captions: {}}),
    subtitleVtt: vtt,
  })
  const job = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/subtitle1/', domain: 'ui', scope: 'global',
  })
  const done = await waitJob(harness.vk, job.id)
  assert.equal(done.status, 'completed')
  assert.equal(done.evidence.transcriptSource, 'manual_subtitles')
  assert.deepEqual(done.evidence.subtitleLanguages, ['zh-CN'])
  assert.equal(done.evidence.notCompleteVideo, true)
  const snapshot = await harness.app.kb.sources.read(done.experience.snapshotId)
  assert.match(snapshot.text, /入口较多时使用侧栏/)
  assert.ok(harness.exec.calls.some(call => call.args.includes('--write-subs')))
  assert.ok(harness.exec.calls.every(call => !call.args.includes('--cookies-from-browser')))
})

test('public Douyin links reject SSRF, credential, redirect and command-injection shapes', async t => {
  const harness = setup(t, {metadata: metadata()})
  const cases: [string, string][] = [
    ['http://v.douyin.com/abc', 'LINK_NOT_ALLOWED'],
    ['https://127.0.0.1/abc', 'LINK_NOT_ALLOWED'],
    ['https://v.douyin.com.evil.com/abc', 'LINK_NOT_ALLOWED'],
    ['https://v.douyin.com@127.0.0.1/abc', 'LINK_NOT_ALLOWED'],
    ['https://v.douyin.com/abc;touch /tmp/pwn', 'INVALID_URL'],
    ['file:///etc/passwd', 'INVALID_URL'],
  ]
  for (const [url, code] of cases) await assert.rejects(() => harness.vk.call('studio.video.ingest', {url, scope: 'global'}), errorCode(code))
  assert.equal(harness.exec.calls.length, 0, 'invalid links must be rejected before spawning yt-dlp')
  assert.equal(harness.vk.list().jobs.length, 0)
})

test('project-scoped video jobs are isolated and read-only projects are protected', async t => {
  const harness = setup(t, {metadata: metadata()})
  const alpha = project(harness.app, 'alpha')
  const beta = project(harness.app, 'beta')
  const job = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/private1/', domain: 'ui', scope: 'project',
    transcript: '入口较多时使用侧栏。',
  }, 'alpha')
  const done = await waitJob(harness.vk, job.id, 'alpha')
  assert.equal(done.status, 'completed')
  assert.equal(done.projectId, 'alpha')
  assert.equal(harness.vk.list().jobs.length, 0, 'global list must not reveal private jobs')
  assert.equal(harness.vk.list('beta').jobs.length, 0, 'other projects must not see private jobs')
  assert.equal(harness.vk.list('alpha').jobs.some(item => item.id === job.id), true)
  await assert.rejects(() => harness.vk.call('studio.video.get', {id: job.id}, 'beta'), errorCode('NOT_FOUND'))

  const global = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/global1/', domain: 'ui', scope: 'global',
    transcript: '入口较少时使用顶栏。',
  }, 'alpha')
  const globalDone = await waitJob(harness.vk, global.id)
  assert.equal(globalDone.status, 'completed')
  assert.equal(harness.vk.list('beta').jobs.some(item => item.id === global.id), true, 'global jobs stay visible')
  assert.equal(harness.vk.list('beta').jobs.some(item => item.id === job.id), false)

  const intent = harness.app.flow.intent('beta', 'archive', {projectRef: toRef(beta)})
  harness.app.flow.project('archive', {id: 'beta', expectedRevision: beta.revision, userIntentRef: intent})
  await assert.rejects(() => harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/private2/', domain: 'ui', scope: 'project',
    transcript: '入口较少时使用顶栏。',
  }, 'beta'), errorCode('PROJECT_READ_ONLY'))
  assert.ok(alpha.revision > 0)
})

test('missing subtitles produce needs_input, never a title-only success, and transcript retry recovers', async t => {
  const harness = setup(t, {metadata: metadata({subtitles: {}, automatic_captions: {}})})
  const job = await harness.vk.call('studio.video.ingest', {url: 'https://v.douyin.com/nosubs/', domain: 'ui', scope: 'global'})
  const blocked = await waitJob(harness.vk, job.id)
  assert.equal(blocked.status, 'needs_input')
  assert.ok(blocked.missing.includes('asr_config'))
  assert.ok(blocked.missing.includes('transcript'))
  assert.equal(blocked.experience, undefined)
  assert.equal(blocked.drafts.length, 0)
  assert.equal(harness.agent.calls.length, 0, 'no model call without an actual transcript')

  const retried = await harness.vk.call('studio.video.retry', {
    id: job.id, transcript: '入口较多时使用侧栏，入口较少时使用顶栏。',
  })
  const done = await waitJob(harness.vk, retried.id)
  assert.equal(done.status, 'completed')
  assert.equal(done.evidence.transcriptSource, 'user_transcript')
  assert.equal(done.previousJobId, job.id)
})

test('autoConfirm writes only evidence-backed drafts; secrets never appear in jobs or lists', async t => {
  const secret = 'super-secret-asr-key'
  process.env.TEST_VIDEO_ASR_KEY = secret
  t.after(() => { delete process.env.TEST_VIDEO_ASR_KEY })
  const seen: {authorization?: string; body?: any} = {}
  const fetcher = (async (input: any, init: any = {}) => {
    const url = String(input)
    if (url !== 'https://asr.example/v1/audio/transcriptions') return new Response('', {status: 404})
    seen.authorization = init.headers?.authorization
    seen.body = init.body
    return new Response(JSON.stringify({text: 'ASR 转写：入口较多时使用侧栏，仓库 acme/asr-kit。'}), {status: 200, headers: {'content-type': 'application/json'}})
  }) as typeof fetch
  const settings = snapshotSettings({
    media: {asrBaseUrl: 'https://asr.example/v1', asrModel: 'whisper-1', asrApiKeyEnv: 'TEST_VIDEO_ASR_KEY'},
    knowledge: {autoConfirm: true},
    search: {engine: 'none'},
  })
  const harness = setup(t, {metadata: metadata({subtitles: {}, automatic_captions: {}}), audio: true, settings, fetcher})
  const job = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/asr1/', domain: 'ui', scope: 'global', audioAuthorized: true,
  })
  const done = await waitJob(harness.vk, job.id)
  assert.equal(done.status, 'completed')
  assert.equal(done.evidence.transcriptSource, 'asr')
  assert.equal(done.evidence.asr.used, true)
  assert.equal(seen.authorization, 'Bearer ' + secret)
  assert.equal(done.cards.length, 1)
  assert.equal(done.drafts[0].status, 'accepted')
  assert.equal(harness.app.kb.store.list().cards.length, 1)
  const list = await harness.vk.call('studio.video.list', {})
  assert.equal(JSON.stringify(done).includes(secret), false)
  assert.equal(JSON.stringify(list).includes(secret), false)
})

test('cancel aborts work and a fresh instance marks running jobs interrupted', async t => {
  const harness = setup(t, {block: true})
  const job = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/cancel1/', domain: 'ui', scope: 'global', transcript: '入口较多时使用侧栏。',
  })
  let running = false
  for (let i = 0; i < 300; i++) {
    const current = await harness.vk.call('studio.video.get', {id: job.id})
    if (current.status === 'running') { running = true; break }
    await sleep(10)
  }
  assert.equal(running, true)
  const cancelled = await harness.vk.call('studio.video.cancel', {id: job.id})
  assert.equal(cancelled.status, 'cancelled')

  const second = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/restart1/', domain: 'ui', scope: 'global', transcript: '入口较少时使用顶栏。',
  })
  let secondRunning = false
  for (let i = 0; i < 300; i++) {
    const current = await harness.vk.call('studio.video.get', {id: second.id})
    if (current.status === 'running') { secondRunning = true; break }
    await sleep(10)
  }
  assert.equal(secondRunning, true)
  const restarted = new VideoKnowledge(harness.app, harness.agent, snapshotSettings(), {
    exec: harness.exec.exec, pollMs: 5, searchWaitMs: 5_000, ingestMentionedRepos: false,
  })
  t.after(() => { try { restarted.stop() } catch { /* already stopped */ } })
  const afterRestart = await restarted.call('studio.video.get', {id: second.id})
  assert.equal(afterRestart.status, 'interrupted')
})

test('GitHub direction search is started through Discovery and jobIds/results are tracked', async t => {
  const agent = new FakeAgent(prompt => {
    if (prompt.includes('GitHub 仓库检索规划助手')) {
      return JSON.stringify({queries: [{query: 'frontend design', directions: ['frontend-design']}]})
    }
    return response([modelDraft(prompt)])
  })
  const githubFetcher = (async (input: any) => {
    const url = new URL(String(input))
    if (url.origin === 'https://api.github.com' && url.pathname === '/search/repositories') {
      return new Response(JSON.stringify({items: [{full_name: 'acme/frontend-kit', html_url: 'https://github.com/acme/frontend-kit', name: 'frontend-kit'}]}), {status: 200, headers: {'content-type': 'application/json'}})
    }
    if (url.origin === 'https://api.github.com') {
      if (/^\/repos\/[^/]+\/[^/]+$/.test(url.pathname)) return new Response(JSON.stringify({default_branch: 'main', license: {spdx_id: 'MIT'}}), {status: 200, headers: {'content-type': 'application/json'}})
      if (/\/commits\/main$/.test(url.pathname)) return new Response(JSON.stringify({sha: 'a'.repeat(40)}), {status: 200, headers: {'content-type': 'application/json'}})
      if (/\/readme$/.test(url.pathname)) return new Response(JSON.stringify({encoding: 'base64', content: Buffer.from('# frontend-kit\n导航参考。\n').toString('base64'), path: 'README.md'}), {status: 200, headers: {'content-type': 'application/json'}})
      return new Response('{}', {status: 404})
    }
    return new Response('', {status: 404})
  }) as typeof fetch
  const harness = setup(t, {
    agent, fetcher: githubFetcher,
    settings: snapshotSettings({search: {engine: 'github'}}),
    vkOptions: {searchWaitMs: 6_000, experienceWaitMs: 15_000},
  })
  const job = await harness.vk.call('studio.video.ingest', {
    url: 'https://v.douyin.com/search1/', domain: 'ui', scope: 'global',
    transcript: '使用 skill: frontend-design 完成前端原型。',
  })
  const done = await waitJob(harness.vk, job.id, undefined, 12_000)
  assert.equal(done.status, 'completed')
  assert.equal(done.resources.discovery.engine, 'github')
  assert.equal(done.resources.discovery.jobIds.length, 1)
  assert.ok(done.resources.discovery.jobIds[0].startsWith('discovery-'))
  assert.ok(done.resources.discovery.candidates.some((item: any) => item.repoKey === 'acme/frontend-kit'))
  assert.equal(harness.agent.calls.some(call => call.prompt.includes('GitHub 仓库检索规划助手')), true)
})

test('video auto-confirm honors configured confidence and rejects exact duplicate drafts after reuse',async t=>{
 const strict=setup(t,{settings:snapshotSettings({knowledge:{autoConfirm:true,minConfidence:0.95} as any,search:{engine:'none'}})})
 const low=await waitJob(strict.vk,(await strict.vk.call('studio.video.ingest',{url:'https://www.douyin.com/video/701',domain:'ui',scope:'global',transcript:'入口较多时使用侧栏。'})).id)
 assert.equal(low.cards.length,0);assert.equal(low.drafts[0].autoConfirm,'skipped_low_confidence')
 const permissive=setup(t,{settings:snapshotSettings({knowledge:{autoConfirm:true},search:{engine:'none'}})})
 for(const id of ['702','703'])await waitJob(permissive.vk,(await permissive.vk.call('studio.video.ingest',{url:'https://www.douyin.com/video/'+id,domain:'ui',scope:'global',transcript:'入口较多时使用侧栏。'})).id)
 assert.equal(permissive.app.kb.store.list().cards.length,1)
 assert.equal(permissive.app.kb.assets.list('draft').filter(d=>d.status==='needs_review').length,0)
})

test('provided SRT retains timing and retry can revoke audio authorization',async t=>{
 const h=setup(t,{settings:snapshotSettings({search:{engine:'none'}})})
 const j=await h.vk.call('studio.video.ingest',{url:'https://www.douyin.com/video/704',domain:'ui',scope:'global',audioAuthorized:true,transcript:'1\n00:00:01,000 --> 00:00:03,000\n入口较多时使用侧栏。\n'})
 const done=await waitJob(h.vk,j.id)
 const source=h.app.kb.sources.read(done.experience.snapshotId)
 assert.match(source.text,/00:00:01/)
 const missing=await waitJob(h.vk,(await h.vk.call('studio.video.ingest',{url:'https://www.douyin.com/video/705',audioAuthorized:true})).id)
 const retry=await h.vk.call('studio.video.retry',{id:missing.id,audioAuthorized:false});await waitJob(h.vk,retry.id)
 assert.equal((await h.vk.call('studio.video.get',{id:retry.id})).input.audioAuthorized,false)
})

test('remote ASR cannot send a bearer key over plain HTTP',async t=>{
 process.env.TEST_INSECURE_ASR_KEY='fixture';t.after(()=>delete process.env.TEST_INSECURE_ASR_KEY);let requests=0
 const h=setup(t,{audio:true,settings:snapshotSettings({media:{asrBaseUrl:'http://asr.example/v1',asrModel:'whisper',asrApiKeyEnv:'TEST_INSECURE_ASR_KEY'},search:{engine:'none'}}),fetcher:(async()=>{requests++;return new Response('{}')}) as typeof fetch})
 const done=await waitJob(h.vk,(await h.vk.call('studio.video.ingest',{url:'https://www.douyin.com/video/706',audioAuthorized:true})).id)
 assert.equal(done.status,'failed');assert.equal(requests,0)
})

test('sampled frame resources retain OCR provenance and timestamps beside real subtitles',async t=>{
 const h=setup(t,{metadata:metadata({subtitles:{'zh-CN':[{ext:'vtt'}]}}),subtitleVtt:'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n入口较多时使用侧栏\n',settings:snapshotSettings({media:{ocr:true}}),vkOptions:{ocr:async()=>({sampledFrames:2,warnings:['采样不是完整字幕'],lines:[{text:'https://github.com/acme/visual-skill',timeStartMs:5000,timeEndMs:10000}]})}})
 const j=await h.vk.call('studio.video.ingest',{url:'https://www.douyin.com/video/123',domain:'ui',scope:'global'}),done=await waitJob(h.vk,j.id)
 assert.ok(['completed','partial'].includes(done.status),JSON.stringify(done.error))
 const snapshot=h.app.kb.sources.read(done.experience.snapshotId)
 assert.match(snapshot.text,/画面|OCR/);assert.match(snapshot.text,/acme\/visual-skill/)
 const repo=done.resources.mentioned.find((r:any)=>r.repo==='acme/visual-skill'||r.url==='https://github.com/acme/visual-skill')
 assert.ok(repo,JSON.stringify(done.resources));assert.ok(repo.mentions.some((m:any)=>m.source==='ocr'&&m.locator.timeStartMs===5000))
})
