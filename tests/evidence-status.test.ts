import {acceptanceHash,requirementCriteria} from '../src/host/acceptance.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {contentHash} from '../src/shared/schema.ts'
import {summarizeOutputEvidence, type EvidenceKind} from '../src/host/evidence-status.ts'

const VIEWPORT = {width: 1440, height: 900}
const CONSTRAINTS_HASH = 'a'.repeat(64)
const REQUIREMENTS_REF = {id: 'requirements-evidence', revision: 1, contentHash: contentHash({matrix: 'frozen-evidence'})}

const ROW:any={id:'search',status:'confirmed',requirement:'按关键词筛选知识',acceptance:'输入导航只显示标题匹配的条目'}
ROW.acceptanceContract={version:1,approved:true,requirementHash:acceptanceHash(ROW),preconditions:'两条本地样例',cases:[{id:'result',name:'匹配结果',given:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:2}],steps:[{action:'fill',target:{by:'label',name:'关键词'},value:'导航'},{action:'click',target:{by:'role',role:'button',name:'搜索'}}],assertions:[{kind:'count',target:{by:'role',role:'listitem',name:''},expected:1}]}]}
const CONFIRMED_CRITERIA=requirementCriteria([ROW])

function seal(value: any): any {
  const draft = {
    schemaVersion: 1,
    revision: 1,
    updated: '2026-11-28T00:00:00.000Z',
    ...value,
    contentHash: '',
  }
  draft.contentHash = contentHash(draft)
  return draft
}

function refOf(value: any): any {
  return {id: value.id, revision: value.revision, contentHash: value.contentHash}
}

function browserItems(criteria: any[], viewport = VIEWPORT, status = 'pass'): any[] {
  return criteria.map(criterion => ({...criterion, viewport, status}))
}

function makeVerification(criteria: any[], options: any = {}): any {
  const items = options.items ?? browserItems(criteria, options.viewport ?? VIEWPORT, options.status ?? 'pass')
  return seal({
    id: options.id ?? 'quality-evidence',
    revision: options.revision ?? 1,
    constraintsHash: options.constraintsHash ?? CONSTRAINTS_HASH,
    items,
    viewports: options.viewports ?? [VIEWPORT],
    stage: options.stage ?? 'completed',
    overall: options.overall ?? 'passed',
  })
}

function variantsAsset(input: any = {}): any {
  const candidate = input.candidate
  return seal({
    id: input.id ?? 'variants-evidence',
    projectRef: {id: 'project-evidence', revision: 1, contentHash: contentHash({project: 'evidence'})},
    ...(input.requirementsRef === null ? {} : {requirementsRef: input.requirementsRef ?? REQUIREMENTS_REF}),
    constraintsHash: CONSTRAINTS_HASH,
    tokensHash: 'b'.repeat(64),
    criteria: input.criteria ?? CONFIRMED_CRITERIA,
    viewports: input.viewports ?? [VIEWPORT],
    eligible: input.eligible ?? (candidate ? [candidate] : []),
    exploratory: input.exploratory ?? [],
    requirementMatrix:[ROW],execution:{taskId:'fixture-generation'},comparisonStatus: input.comparisonStatus ?? 'comparable',
  })
}

function passingCandidate(verification: any, input: any = {}): any {
  return {
    id: input.id ?? 'candidate-evidence',
    title: '候选证据',
    eligibility: input.eligibility ?? 'eligible',
    qualityRunRef: input.qualityRunRef ?? refOf(verification),
    htmlHash: input.htmlHash ?? 'c'.repeat(64),
    acceptanceGaps: input.acceptanceGaps ?? [],
    imageManifest: input.imageManifest ?? {
      sourceHash: input.htmlHash ?? 'c'.repeat(64),
      files: [{name: 'default.png', hash: 'd'.repeat(64)}],
    },
  }
}

function productAsset(input: any = {}): any {
  const requirements = input.requirements ?? [{id: 'req-1', requirement: '支持筛选', acceptance: '筛选后只显示匹配行'}]
  const document = input.document ?? {title: '产品方案', overview: '筛选与清空', acceptance: [{requirementId: 'req-1', scenario: '筛选', expected: '只剩匹配行'}]}
  const requirementsRef = input.requirementsRef ?? REQUIREMENTS_REF
  const sections = input.reviewSections ?? {
    version: 'product-requirement-consistency-1',
    kind: 'model_review',
    independent: true,
    status: 'passed',
    passed: true,
    taskId: 'review-task',
    sessionId: 'review-session',
    execution: {taskId: 'review-task', sessionId: 'review-session'},
    requirementsRef,
    requirementsHash: contentHash(requirements),
    requirements,
    documentHash: contentHash(document),
    proposalAcceptance: [{requirementId: 'req-1', scenario: '筛选', expected: '只剩匹配行'}],
    items: [{requirementId: 'req-1', status: 'supported', reason: '正文说明筛选行为', evidence: '筛选与清空'}],
    reviewedAt: '2026-11-28T00:00:00.000Z',
  }
  return seal({
    id: 'product-evidence',
    projectRef: {id: 'project-evidence', revision: 1, contentHash: contentHash({project: 'evidence'})},
    briefRef: {id: 'brief-evidence', revision: 1, contentHash: contentHash({brief: 'evidence'})},
    requirementsRef,
    requirementsSnapshot: requirements,
    requirementsHash: contentHash(requirements),
    document,
    consistencyReview: sections,
    execution: input.execution ?? {taskId: 'generation-task', status: 'completed'},
    ...input.extra,
  })
}

function artifactAsset(): any {
  return seal({
    id: 'artifact-evidence',
    projectRef: {id: 'project-evidence', revision: 1, contentHash: contentHash({project: 'evidence'})},
    specRef: {id: 'spec-evidence', revision: 1, contentHash: contentHash({spec: 'evidence'})},
    entryPath: 'ui/evidence/index.html',requirementsRef:REQUIREMENTS_REF,requirementMatrix:[ROW],criteria:CONFIRMED_CRITERIA,viewports:[VIEWPORT],
  })
}

function artifactVerification(artifact: any, input: any = {}): any {
  const criteria = input.criteria ?? CONFIRMED_CRITERIA
  return seal({
    id: 'verify-evidence',
    revision: 1,
    artifactRef: refOf(artifact),
    specRef: artifact.specRef,
    viewports: [VIEWPORT],
    stages: input.stages ?? {browser: 'completed', semantic: 'completed'},
    items: input.items ?? [
      ...browserItems(criteria, VIEWPORT, input.browserStatus ?? 'pass'),
      ...(input.semanticItems ?? [
        {id: 'design-visual-match', status: 'pass', reason: '对照通过', mandatory: true, actual: '对照通过', evidencePaths: [], state: 'default'},
        {id: 'business-semantic', status: 'pass', reason: '业务语义通过', mandatory: true, actual: '业务语义通过', evidencePaths: [], state: 'default'},
      ]),
    ],
    semantic: input.semantic ?? {
      stage: 'completed',
      isolationVerified: true,
      items: [
        {id: 'design-visual-match', status: 'pass', reason: '对照通过'},
        {id: 'business-semantic', status: 'pass', reason: '业务语义通过'},
      ],
    },
    overall: input.overall ?? 'passed',
  })
}

function dramaAsset(): any {
  return seal({
    id: 'drama-evidence',
    projectRef: {id: 'project-evidence', revision: 1, contentHash: contentHash({project: 'evidence'})},
    requirementsRef: REQUIREMENTS_REF,
    document: {
      title: '短剧计划',
      shots: [{id: 'shot-1', seconds: 5, prompt: '人物回头', requirementIds: ['req-1']}],
    },
    review: {passed: true, issues: [], kind: 'model_review', taskId: 'review-task', sessionId: 'review-session'},
    execution: {taskId: 'generation-task', sessionId: 'generation-session'},
    videoStatus: 'completed',
    humanAccepted: true,
    acceptedByHuman: true,
  })
}

function assertNoUndefined(value: any, path = 'result'): void {
  assert.notEqual(value, undefined, path + ' must not be undefined')
  if (Array.isArray(value)) value.forEach((item, index) => assertNoUndefined(item, path + '[' + index + ']'))
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) assertNoUndefined(item, path + '.' + key)
}

test('completed 模型执行与 eligible 候选不会被当作真人验收', () => {
  const artifact = artifactAsset()
  const verification = artifactVerification(artifact)
  const artifactResult = summarizeOutputEvidence('artifact', {...artifact, humanAccepted: true, review: {human: true}}, {verification})
  assert.equal(artifactResult.behavior, 'passed')
  assert.equal(artifactResult.humanAcceptance, 'unrecorded')
  assert.ok(artifactResult.labels.some(label => label.includes('未记录真人')))

  const product = productAsset()
  const productResult = summarizeOutputEvidence('product', product, {applicable: true})
  assert.equal(productResult.generation, 'recorded')
  assert.equal(productResult.semantic, 'passed')
  assert.equal(productResult.behavior, 'not_applicable')
  assert.equal(productResult.humanAcceptance, 'unrecorded')
})

test('eligible 候选没有实际 verification map 时行为仍为 unknown', () => {
  const criteria = CONFIRMED_CRITERIA
  const verification = makeVerification(criteria)
  const candidate = passingCandidate(verification)
  const asset = variantsAsset({candidate})
  const result = summarizeOutputEvidence('variants', asset, {})
  assert.equal(result.generation, 'recorded')
  assert.equal(result.behavior, 'unknown')
  assert.ok(result.reasons.behavior.some(reason => reason.includes('verification')))
  assert.notEqual(result.behavior, 'passed')
})

test('缺少 requirementsRef 时行为未知，不把通用浏览器检查伪装成业务验收', () => {
  const criteria = CONFIRMED_CRITERIA
  const verification = makeVerification(criteria)
  const candidate = passingCandidate(verification)
  const asset = variantsAsset({candidate, requirementsRef: null})
  const result = summarizeOutputEvidence('variants', asset, {verification: {[candidate.id]: verification}})
  assert.equal(result.applicability, 'unbound')
  assert.equal(result.behavior, 'unknown')
  assert.ok(result.reasons.behavior.some(reason => reason.includes('requirementsRef')))
})

test('状态图不信任 complete 标志，必须用 stateEvidenceGaps 重算且匹配文件列表/源哈希', () => {
  const criterion=CONFIRMED_CRITERIA[0]
  const caseHash = contentHash({contractHash: criterion.contractHash, case: criterion.case})
  const criteria = [criterion]
  const viewports = [VIEWPORT]
  const verification = makeVerification(criteria)
  const htmlHash = 'f'.repeat(64)
  const incompleteCandidate = passingCandidate(verification, {
    id: 'candidate-state-incomplete',
    htmlHash,
    imageManifest: {
      sourceHash: htmlHash,
      files: [{name: 'default.png', hash: '1'.repeat(64)}],
      stateCoverage: {complete: true, captured: [], missing: []},
    },
  })
  const incomplete = summarizeOutputEvidence('variants', variantsAsset({candidate: incompleteCandidate, criteria, viewports}), {
    verification: {[incompleteCandidate.id]: verification},
  })
  assert.equal(incomplete.behavior, 'passed')
  assert.equal(incomplete.stateImages, 'incomplete')

  const completeCandidate = passingCandidate(verification, {
    id: 'candidate-state-complete',
    htmlHash,
    imageManifest: {
      sourceHash: htmlHash,
      files: [
        {name: 'default.png', hash: '1'.repeat(64)},
        {name: 'state-search-result.png', hash: '2'.repeat(64), caseHash, criterionId: criterion.id},
      ],
      stateCoverage: {complete: false, captured: [{id: criterion.id, file: 'state-search-result.png', caseHash}], missing: []},
    },
  })
  const complete = summarizeOutputEvidence('variants', variantsAsset({candidate: completeCandidate, criteria, viewports}), {
    verification: {[completeCandidate.id]: verification},
  })
  assert.equal(complete.stateImages, 'complete')
})

test('行为测试逐 criteria 逐 viewport 严格核查，overall passed 不足且任一 fail 反转为 failed', () => {
  const criteria = CONFIRMED_CRITERIA
  const stale = makeVerification(criteria, {
    items: browserItems(criteria, {width: 1280, height: 900}, 'pass'),
    overall: 'passed',
  })
  const staleCandidate = passingCandidate(stale, {id: 'candidate-missing-viewport'})
  const staleResult = summarizeOutputEvidence('variants', variantsAsset({candidate: staleCandidate}), {
    verification: {[staleCandidate.id]: stale},
  })
  assert.equal(staleResult.behavior, 'unknown')

  const failed = makeVerification(criteria, {items: browserItems(criteria, VIEWPORT, 'fail'), overall: 'passed'})
  const failedCandidate = passingCandidate(failed, {id: 'candidate-failed'})
  const failedResult = summarizeOutputEvidence('variants', variantsAsset({candidate: failedCandidate}), {
    verification: {[failedCandidate.id]: failed},
  })
  assert.equal(failedResult.behavior, 'failed')
})

test('产品 semantic 在独立审查通过时 passed，反转审查为 blocked', () => {
  const passed = summarizeOutputEvidence('product', productAsset(), {applicable: true})
  assert.equal(passed.semantic, 'passed')

  const requirements = [{id: 'req-1', requirement: '支持筛选', acceptance: '筛选后只显示匹配行'}]
  const document = {title: '产品方案', overview: '筛选与清空'}
  const blocked = productAsset({
    requirements,
    document,
    reviewSections: {
      version: 'product-requirement-consistency-1',
      kind: 'model_review',
      independent: true,
      status: 'blocked',
      passed: false,
      taskId: 'review-task',
      sessionId: 'review-session',
      execution: {taskId: 'review-task', sessionId: 'review-session'},
      requirementsRef: REQUIREMENTS_REF,
      requirementsHash: contentHash(requirements),
      requirements,
      documentHash: contentHash(document),
      proposalAcceptance: [],
      items: [{requirementId: 'req-1', status: 'contradicted', reason: '正文与筛选要求矛盾', evidence: '筛选与清空'}],
      reviewedAt: '2026-11-28T00:00:00.000Z',
    },
  })
  const result = summarizeOutputEvidence('product', blocked, {applicable: true})
  assert.equal(result.semantic, 'blocked')
})

test('产品 semantic 在 documentHash 陈旧时 unknown', () => {
  const product = productAsset()
  const stale = seal({...product, document: {...product.document, title: '已被改写但审查哈希仍旧'}})
  const result = summarizeOutputEvidence('product', stale, {applicable: true})
  assert.equal(result.semantic, 'unknown')
  assert.ok(result.reasons.semantic.some(reason => reason.includes('documentHash')))
})

test('产品 semantic 在需求 ref/冻结需求陈旧时 unknown', () => {
  const product = productAsset()
  const staleRef = seal({
    ...product,
    requirementsRef: {id: 'requirements-new', revision: 2, contentHash: '9'.repeat(64)},
  })
  const result = summarizeOutputEvidence('product', staleRef, {applicable: true})
  assert.equal(result.semantic, 'unknown')
  assert.ok(result.reasons.semantic.some(reason => reason.includes('requirementsRef')))
})

test('空候选集行为 unknown，不因候选资格字段通过', () => {
  const result = summarizeOutputEvidence('variants', variantsAsset({eligible: [], exploratory: []}), {})
  assert.equal(result.behavior, 'unknown')
  assert.equal(result.stateImages, 'unknown')
  assert.ok(result.reasons.behavior.some(reason => reason.includes('候选')))
})

test('工程选择不是 human，即使绑定准确也不能声明真人验收', () => {
  const criteria = CONFIRMED_CRITERIA
  const verification = makeVerification(criteria)
  const candidate = passingCandidate(verification)
  const asset = variantsAsset({candidate})
  const engineering = summarizeOutputEvidence('variants', asset, {
    verification: {[candidate.id]: verification},
    selection: {selectionMode: 'engineering', variantSetRef: refOf(asset), variantId: candidate.id},
  })
  assert.equal(engineering.humanAcceptance, 'unrecorded')

  const human = summarizeOutputEvidence('variants', {...asset, selectionMode: 'human', humanAccepted: true}, {
    verification: {[candidate.id]: verification},
    selection: {selectionMode: 'human', variantSetRef: refOf(asset), variantId: candidate.id},
  })
  assert.equal(human.humanAcceptance, 'self_declared')
  assert.ok(human.labels.some(label => label.includes('非第三方')))
})

test('历史成果不标 current', () => {
  const asset = variantsAsset({})
  assert.equal(summarizeOutputEvidence('variants', asset, {applicable: false}).applicability, 'historical')
  assert.equal(summarizeOutputEvidence('variants', asset, {applicable: {applicable: false, reasons: ['需求已更新']}}).applicability, 'historical')
  assert.equal(summarizeOutputEvidence('variants', asset, {applicable: true}).applicability, 'current')

  const artifact = {...artifactAsset(), compatibility: {applicable: false, reasons: ['需求已更新']}}
  assert.equal(summarizeOutputEvidence('artifact', artifact, {}).applicability, 'historical')
})

test('artifact semantic 只认隔离审查实际 items，模型自述 passed 不足以通过', () => {
  const artifact = artifactAsset()
  const verification = artifactVerification(artifact, {
    semantic: {stage: 'completed', isolationVerified: true, passed: true},
    items: browserItems(CONFIRMED_CRITERIA),
  })
  const result = summarizeOutputEvidence('artifact', artifact, {verification})
  assert.equal(result.behavior, 'passed')
  assert.equal(result.semantic, 'unknown')
})

test('drama 仅记录技术生成与计划级审查，不把出片或 completed 当内容验收', () => {
  const result = summarizeOutputEvidence('drama', dramaAsset(), {applicable: true})
  assert.equal(result.generation, 'recorded')
  assert.equal(result.semantic, 'passed')
  assert.equal(result.behavior, 'not_applicable')
  assert.equal(result.stateImages, 'not_applicable')
  assert.equal(result.comparison, 'not_applicable')
  assert.equal(result.humanAcceptance, 'unrecorded')
  assert.ok(result.labels.some(label => label.includes('计划级')))
})

test('返回值可序列化且没有任何 undefined', () => {
  const cases: [EvidenceKind, any, any][] = [
    ['variants', variantsAsset({}), {}],
    ['artifact', artifactAsset(), {}],
    ['product', productAsset(), {applicable: true}],
    ['drama', dramaAsset(), {applicable: true}],
  ]
  for (const [kind, asset, options] of cases) {
    const result = summarizeOutputEvidence(kind, asset, options)
    assert.doesNotThrow(() => JSON.stringify(result))
    assertNoUndefined(result)
    assert.ok(Array.isArray(result.labels))
    assert.ok(result.labels.length > 0)
    assert.ok(result.labels.every(label => typeof label === 'string' && label.length > 0))
  }
})

test('旧可见性判据不能被实际报告的passed伪装为已确认业务通过',()=>{
 const criteria=[{id:'title-visible',kind:'visible',selector:'h1',mandatory:true}],report=makeVerification(criteria),candidate=passingCandidate(report),asset=variantsAsset({candidate,criteria})
 assert.equal(summarizeOutputEvidence('variants',asset,{verification:{[candidate.id]:report}}).behavior,'unknown')
 const withoutGeneration=seal({...asset,execution:null});assert.equal(summarizeOutputEvidence('variants',withoutGeneration).generation,'unrecorded')
})
test('工件按权威规范检查缺失项，不从报告实际包含的项目反推验收计划',()=>{
 const artifact=artifactAsset(),report=artifactVerification(artifact)
 const projected={...artifact,criteria:[...artifact.criteria,{id:'missing-business-state',kind:'visible',mandatory:true,selector:'#empty'}]}
 assert.equal(summarizeOutputEvidence('artifact',projected,{verification:report}).behavior,'unknown')
})
test('模型审查中的重复需求行与伪造引文不构成语义通过',()=>{
 const product=productAsset(),requirements=[...product.requirementsSnapshot,{id:'req-2',requirement:'清空',acceptance:'恢复全部'}]
 const duplicate={...product,requirementsSnapshot:requirements,requirementsHash:contentHash(requirements),consistencyReview:{...product.consistencyReview,requirements,requirementsHash:contentHash(requirements),items:[product.consistencyReview.items[0],product.consistencyReview.items[0]]}}
 assert.equal(summarizeOutputEvidence('product',duplicate).semantic,'unknown')
 const fake={...product,consistencyReview:{...product.consistencyReview,items:[{...product.consistencyReview.items[0],evidence:'原文中根本没有这句话'}]}}
 assert.equal(summarizeOutputEvidence('product',fake).semantic,'unknown')
})
