import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { ModelRouter, createDefaultProvidersConfig, LocalHashEmbeddingProvider } from '../src/host/providers/model-router.ts'
import { validateCard, contentHash, parseCard, formatCard } from '../src/shared/schema.ts'

function tempRoot() {
  return mkdtempSync(join(tmpdir(), 'dsh-ks-v2-p1-'))
}

test('Phase 1: deep knowledge notes >400 chars pass schema & remain backward compatible', () => {
  const longBody = '这是一份深度设计系统与交互规范笔记。'.repeat(60) // ~1080 chars
  assert.ok(longBody.length > 400)
  const draft: any = {
    schemaVersion: 1,
    id: 'deep-design-system-note',
    revision: 1,
    domain: 'ui',
    level: 'L2',
    type: 'pattern',
    scope: 'global',
    title: '现代 SaaS 控制台层级与留白规范',
    intent: '指导高密度中后台页面的视觉层级、间距令牌和主次按钮对比',
    body: longBody,
    confidence: 0.9,
    evidenceStrength: 'documented',
    evidence: [{ snapshotId: 'snap-001', locator: { kind: 'section', value: 'spacing' }, quote: '8px 基准网格' }],
    constraints: { platform: 'desktop' },
    relations: {},
    status: 'active',
    tags: ['shadcn', 'spacing', 'dashboard'],
    updated: '2026-12-09',
  }
  draft.contentHash = contentHash(draft)
  validateCard(draft)
  const md = formatCard(draft)
  const reparsed = parseCard(md)
  assert.equal(reparsed.body, longBody)
  assert.deepEqual(reparsed.tags, ['shadcn', 'spacing', 'dashboard'])
})

test('Phase 1: ModelRouter routes DSH ctx.llm, OpenAI-compatible, Ollama, and enforces VISION_MODEL_REQUIRED', async () => {
  const calls: string[] = []
  let config = createDefaultProvidersConfig('opencode-go/deepseek-v4.1-flash')
  const router = new ModelRouter({
    getProviders: () => config,
    getDshLlm: () => ({
      async prepareCall(sel) {
        calls.push(`dsh:${sel?.provider}/${sel?.model}`)
        return {
          config: {},
          async *stream() {
            yield { type: 'text', text: '{"status":"ready"}' }
          },
        }
      },
    }),
    fetcher: (async (url: string) => {
      calls.push(`fetch:${url}`)
      if (url.includes('/api/chat')) {
        return new Response(JSON.stringify({ message: { content: 'ollama-vision-ok' } }), { status: 200 })
      }
      return new Response(JSON.stringify({ choices: [{ message: { content: 'openai-ok' } }] }), { status: 200 })
    }) as any,
  })

  const dshRes = await router.runText('hello')
  assert.equal(dshRes.backend, 'dsh-llm')
  assert.equal(dshRes.text, '{"status":"ready"}')

  config = {
    ...config,
    code: { backend: 'openai-compatible', model: 'gpt-4o', baseUrl: 'https://api.example.com/v1', apiKeyEnv: '' },
    vision: { backend: 'dsh-dispatch', model: 'text-only', baseUrl: '', apiKeyEnv: '' },
  }
  const codeRes = await router.runText('build ui', { role: 'code' })
  assert.equal(codeRes.backend, 'openai-compatible')
  assert.equal(codeRes.text, 'openai-ok')

  await assert.rejects(
    () => router.runVision('describe', ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==']),
    (err: any) => err?.code === 'VISION_MODEL_REQUIRED',
  )

  config = {
    ...config,
    vision: { backend: 'ollama', model: 'qwen2.5vl:7b', baseUrl: 'http://127.0.0.1:11434', apiKeyEnv: '' },
  }
  const visRes = await router.runVision('describe', ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='])
  assert.equal(visRes.backend, 'ollama')
  assert.equal(visRes.text, 'ollama-vision-ok')
})

test('Phase 1: Application persists providers settings and runs hybrid FTS5 + vector search with pinnedRefIds', async () => {
  const root = tempRoot()
  const app = new Application(root, {
    autoRebuild: false,
    agent: { async run() { return { taskId: 't1', text: '{"status":"ready"}' } } },
  })
  try {
    const initial = app.settings.snapshot()
    assert.equal(initial.providers.embedding.backend, 'local-hash')
    assert.equal(initial.media.defaultAnalysisMode, 'auto')

    const saved = await app.settings.save({
      expectedRevision: initial.revision,
      patch: {
        providers: {
          vision: { backend: 'ollama', model: 'qwen2.5vl:7b', baseUrl: 'http://127.0.0.1:11434' },
          embedding: { backend: 'local-hash', dimensions: 256 },
        },
        media: { defaultAnalysisMode: 'visual-only' },
      },
    })
    assert.equal(saved.providers.vision.backend, 'ollama')
    assert.equal(saved.providers.vision.model, 'qwen2.5vl:7b')
    assert.equal(saved.media.defaultAnalysisMode, 'visual-only')

    const snap = await app.kb.snapshot({ type: 'text', text: 'shadcn/ui 强调高对比度中性灰、清晰边框、极简卡片阴影与键盘可达性。Tailwind 间距体系基于 4px 倍数。' })
    const makeCard = (id: string, title: string, intent: string, body: string, tags: string[]) => {
      const c: any = {
        schemaVersion: 1, id, revision: 1, domain: 'ui', level: 'L2', type: 'pattern', scope: 'global',
        title, intent, body, confidence: 0.9, evidenceStrength: 'documented',
        evidence: [{ snapshotId: snap.id, locator: { kind: 'lines', value: '1-1' } }],
        constraints: {}, relations: {}, status: 'active', tags, updated: '2026-12-09',
      }
      c.contentHash = contentHash(c)
      return app.kb.write({ cardDraft: c, expectedRevision: 0, operationId: `op-${id}` })
    }

    makeCard('shadcn-neutral', 'shadcn/ui 视觉与边框规范', '中性灰边框与卡片层级', 'shadcn/ui 强调高对比度中性灰、清晰边框、极简卡片阴影与键盘可达性。'.repeat(12), ['shadcn', 'border'])
    makeCard('tailwind-spacing', 'Tailwind 4px 间距网格', '组件内边距与排版节奏', 'Tailwind 间距体系基于 4px 倍数，卡片内边距优先 16px/24px，区块间距 24px/32px。', ['tailwind', 'spacing'])

    const hybrid = await app.studio('studio.knowledge.hybridQuery', {
      intent: '现代控制台卡片边框与留白',
      k: 5,
      pinnedRefIds: ['tailwind-spacing'],
    })
    assert.equal(hybrid.mode, 'hybrid-rrf')
    assert.equal(hybrid.hits[0].ref.id, 'tailwind-spacing')
    assert.equal(hybrid.hits[0].pinned, true)
    assert.ok(hybrid.hits.some((h: any) => h.ref.id === 'shadcn-neutral'))

    const reindexed = await app.kb.index.reindexEmbeddings(new LocalHashEmbeddingProvider(256))
    assert.equal(reindexed.updated, 2)
  } finally {
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
