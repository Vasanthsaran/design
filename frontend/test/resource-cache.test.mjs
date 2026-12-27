import assert from 'node:assert/strict'
import test from 'node:test'
import { createResourceCache, notifyCacheChange } from '../src/shared/resourceCache.js'
import { createCatalogueLoader } from '../src/site/shared/catalogueRequests.js'

function browser(t) {
  const storage = Object.create(null)
  Object.defineProperties(storage, {
    getItem: { value: (key) => storage[key] ?? null },
    setItem: { value: (key, value) => { storage[key] = value } },
    removeItem: { value: (key) => { delete storage[key] } },
  })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  globalThis.window = new EventTarget()
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
    delete globalThis.window
  })
  return storage
}


// Waits for background work (version checks) to settle without fixed sleeps.
async function settle(done, timeout = 1000) {
  const started = Date.now()
  while (!done()) {
    if (Date.now() - started > timeout) throw new Error('timed out waiting for background work')
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

const payload = (data, version) => Response.json({ success: true, data }, {
  headers: version ? { 'X-Cache-Version': version } : {},
})

test('public cache reuses validated data across reloads and removes old generations', async (t) => {
  const storage = browser(t)
  let version = 'first'
  let reads = 0
  let checks = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) { checks++; return payload(version) }
    reads++
    return payload([version], version)
  })
  const cache = createResourceCache('public', { freshMs: 0 })
  assert.deepEqual(await cache.read('/services'), ['first'])
  assert.deepEqual(await cache.read('/services'), ['first'])
  await settle(() => checks === 1)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.deepEqual(await createResourceCache('public').read('/services'), ['first'])
  assert.equal(reads, 1)
  version = 'second'
  // The stored copy is shown at once; the version change is confirmed in the background.
  assert.deepEqual(await cache.read('/services'), ['first'])
  await settle(() => cache.currentVersion() === 'second')
  assert.deepEqual(await cache.read('/services'), ['second'])
  assert.equal(reads, 2)
  assert.ok(Object.keys(storage).every((key) => !key.includes(':first:')))
  notifyCacheChange(['public'])
  assert.ok(Object.keys(storage).every((key) => !key.startsWith('gharone:public-cache:')))
})

test('public snapshots are available before revalidation and removed on invalidation', async (t) => {
  const storage = browser(t)
  const key = 'gharone:public-cache:old:/services'
  storage.setItem(key, JSON.stringify([{ title: 'Old service' }]))
  // Confirmed 30 minutes ago: within the one-hour ceiling, so the stored copy is shown before revalidation.
  storage.setItem('gharone:public-version', JSON.stringify({ version: 'old', checkedAt: Date.now() - 30 * 60 * 1000 }))
  const cache = createResourceCache('public')
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload('new')
    return payload([{ title: 'Current service' }], 'new')
  })
  assert.deepEqual(cache.peek('/services', Array.isArray), [{ title: 'Old service' }])
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(createResourceCache('admin').peek('/services', Array.isArray), undefined)
  assert.deepEqual(await cache.read('/services'), [{ title: 'Old service' }], 'the stored copy is shown before revalidation')
  await settle(() => storage.getItem(key) === null)
  assert.deepEqual(await cache.read('/services'), [{ title: 'Current service' }])
  assert.deepEqual(cache.peek('/services', Array.isArray), [{ title: 'Current service' }])
  notifyCacheChange(['public'])
  assert.equal(cache.peek('/services', Array.isArray), undefined)
  storage.setItem(key, 'invalid JSON')
  assert.equal(cache.peek('/services', Array.isArray), undefined)
})

test('admin cache is memory-only and checks server versions on reuse', async (t) => {
  const storage = browser(t)
  let version = 'one'
  let reads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/session')) return payload({ role: 'SUPER_ADMIN' }, version)
    reads++
    return payload({ private: version }, version)
  })
  const cache = createResourceCache('admin')
  assert.deepEqual(await cache.read('/enquiries'), { private: 'one' })
  assert.deepEqual(cache.peek('/enquiries'), { private: 'one' })
  assert.equal(createResourceCache('admin').peek('/enquiries'), undefined)
  assert.deepEqual(await cache.read('/enquiries'), { private: 'one' })
  assert.equal(reads, 1)
  assert.deepEqual(Object.keys(storage), [])
  version = 'two'
  assert.deepEqual(await cache.read('/enquiries'), { private: 'two' })
  cache.clear()
  assert.equal(cache.peek('/enquiries'), undefined)
  assert.deepEqual(await cache.read('/enquiries'), { private: 'two' })
  assert.equal(reads, 3)
})

test('admin snapshots survive data invalidation until revalidated, but never survive session changes', async (t) => {
  const storage = browser(t)
  let version = 'first'
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/session')) return payload({ role: 'SUPER_ADMIN' }, version)
    return payload({ version, url }, version)
  })
  const cache = createResourceCache('admin')
  await Promise.all(['/dashboard', '/enquiries', '/projects', '/services', '/media', '/settings'].map((path) => cache.read(path)))
  version = 'second'
  await cache.read('/enquiries')
  assert.equal(cache.peek('/dashboard').version, 'first')
  assert.equal(cache.peek('/enquiries').version, 'second')
  notifyCacheChange(['admin'])
  assert.equal(cache.peek('/dashboard').version, 'first')
  assert.equal(cache.peek('/enquiries').version, 'second')
  await cache.read('/dashboard')
  assert.equal(cache.peek('/dashboard').version, 'second')
  notifyCacheChange(['admin', 'admin-session'])
  assert.equal(cache.peek('/dashboard'), undefined)
  assert.equal(cache.peek('/enquiries'), undefined)
  assert.ok(Object.keys(storage).every((key) => key === 'gharone:cache-change'))
})

test('expired admin sessions discard every cached workspace resource', async (t) => {
  const storage = browser(t)
  let authenticated = true
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (!authenticated) return Response.json({ success: false }, { status: 401 })
    if (url.endsWith('/session')) return payload({ role: 'SUPER_ADMIN' }, 'session')
    return payload({ private: url }, 'session')
  })
  const cache = createResourceCache('admin')
  await Promise.all(['/dashboard', '/enquiries', '/projects', '/services', '/media', '/settings'].map((path) => cache.read(path)))
  assert.ok(cache.peek('/dashboard'))
  assert.ok(cache.peek('/enquiries'))
  authenticated = false
  await assert.rejects(cache.read('/dashboard'), { status: 401 })
  assert.equal(cache.peek('/dashboard'), undefined)
  assert.equal(cache.peek('/enquiries'), undefined)
  assert.deepEqual(Object.keys(storage), [])
})

test('a response from before invalidation cannot repopulate the public cache', async (t) => {
  const storage = browser(t)
  let respond, started
  const loading = new Promise((resolve) => { started = resolve })
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload('old')
    started()
    return new Promise((resolve) => { respond = resolve })
  })
  const cache = createResourceCache('public')
  const read = cache.read('/settings')
  await loading
  notifyCacheChange(['public'])
  respond(payload({ businessName: 'Old' }, 'old'))
  await assert.rejects(read, { name: 'AbortError' })
  assert.ok(Object.keys(storage).every((key) => !key.startsWith('gharone:public-cache:')))
})

test('a changed version during a fetch is checked again before caching', async (t) => {
  browser(t)
  let version = 'old'
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload(version)
    version = 'new'
    return payload({ businessName: 'Current' }, version)
  })
  const cache = createResourceCache('public')
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Current' })
  assert.equal(cache.currentVersion(), 'new')
})

test('visible tabs check every minute and refresh when notified or focused', (t) => {
  browser(t)
  globalThis.document = Object.assign(new EventTarget(), { hidden: false })
  t.after(() => { delete globalThis.document })
  let tick, refreshes = 0, secondRefreshes = 0
  t.mock.method(globalThis, 'setInterval', (callback, delay) => {
    assert.equal(delay, 60_000)
    tick = callback
    return 1
  })
  const clear = t.mock.method(globalThis, 'clearInterval', () => {})
  const cache = createResourceCache('admin')
  const unwatch = cache.watch(() => { refreshes++ })
  const stopSecond = cache.watch(() => { secondRefreshes++ })
  tick()
  document.hidden = true
  tick()
  assert.equal(refreshes, 1)
  document.hidden = false
  window.dispatchEvent(new Event('focus'))
  notifyCacheChange(['admin'], { otherTabsOnly: true })
  assert.equal(refreshes, 2)
  assert.deepEqual(JSON.parse(localStorage.getItem('gharone:cache-change')).scopes, ['admin'])
  const storage = new Event('storage')
  Object.assign(storage, { key: 'gharone:cache-change', newValue: JSON.stringify({ scopes: ['admin'] }) })
  window.dispatchEvent(storage)
  assert.equal(refreshes, 3)
  assert.equal(secondRefreshes, 3)
  unwatch()
  assert.equal(clear.mock.callCount(), 0)
  tick()
  assert.equal(refreshes, 3)
  assert.equal(secondRefreshes, 4)
  stopSecond()
  assert.equal(clear.mock.callCount(), 1)
})

test('catalogue batches cold homepage lists and requests only missing lists', async (t) => {
  browser(t)
  let version = 'one'
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === '/api/cache-version') return payload(version)
    requests.push(url)
    const include = new URL(url, 'https://site.example').searchParams.get('include').split(',')
    return payload(Object.fromEntries(include.map((list) => [list, [list, version]])), version)
  })
  const openPage = () => createResourceCache('public', { load: createCatalogueLoader() })
  const loadHome = (cache) => Promise.all([cache.read('/services'), cache.read('/projects')])
  assert.deepEqual(await loadHome(openPage()), [['services', 'one'], ['projects', 'one']])
  assert.deepEqual(requests.splice(0), ['/api/catalogue?include=projects,services'])
  assert.deepEqual(await openPage().read('/services'), ['services', 'one'])
  assert.deepEqual(requests, [])

  version = 'two'
  const stale = createResourceCache('public', { load: createCatalogueLoader(), freshMs: 0 })
  assert.deepEqual(await stale.read('/projects'), ['projects', 'one'])
  await settle(() => stale.currentVersion() === 'two')
  assert.deepEqual(await loadHome(openPage()), [['services', 'two'], ['projects', 'two']])
  // Both lists are missing for the new version, so they are requested together.
  assert.deepEqual(requests, ['/api/catalogue?include=projects,services'])
})

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

test('stored public data is shown without waiting for the version check', async (t) => {
  const storage = browser(t)
  storage.setItem('gharone:public-version', JSON.stringify({ version: 'v1', checkedAt: Date.now() - 120_000 }))
  storage.setItem('gharone:public-cache:v1:/settings', JSON.stringify({ businessName: 'Stored' }))
  const hanging = deferred()
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return hanging.promise
    throw new Error('no data request expected')
  })
  const cache = createResourceCache('public')
  // The stored copy is stale (checked two minutes ago), so it is returned at once and the check runs in the background.
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Stored' })
  assert.equal(cache.peek('/settings', (value) => typeof value?.businessName === 'string').businessName, 'Stored')
  hanging.resolve(payload('v1'))
})

test('fresh versions are trusted for the window, and stale ones are checked once for concurrent readers', async (t) => {
  browser(t)
  let clock = 1_000_000
  let checks = 0, reads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) { checks++; return payload('v1') }
    reads++
    return payload({ businessName: 'Ghar' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => clock })
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Ghar' })
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Ghar' })
  clock += 59_999
  await cache.read('/settings')
  assert.equal(checks, 0)
  assert.equal(reads, 1)
  clock += 2
  await Promise.all([1, 2, 3, 4, 5].map(() => cache.read('/settings')))
  await settle(() => checks === 1)
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(checks, 1)
  assert.equal(reads, 1)
  // The check refreshed the window, so the next reads are free again.
  await cache.read('/settings')
  assert.equal(checks, 1)
})

test('a cold public load makes one request and stores it under the version the response carries', async (t) => {
  const storage = browser(t)
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url)
    return payload({ businessName: 'Cold' }, 'v9')
  })
  const cache = createResourceCache('public')
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Cold' })
  assert.deepEqual(urls, ['/api/settings'])
  assert.equal(cache.currentVersion(), 'v9')
  assert.deepEqual(JSON.parse(storage.getItem('gharone:public-cache:v9:/settings')), { businessName: 'Cold' })
  assert.equal(JSON.parse(storage.getItem('gharone:public-version')).version, 'v9')
})

test('a response without a version header is returned but never stored', async (t) => {
  const storage = browser(t)
  t.mock.method(globalThis, 'fetch', async () => payload({ businessName: 'Unlabelled' }))
  const cache = createResourceCache('public')
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Unlabelled' })
  assert.equal(cache.currentVersion(), undefined)
  assert.deepEqual(Object.keys(storage).filter((key) => key.startsWith('gharone:public-cache:')), [])
})

test('an older response that arrives after a newer version is adopted is not stored under that version', async (t) => {
  const storage = browser(t)
  let version = 'v1'
  const slow = deferred()
  let settingsCalls = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload(version)
    if (url === '/api/settings') {
      settingsCalls++
      if (settingsCalls === 1) return slow.promise
      return payload({ businessName: 'Fresh' }, 'v2')
    }
    return payload({ businessName: 'Home' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 0 })
  assert.deepEqual(await cache.read('/services'), { businessName: 'Home' })
  version = 'v2'
  const pendingSettings = cache.read('/settings')
  // The background check confirms v2 while the settings response for v1 is still in flight.
  await cache.read('/services')
  await settle(() => cache.currentVersion() === 'v2')
  slow.resolve(payload({ businessName: 'Old' }, 'v1'))
  assert.deepEqual(await pendingSettings, { businessName: 'Fresh' })
  assert.equal(storage.getItem('gharone:public-cache:v1:/settings'), null)
  assert.deepEqual(JSON.parse(storage.getItem('gharone:public-cache:v2:/settings')), { businessName: 'Fresh' })
})

test('hidden tabs stop the version timer and do not check the version', async (t) => {
  browser(t)
  globalThis.document = Object.assign(new EventTarget(), { hidden: false })
  t.after(() => { delete globalThis.document })
  let tick
  let checks = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) { checks++; return payload('v1') }
    return payload({ businessName: 'Ghar' }, 'v1')
  })
  t.mock.method(globalThis, 'setInterval', (callback) => { tick = callback; return 7 })
  const clear = t.mock.method(globalThis, 'clearInterval', () => {})
  const cache = createResourceCache('public', { freshMs: 0 })
  // A version must be known before a check has anything to confirm.
  await cache.read('/settings')
  const unwatch = cache.watch(() => {})
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(clear.mock.callCount(), 1)
  tick()
  window.dispatchEvent(new Event('focus'))
  assert.equal(checks, 0)
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  await settle(() => checks === 1)
  // Let the first check finish; a tick during it would share that request rather than start another.
  await new Promise((resolve) => setTimeout(resolve, 0))
  tick()
  await settle(() => checks === 2)
  assert.equal(checks, 2)
  unwatch()
})

test('invalidation is immediate even inside the freshness window', async (t) => {
  const storage = browser(t)
  let reads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload('v1')
    reads++
    return payload({ businessName: `Read ${reads}` }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 60_000 })
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Read 1' })
  notifyCacheChange(['public'])
  assert.equal(storage.getItem('gharone:public-version'), null)
  assert.deepEqual(await cache.read('/settings'), { businessName: 'Read 2' })
})

test('a listener that unwatches and watches again re-attaches the timer and events', (t) => {
  browser(t)
  globalThis.document = Object.assign(new EventTarget(), { hidden: false })
  t.after(() => { delete globalThis.document })
  const timers = []
  t.mock.method(globalThis, 'setInterval', () => { timers.push(1); return timers.length })
  t.mock.method(globalThis, 'clearInterval', () => {})
  const cache = createResourceCache('public', { freshMs: 0 })
  const first = cache.watch(() => {})
  first()
  assert.equal(timers.length, 1)
  const second = cache.watch(() => {})
  assert.equal(timers.length, 2)
  second()
})

test('a version check that started before a newer adoption cannot roll the version back', async (t) => {
  browser(t)
  let version = 'v1'
  const slowCheck = deferred()
  let checks = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) {
      checks++
      if (checks === 1) return slowCheck.promise
      return payload(version)
    }
    // Settings are v1; projects, read later, are v2.
    if (url === '/api/projects') return payload({ projects: [] }, 'v2')
    return payload({ businessName: 'Data' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 0 })
  await cache.read('/settings')
  // A stored entry makes the next read start a background check, which stays slow while v1 is known.
  await cache.read('/settings')
  await settle(() => checks === 1)
  // Meanwhile a data response adopts v2.
  await cache.read('/projects')
  assert.equal(cache.currentVersion(), 'v2')
  slowCheck.resolve(payload('v1'))
  await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(cache.currentVersion(), 'v2')
})

test('hidden tabs defer listener refreshes until they become visible', async (t) => {
  browser(t)
  globalThis.document = Object.assign(new EventTarget(), { hidden: false })
  t.after(() => { delete globalThis.document })
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload('v1')
    return payload({ businessName: 'Ghar' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 60_000 })
  await cache.read('/settings')
  let refreshes = 0
  const unwatch = cache.watch(() => { refreshes++ })
  document.hidden = true
  notifyCacheChange(['public'])
  assert.equal(refreshes, 0)
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(refreshes, 1)
  unwatch()
})

test('a failed version check is not retried on every read', async (t) => {
  browser(t)
  let clock = 1_000_000
  let checks = 0
  let fail = false
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) {
      checks++
      if (fail) return Response.json({ success: false }, { status: 503 })
      return payload('v1')
    }
    return payload({ businessName: 'Ghar' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 0, now: () => clock })
  await cache.read('/settings')
  fail = true
  await cache.read('/settings')
  await settle(() => checks === 1)
  await new Promise((resolve) => setTimeout(resolve, 0))
  // Reads inside the retry window do not send another check.
  await cache.read('/settings')
  await cache.read('/settings')
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(checks, 1)
  clock += 31_000
  await cache.read('/settings')
  await settle(() => checks === 2)
})

// Embedded server-rendered data: seeding follows the same version and freshness rules as a fetched response.
test('embedded data with the confirmed version is shown without a data request, and a stale copy is confirmed once', async (t) => {
  const storage = browser(t)
  let clock = 1_000_000
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(new URL(url, 'https://x.test').pathname)
    if (url.endsWith('/cache-version')) return payload('v1')
    return payload({ title: 'Plumbing' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => clock })
  await cache.read('/settings')
  calls.length = 0
  assert.equal(cache.seed('/services/plumbing', { title: 'Embedded plumbing' }, { version: 'v1', ageSeconds: 0, valid: (d) => typeof d.title === 'string' }), true)
  assert.deepEqual(await cache.read('/services/plumbing'), { title: 'Embedded plumbing' })
  assert.deepEqual(calls.filter((path) => path.includes('/services/plumbing')), [])
  assert.equal(calls.filter((path) => path === '/api/cache-version').length, 0)
  // Past the window, the copy is still shown at once, and only the version is checked, in the background.
  clock += 120_000
  assert.deepEqual(await cache.read('/services/plumbing'), { title: 'Embedded plumbing' })
  await settle(() => calls.filter((path) => path === '/api/cache-version').length === 1)
  assert.equal(calls.filter((path) => path.includes('/services/plumbing')).length, 0)
  assert.ok(storage['gharone:public-cache:v1:/services/plumbing'])
})

test('embedded data for a version other than the one this browser confirmed is not used', async (t) => {
  browser(t)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload('v1')
    return payload({ title: 'Network plumbing' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => 1_000_000 })
  await cache.read('/settings')
  assert.equal(cache.seed('/services/plumbing', { title: 'Old embedded' }, { version: 'v0', ageSeconds: 0 }), false)
  assert.equal(cache.peek('/services/plumbing'), undefined)
  assert.deepEqual(await cache.read('/services/plumbing'), { title: 'Network plumbing' })
})

test('embedded data on a browser with no version is adopted with a bounded confirmation time', async (t) => {
  const storage = browser(t)
  let clock = 5_000_000
  let checks = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) { checks++; return payload('v1') }
    throw new Error('no data request expected')
  })
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => clock })
  assert.equal(cache.seed('/services/plumbing', { title: 'Embedded' }, { version: 'v1', ageSeconds: 200 }), true)
  const record = JSON.parse(storage['gharone:public-version'])
  assert.equal(record.checkedAt, clock - (60 * 60 * 1000 - 5 * 60 * 1000), 'an adopted copy can outlive the ceiling by at most the embedded page window')
  assert.deepEqual(await cache.read('/services/plumbing'), { title: 'Embedded' })
  await settle(() => checks === 1)
})

test('embedded data with no known age is shown but treated as stale', async (t) => {
  browser(t)
  let checks = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) { checks++; return payload('v1') }
    throw new Error('no data request expected')
  })
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => 9_000_000 })
  assert.equal(cache.seed('/services/plumbing', { title: 'Embedded' }, { version: 'v1' }), true)
  assert.deepEqual(await cache.read('/services/plumbing'), { title: 'Embedded' })
  await settle(() => checks === 1)
})

test('embedded data that fails validation is ignored', async (t) => {
  browser(t)
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => 1 })
  assert.equal(cache.seed('/services/plumbing', { nope: true }, { version: 'v1', valid: (d) => typeof d.title === 'string' }), false)
  assert.equal(cache.currentVersion(), undefined)
})

test('embedded data never reaches the admin cache', (t) => {
  browser(t)
  const cache = createResourceCache('admin', { now: () => 1 })
  assert.equal(cache.seed('/services', [], { version: 'v1' }), false)
})

test('stored public data is not shown after an hour without a successful version check', async (t) => {
  browser(t)
  let clock = 1_000_000
  let reads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) throw new Error('offline')
    reads++
    return payload({ title: 'Fresh' }, 'v1')
  })
  const cache = createResourceCache('public', { freshMs: 0, now: () => clock })
  await cache.read('/settings').catch(() => {})
  // The first read succeeded; later checks keep failing. Within the hour the stored copy is still shown.
  const before = reads
  clock += 59 * 60 * 1000
  assert.deepEqual(await cache.read('/settings'), { title: 'Fresh' })
  assert.equal(reads, before, 'within the hour the stored copy is shown without a data request')
  // After the hour the copy is no longer shown; the page fetches the data instead.
  clock += 2 * 60 * 1000
  await cache.read('/settings').catch(() => {})
  assert.equal(reads, before + 1)
})

test('an embedded copy never moves the confirmation time forward', async (t) => {
  const storage = browser(t)
  let clock = 10_000_000
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('no request expected') })
  storage.setItem('gharone:public-version', JSON.stringify({ version: 'v1', checkedAt: clock - 500_000 }))
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => clock })
  // A copy claiming to be 10 s old must not confirm the version for the 500 s since the last real check.
  assert.equal(cache.seed('/services/plumbing', { title: 'Embedded' }, { version: 'v1', ageSeconds: 10 }), true)
  assert.equal(JSON.parse(storage.getItem('gharone:public-version')).checkedAt, clock - 500_000)
})

test('stored public data is not shown past the one-hour ceiling, even before a read', async (t) => {
  const storage = browser(t)
  const clock = 20_000_000
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('no request expected') })
  storage.setItem('gharone:public-version', JSON.stringify({ version: 'v1', checkedAt: clock - 2 * 60 * 60 * 1000 }))
  storage.setItem('gharone:public-cache:v1:/services/plumbing', JSON.stringify({ title: 'Stale' }))
  const cache = createResourceCache('public', { freshMs: 60_000, now: () => clock })
  assert.equal(cache.peek('/services/plumbing'), undefined)
})
