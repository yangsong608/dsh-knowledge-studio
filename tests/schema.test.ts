import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contentHash, formatCard, parseCard, validateCard } from '../src/shared/schema.ts'
import { draft } from './fixtures.ts'

test('all card fields and nested YAML types survive a Markdown round trip', () => {
  const input = { ...draft(), revision: 1, updated: '2026-11-26T09:00:00+08:00', contentHash: '' }
  input.contentHash = contentHash(input)
  const actual = parseCard(formatCard(input))
  assert.deepEqual(actual, input)
  assert.equal(actual.confidence, 0.75)
})
test('hash ignores field order and only the top-level contentHash', () => {
  assert.equal(contentHash({ b: 2, a: 1, contentHash: 'old' }), contentHash({ a: 1, b: 2 }))
  assert.notEqual(contentHash({ a: { contentHash: 'first' } }), contentHash({ a: { contentHash: 'second' } }))
})
test('schema rejects legacy cards and malformed versioned data without coercion', () => {
  for (const patch of [{ schemaVersion: 0 }, { confidence: '0.75' }, { scope: 'project', projectId: undefined }, { evidence: [] }, { revision: 0 }, { updated: 'yesterday' }]) {
    assert.throws(() => validateCard({ ...draft(), revision: 1, contentHash: 'a'.repeat(64), updated: '2026-11-26', ...patch }), { code: 'INVALID_CARD' })
  }
})
test('YAML duplicate keys, unsupported tags and duplicate body fields cannot be hidden', () => {
  for (const text of ['---\nid: a\nid: b\n---\nbody', '---\na: !secret value\n---\nbody', '---\nbody: hidden\n---\nvisible']) {
    assert.throws(() => parseCard(text), { code: 'INVALID_CARD' })
  }
})
test('oversized Markdown is rejected before it can enter the write journal', () => {
  const card = { ...draft({ extension: { oversized: 'x'.repeat(512 * 1024) } }), revision: 1, updated: '2026-11-26', contentHash: '' }
  card.contentHash = contentHash(card)
  assert.throws(() => formatCard(card), { code: 'INVALID_CARD' })
})
test('ordinary card bodies stay within the agreed 400-character injection boundary',()=>{
 const card={...draft({body:'字'.repeat(401)}),revision:1,updated:'2026-11-26',contentHash:''};card.contentHash=contentHash(card)
 assert.throws(()=>formatCard(card),{code:'CARD_BODY_TOO_LONG'})
})
