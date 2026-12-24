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

const payload = (data, version) => Response.json({ success: true, data }, {
  headers: version ? { 'X-Cache-Version': version } : {},
})

test('public cache reuses validated data across reloads and removes old generations', async (t) => {
  const storage = browser(t)
  let version = 'first'
  let reads = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload(version)
    reads++
    return payload([version], version)
  })
  const cache = createResourceCache('public')
  assert.deepEqual(await cache.read('/services'), ['first'])
  assert.deepEqual(await cache.read('/services'), ['first'])
  assert.deepEqual(await createResourceCache('public').read('/services'), ['first'])
  assert.equal(reads, 1)
  version = 'second'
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
  const cache = createResourceCache('public')
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('/cache-version')) return payload('new')
    return payload([{ title: 'Current service' }], 'new')
  })
  assert.deepEqual(cache.peek('/services', Array.isArray), [{ title: 'Old service' }])
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(createResourceCache('admin').peek('/services', Array.isArray), undefined)
  assert.deepEqual(await cache.read('/services'), [{ title: 'Current service' }])
  assert.equal(storage.getItem(key), null)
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
  assert.deepEqual(await openPage().read('/projects'), ['projects', 'two'])
  assert.deepEqual(await loadHome(openPage()), [['services', 'two'], ['projects', 'two']])
  assert.deepEqual(requests, ['/api/catalogue?include=projects', '/api/catalogue?include=services'])
})
