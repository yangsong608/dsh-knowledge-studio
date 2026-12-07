import { Layout, type LayoutOptions } from './layout.ts'
import { randomUUID } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, lstatSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { contentHash, formatCard, parseCard, validateCard, validateRef, ID, type Card, type Ref } from '../shared/schema.ts'
import { fail } from '../shared/errors.ts'
import { safeId, within } from './paths.ts'
export interface WriteRequest {
  cardDraft: Record<string, unknown>; expectedRevision: number; expectedHash?: string; operationId: string; project?: string;
}
interface Journal {
  id: string; project?: string; path: string; requestHash: string; markdown: string;
  previous?: Card; next: Ref;
}
interface Operation { stage: string; journal_json: string }
type Result = { card: Card; stored: true; indexed: false }
const domains = ['ui', 'product', 'tech', 'km', 'drama']

/** Internal persistence boundary. Public writes require the stage-2 evidence/near-neighbor gate. */
export class CardStore {
  readonly root: string
  readonly layout: Layout
  private readonly db: DatabaseSync
  constructor(dataRoot: string, options: LayoutOptions = {}) {
    this.layout = new Layout(dataRoot,options)
    this.root = this.layout.dataRoot
    mkdirSync(this.root, { recursive: true })
    for (const dir of ['kb', 'kb/cards', 'kb/matrices', 'kb/.locks', 'projects']) this.directory(dir)
    const dbPath = this.layout.path('kb/state.db')
    this.db = new DatabaseSync(dbPath)
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS operations (
        operation_id TEXT PRIMARY KEY, kind TEXT NOT NULL, stage TEXT NOT NULL,
        journal_json TEXT NOT NULL, updated TEXT NOT NULL
      );`)
    try { this.recover() } catch (e) { this.db.close(); throw e }
  }
  private directory(path: string): string {
    const target = this.layout.path(path)
    mkdirSync(target, { recursive: true, mode: 0o700 })
    return this.layout.guard(target)
  }
  private lock(id: string): () => void {
    const path = this.layout.guard(join(this.layout.kbRoot, '.locks', safeId(id) + '.lock'))
    let fd: number
    try { fd = openSync(path, 'wx', 0o600) } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
        const reclaim = path + '.reclaim'
        let guard: number
        try { guard = openSync(reclaim, 'wx', 0o600) } catch { fail('OBJECT_BUSY') }
        try {
          let pid: number
          try { pid = JSON.parse(readFileSync(path, 'utf8')).pid } catch { fail('OBJECT_BUSY') }
          if (!Number.isSafeInteger(pid) || pid < 1) fail('OBJECT_BUSY')
          try { process.kill(pid, 0); fail('OBJECT_BUSY') } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
          }
          unlinkSync(path)
        } finally { closeSync(guard); unlinkSync(reclaim) }
        return this.lock(id)
      }
      throw e
    }
    try { writeFileSync(fd, JSON.stringify({ pid: process.pid, acquired: new Date().toISOString() })); fsyncSync(fd) }
    catch (e) { closeSync(fd); unlinkSync(path); throw e }
    return () => { closeSync(fd); unlinkSync(path) }
  }
  inventoryStamp(): string {
    const dirs = [...domains.map(domain => join(this.layout.kbRoot, 'cards', domain)), join(this.layout.kbRoot,'matrices')]
    for (const entry of readdirSync(this.layout.projectRoot, { withFileTypes: true })) if (entry.isDirectory() && ID.test(entry.name)) dirs.push(join(this.layout.projectRoot, entry.name, 'cards'),join(this.layout.projectRoot,entry.name,'design/matrix'))
    const records: string[] = []
    for (const dir of dirs) if (existsSync(this.layout.guard(dir))) for (const file of readdirSync(dir).filter(f => f.endsWith('.md') || f.endsWith('.json')).sort()) {
      const path = join(dir, file), info = lstatSync(path, { bigint: true }), stat = info.isSymbolicLink() ? statSync(this.layout.guard(path), { bigint: true }) : info
      records.push([relative(this.root,path),stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':'))
    }
    records.push(JSON.stringify(this.db.prepare("SELECT operation_id,kind FROM operations WHERE stage='prepared' ORDER BY operation_id").all()))
    return contentHash(records)
  }
  list(project?: string, allProjects = false): { cards: Card[]; diagnostics: { code: string; project?: string }[] } {
    const paths = domains.flatMap(domain => {
      const dir = this.layout.guard(join(this.layout.kbRoot, 'cards', domain))
      return existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.md')).map(f => ({ path: join(dir, f), project: undefined as string | undefined })) : []
    })
    for (const entry of readdirSync(this.layout.projectRoot, { withFileTypes: true })) {
      if (!entry.isDirectory() || !ID.test(entry.name) || !allProjects && entry.name !== project) continue
      const dir = this.layout.guard(join(this.layout.projectRoot, entry.name, 'cards'))
      if (existsSync(dir)) paths.push(...readdirSync(dir).filter(f => f.endsWith('.md')).map(f => ({ path: join(dir, f), project: entry.name })))
    }
    const cards: Card[] = [], diagnostics: { code: string; project?: string }[] = [], seen = new Set<string>()
    const pending = new Set(this.db.prepare("SELECT json_extract(journal_json,'$.id') id FROM operations WHERE kind='card_write' AND stage='prepared'").all().map(row=>String(row.id)))
    for (const item of paths) {
      try {
        const card = parseCard(readFileSync(this.layout.guard(item.path), 'utf8'))
        if(pending.has(card.id))fail('RECOVERY_REQUIRED')
        if (this.cardPath(card) !== this.layout.guard(item.path) || seen.has(card.id)) fail('INVALID_CARD_PATH')
        seen.add(card.id); cards.push(card)
      } catch (e) { diagnostics.push({ code: (e as any).code ?? 'INVALID_CARD', ...(item.project ? { project: item.project } : {}) }) }
    }
    return { cards, diagnostics }
  }
  private atomic(path: string, text: string): void {
    path = this.layout.guard(path)
    mkdirSync(this.layout.guard(dirname(path)), {recursive:true,mode:0o700})
    const temp = this.layout.guard(path + '.' + randomUUID() + '.tmp')
    const fd = openSync(temp, 'wx', 0o600)
    try { writeFileSync(fd, text); fsyncSync(fd) } finally { closeSync(fd) }
    try {
      renameSync(temp, path)
      const dir = openSync(dirname(path), 'r')
      try { fsyncSync(dir) } finally { closeSync(dir) }
    } finally { if (existsSync(temp)) unlinkSync(temp) }
  }
  private find(id: string, visibility?: { project?: string }): { card: Card; path: string } | undefined {
    safeId(id)
    const paths = domains.map(domain => join(this.layout.kbRoot, 'cards', domain, id + '.md'))
    for (const entry of readdirSync(this.layout.guard(this.layout.projectRoot), { withFileTypes: true })) {
      if (entry.isDirectory() && ID.test(entry.name) && (!visibility || visibility.project === entry.name)) paths.push(join(this.layout.projectRoot, entry.name, 'cards', id + '.md'))
    }
    const hits = paths.filter(path => existsSync(path)).map(path => {
      const card = parseCard(readFileSync(this.layout.guard(path), 'utf8'))
      if (card.id !== id || this.cardPath(card) !== this.layout.guard(path)) fail('INVALID_CARD_PATH')
      return { card, path }
    })
    if (hits.length > 1) fail('DUPLICATE_ID')
    return hits[0]
  }
  private cardPath(card: Card): string {
    return this.layout.guard(card.scope === 'global'
      ? join(this.layout.kbRoot, 'cards', card.domain, card.id + '.md')
      : join(this.layout.projectRoot, safeId(card.projectId), 'cards', card.id + '.md'))
  }
  private historyPath(card: Card, revision: number): string {
    return this.layout.path(join(card.scope === 'global' ? 'kb' : 'projects/' + safeId(card.projectId), 'history/card', card.id, revision + '.md'))
  }
  private accessible(card: Card, project?: string): void {
    if (card.scope === 'project' && card.projectId !== project) fail('NOT_FOUND')
  }
  private operation(operationId: string): Operation | undefined {
    return this.db.prepare('SELECT stage, journal_json FROM operations WHERE operation_id = ?').get(operationId) as unknown as Operation | undefined
  }
  private finish(operationId: string, j: Journal): void {
    const next = parseCard(j.markdown)
    if (next.id !== j.id || next.contentHash !== j.next.contentHash || next.revision !== j.next.revision || this.cardPath(next) !== this.layout.path(j.path)) fail('INVALID_JOURNAL')
    const path = this.cardPath(next)
    const current = existsSync(path) ? parseCard(readFileSync(path, 'utf8')) : undefined
    if (current?.contentHash === next.contentHash && current.revision === next.revision) {
      this.db.prepare("UPDATE operations SET stage = 'index_pending', updated = ? WHERE operation_id = ?").run(new Date().toISOString(), operationId)
      return
    }
    if (j.previous ? !current || current.revision !== j.previous.revision || current.contentHash !== j.previous.contentHash : current !== undefined) fail('RECOVERY_CONFLICT')
    if (j.previous) {
      validateCard(j.previous)
      const history = this.historyPath(j.previous, j.previous.revision)
      const markdown = formatCard(j.previous)
      if (existsSync(history)) {
        if (readFileSync(history, 'utf8') !== markdown) fail('HISTORY_CONFLICT')
      } else this.atomic(history, markdown)
    }
    this.atomic(path, j.markdown)
    this.db.prepare("UPDATE operations SET stage = 'index_pending', updated = ? WHERE operation_id = ?").run(new Date().toISOString(), operationId)
  }
  write(request: WriteRequest): Result {
    const { cardDraft, expectedRevision, expectedHash, operationId, project } = request
    safeId(operationId)
    const id = safeId(cardDraft.id)
    if (project !== undefined) safeId(project)
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) fail('INVALID_REVISION')
    const normalized = { cardDraft, expectedRevision, expectedHash: expectedHash ?? null, project: project ?? null }
    const requestHash = contentHash(normalized)
    const release = this.lock(id)
    try {
      const operation = this.operation(operationId)
      if (operation) {
        const j = JSON.parse(operation.journal_json) as Journal
        if (j.requestHash !== requestHash || j.id !== id || j.project !== project) fail('OPERATION_CONFLICT')
        if (operation.stage === 'prepared') this.finish(operationId, j)
        return { card: this.read(j.next, project), stored: true, indexed: false }
      }
      const pending = this.db.prepare("SELECT operation_id FROM operations WHERE stage = 'prepared' AND json_extract(journal_json, '$.id') = ?").get(id)
      if (pending) fail('RECOVERY_REQUIRED')
      const current = this.find(id)
      if (current) this.accessible(current.card, project)
      if ((current?.card.revision ?? 0) !== expectedRevision || expectedHash !== undefined && current?.card.contentHash !== expectedHash) fail('REVISION_CONFLICT')
      const card = { ...cardDraft, revision: expectedRevision + 1, updated: new Date().toISOString(), contentHash: '' }
      card.contentHash = contentHash(card)
      validateCard(card)
      this.accessible(card, project)
      if (current && (current.card.scope !== card.scope || current.card.projectId !== card.projectId || current.card.domain !== card.domain)) fail('SCOPE_CHANGE_REQUIRES_MIGRATION')
      const path = this.cardPath(card)
      const next = { id, revision: card.revision, contentHash: card.contentHash }
      const journal: Journal = { id, ...(project ? { project } : {}), path: this.layout.logical(path), requestHash, markdown: formatCard(card), ...(current ? { previous: current.card } : {}), next }
      this.db.prepare("INSERT INTO operations VALUES (?, 'card_write', 'prepared', ?, ?)").run(operationId, JSON.stringify(journal), new Date().toISOString())
      this.finish(operationId, journal)
      return { card, stored: true, indexed: false }
    } finally { release() }
  }
  read(ref: Ref, project?: string): Card {
    validateRef(ref)
    if (project !== undefined) safeId(project)
    const current = this.find(ref.id, { project })
    if (!current) fail('NOT_FOUND')
    this.accessible(current.card, project)
    const pending = this.db.prepare("SELECT operation_id FROM operations WHERE stage = 'prepared' AND json_extract(journal_json, '$.id') = ?").get(ref.id)
    if (pending) fail('RECOVERY_REQUIRED')
    let card = current.card
    if (card.revision !== ref.revision) {
      const path = this.historyPath(card, ref.revision)
      if (!existsSync(path)) fail('NOT_FOUND')
      card = parseCard(readFileSync(path, 'utf8'))
    }
    this.accessible(card, project)
    if (card.id !== ref.id || card.revision !== ref.revision || card.contentHash !== ref.contentHash) fail('REF_MISMATCH')
    return card
  }
  recover(): void {
    const rows = this.db.prepare("SELECT operation_id, journal_json FROM operations WHERE kind='card_write' AND stage = 'prepared' ORDER BY updated").all()
    for (const row of rows) {
      const j = JSON.parse(String(row.journal_json)) as Journal
      const release = this.lock(safeId(j.id))
      try { this.finish(String(row.operation_id), j) } finally { release() }
    }
  }
  assetPending(kind:string,id:string,project?:string):boolean {return !!this.db.prepare("SELECT 1 FROM operations WHERE kind='asset_write' AND stage='prepared' AND json_extract(journal_json,'$.key')=?").get(kind+':'+(project??'')+':'+id)}
  coordinate<T>(id: string, action: () => T): T { const release = this.lock(id); try { return action() } finally { release() } }
  close(): void { this.db.close() }
}
