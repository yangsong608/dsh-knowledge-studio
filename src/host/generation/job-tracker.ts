import { randomUUID } from 'node:crypto'

export type JobItemStatus = 'queued' | 'assembling' | 'generating' | 'screenshotting' | 'done' | 'failed'

export interface JobItemState {
  id: string
  label: string
  status: JobItemStatus
  stageText: string
  error?: string
  updatedAt: number
}

export interface GenerationJobState {
  jobId: string
  kind: 'prd' | 'ui-design' | 'ui-pages' | 'prototype' | 'audit'
  artifactId?: string
  title: string
  status: 'running' | 'done' | 'partial' | 'failed'
  percent: number
  summary?: string
  result?: any
  items: JobItemState[]
  startedAt: number
  updatedAt: number
}

const JOB_TTL_MS = 30 * 60 * 1000
const MAX_JOBS = 80

const STAGE_WEIGHT: Record<JobItemStatus, number> = {
  queued: 0.05,
  assembling: 0.2,
  generating: 0.55,
  screenshotting: 0.85,
  done: 1,
  failed: 1,
}

export class JobTracker {
  private readonly jobs = new Map<string, GenerationJobState>()

  private prune(): void {
    const now = Date.now()
    for (const [id, job] of this.jobs) {
      if (now - job.updatedAt > JOB_TTL_MS) this.jobs.delete(id)
    }
    while (this.jobs.size > MAX_JOBS) {
      const oldest = this.jobs.keys().next().value
      if (!oldest) break
      this.jobs.delete(oldest)
    }
  }

  start(
    jobId: string | undefined,
    kind: GenerationJobState['kind'],
    title: string,
    items: Array<{ id: string; label: string }>,
    artifactId?: string,
  ): string {
    this.prune()
    const id = (jobId && String(jobId).trim()) || `job-${randomUUID().slice(0, 10)}`
    const now = Date.now()
    const state: GenerationJobState = {
      jobId: id,
      kind,
      ...(artifactId ? { artifactId } : {}),
      title,
      status: 'running',
      percent: 5,
      items: items.map(it => ({
        id: it.id,
        label: it.label,
        status: 'queued',
        stageText: '排队等待中…',
        updatedAt: now,
      })),
      startedAt: now,
      updatedAt: now,
    }
    this.jobs.set(id, state)
    return id
  }

  updateItem(jobId: string | undefined, itemId: string, patch: { status: JobItemStatus; stageText: string; error?: string }): void {
    if (!jobId) return
    const job = this.jobs.get(jobId)
    if (!job) return
    const item = job.items.find(i => i.id === itemId)
    if (item) {
      item.status = patch.status
      item.stageText = patch.stageText
      if (patch.error !== undefined) item.error = patch.error
      item.updatedAt = Date.now()
    }
    job.updatedAt = Date.now()
    if (job.items.length) {
      const sum = job.items.reduce((acc, i) => acc + (STAGE_WEIGHT[i.status] ?? 0), 0)
      job.percent = Math.min(99, Math.max(5, Math.round((sum / job.items.length) * 100)))
    }
  }

  finish(jobId: string | undefined, status: 'done' | 'partial' | 'failed', summary?: string, result?: any): void {
    if (!jobId) return
    const job = this.jobs.get(jobId)
    if (!job) return
    job.status = status
    job.percent = status === 'failed' ? job.percent : 100
    if (summary) job.summary = summary
    if (result !== undefined) job.result = result
    job.updatedAt = Date.now()
  }

  get(jobId: string): GenerationJobState | null {
    this.prune()
    return this.jobs.get(jobId) ?? null
  }

  findRunning(artifactId?: string, kind?: GenerationJobState['kind']): GenerationJobState | null {
    this.prune()
    for (const job of this.jobs.values()) {
      if (job.status !== 'running') continue
      if (artifactId && job.artifactId !== artifactId) continue
      if (kind && job.kind !== kind) continue
      return job
    }
    return null
  }
}
