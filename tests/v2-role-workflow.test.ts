import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { managementRoute } from '../src/host/routes.ts'

function tempRoot() {
  return mkdtempSync(join(tmpdir(), 'dsh-ks-v2-roles-'))
}

test('3-Role Guided Pipeline: PM clarify+PRD -> UI 2-variant comparison+finalize -> FE interactive DEMO+React export', async () => {
  const root = tempRoot()
  let reactCalls = 0
  const app = new Application(root, {
    autoRebuild: false,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const prompt = opts.messages.map((m: any) => m.content.map((c: any) => c.text || '').join('')).join('\n')
            if (prompt.includes('澄清选择题')) {
              yield {
                type: 'text',
                text: JSON.stringify([
                  { id: 'q1', question: '这个优惠券系统主要给谁用？', options: ['电商运营人员', '门店店长', '财务审核'] },
                  { id: 'q2', question: '最核心的操作是什么？', options: ['新建满减券与一键下架', '查看核销报表', '批量导入券码'] },
                  { id: 'q3', question: '主要在什么设备使用？', options: ['电脑网页端', '手机端'] },
                ]),
              }
            } else if (prompt.includes('产品总监')) {
              assert.ok(prompt.includes('电商运营人员'))
              yield {
                type: 'text',
                text: '# 活动优惠券管理系统 PRD\n\n## 核心业务流程图\n```mermaid\nflowchart TD\n  A[创建满减券] --> B[投放] --> C[一键下架]\n```\n\n## 信息架构与页面清单\n- 优惠券列表 / 新建满减券弹窗',
              }
            } else if (prompt.includes('UI 视觉总监') || prompt.includes('UI 视觉微调意见')) {
              const isAnt = prompt.includes('Ant Design 5')
              yield {
                type: 'text',
                text: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="design-rationale" content="${isAnt ? '企业蓝高密度中后台布局' : '极简中性留白布局'}"><title>优惠券管理视觉稿</title></head><body><h1>${isAnt ? 'AntD 视觉稿' : 'shadcn 视觉稿'}</h1></body></html>`,
              }
            } else if (prompt.includes('React + TypeScript + Tailwind')) {
              reactCalls++
              yield {
                type: 'text',
                text: '```tsx\nimport React, { useState } from "react"\nexport default function PrototypePage() {\n  const [q, setQ] = useState("")\n  return <div className="p-6"><input value={q} onChange={e => setQ(e.target.value)} /></div>\n}\n```',
              }
            } else {
              assert.ok(prompt.includes('承接的 UI 视觉定稿'))
              assert.ok(prompt.includes('承接的产品 PRD'))
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>优惠券管理交互 DEMO</title></head><body><main><h1>优惠券管理 DEMO</h1><input id="search"><button id="create">新建满减券</button></main></body></html>',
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
    // Role 1: PM clarify -> PRD
    const clarify = await app.studio('studio.v2.clarify', { goal: '做一个活动优惠券管理系统' })
    assert.equal(clarify.questions.length, 3)

    const prd = await app.studio('studio.v2.prd', {
      goal: '做一个活动优惠券管理系统',
      mode: 'standard',
      clarifications: [
        { question: clarify.questions[0].question, answer: '电商运营人员' },
        { question: clarify.questions[1].question, answer: '新建满减券与一键下架' },
      ],
    })
    assert.equal(prd.kind, 'prd')
    assert.ok(prd.revisions[0].content.includes('活动优惠券管理系统 PRD'))

    // Role 2: UI Designer 2-variant comparison -> revise variant -> finalize
    const ui = await app.studio('studio.v2.uiDesign', {
      sourcePrdId: prd.id,
      designSystemIds: ['shadcn-ui', 'ant-design-5'],
      renderScreenshots: false,
    })
    assert.equal(ui.kind, 'ui-design')
    assert.equal(ui.revisions[0].variants.length, 2)
    assert.equal(ui.finalizedVariantId, null)

    const v2Id = ui.revisions[0].variants[1].id
    const uiHtmlRes = await fetch(`http://127.0.0.1:${port}/kb-app/v2-artifact-html?id=${ui.id}&revision=1&variant=${v2Id}`)
    assert.equal(uiHtmlRes.status, 200)
    const uiHtml = await uiHtmlRes.text()
    assert.ok(uiHtml.includes('AntD 视觉稿'))

    const uiRevised = await app.studio('studio.v2.revise', {
      id: ui.id,
      variantId: v2Id,
      instruction: '把主按钮改成深蓝色',
      renderScreenshots: false,
    })
    assert.equal(uiRevised.currentRevision, 2)

    const finalized = await app.studio('studio.v2.finalizeUi', { id: ui.id, variantId: v2Id })
    assert.equal(finalized.finalizedVariantId, v2Id)

    // Role 3: Frontend Developer inherits finalized UI + PRD -> interactive DEMO -> export React TSX (cached)
    const proto = await app.studio('studio.v2.prototype', {
      sourceUiDesignId: ui.id,
      sourceVariantId: v2Id,
      interactionNotes: '点击新建弹出抽屉表单',
      renderScreenshots: false,
    })
    assert.equal(proto.kind, 'prototype')
    assert.equal(proto.sourcePrdId, prd.id)
    assert.equal(proto.sourceUiDesignId, ui.id)

    const react1 = await app.studio('studio.v2.exportReact', { id: proto.id })
    assert.ok(react1.filename.endsWith('.tsx'))
    assert.ok(react1.code.includes('export default function PrototypePage'))
    assert.equal(reactCalls, 1)

    // Second call hits cache without re-invoking LLM
    const react2 = await app.studio('studio.v2.exportReact', { id: proto.id })
    assert.equal(react2.code, react1.code)
    assert.equal(reactCalls, 1)

    // Verify 3-role pipeline UI shell
    const pageRes = await fetch(`http://127.0.0.1:${port}/kb-app`)
    assert.equal(pageRes.status, 200)
    const pageHtml = await pageRes.text()
    assert.ok(pageHtml.includes('产品经理'))
    assert.ok(pageHtml.includes('UI 设计'))
    assert.ok(pageHtml.includes('前端开发'))
  } finally {
    server.close()
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
