import { createServer, type Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { fail } from '../shared/errors.ts'
export class Preview {
  private server?: Server
  url = ''
  async start(files: Record<string, { content: Buffer | string; type: string }>, entry = 'index.html'): Promise<string> {
    const key = randomUUID(), prefix = '/kb-canvas/' + key + '/'
    this.server = createServer((req, res) => {
      let path: string
      try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname) } catch { res.writeHead(400); res.end(); return }
      const name = path.startsWith(prefix) ? path.slice(prefix.length) : ''
      const file = Object.hasOwn(files, name) ? files[name] : undefined
      if (!file || !['GET', 'HEAD'].includes(req.method ?? '')) { res.writeHead(404); res.end(); return }
      res.writeHead(200, {
        'content-type': file.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
        'content-security-policy': "default-src 'none'; script-src 'unsafe-inline' 'self'; style-src 'unsafe-inline' 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; sandbox allow-scripts",
      })
      res.end(req.method === 'HEAD' ? undefined : file.content)
    })
    await new Promise<void>((resolve, reject) => { this.server!.once('error', reject); this.server!.listen(0, '127.0.0.1', resolve) })
    const address = this.server.address()
    if (!address || typeof address === 'string') fail('PREVIEW_UNAVAILABLE')
    this.url = 'http://127.0.0.1:' + address.port + prefix + encodeURIComponent(entry)
    return this.url
  }
  close() { this.server?.closeAllConnections(); this.server?.close(); this.server = undefined }
}
