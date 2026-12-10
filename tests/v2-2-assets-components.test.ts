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
  return mkdtempSync(join(tmpdir(), 'dsh-ks-v22-'))
}

test('v2.2 Multi-dim Assets Hub: creative fusion components, live preview, GitHub guidelines L1 always-on, unified AI asset classifier & code-driven swap', async () => {
  const root = tempRoot()
  let lastCodePrompt = ''
  const app = new Application(root, {
    autoRebuild: false,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const prompt = opts.messages.map((m: any) => m.content.map((c: any) => c.text || '').join('')).join('\n')
            if (prompt.includes('拆解为 5 维统一设计资产草稿')) {
              yield {
                type: 'text',
                text: JSON.stringify({
                  summary: '拆解出 1 个爬山路径组件变体 + 1 条动效规范 + 1 套森系主题',
                  drafts: [
                    {
                      kind: 'component-variant',
                      name: '森系爬山打卡轨',
                      enTerm: 'Forest Mountain Path',
                      category: '时间线',
                      tags: ['爬山路径', '森系'],
                      summary: '蜿蜒登山路径 + 森林徽章',
                      componentPayload: {
                        typeId: 'timeline-progress',
                        styleSignature: '蜿蜒登山路径 + 森林徽章',
                        adaptInstruction: '使用蜿蜒 SVG 路径展示习惯打卡进度',
                        code: { html: '<div class="forest-mt">爬山轨</div>', css: '.forest-mt{color:var(--ds-ink)}' },
                      },
                    },
                    {
                      kind: 'guideline',
                      name: '游戏化路径激励原则',
                      enTerm: 'Gamified Progress Path',
                      category: '创意组件',
                      tags: ['游戏化', '路径'],
                      summary: '用视觉化的登山路径替代平铺数字进度条',
                      guidelinePayload: {
                        principles: ['节点配 SVG 徽章', '当前节点带呼吸光晕'],
                      },
                    },
                    {
                      kind: 'theme',
                      name: '森系治愈风',
                      enTerm: 'Sage Healing',
                      category: '移动原生',
                      tags: ['森系', '治愈'],
                      summary: '低饱和鼠尾草绿配暖白纸面',
                      themePayload: {
                        platform: 'mobile',
                        styleKeywords: ['森系', '治愈'],
                      },
                    },
                  ],
                }),
              }
            } else if (prompt.includes('局部组件替换/修改')) {
              lastCodePrompt = prompt
              yield {
                type: 'text',
                text: '<section data-section="progress" data-section-name="进度轨迹" data-component-type="timeline-progress"><div class="ks-mountain">已融合爬山路径时间线</div></section>',
              }
            } else if (prompt.includes('全页同类组件统一换肤')) {
              lastCodePrompt = prompt
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>换肤后页面</title></head><body><section data-section="progress" data-section-name="进度轨迹"><button class="ep-b p">Element Plus 按钮</button></section></body></html>',
              }
            } else {
              lastCodePrompt = prompt
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="design-rationale" content="爬山路径+矢量图标"><title>打卡 App</title></head><body><section data-section="progress" data-section-name="进度轨迹" data-component-type="timeline-progress"><div>旧进度条</div></section></body></html>',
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
    // 1. Creative fusion component library (types + 15+ built-in variants including mountain timeline & 5 motion effects)
    const compList = await app.studio('studio.componentsV2.list', {})
    assert.ok(compList.types.length >= 7)
    assert.ok(compList.variants.length >= 14)
    assert.ok(compList.variants.some((v: any) => v.id === 'timeline-mountain-path' && v.themeMode === 'adaptive'))
    assert.ok(compList.variants.some((v: any) => v.id === 'anim-liquid-selection'))
    assert.ok(compList.variants.some((v: any) => v.id === 'anim-contact-prints'))

    // Live sandboxed component preview route under light & dark theme
    const prevLight = await fetch(`http://127.0.0.1:${port}/kb-app/v2-component-preview?id=timeline-mountain-path&theme=light`)
    assert.equal(prevLight.status, 200)
    const prevLightHtml = await prevLight.text()
    assert.ok(prevLightHtml.includes('ks-mountain') && prevLightHtml.includes('--ds-surface:#ffffff'))

    const prevDark = await fetch(`http://127.0.0.1:${port}/kb-app/v2-component-preview?id=timeline-mountain-path&theme=dark`)
    assert.equal(prevDark.status, 200)
    const prevDarkHtml = await prevDark.text()
    assert.ok(prevDarkHtml.includes('--ds-surface:#131b23'))

    // 2. GitHub-sourced Design Guidelines seed library + L1 Always-On toggle + context injection
    const gList = await app.studio('studio.guidelines.list', {})
    assert.ok(gList.guidelines.length >= 14)
    const defaultAlways = gList.guidelines.filter((g: any) => g.alwaysOn)
    assert.equal(defaultAlways.length, 3)

    // Toggle a 4th guideline to alwaysOn
    await app.studio('studio.guidelines.toggle', { id: 'guide-microinteractions-motion', alwaysOn: true })
    const assembled = await assembleGenerationContext(app, {
      goal: '做一个每日习惯打卡 App，融入爬山路径时间线',
      componentVariantIds: ['timeline-mountain-path'],
    })
    assert.ok(assembled.alwaysOnGuidelineIds.includes('guide-visual-hierarchy'))
    assert.ok(assembled.alwaysOnGuidelineIds.includes('guide-microinteractions-motion'))
    assert.ok(assembled.promptContext.includes('常驻专业设计法则'))
    assert.ok(assembled.promptContext.includes('爬山路径打卡时间线'))
    assert.ok(assembled.promptContext.includes('ks-mountain'))

    // 3. Unified AI Multi-dimensional Asset Classifier + Commit
    const drafts = await app.studio('studio.assets.analyze', {
      sourceKind: 'text',
      inputText: '多邻国风格的爬山路径打卡动效：用蜿蜒登山路径展示连续打卡，节点带徽章和呼吸光环，配色采用森系鼠尾草绿。',
    })
    assert.equal(drafts.drafts.length, 3)

    const committed = await app.studio('studio.assets.commit', { drafts: drafts.drafts, summary: drafts.summary, sourceKind: 'text' })
    assert.equal(committed.savedComponents, 1)
    assert.equal(committed.savedGuidelines, 1)
    assert.equal(committed.savedThemes, 1)

    const compAfterCommit = await app.studio('studio.componentsV2.list', {})
    assert.ok(compAfterCommit.variants.some((v: any) => v.name === '森系爬山打卡轨'))

    // 4. UI generation with pre-picked creative component + surgical code-driven swap (section & page-type)
    const ui = await app.studio('studio.v2.uiDesign', {
      goal: '做一个每日习惯打卡 App',
      platform: 'mobile',
      designSystemIds: ['apple-hig-mobile'],
      componentVariantIds: ['timeline-mountain-path'],
      renderScreenshots: false,
    })
    assert.ok(lastCodePrompt.includes('ks-mountain'), 'pre-picked creative component code should be injected')

    const swappedSec = await app.studio('studio.v2.reviseSection', {
      id: ui.id,
      sectionId: 'progress',
      sectionName: '进度轨迹',
      mode: 'swap',
      componentVariantId: 'timeline-mountain-path',
      scope: 'section',
    })
    assert.ok(lastCodePrompt.includes('参考 HTML 骨架') && lastCodePrompt.includes('ks-mountain'))
    assert.ok(swappedSec.revisions.at(-1).variants[0].html.includes('已融合爬山路径时间线'))

    const swappedPageType = await app.studio('studio.v2.reviseSection', {
      id: ui.id,
      sectionId: 'progress',
      sectionName: '进度轨迹',
      mode: 'swap',
      componentVariantId: 'atom-element-plus',
      scope: 'page-type',
    })
    assert.ok(lastCodePrompt.includes('全页同类组件统一换肤'))
    assert.ok(swappedPageType.revisions.at(-1).variants[0].html.includes('Element Plus 按钮'))

    // 5. Verify v2.2 Assets Hub HTML elements
    const appRes = await fetch(`http://127.0.0.1:${port}/kb-app`)
    assert.equal(appRes.status, 200)
    const appHtml = await appRes.text()
    assert.ok(appHtml.includes('📚 资产库'))
    assert.ok(appHtml.includes('ui-live-picker'))
    assert.ok(appHtml.includes('asset-drafts-box'))
    assert.ok(appHtml.includes('toggle-gh-discover'))
  } finally {
    server.close()
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
