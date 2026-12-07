import {assertRequirementCriteria} from './design-eligibility.ts'
import {parseProductConsistencyItems} from './product-consistency.ts'
import {contentHash} from '../shared/schema.ts'
import {browserQuality} from './verify.ts'
import {stateEvidenceGaps} from './state-evidence.ts'

export type EvidenceKind = 'variants' | 'artifact' | 'product' | 'drama'
export type ApplicabilityStatus = 'current' | 'historical' | 'unbound'
export type GenerationStatus = 'recorded' | 'unrecorded'
export type BehaviorStatus = 'passed' | 'failed' | 'unknown' | 'not_applicable'
export type SemanticStatus = 'passed' | 'blocked' | 'unknown'
export type StateImagesStatus = 'complete' | 'incomplete' | 'unknown' | 'not_applicable'
export type ComparisonStatus = 'comparable' | 'revised_requires_comparison' | 'unknown' | 'not_applicable'
export type HumanAcceptanceStatus = 'unrecorded' | 'self_declared'

export interface EvidenceOptions {
  /** Compatibility result from the caller. `false` must never be relabelled as current. */
  applicable?: boolean | ApplicabilityStatus | {applicable?: boolean; status?: ApplicabilityStatus; reasons?: string[]}
  /** Candidate id (or artifact/report key) to the actual persisted verification object. */
  verification?: Record<string, any> | any
  /** The selected target record. Only an explicit selectionMode === 'human' is self-declared. */
  selection?: any
}

export interface OutputEvidenceSummary {
  kind: EvidenceKind
  applicability: ApplicabilityStatus
  generation: GenerationStatus
  behavior: BehaviorStatus
  semantic: SemanticStatus
  stateImages: StateImagesStatus
  comparison: ComparisonStatus
  humanAcceptance: HumanAcceptanceStatus
  labels: string[]
  reasons: Record<'applicability' | 'generation' | 'behavior' | 'semantic' | 'stateImages' | 'comparison' | 'humanAcceptance', string[]>
}

type Dimension = 'applicability' | 'generation' | 'behavior' | 'semantic' | 'stateImages' | 'comparison' | 'humanAcceptance'

const LABELS: Record<Dimension, Record<string, string>> = {
  applicability: {
    current: '适用性：当前需求版本',
    historical: '适用性：历史版本（需求已变化或明确标记为非当前）',
    unbound: '适用性：未绑定确认需求',
  },
  generation: {
    recorded: '生成：已记录生成链路',
    unrecorded: '生成：未记录生成链路',
  },
  behavior: {
    passed: '行为：已确认行为测试通过',
    failed: '行为：行为测试失败',
    unknown: '行为：行为测试未知或证据不足',
    not_applicable: '行为：不适用行为测试',
  },
  semantic: {
    passed: '语义：独立语义审查通过',
    blocked: '语义：独立语义审查未通过',
    unknown: '语义：语义审查未知或证据不足',
  },
  stateImages: {
    complete: '状态图：必要状态图齐全',
    incomplete: '状态图：必要状态图缺失',
    unknown: '状态图：无法按确认验收重算',
    not_applicable: '状态图：不适用',
  },
  comparison: {
    comparable: '对照：同场景内容与构图差异已检查',
    revised_requires_comparison: '对照：改版后需重新对照',
    unknown: '对照：对照关系未知',
    not_applicable: '对照：不适用设计对照',
  },
  humanAcceptance: {
    unrecorded: '真人验收：未记录真人主动验收',
    self_declared: '真人验收：用户自行声明选择（非第三方真人验收通过）',
  },
}

const isRef = (value: any): boolean => Boolean(value && typeof value === 'object'
  && typeof value.id === 'string' && value.id.trim()
  && Number.isSafeInteger(value.revision) && value.revision > 0
  && typeof value.contentHash === 'string' && value.contentHash.length > 0)
const sameRef = (left: any, right: any): boolean => isRef(left) && isRef(right)
  && left.id === right.id && left.revision === right.revision && left.contentHash === right.contentHash
const toRef = (asset: any): any => ({id: asset?.id, revision: asset?.revision, contentHash: asset?.contentHash})
const candidatesOf = (asset: any): any[] => {
  const seen = new Set<string>(), candidates: any[] = []
  for (const list of [asset?.eligible, asset?.exploratory]) {
    if (!Array.isArray(list)) continue
    for (const candidate of list) {
      if (!candidate || typeof candidate !== 'object') continue
      const key = typeof candidate.id === 'string' ? candidate.id : 'anonymous-' + candidates.length
      if (seen.has(key)) continue
      seen.add(key)
      candidates.push(candidate)
    }
  }
  return candidates
}
const isVerificationObject = (value: any): boolean => Boolean(value && typeof value === 'object' && Array.isArray(value.items))

function explicitApplicability(options: EvidenceOptions): {status?: ApplicabilityStatus; reasons?: string[]} {
  const value: any = options.applicable
  if (typeof value === 'string' && ['current', 'historical', 'unbound'].includes(value)) return {status: value as ApplicabilityStatus}
  if (typeof value === 'boolean') return {status: value ? 'current' : 'historical'}
  if (value && typeof value === 'object') {
    if (typeof value.status === 'string' && ['current', 'historical', 'unbound'].includes(value.status)) {
      return {status: value.status as ApplicabilityStatus, reasons: Array.isArray(value.reasons) ? value.reasons.filter((reason: any) => typeof reason === 'string') : undefined}
    }
    if (typeof value.applicable === 'boolean') {
      return {status: value.applicable ? 'current' : 'historical', reasons: Array.isArray(value.reasons) ? value.reasons.filter((reason: any) => typeof reason === 'string') : undefined}
    }
  }
  return {}
}

function applicability(kind: EvidenceKind, asset: any, options: EvidenceOptions, reasons: string[]): ApplicabilityStatus {
  const explicit = explicitApplicability(options)
  const binding = kind === 'artifact' ? asset?.specRef : asset?.requirementsRef
  const compatibility = asset?.compatibility
  if (explicit.status === 'unbound') {
    reasons.push('调用方声明成果未绑定确认需求')
    return 'unbound'
  }
  if (explicit.status === 'historical') {
    reasons.push(...(explicit.reasons?.length ? explicit.reasons : ['调用方声明此成果不是当前版本']))
    return 'historical'
  }
  if (!isRef(binding)) {
    if (compatibility && compatibility.applicable === false) {
      reasons.push(...(Array.isArray(compatibility.reasons) ? compatibility.reasons.filter((reason: any) => typeof reason === 'string') : ['成果兼容性检查标记为非当前']))
      return 'historical'
    }
    reasons.push(kind === 'artifact' ? '缺少 specRef 绑定，无法确认签发目标' : '缺少 requirementsRef 冻结需求绑定')
    return 'unbound'
  }
  if (explicit.status === 'current') {
    reasons.push(...(explicit.reasons ?? []))
    return 'current'
  }
  if (compatibility && compatibility.applicable === false) {
    reasons.push(...(Array.isArray(compatibility.reasons) ? compatibility.reasons.filter((reason: any) => typeof reason === 'string') : ['成果兼容性检查标记为非当前']))
    return 'historical'
  }
  reasons.push('已绑定确认需求或签发目标，未收到历史标记')
  return 'current'
}

function generation(kind: EvidenceKind, asset: any, verification: any, reasons: string[]): GenerationStatus {
  if (kind === 'variants') {
    const tasks=[asset?.execution,...(asset?.execution?.tasks??[])];const recorded=tasks.some(task=>typeof task?.taskId==='string'&&task.taskId.trim())
    reasons.push(recorded?'已记录设计生成任务；质量检查引用不替代生成记录':'缺少设计生成任务记录')
    return recorded?'recorded':'unrecorded'
  }
  if (kind === 'artifact') {
    const report = resolveArtifactVerification(asset, verification)
    if (report && artifactVerificationMatches(asset, report) && typeof report.generationExecution?.taskId==='string') {
      reasons.push('已记录与当前工件绑定的 verification 报告')
      return 'recorded'
    }
    reasons.push('没有与当前工件绑定的实际 verification 报告')
    return 'unrecorded'
  }
  const taskId = asset?.execution?.taskId
  if (typeof taskId === 'string' && taskId.trim()) {
    reasons.push(kind === 'product' ? '已记录产品生成任务' : '已记录短剧计划生成任务')
    return 'recorded'
  }
  reasons.push(kind === 'product' ? '产品生成任务未记录' : '短剧计划生成任务未记录')
  return 'unrecorded'
}

function resolveCandidateVerification(verification: any, candidate: any): any {
  if (!verification || typeof verification !== 'object' || Array.isArray(verification) || isVerificationObject(verification)) return undefined
  const keys = [candidate?.id, candidate?.qualityRunRef?.id].filter((key: any) => typeof key === 'string' && key)
  for (const key of keys) if (isVerificationObject(verification[key])) return verification[key]
  return undefined
}

function resolveArtifactVerification(asset: any, verification: any): any {
  if (!verification) return undefined
  if (isVerificationObject(verification)) return verification
  if (typeof verification !== 'object' || Array.isArray(verification)) return undefined
  const keys = ['artifact', asset?.id, 'report', asset?.specRef?.id, 'verification']
  for (const key of keys) if (typeof key === 'string' && isVerificationObject(verification[key])) return verification[key]
  const values = Object.values(verification).filter(isVerificationObject)
  return values.length === 1 ? values[0] : undefined
}

function artifactVerificationMatches(asset: any, report: any): boolean {
  if (!isVerificationObject(report) || !isRef(asset)) return false
  if (!isRef(report.artifactRef) || !sameRef(report.artifactRef, toRef(asset))) return false
  if (!isRef(asset.specRef) || !isRef(report.specRef) || !sameRef(report.specRef, asset.specRef)) return false
  return true
}

function behaviorForVariants(asset: any, options: EvidenceOptions, reasons: string[]): BehaviorStatus {
  if (!isRef(asset?.requirementsRef)) {
    reasons.push('缺少 requirementsRef，通用浏览器检查不能冒充业务验收')
    return 'unknown'
  }
  try{assertRequirementCriteria(asset)}catch{reasons.push('确认需求与实际验收计划不匹配');return 'unknown'}
  const candidates = candidatesOf(asset)
  if (!candidates.length) {
    reasons.push('候选集合为空或不足，无法确认全部已确认行为测试')
    return 'unknown'
  }
  const criteria = Array.isArray(asset.criteria) ? asset.criteria : []
  const viewports = Array.isArray(asset.viewports) ? asset.viewports : []
  if (!criteria.length || !viewports.length) {
    reasons.push('缺少 criteria 或 viewports，无法逐项逐视口核查')
    return 'unknown'
  }
  let failed = false, allPassed = true
  for (const candidate of candidates) {
    const name = typeof candidate.id === 'string' ? candidate.id : '未命名候选'
    const report = resolveCandidateVerification(options.verification, candidate)
    if (!report) {
      allPassed = false
      reasons.push('候选 ' + name + ' 缺少实际 verification 对象，eligible 或 completed 不能替代行为证据')
      continue
    }
    if (!isRef(candidate.qualityRunRef)) {
      allPassed = false
      reasons.push('候选 ' + name + ' 缺少 qualityRunRef，无法绑定实际验证')
      continue
    }
    if (!isRef(report) || !sameRef(report, candidate.qualityRunRef)) {
      allPassed = false
      reasons.push('候选 ' + name + ' 的实际验证与 qualityRunRef 不一致')
      continue
    }
    if (typeof asset.constraintsHash === 'string' && typeof report.constraintsHash === 'string' && report.constraintsHash !== asset.constraintsHash) {
      allPassed = false
      reasons.push('候选 ' + name + ' 的验证约束哈希与当前图包不一致')
      continue
    }
    let measured: string
    try {
      measured = browserQuality({stage: report.stage, items: report.items}, criteria, viewports)
    } catch {
      measured = 'needs_confirmation'
    }
    if (measured === 'failed') {
      failed = true
      reasons.push('候选 ' + name + ' 存在逐项或逐视口失败')
      continue
    }
    if (measured !== 'passed') {
      allPassed = false
      reasons.push('候选 ' + name + ' 的 mandatory criteria/viewport 证据不完整，不能只看 overall')
      continue
    }
    const gaps = Array.isArray(candidate.acceptanceGaps) ? candidate.acceptanceGaps : []
    const behaviorGaps = gaps.filter((gap: any) => gap?.reason !== 'state_evidence_required')
    if (behaviorGaps.some((gap: any) => gap?.status === 'fail')) {
      failed = true
      reasons.push('候选 ' + name + ' 的 acceptanceGaps 记录行为失败')
    } else if (behaviorGaps.some((gap: any) => gap?.status !== 'pass')) {
      allPassed = false
      reasons.push('候选 ' + name + ' 仍有未确认的行为验收差距')
    }
  }
  if (failed) return 'failed'
  if (allPassed) {
    reasons.push('全部候选的已确认行为测试逐项逐视口通过')
    return 'passed'
  }
  return 'unknown'
}

function behaviorForArtifact(asset: any, options: EvidenceOptions, reasons: string[]): BehaviorStatus {
  const report = resolveArtifactVerification(asset, options.verification)
  if (!report || !artifactVerificationMatches(asset, report)) {
    reasons.push('没有与当前工件和规范准确绑定的 verification 报告')
    return 'unknown'
  }
  const stage = report.stages?.browser ?? report.stage
  if (stage !== 'completed') {
    reasons.push('浏览器检查阶段未记录为 completed')
    return 'unknown'
  }
  const items = Array.isArray(report.items) ? report.items : []
  const viewports = Array.isArray(asset.viewports) ? asset.viewports : []
  try{if(!asset.requirementsRef)throw new Error();assertRequirementCriteria(asset)}catch{reasons.push('缺少绑定当前需求的权威规范验收计划');return 'unknown'}
  const criteria = Array.isArray(asset.criteria)?asset.criteria:[]
  if (!criteria.length || !viewports.length) {
    reasons.push('缺少可核查的 criteria 或 viewports')
    return 'unknown'
  }
  let measured: string
  try {
    measured = browserQuality({stage: 'completed', items}, criteria, viewports)
  } catch {
    measured = 'needs_confirmation'
  }
  if (measured === 'passed') {
    reasons.push('浏览器检查逐项逐视口通过')
    return 'passed'
  }
  if (measured === 'failed') {
    reasons.push('浏览器检查存在逐项或逐视口失败')
    return 'failed'
  }
  reasons.push('浏览器检查证据不完整，不能只看 overall 或 stage')
  return 'unknown'
}

function behavior(kind: EvidenceKind, asset: any, options: EvidenceOptions, reasons: string[]): BehaviorStatus {
  if (kind === 'variants') return behaviorForVariants(asset, options, reasons)
  if (kind === 'artifact') return behaviorForArtifact(asset, options, reasons)
  reasons.push(kind === 'product' ? '产品方案不适用浏览器行为验收' : '短剧计划不适用浏览器行为验收')
  return 'not_applicable'
}

function isolatedSemantic(report: any, reasons: string[]): SemanticStatus {
  if (!report?.semantic || report.semantic.isolationVerified !== true) {
    reasons.push('缺少隔离审查验证，模型自述结果不算语义通过')
    return 'unknown'
  }
  const stage = report.semantic.stage ?? report.stages?.semantic
  if (stage !== 'completed' || report.stages?.semantic !== 'completed') {
    reasons.push('隔离语义审查阶段未记录为 completed')
    return 'unknown'
  }
  const items = Array.isArray(report.semantic.items) ? report.semantic.items : []
  if (!items.length) {
    reasons.push('隔离语义审查没有实际 items，不能凭 passed 自述通过')
    return 'unknown'
  }
  if (items.some((item: any) => item?.status === 'fail')) {
    reasons.push('隔离语义审查存在失败项')
    return 'blocked'
  }
  if (!items.every((item: any) => item?.status === 'pass' && typeof item?.reason === 'string' && item.reason.trim())) {
    reasons.push('隔离语义审查仍有未知或缺少理由的项')
    return 'unknown'
  }
  reasons.push('隔离语义审查逐项通过')
  return 'passed'
}

function semantic(kind: EvidenceKind, asset: any, options: EvidenceOptions, reasons: string[]): SemanticStatus {
  if (kind === 'product') return productSemantic(asset, reasons)
  if (kind === 'drama') return dramaSemantic(asset, reasons)
  if (kind === 'artifact') {
    const report = resolveArtifactVerification(asset, options.verification)
    if (!report || !artifactVerificationMatches(asset, report)) {
      reasons.push('没有与当前工件和规范准确绑定的隔离语义审查')
      return 'unknown'
    }
    return isolatedSemantic(report, reasons)
  }
  const candidates = candidatesOf(asset)
  if (!candidates.length) {
    reasons.push('没有候选，无法确认隔离语义审查')
    return 'unknown'
  }
  let blocked = false, allPassed = true
  for (const candidate of candidates) {
    const name = typeof candidate.id === 'string' ? candidate.id : '未命名候选'
    const report = resolveCandidateVerification(options.verification, candidate)
    if (!report) {
      allPassed = false
      reasons.push('候选 ' + name + ' 没有实际 isolation verification')
      continue
    }
    if(!sameRef(report,candidate.qualityRunRef)){allPassed=false;reasons.push('语义审查与候选验证引用不匹配');continue}
    const local: string[] = [], status = isolatedSemantic(report, local)
    if (status === 'blocked') blocked = true
    if (status !== 'passed') allPassed = false
    reasons.push(...local.map(reason => '候选 ' + name + '：' + reason))
  }
  if (blocked) return 'blocked'
  return allPassed ? 'passed' : 'unknown'
}

function productSemantic(asset: any, reasons: string[]): SemanticStatus {
  const review = asset?.consistencyReview
  if (!review || typeof review !== 'object') {
    reasons.push('缺少独立需求一致性审查，生成 completed 不代表内容验收')
    return 'unknown'
  }
  if (review.kind !== 'model_review' || review.independent !== true) {
    reasons.push('一致性审查不是独立模型审查记录')
    return 'unknown'
  }
  if (!asset.document || typeof asset.document !== 'object') {
    reasons.push('缺少当前产品文档')
    return 'unknown'
  }
  if (review.documentHash !== contentHash(asset.document)) {
    reasons.push('documentHash 与当前 asset.document 不匹配，审查已陈旧')
    return 'unknown'
  }
  if (!isRef(asset.requirementsRef)) {
    reasons.push('缺少 requirementsRef，不能确认冻结需求')
    return 'unknown'
  }
  if (!isRef(review.requirementsRef) || !sameRef(review.requirementsRef, asset.requirementsRef)) {
    reasons.push('review.requirementsRef 与当前 requirementsRef 不一致')
    return 'unknown'
  }
  const frozen = Array.isArray(asset.requirementsSnapshot) ? asset.requirementsSnapshot
    : Array.isArray(review.requirements) ? review.requirements : undefined
  if (!frozen) {
    reasons.push('缺少冻结需求快照')
    return 'unknown'
  }
  if (review.requirementsHash !== contentHash(frozen)) {
    reasons.push('requirementsHash 与冻结需求不匹配')
    return 'unknown'
  }
  if (asset.requirementsHash !== undefined && asset.requirementsHash !== review.requirementsHash) {
    reasons.push('asset.requirementsHash 与审查记录不一致')
    return 'unknown'
  }
  if (Array.isArray(review.requirements) && contentHash(review.requirements) !== contentHash(frozen)) {
    reasons.push('审查需求快照与当前冻结需求不一致')
    return 'unknown'
  }
  const items = Array.isArray(review.items) ? review.items : []
  try{if(!frozen.length)throw new Error();parseProductConsistencyItems(JSON.stringify({items}),frozen,asset.document)}catch{reasons.push('逐项审查或原文引证无效');return 'unknown'}
  const frozenIds = new Set(frozen.map((requirement: any) => requirement?.id))
  if (!items.length || items.length !== frozen.length
    || items.some((item: any) => !item || !frozenIds.has(item.requirementId) || !['supported', 'contradicted', 'unknown'].includes(item.status) || typeof item.reason !== 'string' || !item.reason.trim())) {
    reasons.push('审查 items 与冻结需求不是逐项有效对应')
    return 'unknown'
  }
  if (items.some((item: any) => item.status === 'contradicted')) {
    reasons.push('审查记录存在与需求矛盾的项')
    return 'blocked'
  }
  if (review.status === 'blocked' || review.passed === false) {
    reasons.push('独立审查状态为 blocked')
    return 'blocked'
  }
  if (review.status === 'passed' && review.passed === true && items.every((item: any) => item.status === 'supported')) {
    reasons.push('独立审查逐项 supported，且文档与冻结需求哈希匹配')
    return 'passed'
  }
  reasons.push('审查状态与逐项结果不一致，不能自行声明通过')
  return 'unknown'
}

function dramaSemantic(asset: any, reasons: string[]): SemanticStatus {
  const review = asset?.review
  if (!review || typeof review !== 'object' || review.kind !== 'model_review' || typeof review.taskId !== 'string' || !review.taskId.trim()) {
    reasons.push('缺少计划级独立审查任务记录')
    return 'unknown'
  }
  if (!Array.isArray(review.issues)) {
    reasons.push('计划级审查缺少 issues 列表')
    return 'unknown'
  }
  if (review.passed === false || review.issues.length) {
    reasons.push('计划级审查未通过')
    return 'blocked'
  }
  if (review.passed === true && review.issues.length === 0) {
    reasons.push('仅计划级模型审查通过；成片内容仍需另行人工审片')
    return 'passed'
  }
  reasons.push('计划级审查状态不明确')
  return 'unknown'
}

function stateImagesForVariants(asset: any, reasons: string[]): StateImagesStatus {
  const candidates = candidatesOf(asset)
  if (!candidates.length) {
    reasons.push('没有候选，无法确认必要状态图')
    return 'unknown'
  }
  const criteria = Array.isArray(asset.criteria) ? asset.criteria : []
  const hasStateSignal = criteria.some((criterion: any) => criterion?.kind === 'acceptance_case' || criterion?.kind === 'acceptance_unavailable')
    || candidates.some(candidate => Boolean(candidate?.imageManifest?.stateCoverage))
  if (!isRef(asset.requirementsRef)) {
    if (hasStateSignal) {
      reasons.push('缺少 requirementsRef，无法按确认验收契约重算状态图')
      return 'unknown'
    }
    reasons.push('未绑定确认需求且没有状态图契约')
    return 'not_applicable'
  }
  try{assertRequirementCriteria(asset)}catch{reasons.push('确认需求与状态验收契约不匹配');return 'unknown'}
  let incomplete = false, unknown = false
  for (const candidate of candidates) {
    const name = typeof candidate.id === 'string' ? candidate.id : '未命名候选'
    let gaps: any[]
    try {
      gaps = stateEvidenceGaps(criteria, candidate)
    } catch {
      gaps = []
      unknown = true
      reasons.push('候选 ' + name + ' 的状态图无法重算')
      continue
    }
    if (gaps.some((gap: any) => gap?.reason === 'confirmed_acceptance_contract_required' || gap?.id === 'state-contracts')) {
      unknown = true
      reasons.push('候选 ' + name + ' 缺少已确认的行为验收契约，状态图无法判定完整')
    }
    if (gaps.some((gap: any) => gap?.reason === 'state_evidence_required')) {
      incomplete = true
      reasons.push('候选 ' + name + ' 缺少与当前验收步骤对应的状态图')
    }
    const manifest = candidate.imageManifest
    const filesMatch = Boolean(manifest && Array.isArray(manifest.files) && manifest.files.length
      && typeof candidate.htmlHash === 'string' && manifest.sourceHash === candidate.htmlHash)
    if (!gaps.length && !filesMatch) {
      unknown = true
      reasons.push('候选 ' + name + ' 的状态图文件列表或源哈希不匹配')
    }
  }
  if (incomplete) return 'incomplete'
  if (unknown) return 'unknown'
  reasons.push('必要状态图按 stateEvidenceGaps 重算齐全，文件列表与源哈希匹配（未复核文件字节）')
  return 'complete'
}

function stateImages(kind: EvidenceKind, asset: any, reasons: string[]): StateImagesStatus {
  if (kind === 'variants') return stateImagesForVariants(asset, reasons)
  reasons.push(kind === 'artifact' ? '工件验证不提供状态图清单' : kind === 'product' ? '产品方案不适用状态图核查' : '短剧计划不适用状态图核查')
  return 'not_applicable'
}

function comparison(kind: EvidenceKind, asset: any, reasons: string[]): ComparisonStatus {
  if (kind !== 'variants') {
    reasons.push(kind === 'artifact' ? '工件验证不声明设计对照状态' : kind === 'product' ? '产品方案不适用设计对照' : '短剧计划不适用设计对照')
    return 'not_applicable'
  }
  if (!isRef(asset?.requirementsRef)) {
    reasons.push('未绑定确认需求，不声明设计对照状态')
    return 'not_applicable'
  }
  const status = asset.comparisonStatus
  if (status === 'revised-requires-comparison' || status === 'revised_requires_comparison') {
    reasons.push('改版候选需要重新对照')
    return 'revised_requires_comparison'
  }
  const candidates=candidatesOf(asset)
  if(candidates.length<2){reasons.push('单候选不作跨方案对照声明');return 'not_applicable'}
  if(status==='comparable'&&typeof asset.scenarioHash==='string'&&candidates.every(c=>c.imageManifest?.scenarioHash===asset.scenarioHash)){
   let complete=true
   for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++)if(!(asset.layoutComparisons??[]).some((p:any)=>p.first===candidates[i].id&&p.second===candidates[j].id&&Number.isFinite(p.distance)&&p.threshold>=0.06&&p.distance>=p.threshold))complete=false
   if(complete){reasons.push('实际场景哈希和成对构图测量匹配');return 'comparable'}
  }
  if (asset.previousRef) {
    reasons.push('改版候选未记录新的对照结果')
    return 'unknown'
  }
  reasons.push('缺少可核对的对照状态')
  return 'unknown'
}

function selectionBinding(kind: EvidenceKind, asset: any, selection: any, candidates: any[]): boolean {
  if (!selection || typeof selection !== 'object') return false
  let bound = false
  for (const key of ['targetRef', 'assetRef', 'outputRef', 'selectedRef', 'artifactRef']) {
    if (selection[key] === undefined) continue
    if (!isRef(selection[key]) || !sameRef(selection[key], toRef(asset))) return false
    bound = true
  }
  if (kind === 'variants') {
    if (selection.variantSetRef !== undefined) {
      if (!isRef(selection.variantSetRef) || !sameRef(selection.variantSetRef, toRef(asset))) return false
      bound = true
    }
    return bound && typeof selection.variantId === 'string' && candidates.some(candidate => candidate?.id === selection.variantId)
  }
  if (kind === 'artifact') {
    if (selection.specRef !== undefined) {
      if (!isRef(selection.specRef) || !isRef(asset?.specRef) || !sameRef(selection.specRef, asset.specRef)) return false
      bound = true
    }
    return bound
  }
  if (kind === 'product') {
    if (selection.productRef !== undefined) {
      if (!isRef(selection.productRef) || !sameRef(selection.productRef, toRef(asset))) return false
      bound = true
    }
    return bound
  }
  if (selection.planRef !== undefined || selection.dramaRef !== undefined) {
    const planRef = selection.planRef ?? selection.dramaRef
    if (!isRef(planRef) || !sameRef(planRef, toRef(asset))) return false
    bound = true
  }
  return bound
}

function humanAcceptance(kind: EvidenceKind, asset: any, options: EvidenceOptions, reasons: string[]): HumanAcceptanceStatus {
  const selection = options.selection
  if (!selection || typeof selection !== 'object') {
    reasons.push('没有显式选择记录；模型执行 completed、eligible 或自述字段都不算真人验收')
    return 'unrecorded'
  }
  if (selection.selectionMode !== 'human') {
    reasons.push('选择模式不是 human（例如工程回放），不能声明真人主动验收')
    return 'unrecorded'
  }
  const candidates = candidatesOf(asset)
  if (!selectionBinding(kind, asset, selection, candidates)) {
    reasons.push('选择记录没有准确绑定所选目标，不能声明真人主动验收')
    return 'unrecorded'
  }
  reasons.push('仅有显式 human 选择记录的用户自述，仍不是第三方真人验收通过')
  return 'self_declared'
}

/**
 * Pure evidence summary. It never reads files, never calls a model and never
 * treats eligibility, generation completion or model self-reports as human
 * acceptance. It deliberately returns only JSON-safe strings/arrays.
 */
export function summarizeOutputEvidence(kind: EvidenceKind, asset: any, options: EvidenceOptions = {}): OutputEvidenceSummary {
  if (!['variants', 'artifact', 'product', 'drama'].includes(kind)) throw new Error('INVALID_EVIDENCE_KIND')
  if (!asset || typeof asset !== 'object') throw new Error('INVALID_EVIDENCE_ASSET')
  const reasons: OutputEvidenceSummary['reasons'] = {
    applicability: [], generation: [], behavior: [], semantic: [], stateImages: [], comparison: [], humanAcceptance: [],
  }
  const result: OutputEvidenceSummary = {
    kind,
    applicability: applicability(kind, asset, options, reasons.applicability),
    generation: generation(kind, asset, options.verification, reasons.generation),
    behavior: behavior(kind, asset, options, reasons.behavior),
    semantic: semantic(kind, asset, options, reasons.semantic),
    stateImages: stateImages(kind, asset, reasons.stateImages),
    comparison: comparison(kind, asset, reasons.comparison),
    humanAcceptance: humanAcceptance(kind, asset, options, reasons.humanAcceptance),
    labels: [],
    reasons,
  }
  result.labels = (Object.keys(reasons) as Dimension[]).map(dimension => LABELS[dimension][result[dimension]]!)
  if (kind === 'drama') result.labels.push('短剧：仅记录技术生成与计划级审查，不代表成片内容验收')
  if (kind === 'variants' && result.stateImages === 'complete') result.labels.push('状态图：清单已核对，选定时复核文件一致性')
  return result
}
