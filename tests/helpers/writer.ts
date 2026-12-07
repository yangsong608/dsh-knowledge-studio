import { CardStore } from '../../src/host/store.ts'
import { draft } from '../fixtures.ts'
const root = process.argv[2]!
const label = process.argv[3]!
const store = new CardStore(root)
process.send?.({ ready: true })
process.once('message', () => {
  try {
    const result = store.write({ cardDraft: draft({ title: label }), expectedRevision: 1, operationId: label })
    process.send?.({ ok: true, ref: result.card })
  } catch (error) { process.send?.({ ok: false, code: (error as { code?: string }).code }) }
  finally { store.close(); process.disconnect?.() }
})
