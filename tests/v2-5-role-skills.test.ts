import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Application } from '../src/host/application.ts'
import { assembleGenerationContext } from '../src/host/generation/context-assembler.ts'

function tempRoot(prefix = 'dsh-ks-v25-') {
  return mkdtempSync(join(tmpdir(), prefix))
}

test('v2.5 Role-scoped Skills (PM/UI/FE), L1 guideline isolation, PRD Skill Audit, GitHub SSRF guard, JobTracker & Promise.allSettled fault-tolerant UI/Pages generation', async () => {
  const root = tempRoot()
  let failAntDesignOnce = true
  let failDetailPageOnce = true
  let lastClarifyPrompt = ''
  let lastRevisePrompt = ''

  const app = new Application(root, {
    autoRebuild: false,
    getDshLlm: () => ({
      async prepareCall() {
        return {
          config: {},
          async *stream(opts: any) {
            const prompt = opts.messages.map((m: any) => m.content.map((c: any) => c.text || '').join('')).join('\n')
            if (prompt.includes('高含金量澄清选择题')) {
              lastClarifyPrompt = prompt
              yield {
                type: 'text',
                text: JSON.stringify([
                  { id: 'q1', question: '审批状态流转需要哪些节点？', options: ['草稿', '待审核', '已生效', '已驳回'] },
                ]),
              }
            } else if (prompt.includes('审查这份 PRD 的完整度')) {
              yield {
                type: 'text',
                text: JSON.stringify({
                  score: 76,
                  summary: '缺少 Non-Goals 与权限不足异常态说明',
                  gaps: [
                    { dimension: '范围边界', severity: 'high', issue: '未明确 Non-Goals', suggestion: '补充本期不做移动端适配与外部 SSO' },
                  ],
                }),
              }
            } else if (prompt.includes('必须补齐的缺口清单')) {
              yield {
                type: 'text',
                text: '# 审批中台（PRD v2 补全版）\n\n## 目标与范围边界（Goals & Non-Goals）\n- Non-Goals：本期不做外部 SSO\n\n<!-- PAGES_JSON {"pages":[{"id":"home","name":"工作台","route":"/home","summary":"主视图","isPrimary":true},{"id":"list","name":"审批列表","route":"/list","summary":"列表页"},{"id":"detail","name":"审批详情","route":"/detail","summary":"详情页"}],"transitions":[{"from":"home","to":"list","trigger":"进入列表"}]} -->',
              }
            } else if (prompt.includes('在保留原 PRD 有效结构')) {
              lastRevisePrompt = prompt
              yield { type: 'text', text: '# 审批中台（PRD 修订版）\n\n已补充导出权限。' }
            } else if (prompt.includes('撰写一份高密度中文 Markdown PRD')) {
              yield {
                type: 'text',
                text: '# 审批中台（PRD）\n\n## 目标与范围边界（Goals & Non-Goals）\n- Goals：RBAC 审批闭环\n\n<!-- PAGES_JSON {"pages":[{"id":"home","name":"工作台","route":"/home","summary":"主视图","isPrimary":true},{"id":"list","name":"审批列表","route":"/list","summary":"列表页"},{"id":"detail","name":"审批详情","route":"/detail","summary":"详情页"}],"transitions":[{"from":"home","to":"list","trigger":"进入列表"}]} -->',
              }
            } else if (prompt.includes('Ant Design') && failAntDesignOnce) {
              failAntDesignOnce = false
              throw new Error('模拟上游限流 429')
            } else if (prompt.includes('当前子页面：审批详情') && failDetailPageOnce) {
              failDetailPageOnce = false
              throw new Error('模拟详情页生成超时')
            } else {
              yield {
                type: 'text',
                text: '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="design-rationale" content="清晰高效中台"><title>审批中台</title></head><body><section data-section="main" data-section-name="主区"><h1>审批中台</h1></section></body></html>',
              }
            }
          },
        }
      },
    }),
  })

  try {
    // 1. 10 built-in skills across PM (4) / UI (4) / FE (2) + role filtering
    const allSkills = await app.studio('studio.paradigms.list', {})
    assert.ok(allSkills.paradigms.length >= 10)
    const pmSkills = await app.studio('studio.paradigms.list', { role: 'pm' })
    const uiSkills = await app.studio('studio.paradigms.list', { role: 'ui' })
    const feSkills = await app.studio('studio.paradigms.list', { role: 'fe' })
    assert.ok(pmSkills.paradigms.some((p: any) => p.id === 'pm-rigorous-prd'))
    assert.ok(!pmSkills.paradigms.some((p: any) => p.id === 'paradigm-linear-dark'), 'UI skill should not appear in PM list')
    assert.ok(uiSkills.paradigms.some((p: any) => p.id === 'paradigm-linear-dark'))
    assert.ok(!uiSkills.paradigms.some((p: any) => p.id === 'pm-rigorous-prd'), 'PM skill should not appear in UI list')
    assert.ok(feSkills.paradigms.some((p: any) => p.id === 'fe-interactive-craft'))

    // 2. L1 visual guidelines do NOT pollute PM context, while still applying to UI
    const pmCtx = await assembleGenerationContext(app, { goal: '做一个审批中台', role: 'pm', paradigmId: 'pm-enterprise-workflow' })
    assert.equal(pmCtx.alwaysOnGuidelineIds.length, 0, 'Visual L1 guidelines must not pollute PM context')
    assert.equal(pmCtx.appliedAssets.paradigm?.id, 'pm-enterprise-workflow')
    const uiCtx = await assembleGenerationContext(app, { goal: '做一个审批中台', role: 'ui', designSystemId: 'shadcn-ui' })
    assert.ok(uiCtx.alwaysOnGuidelineIds.length >= 3, 'Visual L1 guidelines must remain active for UI')

    // 3. GitHub import SSRF guard
    await assert.rejects(
      () => app.studio('studio.paradigms.importGithub', { url: 'http://127.0.0.1:8080/secret', role: 'pm' }),
      /DISALLOWED_HOST/,
    )

    // 4. PM Clarify + PRD + Revise + Audit (autoApply: false & true)
    const clarify = await app.studio('studio.v2.clarify', {
      goal: '做一个企业审批中台',
      platform: 'web',
      paradigmId: 'pm-enterprise-workflow',
    })
    assert.ok(clarify.questions.length >= 1)
    assert.ok(lastClarifyPrompt.includes('B 端复杂后台与工作流建模'), 'PM Skill must drive clarify questions')

    // Generating a new PRD must ALWAYS create & activate a dedicated project even when another project was active
    const existingProj = app.flow.project('create', {
      id: 'legacy-proj',
      positioning: '旧项目',
      audience: '内部人员',
      constraints: { platform: 'desktop', entries: 3, hard: [], preferences: [] },
    })
    app.activateProject(existingProj.id)

    const prd = await app.studio('studio.v2.prd', {
      goal: '做一个企业审批中台',
      platform: 'web',
      paradigmId: 'pm-enterprise-workflow',
      jobId: 'job-prd-test',
    }, existingProj.id)
    assert.equal(prd.paradigmId, 'pm-enterprise-workflow')
    assert.ok(prd.autoCreatedProjectId && prd.projectId !== existingProj.id, 'New PRD must always create its own project')
    assert.equal(app.selectedProject, prd.projectId, 'New PRD project must be auto-activated')
    const prdJob = await app.studio('studio.v2.jobStatus', { jobId: 'job-prd-test' })
    assert.equal(prdJob.job.status, 'done')
    assert.equal(prdJob.job.percent, 100)

    const revisedPrd = await app.studio('studio.v2.revise', { id: prd.id, instruction: '补充导出权限' })
    assert.equal(revisedPrd.currentRevision, 2)
    assert.ok(lastRevisePrompt.includes('B 端复杂后台与工作流建模'), 'Revise must retain PM Skill')

    const auditOnly = await app.studio('studio.v2.auditPrd', { id: prd.id, autoApply: false })
    assert.equal(auditOnly.audit.score, 76)
    assert.equal(auditOnly.audit.gaps.length, 1)

    const auditApplied = await app.studio('studio.v2.auditPrd', { id: prd.id, autoApply: true })
    assert.equal(auditApplied.record.currentRevision, 3)
    assert.ok(auditApplied.record.revisions.at(-1).content.includes('补全版'))

    // 5. Role-safe isolation: UI must NOT inherit PM-only skill from PRD; UI partial failure preserves successful variant!
    const ui = await app.studio('studio.v2.uiDesign', {
      sourcePrdId: prd.id,
      designSystemIds: ['shadcn-ui', 'ant-design-5'],
      jobId: 'job-ui-partial',
      renderScreenshots: false,
    })
    assert.equal(ui.paradigmId, null, 'UI must NOT inherit PM-only skill from PRD')
    const uiRev = ui.revisions.at(-1)
    assert.equal(uiRev.variants.length, 1, 'Successful variant must be preserved even when 2nd variant fails')
    assert.equal(uiRev.failedVariants.length, 1, 'Failed variant must be recorded for retry')
    assert.equal(uiRev.failedVariants[0].designSystemId, 'ant-design-5')

    const uiJob = await app.studio('studio.v2.jobStatus', { jobId: 'job-ui-partial' })
    assert.equal(uiJob.job.status, 'partial')

    // 6. Retry single failed UI variant -> merged into variants[] & cleared from failedVariants
    const uiRetried = await app.studio('studio.v2.retryUiVariant', {
      id: ui.id,
      designSystemId: 'ant-design-5',
      jobId: 'job-ui-retry',
      renderScreenshots: false,
    })
    assert.equal(uiRetried.revisions.at(-1).variants.length, 2)
    assert.equal(uiRetried.revisions.at(-1).failedVariants.length, 0)

    // 7. Multi-page generation partial failure: page 'list' persists even when page 'detail' fails -> retry only 'detail'
    const pagesPartial = await app.studio('studio.v2.generatePages', {
      id: ui.id,
      concurrency: 2,
      jobId: 'job-pages-partial',
    })
    assert.ok(pagesPartial.revisions.at(-1).pageDrafts.list, 'Successful page must persist immediately')
    assert.equal(pagesPartial.revisions.at(-1).failedPages.length, 1)
    assert.equal(pagesPartial.revisions.at(-1).failedPages[0].pageId, 'detail')

    const pagesRetried = await app.studio('studio.v2.generatePages', {
      id: ui.id,
      pageIds: ['detail'],
      concurrency: 2,
      jobId: 'job-pages-retry',
    })
    assert.ok(pagesRetried.revisions.at(-1).pageDrafts.detail, 'Retried page must succeed')
    assert.equal(pagesRetried.revisions.at(-1).failedPages.length, 0)
  } finally {
    app.close()
    rmSync(root, { recursive: true, force: true })
  }
})
