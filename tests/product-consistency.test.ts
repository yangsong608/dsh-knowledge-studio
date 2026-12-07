import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contentHash} from '../src/shared/schema.ts'
import {
  PRODUCT_CONSISTENCY_FAILED,
  PRODUCT_CONSISTENCY_FORMAT_ERROR,
  PRODUCT_CONSISTENCY_REVIEW_PREFIX,
  assertProductConsistency,
  productRequirements,
  reviewProductConsistency,
} from '../src/host/product-consistency.ts'

const matrix = [
  {id: 'search', dimension: '核心任务', requirement: '搜索知识', priority: 'must', status: 'confirmed', needsReview: false, acceptance: '输入关键词后展示相关知识', sourceTurnIds: [], origin: 'manual', locked: true},
  {id: 'origin', dimension: '信任', requirement: '每条知识显示出处', priority: 'must', status: 'confirmed', needsReview: false, acceptance: '知识详情可查看来源标题和链接', sourceTurnIds: [], origin: 'manual', locked: true},
]
const document = {
  title: '知识检索方案',
  overview: '帮助设计师检索有出处的知识。',
  personas: [{name: '设计师', goal: '检索知识'}],
  flows: [{name: '查找知识', steps: ['输入关键词', '查看出处'], requirementIds: ['search', 'origin']}],
  sections: [{title: '信息架构', body: '知识列表及原文详情。', requirementIds: ['search', 'origin']}],
  acceptance: [
    {requirementId: 'search', scenario: '输入关键词', expected: '展示相关知识'},
    {requirementId: 'origin', scenario: '查看知识详情', expected: '显示来源标题和链接'},
  ],
  outOfScope: ['远程协作'],
  risks: ['检索质量待实测'],
}
const ref = {id: 'requirements-test', revision: 3, contentHash: 'a'.repeat(64)}
const supportedItems = [
  {requirementId: 'search', status: 'supported', reason: '方案包含查找流程，并有输入关键词后的验收。', evidence: '输入关键词'},
  {requirementId: 'origin', status: 'supported', reason: '方案说明知识详情显示出处，并给出对应验收。', evidence: '知识列表及原文详情。'},
]

function mockAgent(text: string | ((prompt: string, options: any) => string), seen: any[] = []) {
  return {
    run: async (prompt: string, options: any) => {
      seen.push({prompt, options})
      return {taskId: 'review-task-1', sessionId: 'review-session-1', text: typeof text === 'function' ? text(prompt, options) : text}
    },
  }
}

test('an independent review records frozen requirements, version/hash, and suggested acceptance separately', async () => {
  const seen: any[] = []
  const result = await reviewProductConsistency({
    agent: mockAgent(JSON.stringify({items: supportedItems}), seen),
    document,
    matrix,
    requirementsRef: ref,
  })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].options.kind, 'review')
  assert.ok(seen[0].prompt.startsWith(PRODUCT_CONSISTENCY_REVIEW_PREFIX))
  assert.ok(seen[0].prompt.includes('搜索知识') && seen[0].prompt.includes('输入关键词后展示相关知识'))
  assert.equal(result.passed, true)
  assert.equal(result.status, 'passed')
  assert.equal(result.taskId, 'review-task-1')
  assert.equal(result.sessionId, 'review-session-1')
  assert.deepEqual(result.requirementsRef, ref)
  assert.equal(result.documentHash, contentHash(document))
  assert.deepEqual(result.requirements, [
    {id: 'search', requirement: '搜索知识', acceptance: '输入关键词后展示相关知识'},
    {id: 'origin', requirement: '每条知识显示出处', acceptance: '知识详情可查看来源标题和链接'},
  ])
  assert.equal(result.items[0]?.originalAcceptance, '输入关键词后展示相关知识')
  assert.deepEqual(result.items[0]?.suggestedAcceptance, {scenario: '输入关键词', expected: '展示相关知识'})
  assert.deepEqual(result.proposalAcceptance[0], {requirementId: 'search', scenario: '输入关键词', expected: '展示相关知识'})
  assert.equal(result.requirementsHash, contentHash(productRequirements(matrix)))
  assert.doesNotThrow(() => assertProductConsistency(result))
})

test('contradicted and unknown rows block publication while remaining inspectable', async () => {
  for (const status of ['contradicted', 'unknown'] as const) {
    const items = [
      {requirementId: 'search', status, reason: status === 'contradicted' ? '方案把检索写成固定列表，与关键词搜索需求矛盾。' : '方案没有说明无结果时如何处理。', ...(status === 'contradicted' ? {evidence: '知识列表及原文详情。'} : {})},
      {requirementId: 'origin', status: 'supported', reason: '知识详情显示出处。', evidence: '知识列表及原文详情。'},
    ]
    const result = await reviewProductConsistency({agent: mockAgent(JSON.stringify({items})), document, matrix, requirementsRef: ref})
    assert.equal(result.status, 'blocked')
    assert.equal(result.passed, false)
    assert.equal(result.items.find(item => item.requirementId === 'search')?.status, status)
    assert.match(result.message ?? '', /待确认|矛盾|复核/)
    assert.throws(() => assertProductConsistency(result), (error: any) => error.code === PRODUCT_CONSISTENCY_FAILED && /未发布/.test(error.details?.message))
  }
})

test('missing, duplicate, extra, and malformed rows fail closed', async () => {
  const cases: [string, string][] = [
    ['missing row', JSON.stringify({items: [supportedItems[0]]})],
    ['duplicate row', JSON.stringify({items: [...supportedItems, supportedItems[0]]})],
    ['extra row', JSON.stringify({items: [...supportedItems, {requirementId: 'made-up', status: 'supported', reason: '编造需求', evidence: '输入关键词'}]})],
    ['invalid status', JSON.stringify({items: [supportedItems[0], {...supportedItems[1], status: 'pass'}]})],
    ['empty reason', JSON.stringify({items: [{...supportedItems[0], reason: '  '}, supportedItems[1]]})],
    ['malformed JSON', '{"items":[}'],
    ['code fence', '```json\n' + JSON.stringify({items: supportedItems}) + '\n```'],
  ]
  for (const [name, text] of cases) {
    await assert.rejects(
      () => reviewProductConsistency({agent: mockAgent(text), document, matrix, requirementsRef: ref}),
      (error: any) => error.code === PRODUCT_CONSISTENCY_FORMAT_ERROR,
      name,
    )
  }
})

test('evidence must be a verbatim proposal-body fragment, including for unknown rows', async () => {
  const fake = [
    {...supportedItems[0], evidence: '模型声称已经完全满足搜索需求'},
    supportedItems[1],
  ]
  await assert.rejects(
    () => reviewProductConsistency({agent: mockAgent(JSON.stringify({items: fake})), document, matrix, requirementsRef: ref}),
    (error: any) => error.code === PRODUCT_CONSISTENCY_FORMAT_ERROR && error.details?.reason === 'evidence_not_in_document',
  )
  const idOnly = [
    {...supportedItems[0], evidence: 'search'},
    supportedItems[1],
  ]
  await assert.rejects(
    () => reviewProductConsistency({agent: mockAgent(JSON.stringify({items: idOnly})), document, matrix, requirementsRef: ref}),
    (error: any) => error.code === PRODUCT_CONSISTENCY_FORMAT_ERROR && error.details?.reason === 'evidence_not_in_document',
  )
  const unknownWithFakeEvidence = [
    {...supportedItems[0], status: 'unknown', evidence: '输入关键词'},
    {...supportedItems[1], status: 'unknown', evidence: '不存在的原文'},
  ]
  await assert.rejects(
    () => reviewProductConsistency({agent: mockAgent(JSON.stringify({items: unknownWithFakeEvidence})), document, matrix, requirementsRef: ref}),
    (error: any) => error.code === PRODUCT_CONSISTENCY_FORMAT_ERROR && error.details?.reason === 'evidence_not_in_document',
  )
})

test('the frozen requirement snapshot is not mutated by later matrix edits', async () => {
  const mutable: any[] = structuredClone(matrix)
  const result = await reviewProductConsistency({agent: mockAgent(JSON.stringify({items: supportedItems})), document, matrix: mutable, requirementsRef: ref})
  mutable[0].requirement = '后来改掉的需求'
  mutable.push({id: 'later', status: 'confirmed', requirement: '后来新增', acceptance: '后来验收'})
  assert.equal(result.requirements[0]?.requirement, '搜索知识')
  assert.equal(result.requirements.length, 2)
  assert.equal(result.requirementsHash, contentHash(result.requirements))
})
