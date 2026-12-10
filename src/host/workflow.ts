import {assertRequirementCriteria,assertCandidateEvidence,assertUIPlanBinding} from './design-eligibility.ts'
import { randomUUID, createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative } from 'node:path'
import { Assets, type Asset } from './assets.ts'
import type { KnowledgeService } from './knowledge.ts'
import { BrowserChecker } from './browser.ts'
import { aggregate, browserQuality } from './verify.ts'
import { combinations, rule } from './matrix.ts'
import { renderPage, resolveTokens } from './template.ts'
import { contentHash, type Ref } from '../shared/schema.ts'
import { fail } from '../shared/errors.ts'
import { safeId, within } from './paths.ts'
import { sanitize, textHash } from './source.ts'
import {assertRequirementsCurrent,requirementsCompatibility} from './requirement-binding.ts'

export const toRef = (asset: Ref): Ref => ({ id: asset.id, revision: asset.revision, contentHash: asset.contentHash })
export class Workflow {
  readonly kb: KnowledgeService; readonly assets: Assets; readonly checker: BrowserChecker
  readonly semantic?: (input: any) => Promise<any>
  private closed = false
  constructor(kb: KnowledgeService, options: { executablePath?: string; semantic?: (input: any) => Promise<any> } = {}) {
    this.kb = kb; this.assets = kb.assets; this.checker = new BrowserChecker(options.executablePath); this.semantic = options.semantic
    for (const row of kb.state.db.prepare("SELECT * FROM operations WHERE kind='register_spec' AND stage='prepared'").all()) this.finishSpec(String(row.operation_id), JSON.parse(String(row.journal_json)))
    for (const row of kb.state.db.prepare("SELECT * FROM operations WHERE kind='register_artifact' AND stage='prepared'").all()) this.finishArtifact(String(row.operation_id), JSON.parse(String(row.journal_json)))
    for (const row of kb.state.db.prepare("SELECT * FROM operations WHERE kind='project_lifecycle' AND stage='prepared'").all()) this.finishLifecycle(String(row.operation_id), JSON.parse(String(row.journal_json)))
    for (const row of kb.state.db.prepare("SELECT * FROM operations WHERE kind='select_project' AND stage='prepared'").all()) this.finishSelection(String(row.operation_id), JSON.parse(String(row.journal_json)))
  }
  private assertOpen(): void { if (this.closed) fail('APPLICATION_CLOSED') }
  private assertWritable(ref: Ref): Asset { this.assertOpen(); return this.context(ref) }
  project(action: string, input: any): any {
    this.assertOpen()
    const id = safeId(input.id ?? input.project ?? input.ref?.id)
    return this.kb.store.coordinate('project-' + id, () => this.projectUnlocked(action, input))
  }
  private projectUnlocked(action: string, input: any): any {
    const id = safeId(input.id ?? input.project ?? input.ref?.id)
    if (action === 'create') {
      sanitize(JSON.stringify(input))
      if (!input.positioning?.trim() || !input.audience?.trim() || !['desktop','mobile','video'].includes(input.constraints?.platform)) fail('PROJECT_CONTEXT_REQUIRED')
      const project = this.assets.save('project', { ...input, id, status: 'active', refs: input.refs ?? [], decisions: [], hypotheses: input.hypotheses ?? [], assets: [] }, 0, input.operationId)
      for (const dir of ['cards', 'design', 'ui', 'demo', 'docs', 'canvas', 'verification']) mkdirSync(this.kb.layout.path(join('projects', id, dir)), { recursive: true, mode: 0o700 })
      return project
    }
    const project = this.assets.current('project', id)
    if (action === 'get') return project
    if ((input.expectedRevision ?? project.revision) !== project.revision) fail('REVISION_CONFLICT')
    if (!['update', 'archive', 'delete', 'restore'].includes(action)) fail('INVALID_ACTION')
    if (project.status !== 'active' && action === 'update') fail('PROJECT_READ_ONLY')
    const patch = action === 'update' ? input.patch : { status: action === 'archive' ? 'archived' : action === 'delete' ? 'deleted' : 'active' }
    sanitize(JSON.stringify(patch))
    if (action === 'update') {
      if (Object.keys(patch).some(k => !['positioning','audience','constraints','tokens','hypotheses','refs'].includes(k))) fail('INVALID_PROJECT_PATCH')
      return this.assets.save('project', { ...project, ...patch, id }, input.expectedRevision ?? project.revision, input.operationId)
    }
    const operationId = input.operationId ?? 'lifecycle-' + randomUUID(), journal = { project: id, action, previous: project, next: { ...project, ...patch, id } }
    const db = this.kb.state.db; db.exec('BEGIN IMMEDIATE')
    try {
      if (action === 'archive' || action === 'delete') this.consumeIntent(input.userIntentRef, id, action, { projectRef: toRef(project) })
      db.prepare("INSERT INTO operations VALUES(?,'project_lifecycle','prepared',?,?)").run(operationId, JSON.stringify(journal), new Date().toISOString()); db.exec('COMMIT')
    } catch (e) { db.exec('ROLLBACK'); throw e }
    return this.finishLifecycle(operationId, journal)
  }
  private finishLifecycle(operationId: string, journal: any): Asset {
    const base = this.kb.layout.path(join('projects', journal.project)), cards = within(base, join(base, 'cards')), trash = within(base, join(base, '.trash/cards'))
    if (journal.action === 'delete' && existsSync(cards)) {
      if (existsSync(trash)) fail('RECOVERY_CONFLICT')
      mkdirSync(dirname(trash), { recursive: true, mode: 0o700 }); renameSync(cards, trash)
    }
    if (journal.action === 'restore' && existsSync(trash)) { if (existsSync(cards)) fail('RECOVERY_CONFLICT'); renameSync(trash, cards) }
    const result = this.assets.save('project', journal.next, journal.previous.revision, operationId + '-project')
    this.kb.state.db.prepare("UPDATE operations SET stage='stored' WHERE operation_id=?").run(operationId)
    this.kb.rebuild(); return result
  }
  private context(ref: Ref): Asset {
    const project = this.assets.read('project', ref), current = this.assets.current('project', ref.id)
    if (current.status !== 'active') fail('PROJECT_READ_ONLY')
    if (contentHash(project.constraints) !== contentHash(current.constraints) || contentHash(project.tokens ?? null) !== contentHash(current.tokens ?? null)) fail('PROJECT_CHANGED')
    if (project.constraints?.platform !== 'desktop' || !Number.isInteger(project.constraints.entries) || !Number.isInteger(project.constraints.minWidth) || project.constraints.minWidth < 320 || project.hypotheses?.some((h: any) => h.status === 'pending' && h.affects?.includes('hard'))) fail('UNKNOWN_HARD_CONSTRAINT')
    return project
  }
  matrix(draft: any, project?: string): Asset {
    this.assertOpen()
    sanitize(JSON.stringify(draft))
    const axes = draft.axes ?? Object.fromEntries(Object.entries(draft.dimensions ?? {}).map(([key,value]:[string,any])=>[key,Array.isArray(value)?value:value.values]))
    draft = {...draft,axes,criteria:draft.criteria??draft.qualityChecks,guidance:draft.guidance??[]}
    combinations(draft.axes)
    if (!Array.isArray(draft.criteria) || !draft.criteria.length || !draft.criteria.some((c: any) => c.mandatory) || draft.criteria.length > 100 || !Array.isArray(draft.rules)) fail('INVALID_CHECK_PLAN')
    const ids = new Set<string>()
    for (const c of draft.criteria) { safeId(c.id); if (ids.has(c.id) || typeof c.kind !== 'string' || typeof c.mandatory !== 'boolean' || c.id.startsWith('system-')) fail('INVALID_CHECK_PLAN'); ids.add(c.id) }
    const sample = combinations(draft.axes)[0]!
    if (!Array.isArray(draft.guidance) || draft.guidance.length>100) fail('INVALID_GUIDANCE')
    for (const g of draft.guidance) { safeId(g.id); if (!Number.isFinite(g.score) || Math.abs(g.score)>100 || typeof g.reason!=='string' || !g.reason.trim()) fail('INVALID_GUIDANCE'); rule(g.when,{platform:'desktop',entries:7,minWidth:1280,...sample,...(draft.ruleContext??{})}) }
    for (const r of draft.rules) rule(r, { platform: 'desktop', entries: 7, minWidth: 1280, ...sample, ...(draft.ruleContext ?? {}) })
    if (project && this.assets.current('project', project).status !== 'active') fail('PROJECT_READ_ONLY')
    if (draft.evidence) this.kb.sources.evidence(draft.evidence, project)
    for (const ref of draft.sourceRefs ?? []) this.kb.read(ref,project)
    return this.assets.save('matrix', { ...draft, ...(project ? { projectId: project } : {}), id: safeId(draft.id), dimensions: draft.dimensions??Object.fromEntries(Object.entries(draft.axes).map(([key,values])=>[key,{label:key,values}])), qualityChecks:draft.criteria, checkerVersion: 'dsh-browser-1' }, draft.expectedRevision ?? 0, draft.operationId, project)
  }
  readMatrix(ref: Ref, project: string) {
    try { return this.assets.read('matrix', ref, project) } catch (e) { if ((e as any).code !== 'NOT_FOUND') throw e; return this.assets.read('matrix', ref) }
  }
  async variants(input: any): Promise<Asset> {
    this.assertOpen()
    const project = this.context(input.projectRef), max = input.maxVariants ?? 3
    if (!Number.isInteger(max) || max < 1 || max > 3 || !Array.isArray(input.diversityAxes) || !input.diversityAxes.length || !input.matrixRefs?.length) fail('INVALID_VARIANTS_REQUEST')
    resolveTokens(project.tokens)
    const matrices = input.matrixRefs.map((ref: Ref) => this.readMatrix(ref, project.id))
    const axes: Record<string, any[]> = {}, rules: any[] = [], criteria: any[] = [], guidance: any[] = []
    for (const matrix of matrices) {
      for (const [key, values] of Object.entries(matrix.axes)) { if (axes[key]) fail('DUPLICATE_AXIS'); axes[key] = values as any[] }
      rules.push(...matrix.rules); guidance.push(...(matrix.guidance??[])); criteria.push(...matrix.criteria)
    }
    criteria.push({ id: 'system-overflow', kind: 'no_overflow', mandatory: true }, { id: 'system-navigation', kind: 'navigation_reachable', min: project.constraints.entries, mandatory: true }, { id: 'system-table', kind: 'visible', selector: 'table', mandatory: true }, { id: 'system-filter-cycle', kind: 'filter_cycle', mandatory: true }, { id: 'system-a11y', kind: 'a11y_basics', mandatory: true }, { id: 'system-console', kind: 'console_clean', mandatory: true })
    if (new Set(criteria.map(c => c.id)).size !== criteria.length) fail('DUPLICATE_CRITERION')
    if (!Array.isArray(project.constraints.hard ?? [])) fail('UNKNOWN_HARD_CONSTRAINT')
    rules.push(...(project.constraints.hard ?? []))
    const sourceRefs = [...new Map([...(project.refs??[]), ...matrices.flatMap((matrix: any)=>matrix.sourceRefs??[])].map(ref=>[ref.id+':'+ref.revision+':'+ref.contentHash,toRef(ref)])).values()]
    for (const ref of sourceRefs) { const card = this.kb.read(ref, project.id); if (card.confidence < 0.6) fail('LOW_CONFIDENCE_DEPENDENCY'); if(card.status!=='active')fail('DEPENDENCY_REVIEW_REQUIRED') }
    if (input.diversityAxes.some((key: string) => !axes[key])) fail('INVALID_DIVERSITY_AXIS')
    const eligible: any[] = [], excluded: any[] = [], exploratory: any[] = [], seen = new Set<string>()
    const id = 'variants-' + randomUUID(), viewports = [...new Set([project.constraints.minWidth, Math.max(1440, project.constraints.minWidth)])].map(width => ({ width, height: 900 }))
    const ranked = combinations(axes).map(choices=>{const contributions=guidance.filter(g=>rule(g.when,{...project.constraints,...choices})).map(g=>({id:g.id,score:g.score,reason:g.reason}));return {choices,contributions,score:contributions.reduce((sum,g)=>sum+g.score,0)}}).sort((a,b)=>b.score-a.score)
    let qualityRuns=0, budgetExhausted=false
    for (const {choices,contributions,score} of ranked) {
      if (!rules.every(r => rule(r, { ...project.constraints, ...choices }))) { excluded.push({ choices, reason: 'hard_rule' }); continue }
      const key = JSON.stringify(input.diversityAxes.map((axis: string) => choices[axis]))
      if (seen.has(key)) continue
      let html: string
      try { html = renderPage(project, choices) } catch { excluded.push({ choices, reason: 'unsupported_template' }); continue }
      if(qualityRuns>=12){budgetExhausted=true;break} qualityRuns++
      const evidenceDir = this.kb.layout.path(join('projects', project.id, 'verification', id, 'candidate-' + (eligible.length + excluded.length + exploratory.length)))
      const quality = await this.checker.check({ 'index.html': { content: html, type: 'text/html; charset=utf-8' } }, 'index.html', criteria, viewports, evidenceDir)
      this.assertWritable(input.projectRef)
      const qualityRun = this.assets.save('verification', { id: 'quality-' + randomUUID(), projectRef: toRef(project), matrixRefs: input.matrixRefs.map(toRef), constraintsHash: contentHash(project.constraints), criteria, viewports, ...quality, overall: browserQuality(quality,criteria,viewports) }, 0, undefined, project.id)
      const candidate = { id: 'candidate-' + contentHash(choices).slice(0, 16), choices, html, htmlHash: textHash(html), score, scoreBreakdown: contributions, tradeoff: contributions.map(c=>c.reason).join('；') || '按'+String(choices.结构 ?? choices.structure)+'结构比较；无额外先验加权', qualityRunRef: toRef(qualityRun), eligibility: qualityRun.overall === 'passed' ? 'eligible' : qualityRun.overall === 'failed' ? 'ineligible' : 'unverified' }
      if (candidate.eligibility === 'eligible') { eligible.push(candidate); seen.add(key) } else exploratory.push(candidate)
      if (eligible.length >= max) break
    }
    return this.assets.save('variants', { id, projectRef: toRef(project), constraintsHash: contentHash(project.constraints), tokensHash: contentHash(project.tokens), matrixRefs: input.matrixRefs.map(toRef), diversityAxes: input.diversityAxes, sourceRefs, criteria, viewports, eligible, excluded, exploratory, blockers: eligible.length ? [] : ['no_qualified_candidate'], qualityRuns,budgetExhausted,failedRules: [...excluded.map(c => ({ choices: c.choices, reason: c.reason })), ...exploratory.map(c => ({ choices: c.choices, qualityRunRef: c.qualityRunRef, reason: c.eligibility }))] }, 0, undefined, project.id)
  }
  // Only a trusted UI handler calls this; never exposed as an Agent tool.
  intent(project: string, kind: string, detail: any): Ref {
    this.assertOpen(); safeId(project); const id = 'intent-' + randomUUID()
    this.kb.state.db.prepare('INSERT INTO intents VALUES(?,?,?,?,0)').run(id, project, kind, JSON.stringify(detail))
    return { id, revision: 1, contentHash: contentHash(detail) }
  }
  private consumeIntent(ref: Ref | undefined, project: string, kind: string, detail: any): void {
    if (!ref || ref.revision !== 1) fail('USER_INTENT_REQUIRED')
    const row = this.kb.state.db.prepare('SELECT * FROM intents WHERE id=?').get(ref.id)
    if (!row || row.project_id !== project || row.kind !== kind || Number(row.consumed) || ref.contentHash !== contentHash(detail) || contentHash(JSON.parse(String(row.detail_json))) !== ref.contentHash) fail('USER_INTENT_REQUIRED')
    this.kb.state.db.prepare('UPDATE intents SET consumed=1 WHERE id=?').run(ref.id)
  }
  private finishSelection(operationId: string, journal: any): Asset {
    const selection = this.assets.save('selection', journal.selection, 0, operationId + '-selection', journal.project)
    this.assets.save('project', { ...journal.previousProject, decisions: [...journal.previousProject.decisions, { selectionRef: toRef(selection), variantSetRef: selection.variantSetRef, variantId: selection.variantId, why: selection.why, ...(selection.selectionMode?{selectionMode:selection.selectionMode}:{}), userIntentRef: selection.userIntentRef }] }, journal.previousProject.revision, operationId + '-project')
    this.kb.state.db.prepare("UPDATE operations SET stage='stored',updated=? WHERE operation_id=?").run(new Date().toISOString(), operationId)
    return selection
  }
  select(input: any): Asset {
    this.assertOpen()
    return this.kb.store.coordinate('project-' + safeId(input.projectRef?.id), () => this.selectUnlocked(input))
  }
  private selectUnlocked(input: any): Asset {
    const project = this.context(input.projectRef), set = this.assets.read('variants', input.variantSetRef, project.id)
    assertRequirementsCurrent(this,set.requirementsRef,project.id)
    if (set.constraintsHash !== contentHash(project.constraints) || set.tokensHash !== contentHash(project.tokens)) fail('STALE_VARIANTS')
    for (const ref of set.matrixRefs) {
      const matrix = this.readMatrix(ref, project.id)
      if (this.assets.current('matrix', ref.id, matrix.projectId).contentHash !== ref.contentHash) fail('STALE_VARIANTS')
    }
    const candidate = set.eligible.find((c: any) => c.id === input.variantId)
    if (!candidate || candidate.eligibility !== 'eligible') fail('CANDIDATE_NOT_ELIGIBLE')
    assertCandidateEvidence(set,candidate,this.kb.layout,project.id,this.assets)
    const quality = this.assets.read('verification', candidate.qualityRunRef, project.id)
    if (quality.overall !== 'passed' || quality.constraintsHash !== set.constraintsHash || browserQuality(quality,set.criteria??[],set.viewports??[])!=='passed') fail('CANDIDATE_NOT_ELIGIBLE')
    if (!input.why?.trim()) fail('SELECTION_REASON_REQUIRED')
    const selectionMode=input.selectionMode??'engineering'
    if(!['engineering','human'].includes(selectionMode))fail('INVALID_SELECTION_MODE')
    const previousProject = this.assets.current('project', project.id), operationId = 'select-' + randomUUID()
    const selection = { id: 'selection-' + randomUUID(), projectRef: toRef(project), variantSetRef: toRef(set), variantId: candidate.id, constraintsHash: set.constraintsHash, why: input.why, selectionMode, userIntentRef: input.userIntentRef }
    const journal = { project: project.id, previousProject, selection }
    const db = this.kb.state.db; db.exec('BEGIN IMMEDIATE')
    try {
      const detail={variantSetRef:toRef(set),variantId:input.variantId},declared={...detail,selectionMode}
      this.consumeIntent(input.userIntentRef, project.id, 'select', input.userIntentRef?.contentHash===contentHash(declared)?declared:detail)
      db.prepare("INSERT INTO operations VALUES(?,'select_project','prepared',?,?)").run(operationId, JSON.stringify(journal), new Date().toISOString()); db.exec('COMMIT')
    } catch(e) { db.exec('ROLLBACK'); throw e }
    const result = this.finishSelection(operationId, journal)
    for(const ref of set.sourceRefs??[])this.kb.state.event('accepted',ref,project.id,{selectionRef:toRef(result)})
    return result
  }
  spec(input: any, presentation?: Record<string, unknown>): Asset {
    this.assertOpen()
    return this.kb.store.coordinate('project-' + safeId(input.projectRef?.id), () => this.specUnlocked(input, presentation))
  }
  private specUnlocked(input: any, presentation?: Record<string, unknown>): Asset {
    const project = this.context(input.projectRef), selection = this.assets.read('selection', input.selectionRef, project.id), set = this.assets.read('variants', selection.variantSetRef, project.id)
    assertRequirementsCurrent(this,set.requirementsRef,project.id)
    if (selection.constraintsHash !== contentHash(project.constraints) || set.tokensHash !== contentHash(project.tokens)) fail('STALE_SELECTION')
    for (const ref of set.matrixRefs) { const matrix = this.readMatrix(ref, project.id); if (this.assets.current('matrix', ref.id, matrix.projectId).contentHash !== ref.contentHash) fail('STALE_SELECTION') }
    const candidate = set.eligible.find((c: any) => c.id === selection.variantId)
    if (!candidate) fail('CANDIDATE_NOT_ELIGIBLE')
    assertCandidateEvidence(set,candidate,this.kb.layout,project.id,this.assets)
    const tokens = resolveTokens(project.tokens)
    const specDraft = { ...(set.uiDesignPlanRef?{uiDesignPlanRef:set.uiDesignPlanRef}:{}),...(set.requirementsRef?{requirementsRef:set.requirementsRef,requirementMatrix:set.requirementMatrix,outputKind:set.outputKind}:{}), id: 'spec-' + randomUUID(), projectId: project.id, projectRef: toRef(project), selectionRef: toRef(selection), matrixRefs: set.matrixRefs, criterionRefs: set.matrixRefs, sourceRefs:set.sourceRefs, criteria: set.criteria, viewports: set.viewports, requiredStates: ['default', 'filtered-empty', 'reset'], projectTokensHash: contentHash(tokens), resolvedTokens: tokens, hypothesisRefs: project.hypotheses ?? [], sections: { layout: { choices: candidate.choices, platform: 'desktop', entries: project.constraints.entries }, hierarchy: { primary: project.positioning, audience: project.audience }, components: [{name:'navigation',selector:'nav a',toggle:'#drawer-toggle'}, {name:'table',selector:'table',rows:'tbody tr'}, {name:'filter',selector:'#filter'}, {name:'empty-state',selector:'#empty',reset:'#clear'}], states: ['default', 'filtered-empty', 'reset'], motion: { durationMs: tokens.motion, reducedMotion: true }, responsive: { minWidth: project.constraints.minWidth, overflow: 'no blocking horizontal overflow' } } }
    const journal = { project: project.id, previousProject: this.assets.current('project',project.id), draft: { ...specDraft, ...presentation } }, operationId = 'spec-project-' + randomUUID()
    if(contentHash(journal.draft.uiDesignPlanRef??null)!==contentHash(set.uiDesignPlanRef??null))fail('SPEC_BINDING_MISMATCH')
    if(set.requirementsRef){if(!journal.draft.requirementsRef||contentHash(journal.draft.requirementsRef)!==contentHash(set.requirementsRef)||contentHash(journal.draft.requirementMatrix)!==contentHash(set.requirementMatrix)||contentHash(journal.draft.criteria)!==contentHash(set.criteria)||contentHash(journal.draft.viewports)!==contentHash(set.viewports))fail('SPEC_BINDING_MISMATCH');assertRequirementCriteria(journal.draft)}
    this.kb.state.db.prepare("INSERT INTO operations VALUES(?,'register_spec','prepared',?,?)").run(operationId,JSON.stringify(journal),new Date().toISOString())
    return this.finishSpec(operationId,journal)
  }
  private finishSpec(operationId: string,journal: any): Asset {
    const spec = this.assets.save('spec',journal.draft,0,operationId+'-spec',journal.project), previous = journal.previousProject
    const decisions = previous.decisions.map((d: any) => d.selectionRef.contentHash === spec.selectionRef.contentHash ? {...d,specRef:toRef(spec)} : d)
    this.assets.save('project',{...previous,decisions},previous.revision,operationId+'-project')
    this.kb.state.db.prepare("UPDATE operations SET stage='stored' WHERE operation_id=?").run(operationId)
    return spec
  }
  artifact(input: any): Asset {
    this.assertOpen()
    return this.kb.store.coordinate('project-' + safeId(input.projectRef?.id), () => this.artifactUnlocked(input))
  }
  /** Publish checked revision files and their report through the existing recoverable journal. */
  publishCheckedArtifact(input:any,report:any):{artifact:Asset;report:Asset}{
    this.assertOpen()
    return this.kb.store.coordinate('project-'+safeId(input.projectRef?.id),()=>{
      if(input.signal?.aborted)fail('AGENT_CANCELLED')
      if(this.assets.current('project',input.projectRef.id).contentHash!==input.projectRef.contentHash)fail('PROJECT_CHANGED')
      const source=this.assets.current('artifact',input.sourceRef.id,input.projectRef.id)
      if(source.contentHash!==input.sourceRef.contentHash||source.revision!==input.expectedRevision)fail('SOURCE_CHANGED')
      if(report.overall==='failed')fail('REVISION_VERIFICATION_FAILED')
      const artifact=this.artifactUnlocked(input,report)
      return{artifact,report:this.assets.current('verification',report.id,input.projectRef.id)}
    })
  }
  private artifactUnlocked(input: any,verification?:any): Asset {
    const project = this.context(input.projectRef), previousSpec = this.assets.read('spec', input.specRef, project.id),spec=input.replacementSpec??previousSpec
    if(input.replacementSpec){
      if(!verification)fail('INVALID_SPEC',{message:'替换规范必须通过已检查成果的统一发布流程。'})
      if(this.assets.current('spec',previousSpec.id,project.id).contentHash!==previousSpec.contentHash)fail('STALE_SPEC')
      if(spec.id!==previousSpec.id||spec.revision!==previousSpec.revision+1||contentHash(spec)!==spec.contentHash)fail('INVALID_SPEC')
      if(spec.selectionRef?.contentHash!==previousSpec.selectionRef?.contentHash||spec.designSetRef?.contentHash!==previousSpec.designSetRef?.contentHash||spec.candidateId!==previousSpec.candidateId||spec.designSourceHash!==previousSpec.designSourceHash)fail('SPEC_BINDING_MISMATCH')
    }
    assertRequirementsCurrent(this,spec.requirementsRef,project.id);assertRequirementCriteria(spec);assertUIPlanBinding(this.assets,spec,project.id)
    if ((spec.projectTokensHash ?? contentHash(spec.resolvedTokens)) !== contentHash(resolveTokens(project.tokens)) || contentHash(this.assets.read('project', spec.projectRef).constraints) !== contentHash(project.constraints)) fail('STALE_SPEC')
    const root = this.kb.layout.path(join('projects', project.id)), paths = [...new Set([input.entryPath, ...(input.resourcePaths ?? [])])] as string[]
    if (!input.entryPath?.endsWith('.html') || paths.length > 100) fail('INVALID_ARTIFACT')
    const resources = paths.map(path => {
      if (typeof path !== 'string' || path.startsWith('/') || path.includes('\\') || !['.html', '.css', '.js', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.woff', '.woff2'].includes(extname(path))) fail('INVALID_ARTIFACT')
      const full = within(root, join(root, path)); if (statSync(full).size > 5 * 1024 * 1024) fail('ARTIFACT_TOO_LARGE'); const buffer = readFileSync(full)
      if (buffer.length > 5 * 1024 * 1024) fail('ARTIFACT_TOO_LARGE')
      if (['.html', '.css', '.js', '.svg'].includes(extname(path))) sanitize(buffer.toString('utf8'))
      return { path: relative(root, full), hash: createHash('sha256').update(buffer).digest('hex') }
    })
    for (const resource of resources.filter(r => ['.html', '.css'].includes(extname(r.path)))) {
      const text = readFileSync(join(root, resource.path), 'utf8')
      for (const match of text.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^)'"\s]+)/gi)) {
        const value = match[1] ?? match[2]!
        if (value.startsWith('#') || value.startsWith('data:')) continue
        if (/^[a-z]+:|^\/\//i.test(value)) fail('EXTERNAL_RESOURCE_DENIED')
        const target = relative(root, within(root, join(root, dirname(resource.path), value.split(/[?#]/)[0]!)))
        if (!resources.some(r => r.path === target)) fail('UNDECLARED_RESOURCE')
      }
    }
    if(verification?.checkedCandidate&&contentHash(resources)!==contentHash(verification.checkedCandidate.resources))fail('ARTIFACT_CHANGED')
    const id = input.id ?? 'artifact-' + contentHash({ project: project.id, entry: input.entryPath }).slice(0,32)
    const draft = { id, projectId: project.id, specRef: toRef(spec), entryPath: input.entryPath, resources }, requestHash = contentHash({ draft, expectedRevision: input.expectedRevision ?? null,...(verification?{verification}:{}),...(input.replacementSpec?{replacementSpec:input.replacementSpec}:{}) })
    const operationId = input.operationId ?? 'register-' + randomUUID(), existing = this.kb.state.db.prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId)
    if (existing) { const journal = JSON.parse(String(existing.journal_json)); if (existing.kind !== 'register_artifact' || journal.requestHash !== requestHash) fail('OPERATION_CONFLICT'); if (existing.stage === 'prepared') return this.finishArtifact(operationId,journal); return this.assets.read('artifact',journal.result,project.id) }
    let previous: Asset | undefined
    try { previous = this.assets.current('artifact',id,project.id) } catch(e) { if ((e as any).code !== 'NOT_FOUND') throw e }
    const expectedRevision = input.expectedRevision ?? previous?.revision ?? 0
    if (expectedRevision !== (previous?.revision ?? 0)) fail('REVISION_CONFLICT')
    const journal = { project: project.id, previousProject: this.assets.current('project',project.id), draft, expectedRevision, requestHash,...(verification?{verification}:{}),...(input.replacementSpec?{replacementSpec:{draft:input.replacementSpec,expectedRevision:previousSpec.revision}}:{}) }
    this.kb.state.db.prepare("INSERT INTO operations VALUES(?,'register_artifact','prepared',?,?)").run(operationId,JSON.stringify(journal),new Date().toISOString())
    return this.finishArtifact(operationId,journal)
  }
  private finishArtifact(operationId: string,journal: any): Asset {
    // The prepared project journal blocks all reads until spec/artifact/report/decision are consistent.
    const spec=journal.replacementSpec?this.assets.save('spec',journal.replacementSpec.draft,journal.replacementSpec.expectedRevision,operationId+'-spec',journal.project):undefined
    const draft=spec?{...journal.draft,specRef:toRef(spec)}:journal.draft
    const artifact = this.assets.save('artifact',draft,journal.expectedRevision,operationId+'-artifact',journal.project)
    if(journal.verification){
      const report=this.assets.save('verification',{...journal.verification,artifactRef:toRef(artifact),specRef:artifact.specRef},0,operationId+'-verification',journal.project)
      const evidenceDir=this.kb.layout.path(join('projects',journal.project,'verification',report.id));mkdirSync(evidenceDir,{recursive:true,mode:0o700});writeFileSync(join(evidenceDir,'report.json'),JSON.stringify(report,null,2),{mode:0o600})
    }
    const previous = journal.previousProject
    let decisions=previous.decisions??[]
    if(spec){const index=decisions.findIndex((d:any)=>d.selectionRef?.contentHash===spec.selectionRef?.contentHash),base=index>=0?decisions[index]:{selectionRef:spec.selectionRef,selectionMode:spec.selectionMode??'engineering'};decisions=[...decisions.filter((_:any,i:number)=>i!==index),{...base,specRef:toRef(spec)}]}
    this.assets.save('project',{...previous,...(spec?{decisions}:{}),assets:[...previous.assets.filter((r: Ref)=>r.id!==artifact.id),toRef(artifact)]},previous.revision,operationId+'-project')
    this.kb.state.db.prepare("UPDATE operations SET stage='stored',journal_json=? WHERE operation_id=?").run(JSON.stringify({...journal,result:toRef(artifact)}),operationId)
    return artifact
  }
  artifactFiles(artifact: Asset): Record<string, { content: Buffer; type: string }> {
    const root = this.kb.layout.path(join('projects', artifact.projectId)), result: Record<string, { content: Buffer; type: string }> = {}
    const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2' }
    for (const resource of artifact.resources) {
      const content = readFileSync(within(root, join(root, resource.path)))
      if (createHash('sha256').update(content).digest('hex') !== resource.hash) fail('ARTIFACT_CHANGED')
      result[resource.path] = { content, type: types[extname(resource.path)]! }
    }
    return result
  }
  /** Check staged files before publishing a replacement. No asset or project write occurs here. */
  async checkArtifactCandidate(input: {project:string;sourceRef:Ref;specRef:Ref;artifact:any;specSnapshot?:any;signal?:AbortSignal}): Promise<any> {
    const projectId=input.project,artifact=input.artifact,spec=input.specSnapshot??this.assets.read('spec',input.specRef,projectId)
    const guard=()=>{
      this.assertOpen();if(input.signal?.aborted)fail('AGENT_CANCELLED')
      const source=this.assets.current('artifact',input.sourceRef.id,projectId),currentSpec=this.assets.current('spec',input.specRef.id,projectId)
      if(source.contentHash!==input.sourceRef.contentHash||source.revision!==input.sourceRef.revision)fail('SOURCE_CHANGED')
      if(currentSpec.contentHash!==input.specRef.contentHash)fail('STALE_SPEC')
      const currentProject=this.assets.current('project',projectId),selected=currentProject.decisions?.at(-1)?.specRef
      if(selected&&selected.contentHash!==input.specRef.contentHash)fail('STALE_SPEC')
      this.assertWritable(spec.projectRef);assertRequirementsCurrent(this,spec.requirementsRef,projectId);assertRequirementCriteria(spec);assertUIPlanBinding(this.assets,spec,projectId)
      if(artifact.projectId!==projectId||artifact.specRef?.contentHash!==spec.contentHash)fail('REF_MISMATCH')
      for(const ref of spec.matrixRefs??[]){const matrix=this.readMatrix(ref,projectId);if(this.assets.current('matrix',ref.id,matrix.projectId).contentHash!==ref.contentHash)fail('STALE_SPEC')}
      if(!spec.criteria?.length||!spec.criteria.some((criterion:any)=>criterion.mandatory))fail('INVALID_CHECK_PLAN')
      this.artifactFiles(artifact)
    }
    guard()
    const id='verify-'+randomUUID(),evidenceDir=this.kb.layout.path(join('projects',projectId,'verification',id)),files=this.artifactFiles(artifact)
    const browser=await this.checker.check(files,artifact.entryPath,spec.criteria,spec.viewports,evidenceDir)
    guard()
    let semantic:any={stage:'unavailable',reason:'isolated_reviewer_unavailable'}
    if(this.semantic){
      try{semantic=await this.semantic({projectId,artifactRef:toRef(artifact),specRef:toRef(spec),artifactSnapshot:artifact,specSnapshot:spec,criteria:spec.criteria,browserEvidence:browser,hypotheses:spec.hypothesisRefs,signal:input.signal})}
      catch{semantic={stage:'unavailable',reason:'isolated_reviewer_failed'}}
    }
    guard()
    const browserOverall=browserQuality(browser,spec.criteria,spec.viewports)
    const coverage=browserOverall==='passed'?[]:[{id:'system-browser-coverage',kind:'coverage',mandatory:true,status:browserOverall==='failed'?'fail':'unknown',reason:'required_browser_measurements_incomplete_or_failed',actual:{measurements:browser.items?.length??0},expected:{mandatory:spec.criteria.filter((c:any)=>c.mandatory).length,viewports:spec.viewports},evidencePaths:[]}]
    const items=[...(browser.items??[]),...coverage,...(Array.isArray(semantic.items)?semantic.items:[])],stages={browser:browserOverall==='needs_confirmation'&&browser.stage==='completed'?'incomplete':browser.stage,semantic:semantic.stage==='completed'&&semantic.isolationVerified===true?'completed':'unavailable'}
    return{id,projectId,artifactRef:toRef(artifact),specRef:toRef(spec),criterionRefs:spec.criterionRefs??[],checkerVersions:{browser:browser.checkerVersion??'unavailable',semantic:semantic.version??'unavailable'},viewports:spec.viewports,requiredStates:spec.requiredStates??[],items,stages,semantic,overall:aggregate(items,stages)}
  }
  async verify(input: any): Promise<Asset> {
    this.assertOpen();if(input.signal?.aborted)fail('AGENT_CANCELLED')
    const projectId = input.project ?? input.artifactRef?.projectId ?? input.specRef?.projectId
    if (!projectId) fail('PROJECT_CONTEXT_REQUIRED')
    const artifact = this.assets.read('artifact', input.artifactRef, projectId), spec = this.assets.read('spec', input.specRef, projectId)
    if (this.assets.current('artifact', artifact.id, projectId).contentHash !== artifact.contentHash || this.assets.current('spec', spec.id, projectId).contentHash !== spec.contentHash) fail('STALE_ARTIFACT')
    this.context(spec.projectRef)
    assertRequirementsCurrent(this,spec.requirementsRef,projectId);assertRequirementCriteria(spec);assertUIPlanBinding(this.assets,spec,projectId)
    const latestSpec=this.assets.current('project',projectId).decisions?.at(-1)?.specRef
    if(latestSpec&&latestSpec.contentHash!==spec.contentHash)fail('STALE_SPEC')
    for (const ref of spec.matrixRefs) { const matrix = this.readMatrix(ref, projectId); if (this.assets.current('matrix',ref.id,matrix.projectId).contentHash !== ref.contentHash) fail('STALE_SPEC') }
    if (artifact.specRef.contentHash !== spec.contentHash) fail('REF_MISMATCH')
    if (!spec.criteria.length || !spec.criteria.some((c: any) => c.mandatory)) fail('INVALID_CHECK_PLAN')
    const files = this.artifactFiles(artifact), id = 'verify-' + randomUUID(), evidenceDir = this.kb.layout.path(join('projects', projectId, 'verification', id))
    const browser = await this.checker.check(files, artifact.entryPath, spec.criteria, spec.viewports, evidenceDir)
    this.assertWritable(spec.projectRef);if(input.signal?.aborted)fail('AGENT_CANCELLED')
    this.artifactFiles(artifact)
    let semantic: any = { stage: 'unavailable', reason: 'isolated_reviewer_unavailable' }
    if (this.semantic) {
      try { semantic = await this.semantic({ projectId, artifactRef: toRef(artifact), specRef: toRef(spec), criteria: spec.criteria, browserEvidence: browser, hypotheses: spec.hypothesisRefs, signal:input.signal }) }
      catch { semantic = { stage: 'unavailable', reason: 'isolated_reviewer_failed' } }
    }
    this.assertWritable(spec.projectRef);if(input.signal?.aborted)fail('AGENT_CANCELLED')
    this.artifactFiles(artifact)
    assertRequirementsCurrent(this,spec.requirementsRef,projectId);assertRequirementCriteria(spec);assertUIPlanBinding(this.assets,spec,projectId)
    const currentSpec = this.assets.current('spec', spec.id, projectId)
    if (currentSpec.contentHash !== spec.contentHash) fail('STALE_SPEC')
    const latestAfter=this.assets.current('project',projectId).decisions?.at(-1)?.specRef
    if(latestAfter&&latestAfter.contentHash!==spec.contentHash)fail('STALE_SPEC')
    const browserOverall=browserQuality(browser,spec.criteria,spec.viewports)
    const coverage=browserOverall==='passed'?[]:[{id:'system-browser-coverage',kind:'coverage',mandatory:true,status:browserOverall==='failed'?'fail':'unknown',reason:'required_browser_measurements_incomplete_or_failed',actual:{measurements:browser.items?.length??0},expected:{mandatory:spec.criteria.filter((c:any)=>c.mandatory).length,viewports:spec.viewports},evidencePaths:[]}]
    const items = [...(Array.isArray(browser.items)?browser.items:[]), ...coverage, ...(Array.isArray(semantic.items) ? semantic.items : [])], stages = { browser: browserOverall==='needs_confirmation'&&browser.stage==='completed'?'incomplete':browser.stage, semantic: semantic.stage === 'completed' && semantic.isolationVerified === true ? 'completed' : 'unavailable' }
    const report = this.assets.save('verification', { id, projectId, artifactRef: toRef(artifact), specRef: toRef(spec), criterionRefs: spec.criterionRefs, checkerVersions: { browser: browser.checkerVersion ?? 'unavailable', semantic: semantic.version ?? 'unavailable' }, viewports: spec.viewports, requiredStates: spec.requiredStates, items, stages, semantic, overall: aggregate(items, stages) }, 0, undefined, projectId)
    if(report.overall==='passed')for(const ref of spec.sourceRefs??[])this.kb.state.event('verified',ref,projectId,{runRef:toRef(report)})
    mkdirSync(evidenceDir, { recursive: true, mode: 0o700 }); writeFileSync(join(evidenceDir, 'report.json'), JSON.stringify(report, null, 2), { mode: 0o600 })
    return report
  }
  report(ref: Ref, project: string): Asset {
    this.assertOpen()
    const report = this.assets.read('verification',ref,project), reasons: string[] = []
    if (report.artifactRef) {
      try {
        const artifact = this.assets.read('artifact',report.artifactRef,project), spec = this.assets.read('spec',report.specRef,project)
        if (this.assets.current('artifact',artifact.id,project).contentHash !== artifact.contentHash) reasons.push('artifact_revision_changed')
        if (this.assets.current('spec',spec.id,project).contentHash !== spec.contentHash) reasons.push('spec_revision_changed')
        if(!requirementsCompatibility(this,spec.requirementsRef,project).applicable)reasons.push('requirements_revision_changed')
        const latest=this.assets.current('project',project).decisions?.at(-1)?.specRef;if(latest&&latest.contentHash!==spec.contentHash)reasons.push('current_selection_spec_changed')
        this.artifactFiles(artifact); this.context(spec.projectRef)
        for (const matrixRef of spec.matrixRefs) { const matrix = this.readMatrix(matrixRef,project); if (this.assets.current('matrix',matrix.id,matrix.projectId).contentHash !== matrixRef.contentHash) reasons.push('matrix_revision_changed') }
      } catch(e) { reasons.push((e as any).code ?? 'dependency_unavailable') }
    }
    return {...report,compatibility:{applicable:reasons.length===0,reasons}}
  }
  resolve(input: any): Asset {
    this.assertOpen()
    const report = this.assets.read('verification', input.runRef, input.project), resolution = input.manualResolution
    if (!resolution?.reason?.trim() || !resolution.evidencePaths?.length || !['pass', 'fail'].includes(resolution.status) || !report.items.some((i: any) => i.id === resolution.criterionId)) fail('INVALID_MANUAL_RESOLUTION')
    const evidence = resolution.evidencePaths.map((path: string) => {
      const full = within(this.kb.layout.path(join('projects',input.project)),path)
      if (!existsSync(full) || !statSync(full).isFile() || statSync(full).size > 5*1024*1024) fail('INVALID_EVIDENCE')
      return { path: full, contentHash: createHash('sha256').update(readFileSync(full)).digest('hex') }
    })
    this.consumeIntent(resolution.userIntentRef, input.project, 'resolve', { runRef: toRef(report), criterionId: resolution.criterionId, status: resolution.status })
    const manualResolutions = [...(report.manualResolutions ?? []), { ...resolution, evidence, at: new Date().toISOString() }]
    const effective = report.items.map((item: any) => { const last = manualResolutions.filter((r: any) => r.criterionId === item.id).at(-1); return last ? { ...item, status: last.status } : item })
    return this.assets.save('verification', { ...report, manualResolutions, effectiveItems: effective, overall: aggregate(effective, report.stages) }, report.revision, input.operationId, input.project)
  }
  close(): void { this.closed = true }
}
