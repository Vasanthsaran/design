const interval = 60_000
const publicPrefix = 'gharone:public-cache:'
const changeKey = 'gharone:cache-change'
const entryLimit = 64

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

function removePublicEntries(keepVersion) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key === 'business-settings' || key.startsWith('gharone:services') ||
        (key.startsWith(publicPrefix) && (!keepVersion || !key.startsWith(publicPrefix + keepVersion + ':')))) {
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

export function createResourceCache(scope, { load } = {}) {
  const base = scope === 'public' ? '/api' : '/api/admin'
  const loadResource = (path) => request(base + path, scope)
  const entries = new Map()
  const adminSnapshots = new Map()
  const pending = new Map()
  const listeners = new Set()
  let version, checking, stopWatching, generation = 0

  function invalidate() {
    generation++
    entries.clear()
    pending.clear()
    version = undefined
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
    for (const refresh of listeners) refresh(scope === 'public')
  }

  watchCacheChanges(changed)

  function peek(path, valid = () => true) {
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
    const path = scope === 'admin' ? '/session' : '/cache-version'
    const task = request(base + path, scope).then(({ data, version: headerVersion }) => {
      const current = scope === 'admin' ? headerVersion : data
      if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
      if (typeof current !== 'string' || !current) throw new Error('Invalid cache version')
      if (version !== current) {
        entries.clear()
        pending.clear()
        version = current
        if (scope === 'public') removePublicEntries(version)
      }
      return current
    }).catch((error) => {
      if (scope === 'admin' && error.status === 401 && started === generation) clear()
      throw error
    }).finally(() => { if (checking === task) checking = undefined })
    checking = task
    return task
  }

  async function read(path, { force = false, valid = () => true } = {}) {
    const started = generation
    // Retry once if a database write lands between the version and resource requests.
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = await checkVersion()
      if (started !== generation) throw new DOMException('Cache invalidated', 'AbortError')
      const key = publicPrefix + current + ':' + path
      if (!force && entries.has(path) && valid(entries.get(path))) return entries.get(path)
      if (!force && scope === 'public') {
        const cached = readPublicEntry(key, valid)
        if (cached !== undefined) {
          entries.set(path, cached)
          return cached
        }
      }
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
        if (scope === 'admin') remember(adminSnapshots, path, result.data)
        if (scope === 'public') {
          try {
            localStorage.setItem(key, JSON.stringify(result.data))
            const keys = Object.keys(localStorage).filter((name) => name.startsWith(publicPrefix))
            if (keys.length > entryLimit) localStorage.removeItem(keys[0])
          } catch { /* The in-memory cache is still usable. */ }
        }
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
    if (!stopWatching) {
      const visible = () => {
        if (!document.hidden) for (const listener of listeners) listener()
      }
      const timer = setInterval(visible, interval)
      window.addEventListener('focus', visible)
      window.addEventListener('pageshow', visible)
      document.addEventListener('visibilitychange', visible)
      stopWatching = () => {
        clearInterval(timer)
        window.removeEventListener('focus', visible)
        window.removeEventListener('pageshow', visible)
        document.removeEventListener('visibilitychange', visible)
        stopWatching = undefined
      }
    }
    return () => {
      listeners.delete(refresh)
      if (!listeners.size) stopWatching?.()
    }
  }

  return { read, peek, watch, clear, currentVersion: () => version }
}
