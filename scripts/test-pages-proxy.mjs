import assert from 'node:assert/strict'
import test from 'node:test'
import { onRequest } from '../functions/api/[[path]].js'

const env = {
  RENDER_API_ORIGIN: 'https://ghardone-origin.example',
  PAGES_PROXY_SECRET: 'a'.repeat(64),
}

test('forwards requests and responses without changing browser origin or cookie scope', async (t) => {
  const origin = 'https://ghardone.example'
  t.mock.method(globalThis, 'fetch', async (request, options) => {
    assert.equal(request.url, 'https://ghardone-origin.example/api/admin/login?test=1')
    assert.equal(request.method, 'POST')
    assert.equal(request.headers.get('origin'), origin)
    assert.equal(request.headers.get('cookie'), 'session=test')
    assert.equal(request.headers.get('x-forwarded-for'), null)
    assert.equal(request.headers.get('cf-connecting-ip'), null)
    assert.equal(request.headers.get('x-gharone-client-ip'), '203.0.113.2')
    assert.equal(request.headers.get('x-gharone-proxy-secret'), env.PAGES_PROXY_SECRET)
    assert.equal(await request.text(), '{"test":true}')
    assert.deepEqual(options, { cf: { cacheTtlByStatus: { '200-599': -1 } }, redirect: 'manual' })
    return new Response('{}', {
      headers: { 'Set-Cookie': 'session=test; Path=/; Secure; HttpOnly; SameSite=Strict', 'Cache-Control': 'public, max-age=60' },
    })
  })
  const response = await onRequest({
    env,
    request: new Request(origin + '/api/admin/login?test=1', {
      method: 'POST',
      headers: {
        origin, cookie: 'session=test', 'x-forwarded-for': '192.0.2.1',
        'cf-connecting-ip': '203.0.113.2', 'x-gharone-client-ip': '192.0.2.1', 'x-gharone-proxy-secret': 'spoofed',
      },
      body: '{"test":true}',
    }),
  })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('set-cookie'), 'session=test; Path=/; Secure; HttpOnly; SameSite=Strict')
  assert.equal(response.headers.get('cache-control'), 'no-store')
})

test('returns conditional responses and rejects upstream redirects and invalid origins', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const request = new Request('https://ghardone.example/api/catalogue?include=projects,services', { headers: { 'If-None-Match': '"test"' } })
  const fetch = t.mock.method(globalThis, 'fetch', async (forwarded) => {
    assert.equal(forwarded.url, 'https://ghardone-origin.example/api/catalogue?include=projects,services')
    assert.equal(forwarded.headers.get('if-none-match'), '"test"')
    return new Response(null, { status: 304, headers: { ETag: '"test"', 'Cache-Control': 'private, no-cache' } })
  })
  const unchanged = await onRequest({ request, env })
  assert.equal(unchanged.status, 304)
  assert.equal(unchanged.headers.get('etag'), '"test"')
  assert.equal(unchanged.headers.get('cache-control'), 'private, no-cache')

  fetch.mock.mockImplementation(async () => Response.redirect('https://other.example'))
  const redirect = await onRequest({ request, env })
  assert.equal(redirect.status, 502)
  assert.equal(redirect.headers.get('location'), null)
  assert.deepEqual(JSON.parse(log.mock.calls[0].arguments[0]), {
    event: 'pages_api_unavailable', reason: 'upstream_redirect', upstreamStatus: 302,
  })

  const misconfigured = await onRequest({ request, env: { RENDER_API_ORIGIN: request.url } })
  assert.equal(misconfigured.status, 502)
  assert.equal(fetch.mock.callCount(), 2)
})

test('distinguishes invalid Pages bindings before contacting Render', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response())
  const request = new Request('https://ghardone.example/api/health')
  const cases = [
    [{ RENDER_API_ORIGIN: undefined }, 'render_origin_missing'],
    [{ RENDER_API_ORIGIN: 'invalid URL' }, 'render_origin_invalid_url'],
    [{ RENDER_API_ORIGIN: 'https://ghardone-origin.example/api' }, 'render_origin_not_bare'],
    [{ RENDER_API_ORIGIN: 'https://ghardone.example' }, 'render_origin_matches_pages'],
    [{ RENDER_API_ORIGIN: 'http://ghardone-origin.example' }, 'render_origin_not_https'],
    [{ PAGES_PROXY_SECRET: undefined }, 'proxy_secret_missing'],
    [{ PAGES_PROXY_SECRET: 'invalid' }, 'proxy_secret_invalid_format'],
  ]

  for (const [overrides, reason] of cases) {
    const response = await onRequest({ request, env: { ...env, ...overrides } })
    assert.equal(response.status, 502)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal((await response.json()).error.code, 'API_UNAVAILABLE')
    assert.deepEqual(JSON.parse(log.mock.calls.at(-1).arguments[0]), { event: 'pages_api_unavailable', reason })
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('preserves Render auth failures and keeps exception content out of proxy logs', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const request = new Request('https://ghardone.example/api/services')
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({
    success: false, error: { code: 'PROXY_REQUIRED' },
  }, { status: 403 }))
  const forbidden = await onRequest({ request, env })
  assert.equal(forbidden.status, 403)
  assert.equal((await forbidden.json()).error.code, 'PROXY_REQUIRED')
  assert.equal(log.mock.callCount(), 0)

  fetch.mock.mockImplementation(async () => { throw new Error(env.PAGES_PROXY_SECRET) })
  const unavailable = await onRequest({ request, env })
  assert.equal(unavailable.status, 502)
  assert.deepEqual(JSON.parse(log.mock.calls[0].arguments[0]), {
    event: 'pages_api_unavailable', reason: 'upstream_fetch_failed',
  })
  assert.doesNotMatch(await unavailable.text(), new RegExp(env.PAGES_PROXY_SECRET))
})

test('disables storage for authenticated requests to public endpoints', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { headers: { 'Cache-Control': 'private, no-cache' } }))
  const request = new Request('https://ghardone.example/api/services', { headers: { Cookie: 'session=test' } })
  assert.equal((await onRequest({ request, env })).headers.get('cache-control'), 'no-store')
})

test('never serves a stale edge catalogue and forwards cache versions', async (t) => {
  let version = 'first'
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, data: version }, {
    headers: { 'Cache-Control': 'private, no-cache', 'X-Cache-Version': version },
  }))
  const read = () => onRequest({ env, request: new Request('https://ghardone.example/api/services') })
  assert.equal((await read()).headers.get('x-cache-version'), 'first')
  version = 'second'
  assert.equal((await read()).headers.get('x-cache-version'), 'second')
  assert.equal(fetch.mock.callCount(), 2)
})

test('routes only public media reads to the Worker and falls back on a missing thumbnail', async (t) => {
  const origin = 'https://ghardone.example'
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('Render'))
  const worker = { fetch: t.mock.fn(async () => new Response('R2')) }
  const bindings = { ...env, PUBLIC_MEDIA: worker }
  const read = (path) => onRequest({ env: bindings, request: new Request(origin + path) })

  assert.equal(await (await read('/api/media/test')).text(), 'R2')
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(await (await read('/api/admin/media/test')).text(), 'Render')
  assert.equal(worker.fetch.mock.callCount(), 1)
  worker.fetch.mock.mockImplementation(async () => new Response(null, { status: 204 }))
  assert.equal(await (await read('/api/media/test?width=480')).text(), 'Render')
  worker.fetch.mock.mockImplementation(async () => new Response(null, { status: 404 }))
  assert.equal((await read('/api/media/test?width=480')).status, 404)
  assert.equal(fetch.mock.callCount(), 2)
})
