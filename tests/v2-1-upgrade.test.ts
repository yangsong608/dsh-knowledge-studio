import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'
import { parseShareInput } from '../src/host/media/media-downloader.ts'

function tempRoot() {
  return mkdtempSync(join(tmpdir(), 'dsh-ks-v21-'))
}

test('v2.1 Upgrade: multi-select clarify, PC/APP 12 SVG styles, auto-project, multi-page parallel & section swap/AI edit', async () => {
  const root = tempRoot()
  let sectionAiCalls = 0
  const app = new Application(root, {
    autoRebuild: false,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const prompt = opts.messages.map((m: any) => m.content.map((c: any) => c.text || '').join('')).join('\n')
            if (prompt.includes('澄清选择题')) {
              const isRound2 = prompt.includes('第 2 轮') || prompt.includes('已确认信息')
              yield {
                type: 'text',
                text: JSON.stringify(
                  isRound2
                    ? [
                        { id: 'q4', question: '最核心的提醒方式需要哪些？（可多选）', options: ['App 推送', '微信服务号', '短信提醒'], multiSelect: true },
                      ]
                    : [
                        { id: 'q1', question: '这个打卡 App 主要面向哪些人群？（可多选）', options: ['自律上班族', '考研/考公学生', '健身人群'], multiSelect: true },
                        { id: 'q2', question: '需要哪些核心激励机制？（可多选）', options: ['连续打卡勋章', '好友排行榜', '周度复盘报告'], multiSelect: true },
                      ],
                ),
              }
            } else if (prompt.includes('产品总监')) {
              yield {
                type: 'text',
                text: [
                  '# 每日习惯打卡 App PRD',
                  '',
                  '## 核心业务流程图',
                  '```mermaid',
                  'flowchart TD',
                  '  A[打开今日打卡] --> B{是否已完成}',
                  '  B -->|否| C[点击完成打卡]',
                  '  B -->|是| D[查看连续勋章]',
                  '```',
                  '',
                  '## 信息架构与页面清单',
                  '| 页面 | 目标 | 核心模块 |',
                  '|---|---|---|',
                  '| 今日打卡首页 | 展示今日任务并快速打卡 | 顶部问候 / 任务卡片 / 底部导航 |',
                  '| 统计复盘页 | 查看周/月趋势 | 日历热力图 / 勋章墙 |',
                  '| 个人设置页 | 管理提醒与主题 | 提醒开关 / 账号信息 |',
                  '',
                  '<!-- PAGES_JSON',
                  JSON.stringify({
                    pages: [
                      { id: 'home', name: '今日打卡首页', role: 'primary', description: '每日任务列表与一键打卡' },
                      { id: 'stats', name: '统计复盘页', role: 'secondary', description: '连续天数与热力图' },
                      { id: 'profile', name: '个人设置页', role: 'secondary', description: '通知提醒与主题设置' },
                    ],
                    transitions: [
                      { from: 'home', to: 'stats', trigger: '底部 Tab：统计' },
                      { from: 'home', to: 'profile', trigger: '底部 Tab：我的' },
                      { from: 'stats', to: 'home', trigger: '底部 Tab：今日' },
                    ],
                  }),
                  '-->',
                ].join('\n'),
              }
            } else if (prompt.includes('局部组件替换/修改')) {
              sectionAiCalls++
              const isAi = prompt.includes('渐变色连续天数')
              yield {
                type: 'text',
                text: isAi
                  ? '<section data-section="stats-grid" data-section-name="数据概览"><h2>AI 重绘后的渐变统计卡片</h2><div class="kpi">连续 21 天</div></section>'
                  : '<section data-section="stats-grid" data-section-name="数据概览"><div class="swapped-preset">已替换为内置组件样式</div></section>',
              }
            } else if (prompt.includes('当前子页面') || prompt.includes('请针对页面「') || prompt.includes('UI 视觉总监')) {
              const pageMatch = prompt.match(/当前子页面[：:]\s*([^（\n]+)/) || prompt.match(/请针对页面「([^」]+)」/)
              const pageTitle = pageMatch ? pageMatch[1].trim() : '今日打卡首页'
              yield {
                type: 'text',
                text: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="design-rationale" content="清新生动移动端风格"><title>${pageTitle}</title></head><body><header data-section="hero" data-section-name="顶部导航"><h1>${pageTitle}</h1></header><section data-section="stats-grid" data-section-name="数据概览"><div>原始指标卡</div></section><section data-section="main-list" data-section-name="主体内容"><ul><li>早起喝水</li></ul></section></body></html>`,
              }
            } else {
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>习惯打卡多页 DEMO</title></head><body><nav data-section="nav" data-section-name="底部导航"><button data-nav-to="home">今日</button><button data-nav-to="stats">统计</button></nav><main data-section="content" data-section-name="主内容"><section data-page="home"><h1>今日打卡首页</h1></section><section data-page="stats" hidden><h1>统计复盘页</h1></section></main></body></html>',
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
    // 1. Design systems: 6 PC + 6 APP with SVG thumbnails + component swaps
    const dsRes = await app.studio('studio.designSystems.list', {})
    const pcSystems = dsRes.systems.filter((s: any) => s.platform === 'web')
    const appSystems = dsRes.systems.filter((s: any) => s.platform === 'mobile')
    assert.ok(pcSystems.length >= 8, 'should have >=8 PC design systems')
    assert.ok(appSystems.length >= 8, 'should have >=8 APP design systems')
    for (const sys of dsRes.systems) {
      assert.ok(typeof sys.previewSvg === 'string' && sys.previewSvg.includes('<svg'), `missing previewSvg on ${sys.id}`)
    }
    assert.ok(Array.isArray(dsRes.swaps) && dsRes.swaps.length >= 6, 'should include built-in component swaps')

    const swapsRes = await app.studio('studio.designSystems.swaps', {})
    assert.ok(Array.isArray(swapsRes.swaps) && swapsRes.swaps.length >= 6)

    // 2. PM multi-select & multi-round clarify
    const r1 = await app.studio('studio.v2.clarify', { goal: '做一个每日习惯打卡 App', platform: 'mobile', round: 1 })
    assert.equal(r1.questions.length, 2)
    assert.equal(r1.questions[0].multiSelect, true)
    assert.equal(r1.round, 1)

    const r2 = await app.studio('studio.v2.clarify', {
      goal: '做一个每日习惯打卡 App',
      platform: 'mobile',
      round: 2,
      previousQA: [
        { question: r1.questions[0].question, answers: ['自律上班族', '健身人群'], answer: '自律上班族、健身人群' },
      ],
    })
    assert.equal(r2.questions.length, 1)
    assert.equal(r2.round, 2)

    // 3. Auto-project creation when project is omitted on PRD
    const prd = await app.studio('studio.v2.prd', {
      goal: '做一个每日习惯打卡 App',
      platform: 'mobile',
      mode: 'standard',
      clarifications: [
        { question: r1.questions[0].question, answers: ['自律上班族', '健身人群'], answer: '自律上班族、健身人群' },
        { question: r2.questions[0].question, answers: ['App 推送'], answer: 'App 推送' },
      ],
    })
    assert.equal(prd.kind, 'prd')
    assert.equal(prd.platform, 'mobile')
    assert.ok(prd.projectId && prd.projectId.startsWith('proj-'), `expected auto-created projectId, got ${prd.projectId}`)
    assert.equal(prd.pages.length, 3)
    assert.equal(prd.transitions.length, 3)

    // Edit page list on PRD
    const updatedPrd = await app.studio('studio.v2.updatePages', {
      id: prd.id,
      pages: [
        ...prd.pages,
        { id: 'badges', name: '勋章详情页', role: 'secondary', description: '展示已解锁勋章' },
      ],
      transitions: [
        ...prd.transitions,
        { from: 'stats', to: 'badges', trigger: '点击勋章墙' },
      ],
    })
    assert.equal(updatedPrd.pages.length, 4)
    assert.equal(updatedPrd.transitions.length, 4)

    // 4. UI Design: APP 2-variant comparison -> finalize -> parallel generate remaining pages -> revise single page
    const ui = await app.studio('studio.v2.uiDesign', {
      sourcePrdId: prd.id,
      platform: 'mobile',
      designSystemIds: [appSystems[0].id, appSystems[1].id],
      renderScreenshots: false,
    })
    assert.equal(ui.kind, 'ui-design')
    assert.equal(ui.platform, 'mobile')
    assert.equal(ui.projectId, prd.projectId)
    assert.equal(ui.revisions[0].variants.length, 2, 'APP should support 2-variant comparison')

    const chosenVariantId = ui.revisions[0].variants[0].id
    await app.studio('studio.v2.finalizeUi', { id: ui.id, variantId: chosenVariantId })

    // Parallel generate remaining pages (stats, profile, badges)
    const uiWithPages = await app.studio('studio.v2.generatePages', {
      id: ui.id,
      variantId: chosenVariantId,
      concurrency: 2,
      renderScreenshots: false,
    })
    const draftList = Object.values(uiWithPages.revisions.at(-1).pageDrafts || {}) as any[]
    assert.equal(draftList.length, 4)
    assert.ok(draftList.every((p: any) => p.html && p.html.includes('data-section="stats-grid"')))

    // Revise a single secondary page independently
    const uiSingleRevised = await app.studio('studio.v2.revisePage', {
      id: ui.id,
      pageId: 'stats',
      instruction: '增加周对比柱状图',
    })
    const statsDraft = uiSingleRevised.revisions.at(-1).pageDrafts['stats']
    assert.ok(statsDraft && statsDraft.html.includes('统计复盘页'))
    assert.equal(statsDraft.revision, 2)

    // 5. Section swap (built-in preset) & Section AI edit
    const callsBeforeSwap = sectionAiCalls
    const uiSwapped = await app.studio('studio.v2.reviseSection', {
      id: ui.id,
      pageId: 'home',
      sectionId: 'stats-grid',
      mode: 'swap',
      swapPresetId: swapsRes.swaps[0].id,
    })
    assert.equal(sectionAiCalls, callsBeforeSwap + 1, 'component swap adapts preset via surgical section edit')
    const homeAfterSwap = uiSwapped.revisions.at(-1).pageDrafts['home']
    assert.ok(homeAfterSwap.html.includes('已替换为内置组件样式') && !homeAfterSwap.html.includes('原始指标卡'))
    assert.ok(homeAfterSwap.html.includes('data-section="hero"'), 'other sections must stay intact')

    const uiAiSection = await app.studio('studio.v2.reviseSection', {
      id: ui.id,
      pageId: 'home',
      sectionId: 'stats-grid',
      mode: 'ai',
      instruction: '改成渐变色连续天数卡片',
    })
    assert.equal(sectionAiCalls, callsBeforeSwap + 2)
    const homeAfterAi = uiAiSection.revisions.at(-1).pageDrafts['home']
    assert.ok(homeAfterAi.html.includes('AI 重绘后的渐变统计卡片'))
    assert.ok(homeAfterAi.html.includes('data-section="main-list"'), 'untouched sections must stay intact')

    // 6. Multi-page Frontend DEMO
    const proto = await app.studio('studio.v2.prototype', {
      sourceUiDesignId: ui.id,
      sourceVariantId: chosenVariantId,
      renderScreenshots: false,
    })
    assert.equal(proto.kind, 'prototype')
    assert.equal(proto.projectId, prd.projectId)
    assert.equal(proto.platform, 'mobile')

    // 7. Projects overview aggregates everything under the auto-created project
    const overview = await app.studio('studio.projects.overview', {})
    assert.ok(overview.projects.length >= 1)
    const proj = overview.projects.find((p: any) => p.id === prd.projectId)
    assert.ok(proj, 'auto-created project should appear in overview')
    assert.equal(proj.prds.length, 1)
    assert.equal(proj.uiDesigns.length, 1)
    assert.equal(proj.prototypes.length, 1)
    assert.equal(proj.pages.length, 4)
    assert.equal(proj.transitions.length, 4)

    // 8. HTTP routes: /kb-app/flowchart.js & /kb-app/v2-artifact-html?page=... with section picker injected
    const fcRes = await fetch(`http://127.0.0.1:${port}/kb-app/flowchart.js`)
    assert.equal(fcRes.status, 200)
    const fcJs = await fcRes.text()
    assert.ok(fcJs.includes('renderFlowchartSvg'))

    const pageHtmlRes = await fetch(`http://127.0.0.1:${port}/kb-app/v2-artifact-html?id=${ui.id}&page=stats`)
    assert.equal(pageHtmlRes.status, 200)
    const pageHtml = await pageHtmlRes.text()
    assert.ok(pageHtml.includes('统计复盘页'))
    assert.ok(pageHtml.includes('data-ks-picker="1"'), 'should inject section picker bridge script')

    // 9. Workbench HTML includes v2.1 UI elements
    const appRes = await fetch(`http://127.0.0.1:${port}/kb-app`)
    assert.equal(appRes.status, 200)
    const appHtml = await appRes.text()
    assert.ok(appHtml.includes('data-view="projects"'))
    assert.ok(appHtml.includes('/kb-app/flowchart.js'))
    assert.ok(appHtml.includes('ui-pick-section-btn'))
    assert.ok(appHtml.includes('ui-gen-rest-pages'))
    assert.ok(appHtml.includes('data-asset-kind="component-variant"'))

    // 10. Custom component library CRUD
    const savedComp = await app.studio('studio.designSystems.saveSwap', {
      label: '磁吸悬停按钮组',
      category: '创意动效',
      instruction: '鼠标靠近产生磁吸微位移与光晕边框',
    })
    assert.ok(savedComp.id.startsWith('comp-'))
    const swapsAfterAdd = await app.studio('studio.designSystems.swaps', {})
    assert.ok(swapsAfterAdd.swaps.some((s: any) => s.id === savedComp.id))
    const delComp = await app.studio('studio.designSystems.deleteSwap', { id: savedComp.id })
    assert.equal(delComp.deleted, true)

    // 11. Douyin share text parsing
    const parsedShare = parseShareInput('4.89 复制打开抖音，看看【叨叨AI的作品】提升AI审美！5种创意交互动效 高级审美不只体现在... https://v.douyin.com/LMqWJDNv7q0/ :2pm 10/22 ufb:/ j@P.Xm')
    assert.equal(parsedShare.platform, 'douyin')
    assert.equal(parsedShare.url, 'https://v.douyin.com/LMqWJDNv7q0/')
    assert.equal(parsedShare.accountHint, '叨叨AI')
    assert.ok(parsedShare.titleHint.includes('5种创意交互动效'))

    // 12. Project deletion removes project from overview & clears active project
    const delProj = await app.studio('studio.projects.delete', { id: prd.projectId })
    assert.equal(delProj.deleted, true)
    const overviewAfterDel = await app.studio('studio.projects.overview', {})
    assert.ok(!overviewAfterDel.projects.some((p: any) => p.id === prd.projectId))
  } finally {
    server.close()
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
