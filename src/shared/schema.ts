import { createHash } from 'node:crypto'
import { parseDocument, stringify } from 'yaml'
import { fail } from './errors.ts'

export interface Ref { id: string; revision: number; contentHash: string }
export type Card = Record<string, unknown> & Ref & {
  schemaVersion: 1; domain: string; scope: 'global' | 'project'; projectId?: string;
  title: string; intent: string; body: string; updated: string;
}
export const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/
const HASH = /^[a-f0-9]{64}$/
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function string(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
function date(value: unknown): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value) && Number.isFinite(Date.parse(value))
}
function oneOf(value: unknown, values: string[]): boolean { return typeof value === 'string' && values.includes(value) }
function ref(value: unknown): boolean {
  return object(value) && typeof value.id === 'string' && ID.test(value.id) && Number.isSafeInteger(value.revision) && Number(value.revision) > 0 && typeof value.contentHash === 'string' && HASH.test(value.contentHash)
}
// Restrict persisted extension values to lossless JSON; never silently coerce YAML tags.
function canonical(value: unknown, depth = 0, seen = new Set<object>()): string {
  if (depth > 40) fail('INVALID_CARD')
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value)
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value)
  if (typeof value !== 'object' || value === null || seen.has(value)) fail('INVALID_CARD')
  seen.add(value)
  let result: string
  if (Array.isArray(value)) result = '[' + value.map(v => canonical(v, depth + 1, seen)).join(',') + ']'
  else {
    if (![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail('INVALID_CARD')
    result = '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical((value as Record<string, unknown>)[k], depth + 1, seen)).join(',') + '}'
  }
  seen.delete(value)
  return result
}
export function contentHash(value: unknown): string {
  const input = object(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'contentHash')) : value
  return createHash('sha256').update(canonical(input)).digest('hex')
}
export function validateRef(value: unknown): asserts value is Ref { if (!ref(value)) fail('INVALID_REF') }
export function validateCard(value: unknown): asserts value is Card {
  canonical(value)
  if (!object(value) || value.schemaVersion !== 1 || !ref(value) || !date(value.updated)) fail('INVALID_CARD')
  if (!oneOf(value.domain, ['ui', 'product', 'tech', 'km', 'drama']) || !oneOf(value.level, ['L1', 'L2', 'L3', 'L4']) ||
    !oneOf(value.type, ['heuristic', 'fact', 'matrix', 'capability', 'pattern', 'system', 'insight', 'decision']) ||
    !oneOf(value.scope, ['global', 'project']) || !oneOf(value.status, ['active', 'conflict', 'superseded', 'expired'])) fail('INVALID_CARD')
  if (value.scope === 'project' ? typeof value.projectId !== 'string' || !ID.test(value.projectId) : value.projectId !== undefined) fail('INVALID_CARD')
  if (![value.title, value.intent, value.body].every(string) || typeof value.confidence !== 'number' || value.confidence < 0 || value.confidence > 1 ||
    !oneOf(value.evidenceStrength, ['observed', 'documented', 'inferred'])) fail('INVALID_CARD')
  if (Array.from(value.body as string).length > 16000) fail('CARD_BODY_TOO_LONG')
  if (!Array.isArray(value.evidence) || value.evidence.length === 0 || !value.evidence.every(e => object(e) && typeof e.snapshotId === 'string' && ID.test(e.snapshotId) &&
    object(e.locator) && oneOf(e.locator.kind, ['section', 'lines', 'comment', 'text-range']) && string(e.locator.value) && (e.quote === undefined || string(e.quote)))) fail('INVALID_CARD')
  if (!object(value.constraints) || !object(value.relations) || !Object.values(value.relations).every(v => Array.isArray(v) && v.every(r => object(r) && typeof r.id === 'string' && ID.test(r.id) && (r.revision === undefined || Number.isSafeInteger(r.revision) && Number(r.revision) > 0)))) fail('INVALID_CARD')
  if (value.matrixRef !== undefined && !ref(value.matrixRef) || value.type === 'matrix' && !ref(value.matrixRef)) fail('INVALID_CARD')
  if (value.verifiedAt !== undefined && !date(value.verifiedAt) || value.review_due !== undefined && !date(value.review_due)) fail('INVALID_CARD')
}
export function parseCard(markdown: string): Card {
  if (typeof markdown !== 'string' || Buffer.byteLength(markdown) > 512 * 1024) fail('INVALID_CARD')
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(markdown)
  if (!match) fail('INVALID_CARD')
  try {
    const doc = parseDocument(match[1]!, { version: '1.2', uniqueKeys: true, customTags: [] })
    if (doc.errors.length || doc.warnings.length) fail('INVALID_CARD')
    const meta = doc.toJS({ maxAliasCount: 30 }) as unknown
    if (!object(meta) || Object.hasOwn(meta, 'body')) fail('INVALID_CARD')
    // Exactly one terminal transport newline; body whitespace remains significant.
    const body = match[2]!.endsWith('\n') ? match[2]!.slice(0, -1) : match[2]!
    const card = { ...meta, body }
    validateCard(card)
    if (contentHash(card) !== card.contentHash) fail('HASH_MISMATCH')
    return card
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'HASH_MISMATCH') throw error
    fail('INVALID_CARD')
  }
}
export function formatCard(card: unknown): string {
  validateCard(card)
  if (contentHash(card) !== card.contentHash) fail('HASH_MISMATCH')
  const { body, ...meta } = card
  const markdown = '---\n' + stringify(meta, { version: '1.2', lineWidth: 0 }) + '---\n' + body + '\n'
  if (Buffer.byteLength(markdown) > 512 * 1024) fail('INVALID_CARD')
  return markdown
}
