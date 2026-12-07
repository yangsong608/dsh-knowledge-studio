import type { Layout, LayoutOptions } from './layout.ts'
import { Assets } from './assets.ts'
import { CardStore, type WriteRequest } from './store.ts'
import { Sources, sanitize } from './source.ts'
import { SearchIndex, type SearchOptions } from './index-db.ts'
import { State } from './state.ts'
import { tokenize } from './tokenize.ts'
import { fail } from '../shared/errors.ts'
import { contentHash } from '../shared/schema.ts'
export class KnowledgeService {
  readonly store: CardStore; readonly sources: Sources; readonly index: SearchIndex; readonly state: State; readonly assets: Assets
  readonly root: string
  readonly layout: Layout
  constructor(root: string, options: { localRoots?: string[]; fetcher?: typeof fetch } & LayoutOptions & SearchOptions = {}) {
    this.root = root
    this.store = new CardStore(root,options); this.layout = this.store.layout; this.sources = new Sources(root, options.localRoots, options.fetcher, this.layout)
    this.state = new State(root,this.layout); this.assets = new Assets(root,this.store,this.state); this.index = new SearchIndex(root, this.store,options)
  }
  snapshot(input: any, project?: string): Promise<any> { return this.sources.snapshot(input, project) }
  write(request: WriteRequest): any {
    sanitize(JSON.stringify(request.cardDraft))
    const card = request.cardDraft
    const evidenceProject = card.scope === 'project' ? request.project : undefined
    // Validate before canonical hashing, journaling, or returning neighbor content.
    this.sources.evidence(card.evidence as any[], evidenceProject)
    if (card.type === 'matrix') this.assets.read('matrix',card.matrixRef as any,card.scope==='project'?request.project:undefined)
    const started = performance.now(), neighbors: any[] = [], tokens = new Set(tokenize(String(card.title)+' '+String(card.intent)))
    for (const {card:other,tokens:otherTokens} of this.index.reviewEntries(evidenceProject)) {
      if (other.id === card.id) {
        if (Number(card.confidence) > Number(other.confidence) && !(card.evidence as any[]).some(e => !(other.evidence as any[]).some((old: any) => contentHash(old) === contentHash(e)))) fail('EVIDENCE_REQUIRED_FOR_CONFIDENCE')
        continue
      }
      const sharedTokens = [...tokens].filter(t=>otherTokens.has(t)), denominator = Math.min(tokens.size,otherTokens.size)
      const overlap = denominator ? sharedTokens.length / denominator : null
      const same = String(card.body).normalize('NFKC').trim() === other.body.normalize('NFKC').trim() && contentHash(card.constraints) === contentHash(other.constraints) && contentHash(card.evidence) === contentHash(other.evidence)
      if (same) fail('EXACT_DUPLICATE', { opponent: { id: other.id, revision: other.revision, contentHash: other.contentHash }, actions: ['reuse','merge','cancel'] })
      if (overlap !== null && overlap >= 0.2) neighbors.push({ ref: { id: other.id, revision: other.revision, contentHash: other.contentHash }, kind: 'overlap', sharedTokens, conditions: { incoming: card.constraints, existing: other.constraints }, containment: overlap, severity: overlap >= 0.3 ? 'high' : 'warning' })
    }
    const neighborReviewMs = performance.now()-started
    const result = this.store.write(request)
    try { this.index.rebuild(); this.state.db.prepare("UPDATE operations SET stage='indexed' WHERE kind='card_write' AND stage='index_pending'").run(); return { ...result, indexed: true, neighbors, neighborReviewMs } }
    catch { return { ...result, indexed: false, neighbors, neighborReviewMs, warnings: ['index_pending'] } }
  }
  query(input: any, context?: {taskId:string;requestId:string}): any {
    const result = this.index.query(input)
    for (const hit of result.hits) this.state.event('returned', hit.ref, input.project, { why: hit.why },context)
    return result
  }
  rebuild(): any { const result = this.index.rebuild(); this.state.db.prepare("UPDATE operations SET stage='indexed' WHERE kind='card_write' AND stage='index_pending'").run(); return result }
  read(ref: any, project?: string, context?: {taskId:string;requestId:string}): any {
    const card = this.store.read(ref, project)
    this.sources.evidence(card.evidence as any[], card.scope === 'project' ? project : undefined)
    if (card.type === 'matrix') this.assets.read('matrix',card.matrixRef as any,card.scope==='project'?project:undefined)
    this.state.event('read', card, project, {},context)
    return card
  }
  close(): void { this.sources.stop(); this.index.close(); this.state.close(); this.store.close() }
}
