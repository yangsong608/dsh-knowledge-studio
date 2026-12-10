import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'
import { assembleGenerationContext } from '../src/host/generation/context-assembler.ts'

function tempRoot() {
  return mkdtempSync(join(tmpdir(), 'dsh-ks-v23-'))
}

test('v2.3 Unified Asset Catalog: 16 themes + 20+ variants/composites + 10 visual effects (proper nouns) + 14 guidelines with unified model, previews, categories & tags', async () => {
  const root = tempRoot()
  const app = new Application(root, { autoRebuild: false })
  const route = managementRoute({ subagents: false } as any, app)
  const server = createServer((req, res) => { void route.handler(req, res) })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const port = (server.address() as any).port

  try {
    // 1. Unified catalog returns all 5 dimensions with consistent schema
    const all = await app.studio('studio.assetsCatalog.list', {})
    assert.ok(all.total >= 60, `expected >= 60 unified assets, got ${all.total}`)
    assert.ok(all.countsByKind.theme >= 16)
    assert.ok(all.countsByKind['component-variant'] >= 10)
    assert.ok(all.countsByKind['composite-component'] >= 9)
    assert.equal(all.countsByKind['visual-effect'], 10)
    assert.ok(all.countsByKind.guideline >= 14)
    assert.ok(all.categories.length >= 8)
    assert.ok(all.tags.length >= 10)

    // Every single asset MUST have a visual preview (SVG or live-iframe), summary, category & tags
    for (const item of all.items) {
      assert.ok(item.name && item.summary && item.category, `missing metadata on ${item.id}`)
      assert.ok(Array.isArray(item.tags) && item.tags.length > 0, `missing tags on ${item.id}`)
      assert.ok(
        (item.preview.kind === 'svg' && item.preview.svg?.includes('<svg'))
        || (item.preview.kind === 'live-iframe' && item.preview.previewUrl?.includes('/kb-app/v2-component-preview')),
        `missing visual preview on ${item.id}`,
      )
    }

    // 2. Search by English proper noun (Border Beam / Liquid Glass / Bento Grid)
    const beamSearch = await app.studio('studio.assetsCatalog.list', { query: 'Border Beam' })
    assert.ok(beamSearch.items.some((i: any) => i.id === 'fx-border-beam' && i.enTerm.includes('Border Beam')))

    const bentoSearch = await app.studio('studio.assetsCatalog.list', { query: 'Bento Grid' })
    assert.ok(bentoSearch.items.some((i: any) => i.id === 'comp-bento-grid'))
    assert.ok(bentoSearch.items.some((i: any) => i.id === 'guide-bento-grid-storytelling'))

    // 3. Filter by kind + tag
    const fxOnly = await app.studio('studio.assetsCatalog.list', { kind: 'visual-effect' })
    assert.equal(fxOnly.items.length, 10)
    assert.ok(fxOnly.items.every((i: any) => i.kind === 'visual-effect' && Boolean(i.enTerm)))

    // 4. Live preview route serves visual effects cleanly
    const fxPrev = await fetch(`http://127.0.0.1:${port}/kb-app/v2-component-preview?id=fx-border-beam&theme=dark`)
    assert.equal(fxPrev.status, 200)
    const fxHtml = await fxPrev.text()
    assert.ok(fxHtml.includes('Border Beam') && fxHtml.includes('conic-gradient'))

    const bentoPrev = await fetch(`http://127.0.0.1:${port}/kb-app/v2-component-preview?id=comp-bento-grid&theme=light`)
    assert.equal(bentoPrev.status, 200)
    assert.ok((await bentoPrev.text()).includes('ks-bento'))

    // 5. Context assembler injects both composite components and visual effects (fx-*)
    const ctx = await assembleGenerationContext(app, {
      goal: '打造一个带极光背景与流光描边的 AI 产品首页',
      componentVariantIds: ['comp-bento-grid', 'fx-border-beam', 'fx-aurora-mesh'],
    })
    assert.ok(ctx.promptContext.includes('Bento Grid'))
    assert.ok(ctx.promptContext.includes('Border Beam'))
    assert.ok(ctx.promptContext.includes('Aurora Mesh Gradient'))
  } finally {
    server.close()
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
