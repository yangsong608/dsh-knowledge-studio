import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'
import { contentHash } from '../src/shared/schema.ts'
import { planGapFillTimestamps, deduplicateFrameFingerprints, parseShowinfoTimestamps } from '../src/host/media/media-downloader.ts'

function tempRoot() {
  return mkdtempSync(join(tmpdir(), 'dsh-ks-v2-p234-'))
}

test('Phase 2: smart keyframe helpers parse timestamps, fill gaps, and deduplicate frames', () => {
  const ts = parseShowinfoTimestamps('pts_time:1.25 foo\npts_time:8.5 bar')
  assert.deepEqual(ts, [1.25, 8.5])

  const fills = planGapFillTimestamps([], 30, 6)
  assert.ok(fills.length >= 3 && fills.length <= 6)

  const a = new Uint8Array(16).fill(10)
  const b = new Uint8Array(16).fill(11) // MAD = 1 < 6 -> deduped
  const c = new Uint8Array(16).fill(120) // MAD = 110 >= 6 -> kept
  const kept = deduplicateFrameFingerprints([
    { item: 'f1', fingerprint: a },
    { item: 'f2', fingerprint: b },
    { item: 'f3', fingerprint: c },
  ], 6)
  assert.deepEqual(kept, ['f1', 'f3'])
})

test('Phase 2: VideoPipelineV2 auto-upgrades silent video to visual-only, batches 5 frames, and fails loudly without Vision model', async () => {
  const root = tempRoot()
  const fakeVideo = join(root, 'silent.mp4')
  writeFileSync(fakeVideo, 'fake-mp4')
  const frames = Array.from({ length: 7 }, (_, i) => {
    const p = join(root, `frame-${i}.png`)
    writeFileSync(p, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
    return { path: p, timestampSec: i * 5 }
  })

  const fakeDownloader: any = {
    async probeDuration() { return 40 },
    async hasAudioStream() { return false },
    async extractSmartVisualKeyframes() { return frames },
    async extractSubtitles() { return [] },
  }

  let visionBatches = 0
  const app = new Application(root, {
    autoRebuild: false,
    mediaDownloader: fakeDownloader,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const hasImg = opts.messages.some((m: any) => Array.isArray(m.content) && m.content.some((c: any) => c.type === 'image'))
            if (hasImg) {
              visionBatches++
              const count = opts.messages[0].content.filter((c: any) => c.type === 'image').length
              const arr = Array.from({ length: count }, (_, idx) => ({
                timestampSec: idx * 5,
                screenTitle: `画面 ${idx + 1}`,
                ocrText: 'https://github.com/shadcn-ui/ui',
                uiOrCodeDetails: '1px 细边框与 24px 卡片内边距',
                keyTakeaway: '使用清晰的中性灰层次',
              }))
              yield { type: 'text', text: JSON.stringify(arr) }
            } else {
              yield {
                type: 'text',
                text: JSON.stringify({
                  title: 'shadcn/ui 控制台排版拆解',
                  intent: '用于现代 SaaS 控制台布局与卡片间距设计',
                  summary: '通过无声录屏画面拆解了 shadcn/ui 的导航、留白与卡片细节。',
                  tags: ['shadcn', 'dashboard', 'visual-only'],
                  body: '# shadcn/ui 控制台排版拆解\n\n- 采用 4px 基准间距与 1px border-zinc-200\n- 参考仓库 https://github.com/shadcn-ui/ui',
                }),
              }
            }
          },
        }
      },
    }),
  })

  try {
    // 1. Auto mode upgrades silent video to visual-only and batches 7 frames into 2 calls (5 + 2)
    const res = await app.studio('studio.video.analyzeV2', {
      localVideoPath: fakeVideo,
      analysisMode: 'auto',
      domain: 'ui',
      scope: 'global',
    })
    assert.equal(res.effectiveMode, 'visual-only')
    assert.equal(res.keyframeCount, 7)
    assert.equal(visionBatches, 2)
    assert.equal(res.visualNotes.length, 7)
    assert.ok(res.githubRepos.includes('shadcn-ui/ui'))

    // 2. If vision backend is dsh-dispatch (text-only), visual-only MUST throw VISION_MODEL_REQUIRED
    const s = app.settings.snapshot()
    await app.settings.save({
      expectedRevision: s.revision,
      patch: { providers: { vision: { backend: 'dsh-dispatch', model: 'text-only' } } },
    })
    await assert.rejects(
      () => app.studio('studio.video.analyzeV2', { localVideoPath: fakeVideo, analysisMode: 'visual-only' }),
      (err: any) => err?.code === 'VISION_MODEL_REQUIRED',
    )
  } finally {
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})

test('Phase 2 & 3 & 4: DesignSystems + Markdown PRD + Interactive Prototype + Revision + v2 HTTP Workbench', async () => {
  const root = tempRoot()
  const app = new Application(root, {
    autoRebuild: false,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const text = opts.messages.map((m: any) => m.content.map((c: any) => c.text || '').join('')).join('\n')
            if (text.includes('设计系统架构师')) {
              yield {
                type: 'text',
                text: JSON.stringify({
                  name: 'Stripe 极简蓝灰系',
                  summary: '干净的蓝紫主色配柔和卡片阴影。',
                  styleKeywords: ['Stripe', '极简', '柔和阴影'],
                  tokens: { canvas: '#f6f9fc', primary: '#635bff', text: '#0a2540' },
                  layoutGuidelines: ['顶部渐变头图配居中卡片'],
                  typographyGuidelines: ['标题紧字距'],
                  components: [{ name: '支付卡片', usage: '结账', anatomy: '标题+表单+主按钮', states: ['default', 'loading'], tailwindHint: 'rounded-xl shadow-md' }],
                  promptFragment: '使用 Stripe #f6f9fc 画布与 #635bff 靛紫主色',
                }),
              }
            } else if (text.includes('产品总监') || text.includes('当前 PRD')) {
              yield {
                type: 'text',
                text: '# API 密钥管理控制台 PRD\n\n## 核心业务流程图\n```mermaid\nflowchart TD\n  A[创建密钥] --> B[仅展示一次]\n```\n\n## 信息架构与页面清单\n- 概览页 / 密钥列表 / 配额告警',
              }
            } else {
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>API 密钥控制台</title></head><body><main><h1>API 密钥控制台</h1><button id="create">创建密钥</button></main></body></html>',
              }
            }
          },
        }
      },
    }),
  })

  const route = managementRoute({ subagents: false } as any, app)
  const server = createServer((req, res) => { void route.handler(req, res) })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const port = (server.address() as any).port

  try {
    // Seed a knowledge card
    const snap = await app.kb.snapshot({ type: 'text', text: 'API 密钥创建后仅完整显示一次，吊销需二次确认弹窗。' })
    const card: any = {
      schemaVersion: 1, id: 'api-key-security', revision: 1, domain: 'product', level: 'L2', type: 'pattern', scope: 'global',
      title: 'API 密钥安全交互规范', intent: '防止密钥泄露与误删', body: 'API 密钥创建后仅完整显示一次，提供一键复制按钮；吊销操作必须弹窗二次确认。',
      confidence: 0.95, evidenceStrength: 'documented',
      evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-1' } }],
      constraints: {}, relations: {}, status: 'active', tags: ['security', 'api-key'], updated: '2026-12-09',
    }
    card.contentHash = contentHash(card)
    app.kb.write({ cardDraft: card, expectedRevision: 0, operationId: 'op-api-key' })

    // 1. Design systems list + Vision extract
    const dsList = await app.studio('studio.designSystems.list', {})
    assert.ok(dsList.systems.some((s: any) => s.id === 'shadcn-ui'))
    const extracted = await app.studio('studio.designSystems.extract', {
      kind: 'image',
      image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      name: 'Stripe 极简蓝灰系',
      platform: 'web',
    })
    assert.equal(extracted.tokens.primary, '#635bff')

    // 2. Lite mode PRD generation with pinned knowledge
    const prd = await app.studio('studio.v2.prd', {
      goal: '设计一个研发团队 API 密钥与配额管理控制台',
      mode: 'lite',
      pinnedCardIds: ['api-key-security'],
      designSystemId: extracted.id,
    })
    assert.equal(prd.kind, 'prd')
    assert.ok(prd.revisions[0].content.includes('```mermaid'))
    assert.ok(prd.revisions[0].referencesUsed.some((r: any) => r.id === 'api-key-security' && r.pinned))

    // 3. Derive interactive prototype from PRD + revise
    const proto = await app.studio('studio.v2.prototype', {
      sourcePrdId: prd.id,
      renderScreenshots: false,
    })
    assert.equal(proto.kind, 'prototype')
    assert.ok(proto.revisions[0].content.includes('--ds-primary:#635bff'))

    const revised = await app.studio('studio.v2.revise', {
      id: proto.id,
      instruction: '增加深色模式切换按钮',
      renderScreenshots: false,
    })
    assert.equal(revised.currentRevision, 2)
    assert.equal(revised.revisions.length, 2)

    // 4. Verify v2 HTTP workbench routes & sandboxed prototype HTML endpoint
    const htmlRes = await fetch(`http://127.0.0.1:${port}/kb-app`)
    assert.equal(htmlRes.status, 200)
    const htmlBody = await htmlRes.text()
    assert.ok(htmlBody.includes('知序 v2'))
    assert.ok(htmlBody.includes('精简模式'))
    assert.ok(htmlBody.includes('标准模式'))
    assert.ok(!htmlBody.includes('短剧视频'))

    const cssRes = await fetch(`http://127.0.0.1:${port}/kb-app/v2.css`)
    assert.equal(cssRes.status, 200)
    const jsRes = await fetch(`http://127.0.0.1:${port}/kb-app/v2.js`)
    assert.equal(jsRes.status, 200)

    const protoRes = await fetch(`http://127.0.0.1:${port}/kb-app/v2-artifact-html?id=${proto.id}&revision=2`)
    assert.equal(protoRes.status, 200)
    assert.ok(protoRes.headers.get('content-security-policy')?.includes('sandbox allow-scripts allow-forms'))
    const protoHtml = await protoRes.text()
    assert.ok(protoHtml.includes('API 密钥控制台'))
  } finally {
    server.close()
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
