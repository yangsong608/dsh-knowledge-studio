import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, openSync, fsyncSync, closeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parse, stringify } from 'yaml'
import { contentHash, validateRef, type Ref } from '../shared/schema.ts'
import { fail } from '../shared/errors.ts'
import { safeId, within } from './paths.ts'
import type { CardStore } from './store.ts'
import type { State } from './state.ts'
export type Asset = Record<string, any> & Ref
const kinds = ['project', 'matrix', 'variants', 'selection', 'spec', 'artifact', 'verification', 'checklist', 'intent', 'export', 'draft', 'brief', 'requirements', 'product', 'drama', 'video', 'revision', 'ui-design-plan', 'ui-reference']
export class Assets {
  readonly root: string; readonly store: CardStore; readonly state: State
  constructor(root: string, store: CardStore, state: State) { this.root = root; this.store = store; this.state = state; this.recover() }
  path(kind: string, id: string, project?: string, revision?: number): string {
    if (!kinds.includes(kind)) fail('INVALID_ASSET_KIND')
    safeId(id); if (project) safeId(project)
    const base = kind==='project' ? join('projects',id) : project ? join('projects', project) : 'kb'
    const path = revision ? join(base, 'history', kind, id, revision + '.json') : kind === 'project' ? join('projects', id, 'project.md') : kind === 'matrix' && !project ? join('kb/matrices', id + '.json') : join(base, 'design', kind, id + '.json')
    return this.store.layout.path(path)
  }
  private decode(path: string): Asset {
    const text = readFileSync(this.store.layout.guard(path), 'utf8')
    const asset = path.endsWith('.md') ? parse(text.replace(/^---\n/, '').replace(/\n---\n$/, '')) : JSON.parse(text)
    validateRef(asset)
    if ((asset as Asset).schemaVersion !== 1 || contentHash(asset) !== asset.contentHash) fail('HASH_MISMATCH')
    return asset as Asset
  }
  current(kind: string, id: string, project?: string): Asset {
    const owner = kind === 'project' ? id : project
    if (owner && this.state.db.prepare("SELECT 1 FROM operations WHERE kind IN ('select_project','project_lifecycle','register_artifact','register_spec') AND stage='prepared' AND json_extract(journal_json,'$.project')=?").get(owner)) fail('RECOVERY_REQUIRED')
    const path = this.path(kind, id, project)
    if (!existsSync(path)) fail('NOT_FOUND')
    const row = this.state.db.prepare("SELECT operation_id FROM operations WHERE kind='asset_write' AND stage='prepared' AND json_extract(journal_json,'$.key')=?").get(kind + ':' + (project ?? '') + ':' + id)
    if (row) fail('RECOVERY_REQUIRED')
    return this.decode(path)
  }
  /** Read one exact historical revision. Current-only callers must never use this to sign output. */
  history(kind: string, id: string, revision: number, project?: string): Asset {
    safeId(id); if (project) safeId(project)
    if (!Number.isSafeInteger(revision) || revision < 1) fail('INVALID_REF')
    const path = this.path(kind, id, project, revision)
    if (!existsSync(path)) fail('NOT_FOUND')
    return this.decode(path)
  }
  read(kind: string, ref: Ref, project?: string): Asset {
    validateRef(ref)
    let asset = this.current(kind, ref.id, project)
    if (asset.revision !== ref.revision) { const path = this.path(kind, ref.id, project, ref.revision); if (!existsSync(path)) fail('NOT_FOUND'); asset = this.decode(path) }
    if (asset.id !== ref.id || asset.revision !== ref.revision || asset.contentHash !== ref.contentHash) fail('REF_MISMATCH')
    return asset
  }
  private atomic(path: string, value: Asset) {
    mkdirSync(this.store.layout.guard(dirname(path)), { recursive: true, mode: 0o700 })
    const text = path.endsWith('.md') ? '---\n' + stringify(value) + '---\n' : JSON.stringify(value, null, 2)
    const temp = path + '.' + randomUUID() + '.tmp', fd = openSync(temp, 'wx', 0o600)
    try { writeFileSync(fd, text); fsyncSync(fd) } finally { closeSync(fd) }
    renameSync(temp, path)
    const dir = openSync(dirname(path), 'r'); try { fsyncSync(dir) } finally { closeSync(dir) }
  }
  private finish(operationId: string, journal: any) {
    const { kind, project, previous, next } = journal
    if (contentHash(next) !== next.contentHash) fail('INVALID_JOURNAL')
    const path = this.path(kind, next.id, project)
    const current = existsSync(path) ? this.decode(path) : undefined
    if (current?.contentHash !== next.contentHash) {
      if (previous ? current?.contentHash !== previous.contentHash : current) fail('RECOVERY_CONFLICT')
      if (previous) {
        const history = this.path(kind, next.id, project, previous.revision)
        if (existsSync(history) && this.decode(history).contentHash !== previous.contentHash) fail('HISTORY_CONFLICT')
        if (!existsSync(history)) this.atomic(history, previous)
      }
      this.atomic(path, next)
    }
    this.state.db.prepare("UPDATE operations SET stage='stored',updated=? WHERE operation_id=?").run(new Date().toISOString(), operationId)
  }
  save(kind: string, draft: Record<string, any>, expectedRevision: number, operationId: string = randomUUID(), project?: string): Asset {
    const id = safeId(draft.id), key = kind + ':' + (project ?? '') + ':' + id
    const requestHash = contentHash({ kind, draft, expectedRevision, project: project ?? null })
    return this.store.coordinate('asset-' + contentHash(key).slice(0, 40), () => {
      const op = this.state.db.prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId)
      if (op) { const journal = JSON.parse(String(op.journal_json)); if (journal.requestHash !== requestHash || journal.key !== key) fail('OPERATION_CONFLICT'); if (op.stage === 'prepared') this.finish(operationId, journal); return journal.next }
      const path = this.path(kind, id, project), previous = existsSync(path) ? this.decode(path) : undefined
      if ((previous?.revision ?? 0) !== expectedRevision) fail('REVISION_CONFLICT')
      const next = { ...draft, schemaVersion: 1, id, revision: expectedRevision + 1, updated: new Date().toISOString(), contentHash: '' } as Asset
      next.contentHash = contentHash(next)
      const journal = { key, kind, project, requestHash, previous, next }
      this.state.db.prepare("INSERT INTO operations VALUES(?,'asset_write','prepared',?,?)").run(operationId, JSON.stringify(journal), new Date().toISOString())
      this.finish(operationId, journal); return next
    })
  }
  list(kind: string, project?: string): Asset[] {
    if (kind === 'project') return readdirSync(this.store.layout.projectRoot, { withFileTypes: true }).filter(e => e.isDirectory() && /^[\w-]+$/.test(e.name) && existsSync(this.path('project', e.name))).flatMap(e => { try { return [this.current('project', e.name)] } catch { return [] } })
    const dir = dirname(this.path(kind, 'placeholder', project))
    if (!existsSync(dir)) return []
    return readdirSync(dir).filter(f => f.endsWith('.json')).map(f => this.current(kind, f.slice(0, -5), project))
  }
  recover() {
    for (const row of this.state.db.prepare("SELECT * FROM operations WHERE kind='asset_write' AND stage='prepared'").all()) {
      const j = JSON.parse(String(row.journal_json))
      this.store.coordinate('asset-' + contentHash(j.key).slice(0, 40), () => this.finish(String(row.operation_id), j))
    }
  }
}
