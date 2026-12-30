import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { MAX_AGE_MS, PURGE_TIMEOUT_MS, SECOND_PURGE_MS, STORE_WITHIN_MS, createEdgeCache, edgeCacheEnabled, purgeEdgeCache, purgeTagsFor } from '../shared/edge-cache.js'
import { onRequest as api } from '../functions/api/[[path]].js'
import { onRequest as servicePage } from '../functions/services/[slug].js'
import { onRequest as telugu } from '../functions/te/[[path]].js'
import { UI_REVIEW } from '../shared/i18n.js'

const shell = await readFile(fileURLToPath(new URL('../frontend/service-detail.html', import.meta.url)), 'utf8')
const TOKEN = 'purge-token-value'
const ZONE = 'c'.repeat(32)
const baseEnv = {
  RENDER_API_ORIGIN: 'https://ghardone-origin.example', PAGES_PROXY_SECRET: 'b'.repeat(64), EDGE_CACHE_ENABLED: 'true',
  CF_PURGE_API_TOKEN: TOKEN, CF_PURGE_ZONE_ID: ZONE, ASSETS: { fetch: async () => new Response(shell) },
}

// Refresh start times are kept for the life of the module, so each test runs on its own day.
let day = 1_800_000_000_000

// One Cloudflare location: a clock, a Cache API that expires by max-age and remembers tags, and a live API.
function world(t, { env: overrides } = {}) {
  let time = day += 86_400_000
  const entries = new Map()
  const background = []
  const state = {
    entries, logs: [], calls: [], purges: [], env: { ...baseEnv, ...overrides }, version: 'v1', title: 'Plumbing',
    published: true, down: false, gate: null, purgeStatus: 200,
    advance: (ms) => { time += ms },
    settle: async () => { while (background.length) await background.shift() },
    purge: (tags) => { for (const [key, entry] of entries) if (tags.includes(entry.tag)) entries.delete(key) },
    count: (path) => state.calls.filter((call) => call === path).length,
  }
  const storage = {
    async match(key) {
      const entry = entries.get(key)
      return entry && time < entry.expires ? new Response(entry.body) : undefined
    },
    async put(key, response) {
      const seconds = Number(response.headers.get('Cache-Control').match(/max-age=(\d+)/)[1])
      entries.set(key, { body: await response.text(), expires: time + seconds * 1000, tag: response.headers.get('Cache-Tag') })
    },
  }
  t.mock.method(Date, 'now', () => time)
  t.mock.method(console, 'error', (line) => state.logs.push(line))
  const previous = globalThis.caches
  globalThis.caches = { default: storage }
  t.after(() => { globalThis.caches = previous })
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input.url ?? input)
    if (url.hostname === 'api.cloudflare.com') {
      state.purges.push({ path: url.pathname, authorization: options.headers.Authorization, ...JSON.parse(options.body) })
      if (state.purgeStatus === 'network') throw new Error('network ' + TOKEN)
      if (state.purgeStatus === 200) state.purge(JSON.parse(options.body).tags)
      return Response.json({ success: state.purgeStatus === 200 }, { status: state.purgeStatus })
    }
    const path = url.pathname + url.search
    state.calls.push(path)
    state.lastOptions = options
    if (state.hang) return new Promise((_, reject) => { if (options.signal?.aborted) reject(options.signal.reason) })
    if (state.down) return new Response('{}', { status: 502 })
    const { version, title, published } = state // The answer reflects the moment the read began.
    if (state.gate) await state.gate
    const reply = (data) => Response.json({ success: true, data }, { headers: { 'X-Cache-Version': version, 'Cache-Control': 'private, no-cache' } })
    if (path === '/api/settings') return reply({ businessName: 'Ghar One' })
    if (path === '/api/localities') return reply([])
    if (path === '/api/services') return reply(published ? [{ slug: 'plumbing', title, summary: 'Pipes', locales: ['te'] }] : [])
    if (path.startsWith('/api/admin/') && state.adminStatus === 'network') throw new Error('connection lost')
    if (path.startsWith('/api/admin/')) return new Response('{"success":true}', { status: state.adminStatus ?? 200 })
    return published ? reply({ id: 'plumbing', slug: 'plumbing', title, summary: 'Pipes', intro: 'Pipes', items: [], process: [], faqs: [], subServices: [], relatedServices: [] })
      : new Response('{"success":false}', { status: 404 })
  })
  const waitUntil = (promise) => background.push(promise)
  state.open = async (host = 'gharone.in', slug = 'plumbing') => {
    const response = await servicePage({ request: new Request(`https://${host}/services/${slug}`), env: state.env, waitUntil })
    const html = await response.text()
    return { status: response.status, headers: response.headers, html, title: html.match(/<h1[^>]*>([^<]*)/)?.[1],
      embedded: JSON.parse(html.match(/id="gharone-service-data">(.*?)<\/script>/s)?.[1] ?? 'null') }
  }
  state.admin = (method, path, host = 'gharone.in') => api({
    request: new Request(`https://${host}/api/admin/${path}`, { method, body: method === 'GET' ? undefined : '{}' }), env: state.env, waitUntil })
  return state
}
const SERVICE = '/api/services/plumbing'

test('the feature is off unless the flag is exactly "true"', async (t) => {
  for (const flag of [undefined, 'false', 'TRUE', '1', true]) {
    const w = world(t, { env: { EDGE_CACHE_ENABLED: flag } })
    const page = await w.open()
    assert.equal(page.status, 200)
    // The existing subrequest cache and page headers are untouched.
    assert.equal(w.lastOptions.cf.cacheEverything, true)
    assert.equal(w.lastOptions.cf.cacheTtlByStatus['200-299'], 300)
    assert.match(page.headers.get('cache-control'), /s-maxage=300/)
    await w.admin('PUT', 'services/1')
    await w.settle()
    assert.equal(w.entries.size, 0)
    assert.equal(w.purges.length, 0)
    t.mock.restoreAll()
  }
})

test('a fresh copy is served without contacting the backend, and reports its age', async (t) => {
  const w = world(t)
  assert.equal((await w.open()).embedded.ageSeconds, 0)
  await w.settle()
  assert.equal(w.calls.length, 3)
  assert.deepEqual(w.lastOptions.cf, { cacheTtlByStatus: { '200-599': -1 } })
  w.advance(59_000)
  const page = await w.open()
  await w.settle()
  assert.equal(w.calls.length, 3)
  assert.deepEqual([page.status, page.title, page.embedded.ageSeconds, page.embedded.version], [200, 'Plumbing', 59, 'v1'])
  assert.equal(page.headers.get('cache-control'), 'public, max-age=0, must-revalidate')
  assert.match(page.html, /<link rel="canonical" href="https:\/\/gharone\.in\/services\/plumbing"/)
  assert.equal(page.headers.get('x-robots-tag'), null)
})

test('a stale copy is served at once and refreshed in the background', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  Object.assign(w, { title: 'New title', version: 'v2' })
  w.advance(60_000)
  let release
  w.gate = new Promise((resolve) => { release = resolve })
  assert.equal((await w.open()).title, 'Plumbing') // Resolves while the backend is still answering.
  release(); await w.settle()
  const page = await w.open()
  assert.deepEqual([page.title, page.embedded.version, page.embedded.ageSeconds], ['New title', 'v2', 0])
})

test('an expired copy is never served', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.title = 'New title'
  // Even a cache that ignores its own expiry cannot extend the limit.
  for (const entry of w.entries.values()) entry.expires = Infinity
  w.advance(MAX_AGE_MS)
  assert.equal((await w.open()).title, 'New title')
})

test('concurrent stale visits start one refresh for each resource', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.calls.length = 0
  w.advance(61_000)
  await Promise.all(Array.from({ length: 25 }, () => w.open()))
  await w.settle()
  assert.deepEqual(w.calls.sort(), ['/api/localities', SERVICE, '/api/settings'])
})

test('another isolate in the same location sees the refresh claim', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.calls.length = 0
  w.advance(61_000)
  let release
  w.gate = new Promise((resolve) => { release = resolve })
  await w.open()
  await new Promise((resolve) => setTimeout(resolve, 5))
  const other = await import('../shared/edge-cache.js?other-isolate')
  const tasks = []
  const edge = other.createEdgeCache({ env: w.env, request: new Request('https://gharone.in/services/plumbing'), waitUntil: (p) => tasks.push(p) })
  assert.equal((await edge.read(SERVICE, () => { throw new Error('A second refresh started') })).found, true)
  await Promise.all(tasks)
  assert.equal(w.logs.length, 0)
  release(); await w.settle()
  assert.equal(w.count(SERVICE), 1)
})

test('during an outage the copy keeps its real age, retries are spaced out, and it stops at five minutes', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.down = true
  w.calls.length = 0
  for (let second = 60; second < 300; second += 10) {
    w.advance(second === 60 ? 60_000 : 10_000)
    const page = await w.open(); await w.settle()
    assert.deepEqual([page.status, page.embedded.ageSeconds], [200, second])
  }
  assert.equal(w.count(SERVICE), 8) // 240 seconds, one attempt every 30.
  w.advance(10_000)
  const page = await w.open()
  assert.equal(page.status, 503)
  assert.equal(page.headers.get('retry-after'), '300')
  assert.equal(page.headers.get('cache-control'), 'no-store')
  w.down = false
  assert.equal((await w.open()).status, 200)
})

test('editing a service purges every copy, twice, without delaying or changing the admin response', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const w = world(t)
  await w.open(); await w.settle()
  w.title = 'Edited'
  const response = await w.admin('PUT', 'services/some-id')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  while (w.purges.length < 1) await new Promise(setImmediate)
  assert.deepEqual(w.purges[0], { path: `/client/v4/zones/${ZONE}/purge_cache`, authorization: `Bearer ${TOKEN}`, tags: ['gharone-services'] })
  assert.equal((await w.open()).title, 'Edited')
  for (let i = 0; i < 5; i++) await new Promise(setImmediate)
  t.mock.timers.tick(SECOND_PURGE_MS)
  await w.settle()
  assert.equal(w.purges.length, 2)
  assert.equal(w.logs.length, 0)
})

for (const [label, method] of [['unpublishing', 'PUT'], ['deleting', 'DELETE']]) {
  test(`${label} a service returns 404 at once after the purge`, async (t) => {
    const w = world(t)
    await w.open(); await w.settle()
    w.published = false
    await purgeEdgeCache({ env: w.env, purgeTags: purgeTagsFor(method, '/api/admin/services/some-id'), sleep: async () => {} })
    const page = await w.open()
    assert.equal(page.status, 404)
    assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow')
    assert.equal(page.embedded, null)
    assert.doesNotMatch(page.html, /<h1[^>]*>Plumbing/)
  })
}

test('without any purge, an unpublished service is 404 after one background refresh, and always by five minutes', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.published = false
  w.advance(61_000)
  assert.equal((await w.open()).status, 200)
  await w.settle()
  assert.equal((await w.open()).status, 404)
  // Published again: the stored 404 lasts one minute at most.
  w.published = true
  w.advance(60_000)
  assert.equal((await w.open()).status, 200)
  await w.settle()
  w.published = false
  w.advance(MAX_AGE_MS)
  assert.equal((await w.open()).status, 404)
})

test('a read that began before an edit cannot outlive the second purge', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.advance(61_000)
  let release
  w.gate = new Promise((resolve) => { release = resolve })
  await w.open() // Its refresh has read the old title and is still in flight.
  await new Promise((resolve) => setTimeout(resolve, 5))
  w.title = 'Edited'
  let late
  await purgeEdgeCache({ env: w.env, purgeTags: ['gharone-services'], sleep: async (ms) => {
    w.advance(STORE_WITHIN_MS - 1); release(); await w.settle()
    late = [...w.entries.values()].some(({ body }) => body.includes('"title":"Plumbing"'))
    w.advance(ms - STORE_WITHIN_MS + 1)
  } })
  assert.equal(late, true) // The race happened, and the second purge removed it.
  w.gate = null
  assert.equal((await w.open()).title, 'Edited')
})

test('an answer too slow for the second purge is used but not stored', async (t) => {
  const w = world(t)
  let release
  w.gate = new Promise((resolve) => { release = resolve })
  const opening = w.open()
  await new Promise((resolve) => setTimeout(resolve, 5))
  w.advance(STORE_WITHIN_MS)
  release()
  assert.equal((await opening).status, 200)
  await w.settle()
  assert.equal(w.entries.size, 0)
})

test('a slower, older read does not replace a newer copy', async (t) => {
  const w = world(t)
  const tasks = []
  const edge = createEdgeCache({ env: w.env, request: new Request('https://gharone.in/'), waitUntil: (p) => tasks.push(p) })
  let finish
  const old = edge.read(SERVICE, () => new Promise((resolve) => { finish = resolve }))
  await new Promise(setImmediate)
  w.advance(1_000)
  await edge.read(SERVICE, async () => ({ found: true, data: 'new', version: 'v2' }))
  await Promise.all(tasks)
  finish({ found: true, data: 'old', version: 'v1' })
  await old; await Promise.all(tasks)
  assert.equal((await edge.read(SERVICE)).data, 'new')
})

test('purge failures are retried, bounded, logged without secrets, and leave the five-minute limit in charge', async (t) => {
  for (const [status, attempts] of [[500, 4], [429, 4], ['network', 4], [403, 1], [400, 1]]) {
    const w = world(t)
    w.purgeStatus = status
    const waits = []
    assert.equal(await purgeEdgeCache({ env: w.env, purgeTags: ['gharone-services'], sleep: async (ms) => waits.push(ms) }), false)
    assert.equal(w.purges.length, attempts, String(status))
    // Every attempt may take its full three-second timeout and still end inside the 30-second allowance.
    assert.ok(waits.reduce((sum, ms) => sum + ms, 0) + attempts * PURGE_TIMEOUT_MS < 30_000)
    assert.deepEqual(w.logs.map(JSON.parse), [{ event: 'edge_cache_purge_failed', reason: 'request_failed', status: status === 'network' ? 0 : status }])
    assert.doesNotMatch(w.logs.join(), new RegExp(`${TOKEN}|${ZONE}`))
    t.mock.restoreAll()
  }
  const w = world(t)
  await w.open(); await w.settle()
  w.published = false
  w.purgeStatus = 500
  await purgeEdgeCache({ env: w.env, purgeTags: ['gharone-services'], sleep: async () => {} })
  assert.equal((await w.open()).status, 200)
  w.advance(MAX_AGE_MS)
  assert.equal((await w.open()).status, 404)
})

test('missing or malformed purge settings are reported and never sent', async (t) => {
  for (const env of [{ CF_PURGE_API_TOKEN: undefined }, { CF_PURGE_ZONE_ID: undefined }, { CF_PURGE_ZONE_ID: '../user/tokens' }]) {
    const w = world(t, { env })
    assert.equal(await purgeEdgeCache({ env: w.env, purgeTags: ['gharone-services'] }), false)
    assert.equal(w.purges.length, 0)
    assert.deepEqual(w.logs.map(JSON.parse), [{ event: 'edge_cache_purge_failed', reason: 'not_configured' }])
    t.mock.restoreAll()
  }
})

test('only successful admin changes to public content purge, and only the data they affect', async (t) => {
  assert.deepEqual([
    ['POST', 'services'], ['PUT', 'services/order'], ['PUT', 'services/x/seo'], ['PUT', 'services/x/translations/te'], ['DELETE', 'projects/x'],
    ['PUT', 'settings'], ['POST', 'localities'], ['GET', 'services'], ['POST', 'login'], ['PUT', 'enquiries/x'], ['POST', 'media'], ['PUT', 'servicesx'],
  ].map(([method, path]) => purgeTagsFor(method, '/api/admin/' + path).join()), [
    ...Array(5).fill('gharone-services'), 'gharone-settings', 'gharone-localities', '', '', '', '', '',
  ])
  assert.deepEqual(purgeTagsFor('POST', '/api/services/plumbing/enquiries'), [])
  const w = world(t)
  for (const status of [400, 401, 403, 409]) {
    w.adminStatus = status
    assert.equal((await w.admin('PUT', 'services/x')).status, status)
  }
  await w.settle()
  assert.equal(w.purges.length, 0)
})

test('a change whose answer was lost still purges, because it may have been saved', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const status of [500, 502, 504, 'network']) {
    const w = world(t)
    w.adminStatus = status
    assert.equal((await w.admin('PUT', 'services/x')).status, status === 'network' ? 502 : status)
    for (let i = 0; i < 20 && !w.purges.length; i++) await new Promise(setImmediate)
    assert.equal(w.purges.length, 1, String(status))
    assert.deepEqual(w.purges[0].tags, ['gharone-services'])
  }
})

test('only public service data is ever stored', async (t) => {
  const w = world(t)
  await w.open(); await w.admin('GET', 'services'); await w.settle()
  assert.deepEqual([...w.entries].map(([key, { tag }]) => [new URL(key).pathname, tag]).sort(), [
    ['/__edge-cache/v1/api/localities', 'gharone-localities'],
    ['/__edge-cache/v1/api/services/plumbing', 'gharone-services'],
    ['/__edge-cache/v1/api/settings', 'gharone-settings'],
  ])
  assert.doesNotMatch(JSON.stringify([...w.entries]), new RegExp(`${TOKEN}|${'b'.repeat(64)}`))
  const edge = createEdgeCache({ env: w.env, request: new Request('https://gharone.in/'), waitUntil: () => assert.fail('stored') })
  for (const path of ['/api/admin/services', '/api/services/plumbing?preview=1', '/api/services/plumbing/enquiries', '/api/services/../admin', '/api/session']) {
    await edge.read(path, async () => ({ found: true, data: 'private' }))
  }
})

test('preview deployments and other hostnames never read, store or purge', async (t) => {
  for (const [host, env] of [
    ['feature.gharone.pages.dev', { PREVIEW_READ_ONLY: 'true' }], ['feature.gharone.pages.dev', {}], ['gharone.pages.dev', {}],
    ['www.gharone.in', {}], ['gharone.in.example', {}],
  ]) {
    const w = world(t, { env })
    w.entries.set('https://gharone.in/__edge-cache/v1' + SERVICE, { expires: Infinity, tag: 'gharone-services',
      body: JSON.stringify({ storedAt: Date.now(), found: true, version: 'v0', data: { slug: 'plumbing', title: 'From production cache' } }) })
    assert.notEqual((await w.open(host)).title, 'From production cache', host)
    await w.admin('PUT', 'services/x', host); await w.settle()
    assert.equal(w.entries.size, 1, host)
    assert.equal(w.purges.length, 0, host)
    t.mock.restoreAll()
  }
  assert.equal(edgeCacheEnabled({ EDGE_CACHE_ENABLED: 'true', PREVIEW_READ_ONLY: 'true' }, new Request('https://gharone.in/')), false)
})

test('a purge that fails once is retried and then succeeds', async (t) => {
  const w = world(t)
  w.purgeStatus = 503
  assert.equal(await purgeEdgeCache({ env: w.env, purgeTags: ['gharone-services'], sleep: async () => { w.purgeStatus = 200 } }), true)
  assert.equal(w.purges.length, 3) // Failed, retried, then the second purge.
  assert.equal(w.logs.length, 0)
})

test('a background refresh that hangs is stopped and leaves the copy alone', async (t) => {
  const w = world(t)
  await w.open(); await w.settle()
  w.advance(61_000)
  w.hang = true
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    assert.equal(ms, STORE_WITHIN_MS)
    return AbortSignal.abort(new Error('timeout'))
  })
  assert.equal((await w.open()).status, 200)
  await w.settle()
  assert.ok(w.logs.length > 0 && w.logs.every((line) => JSON.parse(line).event === 'edge_cache_refresh_failed'))
  assert.equal((await w.open()).embedded.ageSeconds, 61)
})

test('localized pages and listings use the same purged copies', async (t) => {
  const w = world(t)
  const review = UI_REVIEW.te
  t.after(() => { UI_REVIEW.te = review })
  UI_REVIEW.te = 'approved'
  const tasks = []
  const open = async (path) => (await telugu({ request: new Request('https://gharone.in/te/' + path), env: w.env, waitUntil: (p) => tasks.push(p) })).text()
  assert.match(await open('services'), /\/te\/services\/plumbing/)
  await open('services/plumbing'); await Promise.all(tasks)
  const keys = [...w.entries].filter(([, { tag }]) => tag === 'gharone-services').map(([key]) => key.split('/v1')[1]).sort()
  assert.deepEqual(keys, ['/api/services', '/api/services/plumbing?locale=te'])
  w.published = false
  await purgeEdgeCache({ env: w.env, purgeTags: ['gharone-services'], sleep: async () => {} })
  assert.doesNotMatch(await open('services'), /\/te\/services\/plumbing/)
})

test('a broken cache falls back to the backend', async (t) => {
  const w = world(t)
  globalThis.caches.default.match = async () => { throw new Error('unavailable') }
  globalThis.caches.default.put = async () => { throw new Error('unavailable') }
  assert.equal((await w.open()).status, 200)
  await w.settle()
  assert.ok(w.logs.every((line) => JSON.parse(line).event === 'edge_cache_store_failed'))
})
