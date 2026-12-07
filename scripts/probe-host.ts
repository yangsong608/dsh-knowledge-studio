/** Local contract harness, NOT proof that the user's live DSH loaded this plugin. */
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import type { ToolDefinition } from '../src/host/tools.ts'
import type { managementRoute } from '../src/host/routes.ts'

const entry = new URL('../lib/index.js', import.meta.url).href
const { apply } = await import(entry)
const root = mkdtempSync(join(tmpdir(), 'dsh-kb-probe-'))
const tools = new Map<string, ToolDefinition>()
let route: ReturnType<typeof managementRoute> | undefined
const server = createServer((req, res) => {
  if (route) route.handler(req, res)
  else { res.writeHead(404); res.end() }
})
let disposed = false
let disposePlugin: (() => void) | undefined
function cleanup() {
  if (disposed) return
  disposed = true
  server.closeAllConnections(); server.close()
  disposePlugin?.()
  rmSync(root, { recursive: true, force: true })
}
try {
  disposePlugin = apply({
    tools: { register(tool: ToolDefinition) { tools.set(tool.name, tool); return () => { tools.delete(tool.name) } } },
    webServer: { register(value: ReturnType<typeof managementRoute>) { route = value; return () => { route = undefined } } },
  }, { dataRoot: root })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + (server.address() as { port: number }).port
  const page = await fetch(origin + '/kb-app')
  assert.equal(page.status, 200)
  const status = await (await fetch(origin + '/kb-app/status')).json()
  const invalidRead = await tools.get('kb_read')!.execute({ ref: {} }) as { ok: boolean; error: { code: string } }
  assert.equal(invalidRead.error.code, 'INVALID_REF')
  const result = { evidenceKind: 'local-contract-harness', liveDSHVerified: false, url: origin + '/kb-app', tools: [...tools.keys()], capabilities: status, checks: { page: true, invalidRefRejected: true } }
  console.log(JSON.stringify(result, null, 2))
  if (process.argv.includes('--serve')) {
    process.once('SIGINT', cleanup); process.once('SIGTERM', cleanup)
  } else cleanup()
} catch (e) { cleanup(); throw e }
