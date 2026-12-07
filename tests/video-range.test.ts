import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { managementRoute } from '../src/host/routes.ts'

const media = Buffer.from(Array.from({ length: 256 }, (_, index) => index % 251))
const mediaPath = '/kb-app/video?id=video-fixture&file=final.mp4&project=drama'
const full = media

type MediaCall = { id: string; file: string; project: string }
type MediaLoader = (id: string, file: string, project: string) => Buffer

async function fixture(t: TestContext, load: MediaLoader = () => media) {
  const calls: MediaCall[] = []
  const app = {
    drama: {
      media(id: string, file: string, project: string) {
        calls.push({ id, file, project })
        return load(id, file, project)
      },
    },
  }
  const route = managementRoute({ stage: 'test' } as any, app as any)
  const server = createServer((req, res) => { void route.handler(req, res) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.closeAllConnections(); server.close() })
  return { origin: 'http://127.0.0.1:' + (server.address() as { port: number }).port, calls }
}

function assertBody(actual: ArrayBuffer, expected: Buffer) {
  assert.deepEqual(Buffer.from(actual), expected)
}

test('video route keeps full GET 200 and applies Range only to GET', async t => {
  const { origin, calls } = await fixture(t)
  const response = await fetch(origin + mediaPath)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('accept-ranges'), 'bytes')
  assert.equal(response.headers.get('content-range'), null)
  assert.equal(Number(response.headers.get('content-length')), full.length)
  assertBody(await response.arrayBuffer(), full)

  const head = await fetch(origin + mediaPath, { method: 'HEAD', headers: { range: 'bytes=10-19' } })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('accept-ranges'), 'bytes')
  assert.equal(head.headers.get('content-range'), null)
  assert.equal(Number(head.headers.get('content-length')), full.length)
  assert.equal((await head.arrayBuffer()).byteLength, 0)
  assert.equal(calls.length, 2)
})

test('single byte ranges support explicit, open-ended and suffix forms', async t => {
  const { origin } = await fixture(t)
  const cases = [
    { range: 'bytes=0-', contentRange: `bytes 0-${full.length - 1}/${full.length}`, start: 0, end: full.length - 1 },
    { range: 'bytes=0-0', contentRange: `bytes 0-0/${full.length}`, start: 0, end: 0 },
    { range: 'bytes=10-19', contentRange: `bytes 10-19/${full.length}`, start: 10, end: 19 },
    { range: 'bytes=250-', contentRange: `bytes 250-${full.length - 1}/${full.length}`, start: 250, end: full.length - 1 },
    { range: 'bytes=-8', contentRange: `bytes ${full.length - 8}-${full.length - 1}/${full.length}`, start: full.length - 8, end: full.length - 1 },
    { range: 'bytes=-999', contentRange: `bytes 0-${full.length - 1}/${full.length}`, start: 0, end: full.length - 1 },
  ]
  for (const { range, contentRange, start, end } of cases) {
    const response = await fetch(origin + mediaPath, { headers: { range } })
    assert.equal(response.status, 206, range)
    assert.equal(response.headers.get('accept-ranges'), 'bytes', range)
    assert.equal(response.headers.get('content-range'), contentRange, range)
    assert.equal(Number(response.headers.get('content-length')), end - start + 1, range)
    assertBody(await response.arrayBuffer(), full.subarray(start, end + 1))
  }
})

test('out-of-range and reversed ranges return 416 with the representation size', async t => {
  const { origin } = await fixture(t)
  const cases = ['bytes=256-', 'bytes=300-400', 'bytes=20-10', 'bytes=-0']
  for (const range of cases) {
    const response = await fetch(origin + mediaPath, { headers: { range } })
    assert.equal(response.status, 416, range)
    assert.equal(response.headers.get('accept-ranges'), 'bytes', range)
    assert.equal(response.headers.get('content-range'), `bytes */${full.length}`, range)
    assert.equal(Number(response.headers.get('content-length')), 0, range)
    assert.equal((await response.arrayBuffer()).byteLength, 0, range)
  }
  const clamped = await fetch(origin + mediaPath, { headers: { range: 'bytes=250-999' } })
  assert.equal(clamped.status, 206)
  assert.equal(clamped.headers.get('content-range'), `bytes 250-${full.length - 1}/${full.length}`)
  assertBody(await clamped.arrayBuffer(), full.subarray(250))
})

test('malformed, multi-range and unsafe integer ranges are ignored as full 200 responses', async t => {
  const { origin } = await fixture(t)
  const ranges = ['bytes=0-1,4-5', 'bytes=abc-def', 'bytes=1-2-3', 'bytes=-', 'bytes=9007199254740992-', 'bytes=0-9007199254740992']
  for (const range of ranges) {
    const response = await fetch(origin + mediaPath, { headers: { range } })
    assert.equal(response.status, 200, range)
    assert.equal(response.headers.get('accept-ranges'), 'bytes', range)
    assert.equal(response.headers.get('content-range'), null, range)
    assert.equal(Number(response.headers.get('content-length')), full.length, range)
    assertBody(await response.arrayBuffer(), full)
  }
})

test('video range handling preserves cross-site, parameter and route protections', async t => {
  const { origin, calls } = await fixture(t, (id) => {
    if (id === 'missing') throw new Error('NOT_FOUND')
    return media
  })
  const crossSite = await fetch(origin + mediaPath, { headers: { 'sec-fetch-site': 'cross-site', range: 'bytes=0-1' } })
  assert.equal(crossSite.status, 404)
  assert.equal((await crossSite.json() as any).code, 'MEDIA_UNAVAILABLE')
  assert.equal(calls.length, 0)

  const missing = await fetch(origin + '/kb-app/video?id=missing&file=final.mp4&project=drama', { headers: { range: 'bytes=0-1' } })
  assert.equal(missing.status, 404)
  assert.equal((await missing.json() as any).code, 'MEDIA_UNAVAILABLE')
  assert.equal(calls.length, 1)

  assert.equal((await fetch(origin + '/kb-app/video', { method: 'POST' })).status, 405)
  assert.equal((await fetch(origin + '/kb-app/status')).status, 200)
})
