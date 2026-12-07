import { DatabaseSync } from 'node:sqlite'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fail } from '../shared/errors.ts'
import { contentHash, validateRef } from '../shared/schema.ts'
import type { CardStore } from './store.ts'
import { within } from './paths.ts'
import { tokenize, TOKENIZER_VERSION } from './tokenize.ts'

export interface SearchOptions { timezone?: string; tokenCost?: (text:string)=>number; budgetMethod?: string }
export class SearchIndex {
  readonly db: DatabaseSync
  private readonly documents = new Map<string, any>()
  private stamp = ''
  private fingerprint = ''
  diagnostics: { code: string; project?: string }[] = []
  readonly store: CardStore
  private matrices: any[] = []
  private reviews: {card:any;tokens:Set<string>}[] = []
  readonly timezone: string; readonly budgetMethod: string; private readonly tokenCost: (text:string)=>number
  constructor(root: string, store: CardStore, options: SearchOptions = {}) {
    this.timezone=options.timezone??Intl.DateTimeFormat().resolvedOptions().timeZone
    try{new Intl.DateTimeFormat('en-CA',{timeZone:this.timezone})}catch{fail('INVALID_TIMEZONE')}
    this.tokenCost=options.tokenCost??(text=>Math.ceil(text.length/2));this.budgetMethod=options.budgetMethod??'estimated_characters'
    this.store = store
    this.db = new DatabaseSync(this.store.layout.path('kb/index.db'))
    this.db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS cards(rowid INTEGER PRIMARY KEY,id TEXT UNIQUE NOT NULL,scope TEXT NOT NULL,project_id TEXT,status TEXT,domain TEXT,level TEXT,document_json TEXT NOT NULL); CREATE VIRTUAL TABLE IF NOT EXISTS cards_fts USING fts5(title,intent,body,tokenize='unicode61'); CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT); CREATE VIRTUAL TABLE IF NOT EXISTS matrices_fts USING fts5(asset_key UNINDEXED,title,intent,body,tokenize='unicode61');`)
    this.rebuild()
  }
  rebuild(force = true) {
    const stamp = this.store.inventoryStamp()
    if (!force && stamp === this.stamp) return { cards: Number(this.db.prepare('SELECT count(*) n FROM cards').get()!.n), diagnostics: this.diagnostics }
    const result = this.store.list(undefined, true)
    this.diagnostics = result.diagnostics
    const locations = [{ dir: this.store.layout.path('kb/matrices'), project: undefined as string | undefined }]
    for (const entry of readdirSync(this.store.layout.projectRoot,{withFileTypes:true})) if (entry.isDirectory() && /^[\w-]+$/.test(entry.name)) locations.push({dir:join(this.store.layout.projectRoot,entry.name,'design/matrix'),project:entry.name})
    const matrices: any[] = []
    for (const {dir,project} of locations) if (existsSync(this.store.layout.guard(dir))) for (const name of readdirSync(dir).filter(n=>n.endsWith('.json'))) {
      try { const matrix = JSON.parse(readFileSync(this.store.layout.guard(join(dir,name)),'utf8')); validateRef({id:matrix.id,revision:matrix.revision,contentHash:matrix.contentHash}); if(this.store.assetPending('matrix',matrix.id,project))fail('RECOVERY_REQUIRED'); if (matrix.schemaVersion !== 1 || matrix.contentHash !== contentHash(matrix) || name !== matrix.id+'.json' || matrix.projectId !== project) fail('INVALID_MATRIX'); matrices.push(matrix) }
      catch(e) { this.diagnostics.push({ code: (e as any).code ?? 'INVALID_MATRIX', ...(project?{project}:{}) }) }
    }
    const fingerprint = contentHash({cards:result.cards, matrices})
    if (fingerprint === this.fingerprint) { this.stamp = stamp; return { cards: result.cards.length, diagnostics: this.diagnostics } }
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.exec('DELETE FROM cards; DELETE FROM cards_fts; DELETE FROM matrices_fts')
      const insert = this.db.prepare('INSERT INTO cards(id,scope,project_id,status,domain,level,document_json) VALUES(?,?,?,?,?,?,?)')
      const fts = this.db.prepare('INSERT INTO cards_fts(rowid,title,intent,body) VALUES(?,?,?,?)')
      this.documents.clear()
      this.reviews = result.cards.map(card => ({card,tokens:new Set(tokenize(card.title+' '+card.intent))}))
      for (const card of result.cards) {
        this.documents.set(JSON.stringify(card), card)
        const row = insert.run(card.id, card.scope, card.projectId ?? null, String(card.status), card.domain, String(card.level), JSON.stringify(card))
        fts.run(row.lastInsertRowid, tokenize(card.title + ' ' + (Array.isArray(card.aliases) ? card.aliases : []).join(' ')).join(' '), tokenize(card.intent).join(' '), tokenize(card.body).join(' '))
      }
      this.matrices = matrices
      const insertMatrix = this.db.prepare('INSERT INTO matrices_fts(asset_key,title,intent,body) VALUES(?,?,?,?)')
      for (const matrix of matrices) insertMatrix.run((matrix.projectId ?? '') + ':' + matrix.id, tokenize(matrix.title ?? matrix.id).join(' '), tokenize(matrix.intent ?? JSON.stringify(matrix.axes)).join(' '), tokenize(JSON.stringify({ rules: matrix.rules, criteria: matrix.criteria })).join(' '))
      this.db.prepare("INSERT OR REPLACE INTO meta VALUES('tokenizerVersion',?)").run(TOKENIZER_VERSION)
      this.db.exec('COMMIT'); this.fingerprint = fingerprint; this.stamp = stamp
    } catch (e) { this.db.exec('ROLLBACK'); throw e }
    return { cards: result.cards.length, diagnostics: this.diagnostics }
  }
  query(input: any) {
    if (typeof input?.intent !== 'string' || !input.intent.trim()) fail('EMPTY_QUERY')
    const tokens = tokenize(input.intent), k = input.k ?? 3, budget = input.budget ?? 1800
    if (!tokens.length) fail('EMPTY_QUERY')
    if (!Number.isInteger(k) || k < 1 || k > 3 || !Number.isFinite(budget) || budget < 1) fail('INVALID_QUERY')
    this.rebuild(false)
    const match = tokens.map(t => '"' + t.replaceAll('"', '""') + '"').join(' OR ')
    if (input.assetKind === 'matrix') return this.queryMatrices(input,tokens,k,budget,match)
    if (input.assetKind && input.assetKind !== 'card') fail('INVALID_QUERY')
    const rows = this.db.prepare(`SELECT c.document_json,bm25(cards_fts,1,1,1) AS rank FROM cards_fts JOIN cards c ON c.rowid=cards_fts.rowid WHERE cards_fts MATCH ? AND (c.scope='global' OR c.project_id=?)`).all(match, input.project ?? null)
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: this.timezone }).format(new Date())
    const filtered: { id: string; reason: string }[] = [], eligible: any[] = []
    for (const row of rows) {
      const card = this.documents.get(String(row.document_json))
      if (!card) fail('INDEX_CORRUPT')
      if (card.scope !== 'global' && card.projectId !== input.project) continue
      let reason: string | undefined
      if (input.statusMode !== 'all' && !['active', 'conflict'].includes(card.status)) reason = card.status
      if (input.domain && input.domain !== card.domain || input.level && input.level !== card.level) reason = 'domain_or_level'
      if (input.constraints && Object.entries(card.constraints).some(([key, value]) => key in input.constraints && !(Array.isArray(value) ? value.includes(input.constraints[key]) : input.constraints[key] === value) && ['platform'].includes(key))) reason = 'hard_constraint'
      if (reason) { filtered.push({ id: card.id, reason }); continue }
      const stale = card.review_due && card.review_due.slice(0, 10) <= today
      const projectBoost = (input.refs ?? []).some((ref: any) => ref.id === card.id && ref.revision === card.revision && ref.contentHash === card.contentHash) ? 1.3 : 1
      const stateWeight = (card.status === 'conflict' ? 0.5 : 1) * (stale ? 0.8 : 1)
      eligible.push({ card, ref: { id: card.id, revision: card.revision, contentHash: card.contentHash }, title: card.title, intent: card.intent, confidence: card.confidence, status: card.status, stale: !!stale, score: -Number(row.rank) * projectBoost * stateWeight, why: { scope: card.scope, projectBoost, stateWeight } })
    }
    eligible.sort((a, b) => b.score - a.score || a.ref.id.localeCompare(b.ref.id))
    const hits: any[] = []; let used = 0
    for (const result of eligible.slice(0, k)) {
      const { card, ...hit } = result
      const fieldText: Record<string,string> = { title: card.title, intent: card.intent, body: card.body, aliases: (Array.isArray(card.aliases) ? card.aliases : []).join(' ') }
      const fieldTokens = Object.fromEntries(Object.entries(fieldText).map(([key,value]) => [key, new Set(tokenize(value))]))
      hit.why.fields = Object.keys(fieldText).filter(field => tokens.some(t => fieldTokens[field]!.has(t)))
      hit.why.tokens = tokens.filter(t => hit.why.fields.some((field: string) => fieldTokens[field]!.has(t)))
      const cost = this.cost(hit); if (used + cost > budget) break; hits.push(hit); used += cost
    }
    return { hits, budgetMethod: this.budgetMethod, budgetUsed: used, truncationReason: hits.length < Math.min(k,eligible.length) ? 'budget' : eligible.length > k ? 'max_results' : null, matchedCount: eligible.length, filtered, truncated: hits.length < eligible.length, warnings: this.diagnostics.filter(d => !d.project || d.project === input.project).map(d => d.code) }
  }
  private cost(value: unknown):number { const cost=this.tokenCost(JSON.stringify(value)); if(!Number.isFinite(cost)||cost<0)fail('INVALID_TOKEN_MEASUREMENT');return Math.ceil(cost) }
  reviewEntries(project?: string) { this.rebuild(false); return this.reviews.filter(entry=>entry.card.scope==='global'||entry.card.projectId===project) }
  private queryMatrices(input: any, tokens: string[], k: number, budget: number, match: string) {
    const rows = this.db.prepare('SELECT asset_key,bm25(matrices_fts) rank FROM matrices_fts WHERE matrices_fts MATCH ? ORDER BY rank,asset_key').all(match)
    const hits: any[] = []; let used = 0, matchedCount = 0
    for (const row of rows) {
      const matrix = this.matrices.find(m => (m.projectId ?? '') + ':' + m.id === row.asset_key)
      if (!matrix || matrix.projectId && matrix.projectId !== input.project) continue
      matchedCount++
      if (hits.length >= k) continue
      const hit = { kind: 'matrix', ref: { id: matrix.id, revision: matrix.revision, contentHash: matrix.contentHash }, title: matrix.title ?? matrix.id, intent: matrix.intent ?? '设计矩阵', why: { tokens, fields: ['matrix'], scope: matrix.projectId ? 'project' : 'global', projectBoost: 1, stateWeight: 1 } }
      const cost = this.cost(hit); if (used+cost<=budget) { hits.push(hit); used+=cost }
    }
    return { hits, matchedCount, filtered: [], truncated: hits.length < matchedCount, budgetMethod: this.budgetMethod, budgetUsed: used, truncationReason: hits.length < Math.min(k,matchedCount) ? 'budget' : matchedCount > k ? 'max_results' : null, warnings: this.diagnostics.filter(d => !d.project || d.project === input.project).map(d => d.code) }
  }
  close() { this.db.close() }
}
