import { randomUUID } from 'node:crypto'
import { contentHash } from '../shared/schema.ts'
import { fail } from '../shared/errors.ts'
import { safeId } from './paths.ts'
import { sanitize } from './source.ts'
import type { KnowledgeService } from './knowledge.ts'
export class Ingest {
  readonly kb: KnowledgeService
  constructor(kb: KnowledgeService) { this.kb = kb }
  private stopped = false
  private readonly heartbeats = new Set<ReturnType<typeof setInterval>>()
  stop() { this.stopped = true; for (const timer of this.heartbeats) clearInterval(timer); this.heartbeats.clear() }
  async run(action: string, input: any, project?: string): Promise<any> {
    const state = this.kb.state, db = state.db
    if (action === 'submit') {
      const clean = (value: any): any => typeof value === 'string' ? sanitize(value) : Array.isArray(value) ? value.map(clean) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k,v]) => [sanitize(k), clean(v)])) : value
      input = { ...input, input: clean(input.input) }
      if (input.input?.type === 'batch') {
        const items = input.input.inputs, key = safeId(input.operationId ?? randomUUID())
        if (!Array.isArray(items) || !items.length || items.length>10 || items.some(item=>!['text','markdown','github'].includes(item.type))) fail('INVALID_BATCH')
        const jobs: any[] = []; db.exec('BEGIN IMMEDIATE')
        try {
          for(let i=0;i<items.length;i++) {
            const requestKey='batch-'+contentHash(key).slice(0,40)+'-'+i, existing=db.prepare('SELECT job_id,detail_json FROM ingest_jobs WHERE request_key=?').get(requestKey)
            if(existing){const detail=JSON.parse(String(existing.detail_json));if(contentHash(detail.input)!==contentHash(items[i])||detail.project!==project)fail('OPERATION_CONFLICT');jobs.push(state.job(String(existing.job_id),project));continue}
            const jobId='job-'+randomUUID();db.prepare("INSERT INTO ingest_jobs(job_id,request_key,source_identity,stage,detail_json,updated) VALUES(?,?,'pending','received',?,?)").run(jobId,requestKey,JSON.stringify({input:items[i],project,extractorVersion:'1',distillerVersion:input.distillerVersion??'agent-1',schemaVersion:1,batchKey:key}),new Date().toISOString());jobs.push(state.job(jobId,project))
          }
          db.exec('COMMIT')
        }catch(e){db.exec('ROLLBACK');throw e}
        return {stage:'batch_submitted',jobs}
      }

      const requestKey = safeId(input.operationId ?? randomUUID()), jobId = 'job-' + randomUUID()
      const existing = db.prepare('SELECT job_id,detail_json FROM ingest_jobs WHERE request_key=?').get(requestKey)
      if (existing) {
        const previous = JSON.parse(String(existing.detail_json))
        if (contentHash(previous.input) !== contentHash(input.input) || previous.project !== project) fail('OPERATION_CONFLICT')
        return state.job(String(existing.job_id), project)
      }
      db.prepare("INSERT INTO ingest_jobs(job_id,request_key,source_identity,stage,detail_json,updated) VALUES(?,?,'pending','received',?,?)").run(jobId, requestKey, JSON.stringify({ input: input.input, project, extractorVersion: '1', distillerVersion: input.distillerVersion ?? 'agent-1', schemaVersion: 1 }), new Date().toISOString())
      await this.process(jobId, project)
      return state.job(jobId, project)
    }
    const job = state.job(input.jobId, project)
    if (action === 'get') return job
    if (action === 'cancel') {
      if (job.lease_until > Date.now()) fail('JOB_BUSY')
      db.prepare("UPDATE ingest_jobs SET stage='rejected',updated=? WHERE job_id=?").run(new Date().toISOString(), job.job_id); return state.job(job.job_id, project)
    }
    if (action !== 'resume') fail('INVALID_ACTION')
    if (job.stage === 'indexed') return job
    if (job.stage === 'index_pending' || job.stage === 'stored') { this.kb.rebuild(); db.prepare("UPDATE ingest_jobs SET stage='indexed' WHERE job_id=?").run(job.job_id); return state.job(job.job_id, project) }
    const drafts = input.resolution?.cardDrafts
    if (!Array.isArray(drafts) || !drafts.length || drafts.length > 3 || !job.snapshot_id) fail('DRAFTS_REQUIRED')
    if (!['needs_human', 'distilled', 'gated'].includes(job.stage)) fail('INVALID_JOB_STAGE')
    const owner = randomUUID()
    // Explicit human/Agent resume owns a lease even though needs_human is excluded from background claims.
    const claimed = db.prepare("UPDATE ingest_jobs SET lease_owner=?,lease_until=?,stage='distilled' WHERE job_id=? AND lease_until<=?").run(owner, Date.now() + 60000, job.job_id, Date.now())
    if (claimed.changes !== 1) fail('JOB_BUSY')
    try {
      for (let i = 0; i < drafts.length; i++) {
        const draft = drafts[i]
        if (!Array.isArray(draft.evidence) || !draft.evidence.some((e: any) => e.snapshotId === job.snapshot_id)) fail('INVALID_EVIDENCE')
        const existing = db.prepare('SELECT * FROM ingest_outputs WHERE job_id=? AND card_id=?').get(job.job_id, draft.id)
        if (existing) continue
        const saved = this.kb.write({ cardDraft: draft, expectedRevision: 0, operationId: job.job_id + '-' + i, project })
        db.prepare('INSERT INTO ingest_outputs VALUES(?,?,?,?)').run(job.job_id, saved.card.id, saved.card.revision, saved.indexed ? 'indexed' : 'index_pending')
      }
      const pending = db.prepare("SELECT 1 FROM ingest_outputs WHERE job_id=? AND stage!='indexed'").get(job.job_id)
      db.prepare('UPDATE ingest_jobs SET stage=?,last_error_code=NULL WHERE job_id=?').run(pending ? 'index_pending' : 'indexed', job.job_id)
    } catch (e) { db.prepare("UPDATE ingest_jobs SET stage='needs_human',last_error_code=? WHERE job_id=?").run((e as any).code ?? 'INGEST_FAILED', job.job_id); throw e }
    finally { db.prepare('UPDATE ingest_jobs SET lease_until=0,lease_owner=NULL WHERE job_id=?').run(job.job_id) }
    return state.job(job.job_id, project)
  }
  async process(jobId: string, project?: string) {
    const state = this.kb.state, job = state.job(jobId, project), owner = randomUUID()
    if (!state.lease(jobId, owner)) return
    const heartbeat = setInterval(() => { if (!this.stopped) state.db.prepare('UPDATE ingest_jobs SET lease_until=? WHERE job_id=? AND lease_owner=?').run(Date.now()+60000,jobId,owner) },15000); heartbeat.unref(); this.heartbeats.add(heartbeat)
    try {
      const snapshot = await this.kb.snapshot(job.detail.input, project)
      if (this.stopped) return
      const key = contentHash({ identity: snapshot.sourceIdentity, hash: snapshot.contentHash, revision: snapshot.resolvedRevision ?? null, requestedRef: snapshot.requestedRef ?? null, extractor: '1', distiller: job.detail.distillerVersion, schema: 1, project: project ?? null })
      const duplicate = state.db.prepare('SELECT job_id FROM ingest_jobs WHERE idempotency_key=? AND job_id!=?').get(key, jobId)
      const detail = { ...job.detail, ...(duplicate ? { reusedJobId: duplicate.job_id } : {}) }
      state.db.prepare('UPDATE ingest_jobs SET idempotency_key=?,snapshot_id=?,source_identity=?,stage=?,detail_json=?,updated=? WHERE job_id=?').run(duplicate ? null : key, snapshot.id, snapshot.sourceIdentity, duplicate ? 'skipped' : 'needs_human', JSON.stringify(detail), new Date().toISOString(), jobId)
    } catch (e) {
      if (this.stopped) return
      const code = (e as any).code ?? 'SOURCE_FETCH_FAILED', attempts = Number(job.attempts) + 1
      const retry = !['SOURCE_AUTH_REQUIRED', 'SENSITIVE_INPUT', 'SOURCE_NOT_ALLOWED', 'INVALID_SOURCE', 'SOURCE_NOT_AUTHORIZED', 'EMPTY_SOURCE'].includes(code) && attempts <= 3
      state.db.prepare("UPDATE ingest_jobs SET attempts=?,last_error_code=?,stage='failed',next_attempt=?,updated=? WHERE job_id=?").run(attempts, code, retry ? Date.now() + [1000, 4000, 16000][attempts - 1]! : Number.MAX_SAFE_INTEGER, new Date().toISOString(), jobId)
    } finally { clearInterval(heartbeat); this.heartbeats.delete(heartbeat); if (!this.stopped) state.db.prepare('UPDATE ingest_jobs SET lease_until=0,lease_owner=NULL WHERE job_id=? AND lease_owner=?').run(jobId, owner) }
  }
  async tick() {
    const rows = this.kb.state.db.prepare("SELECT job_id,detail_json FROM ingest_jobs WHERE stage IN ('received','failed') AND next_attempt<=? AND lease_until<=? LIMIT 3").all(Date.now(), Date.now())
    for (const row of rows) { if (this.stopped) return; await this.process(String(row.job_id), JSON.parse(String(row.detail_json)).project) }
  }
}
