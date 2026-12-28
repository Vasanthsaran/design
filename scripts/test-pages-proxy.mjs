import assert from 'node:assert/strict'
import test from 'node:test'
import { onRequest } from '../functions/api/[[path]].js'
import { fetchPublicJson } from '../shared/seo-pages.js'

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

const previewEnv = { ...env, PREVIEW_READ_ONLY: 'true' }

test('preview deployments forward only public read-only API paths', async (t) => {
  t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, data: {} }, { headers: { 'Cache-Control': 'private, no-cache' } }))
  const base = 'https://preview.example'
  const allowed = [
    ['GET', '/api/services'], ['GET', '/api/services/plumbing'], ['HEAD', '/api/settings'], ['GET', '/api/catalogue?include=services'],
    ['GET', '/api/projects/some-project'], ['GET', '/api/cache-version'], ['GET', '/api/media/3f1c2b4e-9a8d-4c7e-b5f6-1a2b3c4d5e6f'],
  ]
  for (const [method, path] of allowed) {
    const response = await onRequest({ env: previewEnv, request: new Request(base + path, { method }) })
    assert.notEqual(response.status, 403, `${method} ${path} should be allowed`)
  }
  assert.equal(fetch.mock.callCount(), allowed.length)

  const blocked = [
    ['POST', '/api/services/plumbing/enquiries'], ['PUT', '/api/settings'], ['DELETE', '/api/projects/x'],
    ['GET', '/api/admin/session'], ['GET', '/api/admin/dashboard'], ['GET', '/api/enquiries'], ['GET', '/api/seo'],
  ]
  const before = fetch.mock.callCount()
  for (const [method, path] of blocked) {
    const response = await onRequest({
      env: previewEnv,
      request: new Request(base + path, { method, headers: method === 'POST' || method === 'PUT' ? { 'content-type': 'application/json' } : {}, body: method === 'POST' || method === 'PUT' ? '{}' : undefined }),
    })
    assert.equal(response.status, 403, `${method} ${path} should be blocked`)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal((await response.json()).error.code, 'PREVIEW_READ_ONLY')
  }
  assert.equal(fetch.mock.callCount(), before, 'blocked requests never reach the backend')
})

test('the read-only guard applies only when PREVIEW_READ_ONLY is exactly "true"', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true }))
  for (const value of [undefined, 'false', 'TRUE', '1']) {
    const response = await onRequest({
      env: { ...env, PREVIEW_READ_ONLY: value },
      request: new Request('https://ghardone.example/api/admin/dashboard', { method: 'GET' }),
    })
    assert.notEqual(response.status, 403, `PREVIEW_READ_ONLY=${value} must not block`)
  }
  assert.equal(fetch.mock.callCount(), 4)
})

test('preview reads go to the public site with no secret, cookie or authorization header', async (t) => {
  t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async (forwarded) => {
    assert.equal(forwarded.url, 'https://gharone.in/api/services/plumbing?locale=en')
    assert.equal(forwarded.headers.get('x-gharone-proxy-secret'), null)
    assert.equal(forwarded.headers.get('cookie'), null)
    assert.equal(forwarded.headers.get('authorization'), null)
    assert.equal(forwarded.headers.get('x-gharone-client-ip'), null)
    assert.equal(forwarded.headers.get('accept'), 'application/json')
    return new Response('{"success":true}', { headers: { 'Set-Cookie': 'x=1', 'X-Cache-Version': 'v9', 'Cache-Control': 'private, no-cache' } })
  })
  const response = await onRequest({
    // Even if a preview were given the production secret, it is never sent.
    env: { ...previewEnv, PAGES_PROXY_SECRET: 'a'.repeat(64), RENDER_API_ORIGIN: 'https://ghardone-origin.example' },
    request: new Request('https://preview.example/api/services/plumbing?locale=en', {
      headers: { accept: 'application/json', cookie: 'session=admin', authorization: 'Bearer x', 'cf-connecting-ip': '203.0.113.9', 'x-gharone-proxy-secret': 'spoof' },
    }),
  })
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('set-cookie'), null)
  assert.equal(response.headers.get('x-cache-version'), 'v9')
  assert.equal(response.headers.get('cache-control'), 'private, no-cache')
})

test('preview redirects and upstream failures are contained', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.redirect('https://evil.example/x'))
  const redirect = await onRequest({ env: previewEnv, request: new Request('https://preview.example/api/settings') })
  assert.equal(redirect.status, 502)
  assert.equal(redirect.headers.get('location'), null)
  fetch.mock.mockImplementation(async () => { throw new Error('network down') })
  const failed = await onRequest({ env: previewEnv, request: new Request('https://preview.example/api/settings') })
  assert.equal(failed.status, 502)
  assert.equal(JSON.parse(log.mock.calls.at(-1).arguments[0]).reason, 'preview_upstream_failed')
})

test('the SEO renderer in preview reads only public paths, through the public site without the secret', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.toString(), 'https://gharone.in/api/services/plumbing')
    assert.equal(options.headers['X-Gharone-Proxy-Secret'], undefined)
    return Response.json({ success: true, data: { title: 'Plumbing' } }, { headers: { 'X-Cache-Version': 'v1' } })
  })
  const result = await fetchPublicJson(previewEnv, '/api/services/plumbing')
  assert.equal(result.found, true)
  assert.equal(result.version, 'v1')
  await assert.rejects(() => fetchPublicJson(previewEnv, '/api/admin/dashboard'), { message: 'preview_path_blocked' })
  await assert.rejects(() => fetchPublicJson(previewEnv, '/api/services/x/enquiries'), { message: 'preview_path_blocked' })
  assert.equal(fetch.mock.callCount(), 1, 'blocked paths never reach the network')
})

// Regression: an encoded traversal such as /api/services/..%2F..%2Fadmin was forwarded to the backend, because the
// preview allowlist accepted any text in the slug position. Slugs and ids are now matched to the backend's own rules.
test('preview rejects malformed, encoded and traversal paths before any request is sent', async (t) => {
  t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, data: {} }))
  const base = 'https://preview.example'
  const malformed = [
    '/api/services/..%2F..%2Fadmin', '/api/services/..%2fadmin', '/api/services/%2e%2e%2fadmin',
    '/api/services/plumbing%2Fadmin', '/api/services/%70lumbing', '/api/services/Plumbing',
    '/api/services/plumbing/', '/api/services/-plumbing', '/api/services/plumbing--tank', `/api/services/${'a'.repeat(121)}`,
    '/api/projects/..%2Fadmin', '/api/projects/Some_Project', '/api/media/..%2F..%2Fsecret', '/api/media/not-a-uuid',
  ]
  for (const path of malformed) {
    const response = await onRequest({ env: previewEnv, request: new Request(base + path) })
    assert.equal(response.status, 403, `GET ${path} must be refused`)
  }
  assert.equal(fetch.mock.callCount(), 0, 'refused paths never reach the backend')

  const valid = [
    '/api/services/plumbing', '/api/services/water-tank-cleaning-2', `/api/services/${'a'.repeat(120)}`,
    '/api/projects/some-project', '/api/media/3f1c2b4e-9a8d-4c7e-b5f6-1a2b3c4d5e6f',
  ]
  for (const path of valid) {
    const response = await onRequest({ env: previewEnv, request: new Request(base + path) })
    assert.notEqual(response.status, 403, `GET ${path} must be allowed`)
  }
  assert.equal(fetch.mock.callCount(), valid.length)
})

// Regression: PREVIEW_READ_ONLY=true on the production hostname sent production requests to gharone.in, which runs the
// same flag. Requests looped (Cloudflare error 1019) and writes returned 403. The flag is now ignored on production hostnames.
test('the preview flag is ignored on production hostnames, which keep their own origin and secret', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async (forwarded) => {
    assert.equal(forwarded.url, 'https://ghardone-origin.example/api/services/plumbing/enquiries')
    assert.equal(forwarded.headers.get('x-gharone-proxy-secret'), env.PAGES_PROXY_SECRET)
    return Response.json({ success: true, data: {} })
  })
  const hosts = ['gharone.in', 'www.gharone.in', 'gharone.pages.dev', 'GHARONE.IN', 'gharone.in.']
  for (const host of hosts) {
    const response = await onRequest({
      env: previewEnv,
      request: new Request(`https://${host}/api/services/plumbing/enquiries`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
      }),
    })
    assert.equal(response.status, 200, `${host} must ignore PREVIEW_READ_ONLY`)
  }
  assert.equal(fetch.mock.callCount(), hosts.length)
  assert.equal(JSON.parse(log.mock.calls[0].arguments[0]).event, 'pages_preview_flag_ignored')
})

test('the preview flag stays active on every other hostname, including lookalikes', async (t) => {
  t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, data: {} }))
  const hosts = ['abc123.gharone.pages.dev', 'prototype-embedded-service-data.gharone.pages.dev', 'staging.gharone.in', 'gharone.in.evil.example', 'preview.example']
  for (const host of hosts) {
    const response = await onRequest({ env: previewEnv, request: new Request(`https://${host}/api/admin/dashboard`, { method: 'POST', body: '{}' }) })
    assert.equal(response.status, 403, `${host} must stay read-only`)
    assert.equal((await response.json()).error.code, 'PREVIEW_READ_ONLY')
  }
  assert.equal(fetch.mock.callCount(), 0, 'blocked requests never reach the backend')
})

// A production hostname with the flag and no secret reports the production configuration error, and never falls back to preview.
test('a misconfigured production hostname reports its own configuration error and never enters preview mode', async (t) => {
  const log = t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
  const response = await onRequest({
    env: { RENDER_API_ORIGIN: env.RENDER_API_ORIGIN, PREVIEW_READ_ONLY: 'true' },
    request: new Request('https://gharone.in/api/services'),
  })
  assert.equal(response.status, 502)
  assert.equal((await response.json()).error.code, 'API_UNAVAILABLE')
  assert.deepEqual(JSON.parse(log.mock.calls.at(-1).arguments[0]), { event: 'pages_api_unavailable', reason: 'proxy_secret_missing' })
  assert.equal(fetch.mock.callCount(), 0)
})

test('the SEO renderer on a production hostname uses the Render origin and secret, not the public site', async (t) => {
  t.mock.method(console, 'error', () => {})
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.toString(), 'https://ghardone-origin.example/api/catalogue?include=services,projects')
    assert.equal(options.headers['X-Gharone-Proxy-Secret'], env.PAGES_PROXY_SECRET)
    return Response.json({ success: true, data: { services: [], projects: [] } }, { headers: { 'X-Cache-Version': 'v1' } })
  })
  const { renderSitemap } = await import('../shared/seo-pages.js')
  const response = await renderSitemap({ request: new Request('https://gharone.in/sitemap.xml'), env: previewEnv })
  assert.equal(response.status, 200)
  assert.equal(fetch.mock.callCount(), 1)
})

test('serverEnvFor removes the flag only for production hostnames', async (t) => {
  t.mock.method(console, 'error', () => {})
  const { serverEnvFor } = await import('../shared/preview-public-api.js')
  const production = serverEnvFor(previewEnv, new Request('https://gharone.in/'))
  assert.equal(production.PREVIEW_READ_ONLY, undefined)
  assert.equal(production.PAGES_PROXY_SECRET, previewEnv.PAGES_PROXY_SECRET)
  assert.equal(serverEnvFor(previewEnv, new Request('https://abc.gharone.pages.dev/')).PREVIEW_READ_ONLY, 'true')
  assert.equal(serverEnvFor(previewEnv, undefined).PREVIEW_READ_ONLY, 'true')
  assert.equal(serverEnvFor(env, new Request('https://gharone.in/')), env, 'environments without the flag are returned unchanged')
})
