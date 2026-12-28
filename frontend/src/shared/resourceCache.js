const interval = 60_000
// Catalogue data is trusted for two hours after a data response confirmed its version. Version checks never extend it,
// and nothing polls during that time.
// Business settings (contact details) are confirmed by a version check at most every 15 minutes, on use.
const contactFreshMs = 15 * 60 * 1000
const contactPath = '/settings'
const publicPrefix = 'gharone:public-cache:'
const versionKey = 'gharone:public-version'
const changeKey = 'gharone:cache-change'
const entryLimit = 64
const retryMs = 30_000
// Hard ceiling for showing stored public data: after this long without a successful confirmation (a data response for
// the catalogue, a version check for settings), stored copies are not shown.
const maxStaleMs = 2 * 60 * 60 * 1000
// Embedded pages may sit in the edge cache this long (s-maxage=300), which the browser cannot see.
const embeddedEdgeMs = 5 * 60 * 1000

function remember(entries, path, data) {
  entries.set(path, data)
  if (entries.size > entryLimit) entries.delete(entries.keys().next().value)
}

function readPublicEntry(key, valid) {
  try {
    const data = JSON.parse(localStorage.getItem(key))
    if (data !== null && valid(data)) return data
  } catch { /* Ignore unavailable or corrupt storage. */ }
}

function readVersionRecord() {
  try {
    const record = JSON.parse(localStorage.getItem(versionKey))
    if (typeof record?.version === 'string' && record.version && Number.isFinite(record.checkedAt)) {
      // Records written before settings had their own time use the one time for both.
      const contactCheckedAt = Number.isFinite(record.contactCheckedAt) ? record.contactCheckedAt : record.checkedAt
      return { version: record.version, checkedAt: record.checkedAt, contactCheckedAt }
    }
  } catch { /* Ignore unavailable or corrupt storage. */ }
}

// A time that was never set (-Infinity) is stored as 0, which is also expired.
function writeVersionRecord(version, checkedAt, contactCheckedAt) {
  const time = (value) => (Number.isFinite(value) ? value : 0)
  try {
    localStorage.setItem(versionKey, JSON.stringify({ version, checkedAt: time(checkedAt), contactCheckedAt: time(contactCheckedAt) }))
  } catch { /* Memory state still works. */ }
}

function removePublicEntries(keepVersion) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key === 'business-settings' || key.startsWith('gharone:services') ||
        (key.startsWith(publicPrefix) && (!keepVersion || !key.startsWith(publicPrefix + keepVersion + ':'))) ||
        (!keepVersion && key === versionKey)) {
        localStorage.removeItem(key)
      }
    }
  } catch { /* Storage can be unavailable. */ }
}

export function notifyCacheChange(scopes, { otherTabsOnly = false } = {}) {
  if (scopes.includes('public')) removePublicEntries()
  try { localStorage.setItem(changeKey, JSON.stringify({ scopes, id: Math.random() })) } catch { /* Same-tab notification still works. */ }
  if (!otherTabsOnly) window.dispatchEvent(new CustomEvent(changeKey, { detail: scopes }))
}

export function watchCacheChanges(changed) {
  const local = (event) => changed(event.detail)
  const storage = (event) => {
    if (event.key !== changeKey || !event.newValue) return
    try { changed(JSON.parse(event.newValue).scopes) } catch { /* Ignore malformed notifications. */ }
  }
  window.addEventListener(changeKey, local)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener(changeKey, local)
    window.removeEventListener('storage', storage)
  }
}

export async function requestData(url, options, connectionError = 'Could not connect. Try again.') {
  const response = await fetch(url, options).catch((error) => {
    if (error.name === 'AbortError') throw error
    throw new Error(connectionError)
  })
  const payload = await response.json().catch(() => null)
  const version = response.headers.get('X-Cache-Version')
  if (!response.ok || payload?.success !== true) {
    throw Object.assign(new Error(payload?.error?.message ?? 'The request could not be completed. Try again.'), {
      status: response.status, version,
    })
  }
  return { data: payload.data, version }
}

function request(url, scope) {
  return requestData(url, {
    cache: url.endsWith('/cache-version') || scope === 'admin' ? 'no-store' : 'no-cache',
    credentials: scope === 'public' ? 'omit' : 'same-origin',
    signal: AbortSignal.timeout?.(15_000),
  })
}

export function createResourceCache(scope, { load, contactMs = contactFreshMs, now = Date.now } = {}) {
  const base = scope === 'public' ? '/api' : '/api/admin'
  const loadResource = (path) => request(base + path, scope)
  const entries = new Map()
  const adminSnapshots = new Map()
  const pending = new Map()
  const listeners = new Set()
  let version, checking, stopWatching, generation = 0
  // Public-only state. verifiedAt: when a data response last confirmed the catalogue's version. Only data responses set
  // it, so a version check can never extend the catalogue's two hours. contactVerifiedAt: when a version check last
  // confirmed the version for business settings, which is checked every 15 minutes on use.
  let verifiedAt = -Infinity, contactVerifiedAt = -Infinity, versionChanges = 0, failedAt = -Infinity, pendingRefresh = false

  if (scope === 'public') {
    const record = readVersionRecord()
    if (record) {
      version = record.version
      verifiedAt = record.checkedAt
      contactVerifiedAt = record.contactCheckedAt
    }
  }

  function isFresh(at, windowMs) {
    const age = now() - at
    return version !== undefined && age >= 0 && age < windowMs
  }

  const confirmedAt = (path) => (path === contactPath ? contactVerifiedAt : verifiedAt)

  // Another tab may have confirmed or adopted a version since this one last looked. Its newer record is used here, so
  // tabs share one confirmation instead of each checking.
  function syncRecord() {
    const record = readVersionRecord()
    if (!record) return
    if (record.version === version) {
      if (record.checkedAt > verifiedAt) verifiedAt = record.checkedAt
      if (record.contactCheckedAt > contactVerifiedAt) contactVerifiedAt = record.contactCheckedAt
    } else if (record.checkedAt > verifiedAt || record.contactCheckedAt > contactVerifiedAt) {
      adoptPublicVersion(record.version, record.checkedAt, record.contactCheckedAt)
    }
  }

  function invalidate() {
    generation++
    entries.clear()
    pending.clear()
    version = undefined
    verifiedAt = -Infinity
    contactVerifiedAt = -Infinity
    checking = undefined
  }

  function clear() {
    invalidate()
    adminSnapshots.clear()
  }

  function changed(scopes) {
    if (!scopes?.includes(scope)) return
    if (scope === 'admin' && !scopes.includes('admin-session')) invalidate()
    else clear()
    if (scope === 'public') {
      // Another tab may have stored entries or a version record before this notification arrived.
      removePublicEntries()
      // Hidden tabs re-read when they become visible instead of making requests now.
      if (typeof document !== 'undefined' && document.hidden) { pendingRefresh = true; return }
    }
    for (const refresh of listeners) refresh(scope === 'public')
  }

  watchCacheChanges(changed)

  // Adopt a version the server has stated. Entries for other versions are removed, so nothing from an
  // older generation can be read under the new one.
  function adoptPublicVersion(next, checkedAt, contactCheckedAt) {
    const previous = version
    version = next
    verifiedAt = checkedAt
    contactVerifiedAt = contactCheckedAt
    versionChanges++
    entries.clear()
    pending.clear()
    removePublicEntries(next)
    writeVersionRecord(next, checkedAt, contactCheckedAt)
    // Components showing data from the previous version re-read, which is served from the new version.
    if (previous !== undefined) queueMicrotask(() => { for (const refresh of listeners) refresh() })
  }

  // A data response confirms the version for the catalogue; a version check confirms it for business settings.
  function confirmPublicVersion(checkedAt, path) {
    if (path === contactPath) contactVerifiedAt = checkedAt
    else verifiedAt = checkedAt
    writeVersionRecord(version, verifiedAt, contactVerifiedAt)
  }

  function peek(path, valid = () => true) {
    // Past the ceiling nothing is shown, not even on first paint.
    if (scope === 'public' && now() - confirmedAt(path) >= maxStaleMs) return undefined
    const data = entries.get(path)
    if (data !== undefined && valid(data)) return data
    if (scope === 'admin') {
      const snapshot = adminSnapshots.get(path)
      return snapshot !== undefined && valid(snapshot) ? snapshot : undefined
    }
    if (scope !== 'public') return
    try {
      const keys = version ? [publicPrefix + version + ':' + path] : Object.keys(localStorage).filter(
        (key) => key.startsWith(publicPrefix) && key.endsWith(':' + path),
      )
      if (keys.length === 1) return readPublicEntry(keys[0], valid)
    } catch { /* Storage can be unavailable. */ }
  }

  function checkVersion() {
    if (checking) return checking
    const started = generation
    const startedAt = now()
    const path = scope === 'admin' ? '/session' : '/cache-version'
    const versionAtStart = version
    const task = request(base + path, scope).then(({ data, version: headerVersion }) => {
      const current = scope === 'admin' ? headerVersion : data
      if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
      if (typeof current !== 'string' || !current) throw new Error('Invalid cache version')
      if (scope === 'public') {
        // The version moved while this check was in flight, and this answer differs from it: discard, do not adopt.
        if (version !== versionAtStart && version !== current) throw new DOMException('Superseded check', 'AbortError')
        if (version !== current) adoptPublicVersion(current, -Infinity, startedAt)
        else confirmPublicVersion(startedAt, contactPath)
        failedAt = -Infinity
      } else if (version !== current) {
        entries.clear()
        pending.clear()
        version = current
      }
      return current
    }).catch((error) => {
      if (scope === 'admin' && error.status === 401 && started === generation) clear()
      if (scope === 'public' && error.name !== 'AbortError') failedAt = now()
      throw error
    }).finally(() => { if (checking === task) checking = undefined })
    checking = task
    return task
  }

  // Background check for public data. Only business settings and page use are checked, every 15 minutes. Catalogue
  // data is never confirmed by a version check: it expires two hours after its last data response.
  function revalidate(path = '') {
    if (path !== '' && path !== contactPath) return
    syncRecord()
    // Without a known version there is nothing to confirm: the next read fetches data, which carries its version.
    if (version === undefined || isFresh(contactVerifiedAt, contactMs)) return
    if (typeof document !== 'undefined' && document.hidden) return
    // After a failed check, wait before trying again so an offline visitor does not send a request per read.
    if (now() - failedAt < retryMs) return
    checkVersion().catch(() => {})
  }

  async function readPublic(path, { force, valid }) {
    syncRecord()
    const confirmedRecently = now() - confirmedAt(path) < maxStaleMs
    if (!force && version !== undefined && confirmedRecently) {
      const memory = entries.get(path)
      if (memory !== undefined && valid(memory)) {
        revalidate(path)
        return memory
      }
      const cached = readPublicEntry(publicPrefix + version + ':' + path, valid)
      if (cached !== undefined) {
        remember(entries, path, cached)
        revalidate(path)
        return cached
      }
    }
    return fetchPublic(path, { valid })
  }

  // The data response carries the version the server used to produce it. That version is accepted without a
  // separate request, so a cold load makes one request instead of two in sequence.
  async function fetchPublic(path, { valid }) {
    const started = generation
    const startedAt = now()
    for (let attempt = 0; attempt < 2; attempt++) {
      const changesBefore = versionChanges
      let task = pending.get(path)
      if (!task) {
        task = load ? load(path, loadResource) : loadResource(path)
        pending.set(path, task)
      }
      let result
      try {
        result = await task
      } finally {
        if (pending.get(path) === task) pending.delete(path)
      }
      if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
      if (!valid(result.data)) throw new Error('Invalid cached response')
      const current = result.version
      // Without a version on the response, the data cannot be labelled safely, so it is returned uncached.
      if (typeof current !== 'string' || !current) return result.data
      // A version was adopted while this request was in flight and differs from this response: this response may be
      // older than the adopted version, so it is not stored. Try again.
      if (version !== undefined && current !== version && versionChanges !== changesBefore) continue
      const settings = path === contactPath
      if (current !== version) adoptPublicVersion(current, settings ? -Infinity : startedAt, settings ? startedAt : -Infinity)
      else confirmPublicVersion(startedAt, path)
      remember(entries, path, result.data)
      try {
        localStorage.setItem(publicPrefix + current + ':' + path, JSON.stringify(result.data))
        const keys = Object.keys(localStorage).filter((name) => name.startsWith(publicPrefix))
        if (keys.length > entryLimit) localStorage.removeItem(keys[0])
      } catch { /* The in-memory cache is still usable. */ }
      return result.data
    }
    throw new Error('The data changed while loading. Try again.')
  }

  // Seeds a public entry from data embedded in the server-rendered page. The copy is always shown at once and always
  // confirmed in the background: the page's own age cannot be trusted, because the HTML can sit in an edge cache after
  // the data was read. A seed never extends a confirmation, and it is used only when its version is the one this
  // browser has confirmed, or when the browser has no version yet.
  function seedPublic(path, data, { version: seeded, valid = () => true }) {
    if (scope !== 'public' || typeof seeded !== 'string' || !seeded || !valid(data)) return false
    // With no confirmed version, the copy is adopted as confirmed no earlier than the edge window before the ceiling,
    // so a failing check can keep it on screen for at most the embedded-page window beyond the normal freshness.
    if (version === undefined) adoptPublicVersion(seeded, now() - maxStaleMs + embeddedEdgeMs, -Infinity)
    else if (seeded !== version) return false
    remember(entries, path, data)
    try {
      localStorage.setItem(publicPrefix + seeded + ':' + path, JSON.stringify(data))
    } catch { /* The in-memory copy is still usable. */ }
    return true
  }

  async function read(path, { force = false, valid = () => true } = {}) {
    if (scope === 'public') return readPublic(path, { force, valid })
    const started = generation
    // Retry once if a database write lands between the version and resource requests.
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await checkVersion()
      if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
      const key = publicPrefix + current + ':' + path
      if (!force && entries.has(path) && valid(entries.get(path))) return entries.get(path)
      let task = pending.get(path)
      if (!task) {
        task = load ? load(path, loadResource) : loadResource(path)
        pending.set(path, task)
      }
      try {
        const result = await task
        if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
        if (version !== current || result.version !== current) continue
        if (!valid(result.data)) throw new Error('Invalid cached response')
        remember(entries, path, result.data)
        remember(adminSnapshots, path, result.data)
        return result.data
      } catch (error) {
        if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
        if (error.version && error.version !== current) continue
        if (error.status === 401) clear()
        throw error
      } finally {
        if (pending.get(path) === task) pending.delete(path)
      }
    }
    throw new Error('The data changed while loading. Try again.')
  }

  function watch(refresh) {
    listeners.add(refresh)
    if (!stopWatching) stopWatching = scope === 'public' ? watchPublic() : watchAdmin()
    return () => {
      listeners.delete(refresh)
      if (!listeners.size && stopWatching) {
        stopWatching()
        stopWatching = undefined
      }
    }
  }

  // Admin: unchanged. Every listener re-reads on each tick, focus or page show, while the tab is visible.
  function watchAdmin() {
    const visible = () => {
      if (!document.hidden) for (const listener of listeners) listener()
    }
    const timer = setInterval(visible, interval)
    window.addEventListener('focus', visible)
    window.addEventListener('pageshow', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', visible)
      window.removeEventListener('pageshow', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }

  // Public: no timer. A check happens only when a visitor uses the page (focus, page show, or the tab becoming
  // visible), and only when the stored version is no longer fresh for that data.
  function watchPublic() {
    const check = () => { if (!document.hidden) revalidate() }
    const onVisibility = () => {
      if (document.hidden) return
      check()
      if (pendingRefresh) {
        pendingRefresh = false
        for (const listener of listeners) listener(false)
      }
    }
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }

  return { read, peek, watch, clear, seed: seedPublic, currentVersion: () => version }
}
