import { Layout } from './layout.ts'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { fail } from '../shared/errors.ts'
import { within } from './paths.ts'

export class State {
  readonly db: DatabaseSync
  constructor(root: string, layout = new Layout(root)) {
    this.db = new DatabaseSync(layout.path('kb/state.db'))
    this.db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS ingest_jobs(job_id TEXT PRIMARY KEY,request_key TEXT NOT NULL,idempotency_key TEXT UNIQUE,source_identity TEXT NOT NULL,snapshot_id TEXT,stage TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,last_error_code TEXT,detail_json TEXT NOT NULL,updated TEXT NOT NULL,lease_owner TEXT,lease_until INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS ingest_outputs(job_id TEXT NOT NULL,card_id TEXT NOT NULL,revision INTEGER NOT NULL,stage TEXT NOT NULL,PRIMARY KEY(job_id,card_id));
      CREATE TABLE IF NOT EXISTS usage_events(event_id TEXT PRIMARY KEY,task_id TEXT NOT NULL,request_id TEXT NOT NULL,project_id TEXT,card_id TEXT NOT NULL,revision INTEGER NOT NULL,kind TEXT NOT NULL,ts TEXT NOT NULL,detail_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS workspace_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS intents(id TEXT PRIMARY KEY, project_id TEXT NOT NULL, kind TEXT NOT NULL, detail_json TEXT NOT NULL, consumed INTEGER NOT NULL DEFAULT 0);`)
  }
  event(kind: string, ref: { id: string; revision: number; contentHash?: string }, project?: string, detail: unknown = {}, context?: { taskId: string; requestId: string }) {
    const id = randomUUID()
    this.db.prepare('INSERT INTO usage_events VALUES(?,?,?,?,?,?,?,?,?)').run(id, context?.taskId ?? id, context?.requestId ?? id, project ?? null, ref.id, ref.revision, kind, new Date().toISOString(), JSON.stringify({detail,ref:{id:ref.id,revision:ref.revision,...(ref.contentHash?{contentHash:ref.contentHash}:{})}}))
  }
  job(id: string, project?: string): any {
    const row = this.db.prepare('SELECT * FROM ingest_jobs WHERE job_id=?').get(id)
    if (!row) fail('NOT_FOUND')
    const detail = JSON.parse(String(row.detail_json))
    if (detail.project !== project) fail('NOT_FOUND')
    const { detail_json: _stored, ...metadata } = row
    return { ...metadata, detail }
  }
  lease(id: string, owner: string, now = Date.now()): boolean {
    return this.db.prepare("UPDATE ingest_jobs SET lease_owner=?,lease_until=? WHERE job_id=? AND lease_until<=? AND next_attempt<=? AND stage NOT IN ('indexed','rejected','skipped','needs_human')").run(owner, now + 60000, id, now, now).changes === 1
  }
  close() { this.db.close() }
}
