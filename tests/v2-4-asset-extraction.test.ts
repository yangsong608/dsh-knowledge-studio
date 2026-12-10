import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'
import { extractStructuredArticle } from '../src/host/webpage.ts'
import { assembleGenerationContext } from '../src/host/generation/context-assembler.ts'

function tempRoot(prefix = 'dsh-ks-v24-') {
  return mkdtempSync(join(tmpdir(), prefix))
}

test('v2.4 extractStructuredArticle preserves headings and code blocks', () => {
  const html = `
    <html><head><title>Border Beam Guide</title></head>
    <body>
      <nav>ignore nav</nav>
      <main>
        <h1>CSS Border Beam</h1>
        <p>Use conic-gradient to animate border lights.</p>
        <h2>Core CSS</h2>
        <pre><code class="lang-css">.beam { background: conic-gradient(from 0deg, #0ea5e9, transparent); }</code></pre>
      </main>
    </body></html>
  `
  const out = extractStructuredArticle(html)
  assert.equal(out.title, 'Border Beam Guide')
  assert.ok(out.markdown.includes('# CSS Border Beam'))
  assert.ok(out.markdown.includes('## Core CSS'))
  assert.ok(out.codeBlocks.length === 1)
  assert.ok(out.codeBlocks[0]!.code.includes('conic-gradient'))
})

test('v2.4 Unified 5-dim extraction, live draft preview, refine, dedup merge/skip, AssetManager backup/restore/export/import/clear, and Design Paradigms L0 inheritance', async () => {
  const root = tempRoot()
  const skillDir = join(root, 'skills', 'demo-craft')
  mkdirSync(skillDir, { recursive: true })
  writeFileSync(
    join(skillDir, 'SKILL.md'),
    `---\nname: Demo Editorial Skill\ndescription: High-craft editorial design rules\n---\n# Editorial Rules\n- Use generous whitespace and crisp 1px borders.\n- Avoid generic neon gradients.\n`,
    'utf8',
  )

  const seenPrompts: string[] = []
  const app = new Application(root, {
    autoRebuild: false,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const prompt = opts.messages.map((m: any) => m.content.map((c: any) => c.text || '').join('')).join('\n')
            seenPrompts.push(prompt)
            if (prompt.includes('优化下面这条资产草稿')) {
              yield {
                type: 'text',
                text: JSON.stringify({
                  name: '极光旋转光束边框 (青色加强版)',
                  summary: '改为青色极光渐变光束',
                  code: {
                    html: '<div class="beam-cyan">青色极光光束</div>',
                    css: '.beam-cyan{border:2px solid #06b6d4;padding:12px;color:var(--ds-ink);}',
                  },
                }),
              }
            } else if (prompt.includes('拆解为 5 维统一设计资产草稿')) {
              yield {
                type: 'text',
                text: JSON.stringify({
                  summary: '拆解出 1 个视觉特效（与已有 Border Beam 相似）、1 个自定义主题、1 个组合组件',
                  drafts: [
                    {
                      kind: 'visual-effect',
                      name: '流光扫描边框',
                      enTerm: 'Border Beam',
                      category: '光影与边框',
                      tags: ['流光', '边框'],
                      summary: '沿卡片轮廓流动的高亮光束',
                      principles: ['使用 conic-gradient 实现流光边框'],
                      promptSpec: '使用 conic-gradient 实现流光边框',
                      code: {
                        html: '<div class="beam-v24">流光边框草稿</div>',
                        css: '.beam-v24{padding:12px;border:1px solid var(--ds-primary);color:var(--ds-ink);}',
                      },
                    },
                    {
                      kind: 'theme',
                      name: '冰川极简白',
                      enTerm: 'Glacier Minimal',
                      category: '现代极简',
                      tags: ['冰川', '极简'],
                      platform: 'web',
                      summary: '高对比冷白纸面配冰蓝色点缀',
                      tokens: { primary: '#0284c7', bg: '#f8fafc', surface: '#ffffff', ink: '#0f172a' },
                    },
                    {
                      kind: 'composite-component',
                      name: '多维指标仪表卡',
                      enTerm: 'Multi-Metric Card',
                      category: '数据概览',
                      typeId: 'kpi-overview',
                      tags: ['KPI', '卡片'],
                      summary: '含迷你趋势图与环比标签的组合 KPI 卡片',
                      promptSpec: '展示核心指标与 7 日迷你趋势',
                      code: {
                        html: '<div class="kpi-v24">月活 12.8k</div>',
                        css: '.kpi-v24{padding:10px;background:var(--ds-surface);color:var(--ds-ink);}',
                      },
                    },
                  ],
                }),
              }
            } else if (prompt.includes('核心业务流程图')) {
              yield {
                type: 'text',
                text: '# 灵境笔记（PRD）\n\n## 核心业务流程图\n```mermaid\nflowchart TD\nA[首页] --> B[详情]\n```\n\n<!-- PAGES_JSON {"pages":[{"id":"home","name":"首页","route":"/home","summary":"主视图","isPrimary":true}],"transitions":[]} -->',
              }
            } else {
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="design-rationale" content="杂志工艺高克制排版"><title>灵境笔记</title></head><body><section data-section="hero" data-section-name="首屏"><h1>灵境笔记</h1></section></body></html>',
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
    // 1. Analyze 5-dim drafts (text + multi-image support) + duplicateMatch detection
    const analyzed = await app.studio('studio.assets.analyze', {
      sourceKind: 'image',
      imagesBase64: ['data:image/png;base64,iVBORw0KGgo=', 'data:image/png;base64,iVBORw0KGgo='],
      inputText: 'Border Beam 流光边框与冰川极简主题',
    })
    assert.equal(analyzed.drafts.length, 3)
    const fxDraft = analyzed.drafts.find((d: any) => d.kind === 'visual-effect')
    assert.ok(fxDraft, 'should extract visual-effect draft')
    assert.ok(fxDraft.duplicateMatch, 'Border Beam should match existing built-in visual effect')
    assert.equal(fxDraft.duplicateMatch.existingId, 'fx-border-beam')

    // 2. Live isolated draft preview route
    const prevRes = await fetch(`http://127.0.0.1:${port}/kb-app/v2-draft-preview?id=${encodeURIComponent(fxDraft.draftId)}&theme=dark`)
    assert.equal(prevRes.status, 200)
    const prevHtml = await prevRes.text()
    assert.ok(prevHtml.includes('beam-v24') && prevHtml.includes('--ds-surface:#131b23'))

    // 3. Per-draft AI refine + refreshed preview
    const refined = await app.studio('studio.assets.refineDraft', {
      draftId: fxDraft.draftId,
      instruction: '改成青色极光渐变光束',
      draft: fxDraft,
    })
    assert.ok(refined.name.includes('青色加强版'))
    const prevRes2 = await fetch(`http://127.0.0.1:${port}/kb-app/v2-draft-preview?id=${encodeURIComponent(fxDraft.draftId)}&theme=light`)
    const prevHtml2 = await prevRes2.text()
    assert.ok(prevHtml2.includes('beam-cyan'))

    // 4. Commit with resolution: merge (override built-in fx-border-beam), create (theme), skip (composite)
    const themeDraft = analyzed.drafts.find((d: any) => d.kind === 'theme')
    const compDraft = analyzed.drafts.find((d: any) => d.kind === 'composite-component')
    refined.resolution = 'merge'
    themeDraft.resolution = 'create'
    compDraft.resolution = 'skip'

    const committed = await app.studio('studio.assets.commit', {
      drafts: [refined, themeDraft, compDraft],
      summary: analyzed.summary,
      sourceKind: 'image',
    })
    assert.equal(committed.savedVisualEffects, 1)
    assert.equal(committed.savedThemes, 1)
    assert.equal(committed.savedComponents, 0)
    assert.equal(committed.skipped, 1)

    // Verify visual-effect override persisted
    const fxList = await app.studio('studio.visualEffects.list', {})
    const overriddenFx = fxList.effects.find((e: any) => e.id === 'fx-border-beam')
    assert.ok(overriddenFx?.name.includes('青色加强版'))

    // 5. Design Paradigms: built-ins + scanLocal + save + Unified Assets 6th dim
    const paraInit = await app.studio('studio.paradigms.list', {})
    assert.ok(paraInit.paradigms.length >= 4)

    const scanned = await app.studio('studio.paradigms.scanLocal', { extraRoots: [join(root, 'skills')] })
    assert.ok(scanned.skills.some((c: any) => c.name === 'Demo Editorial Skill'))

    const savedPara = await app.studio('studio.paradigms.save', {
      name: 'Demo Editorial Skill',
      enTerm: 'Editorial Craft',
      summary: 'High-craft editorial design rules',
      skillBody: '# Editorial Rules\n- Use generous whitespace and crisp 1px borders.',
      source: { kind: 'skill-md' },
    })

    const catalog = await app.studio('studio.assetsCatalog.list', { kind: 'paradigm' })
    assert.ok(catalog.items.some((i: any) => i.id === savedPara.id))
    assert.ok(catalog.countsByKind.paradigm >= 5)

    // 6. AssetManager: backup -> export -> clearCustom -> verify cleared & built-ins intact -> restore -> import
    const bkp = await app.studio('studio.assetsAdmin.backup', { label: 'v24-test-bkp' })
    assert.ok(bkp.filename.startsWith('assets-backup-'))
    const bkpList = await app.studio('studio.assetsAdmin.listBackups', {})
    assert.ok(bkpList.backups.some((b: any) => b.filename === bkp.filename))

    const exportedRes = await app.studio('studio.assetsAdmin.export', {})
    const exported = exportedRes.bundle
    assert.ok(exported.customThemes.some((t: any) => t.name === '冰川极简白'))
    assert.ok(exported.customParadigms.some((p: any) => p.id === savedPara.id))

    const cleared = await app.studio('studio.assetsAdmin.clearCustom', { resetAlwaysOn: true })
    assert.ok(cleared.safetyBackup)
    const dsAfterClear = await app.studio('studio.designSystems.list', {})
    assert.ok(!dsAfterClear.systems.some((s: any) => s.name === '冰川极简白'))
    assert.ok(dsAfterClear.systems.some((s: any) => s.id === 'shadcn-ui'), 'built-in theme must remain')

    await app.studio('studio.assetsAdmin.restore', { filename: bkp.filename })
    const dsAfterRestore = await app.studio('studio.designSystems.list', {})
    assert.ok(dsAfterRestore.systems.some((s: any) => s.name === '冰川极简白'), 'custom theme should be restored')

    const impRes = await app.studio('studio.assetsAdmin.import', { bundle: exported, mode: 'merge' })
    assert.ok(impRes.safetyBackup)

    // 7. L0 Paradigm injection + PM -> UI -> FE inheritance + appliedAssets trace
    const assembled = await assembleGenerationContext(app, {
      goal: '做一个杂志风笔记应用',
      paradigmId: savedPara.id,
      designSystemId: 'shadcn-ui',
    })
    assert.equal(assembled.appliedAssets.paradigm?.id, savedPara.id)
    assert.ok(assembled.promptContext.includes('最高优先级方法论'))
    assert.ok(assembled.promptContext.includes('Demo Editorial Skill'))

    const prd = await app.studio('studio.v2.prd', {
      goal: '做一个杂志风笔记应用',
      platform: 'web',
      paradigmId: savedPara.id,
    })
    assert.equal(prd.paradigmId, savedPara.id)
    assert.equal(prd.appliedAssets?.paradigm?.id, savedPara.id)

    const ui = await app.studio('studio.v2.uiDesign', {
      sourcePrdId: prd.id,
      designSystemIds: ['shadcn-ui'],
      renderScreenshots: false,
    })
    assert.equal(ui.paradigmId, savedPara.id, 'UI should inherit paradigmId from PRD')
    assert.equal(ui.appliedAssets?.paradigm?.id, savedPara.id)

    const proto = await app.studio('studio.v2.prototype', {
      sourceUiDesignId: ui.id,
      renderScreenshots: false,
    })
    assert.equal(proto.paradigmId, savedPara.id, 'FE prototype should inherit paradigmId from UI')
    assert.equal(proto.appliedAssets?.paradigm?.id, savedPara.id)

    // 8. Verify v2.4 HTML shell contains new UI hooks
    const appRes = await fetch(`http://127.0.0.1:${port}/kb-app`)
    const appHtml = await appRes.text()
    assert.ok(appHtml.includes('toggle-assets-admin'))
    assert.ok(appHtml.includes('toggle-paradigm-add'))
    assert.ok(appHtml.includes('data-asset-kind="paradigm"'))
    assert.ok(appHtml.includes('ui-paradigm-select'))
    assert.ok(appHtml.includes('ui-applied-bar'))
  } finally {
    server.close()
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
