// Optional edge cache for the public data behind service pages, using the Workers Cache API. It is off unless
// EDGE_CACHE_ENABLED is exactly "true", and it runs only on the canonical host: that is the only hostname whose entries
// the purge below can reach, and it keeps preview deployments out. Only the anonymous public reads listed here are
// stored. Each Cloudflare location holds its own copies.
import { PREVIEW_UPSTREAM_ORIGIN, isPreviewReadOnly } from './preview-public-api.js'

export const FRESH_MS = 60_000
// No copy is served after this age, whatever failed. The browser's embedded-page window (embeddedEdgeMs in
// frontend/src/shared/resourceCache.js) assumes the same five minutes: change both together.
export const MAX_AGE_MS = 5 * 60_000
const NOT_FOUND_MS = 60_000
const REFRESH_CLAIM_MS = 30_000
// An answer slower than this is used but not stored, so everything read before an edit has either been stored or been
// dropped by the time of the second purge.
export const STORE_WITHIN_MS = 8_000
export const SECOND_PURGE_MS = 10_000
export const PURGE_TIMEOUT_MS = 3_000

const canonicalOrigin = new URL(PREVIEW_UPSTREAM_ORIGIN)
// Change the version when the stored shape changes, so a new deployment never reads an old entry.
const keyPrefix = `${canonicalOrigin.origin}/__edge-cache/v1`

const servicePath = /^\/api\/services\/(?=.{1,120}$)[a-z0-9]+(?:-[a-z0-9]+)*$/
const tags = { services: 'gharone-services', settings: 'gharone-settings', localities: 'gharone-localities' }

function tagFor(path) {
  if (path === '/api/settings') return tags.settings
  if (path === '/api/localities') return tags.localities
  if (path === '/api/services' || servicePath.test(path.replace(/\?locale=(?:te|hi)$/, ''))) return tags.services
}

// Fixed reason codes only: URLs, headers and exceptions can contain secrets.
function report(event, detail) {
  console.error(JSON.stringify({ event, ...detail }))
}

export function edgeCacheEnabled(env, request) {
  return env?.EDGE_CACHE_ENABLED === 'true' && !isPreviewReadOnly(env)
    && new URL(request.url).hostname === canonicalOrigin.hostname
}

// Refreshes running in this isolate. Only start times are shared: a promise belongs to the request that made it.
const refreshing = new Map()

export function createEdgeCache({ env, request, waitUntil, now = Date.now, storage = globalThis.caches?.default }) {
  if (!waitUntil || !storage || !edgeCacheEnabled(env, request)) return null
  const entryKey = (path) => keyPrefix + path
  const claimKey = (path) => `${keyPrefix}/refreshing${path}`

  async function stored(path) {
    try {
      const response = await storage.match(entryKey(path))
      const entry = response && await response.json()
      const age = now() - entry?.storedAt
      if (typeof entry?.found === 'boolean' && age >= 0 && age < (entry.found ? MAX_AGE_MS : NOT_FOUND_MS)) return { ...entry, age }
    } catch { /* An unreadable cache is a miss. */ }
  }

  function put(key, body, seconds, tag) {
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${seconds}` }
    if (tag) headers['Cache-Tag'] = tag
    return storage.put(key, new Response(JSON.stringify(body), { headers }))
  }

  // storedAt is when the read began, so an entry is never younger than it says.
  async function store(path, result, storedAt) {
    try {
      if (now() - storedAt >= STORE_WITHIN_MS) return
      // A slower, older read must not replace a newer one.
      const current = await stored(path)
      if (current && current.storedAt > storedAt) return
      const { found, data, version } = result
      await put(entryKey(path), { storedAt, found, data, version }, (found ? MAX_AGE_MS : NOT_FOUND_MS) / 1000, tagFor(path))
    } catch {
      report('edge_cache_store_failed')
    }
  }

  // One refresh at a time per isolate, and nearly always one per location: the claim is not an atomic lock. A failed
  // refresh leaves the entry and its age alone, and the claim spaces out the next attempt.
  async function refresh(path, load) {
    if (now() - refreshing.get(path) < REFRESH_CLAIM_MS) return
    const startedAt = now()
    refreshing.set(path, startedAt)
    try {
      if (await storage.match(claimKey(path))) {
        // Another isolate holds the claim. Look again next time, in case its refresh fails.
        refreshing.delete(path)
        return
      }
      await put(claimKey(path), {}, REFRESH_CLAIM_MS / 1000)
      const readAt = now()
      await store(path, await load({ signal: AbortSignal.timeout(STORE_WITHIN_MS) }), readAt)
    } catch {
      report('edge_cache_refresh_failed')
    }
  }

  return {
    // Resolves like load(), adding the age of a stored copy. Errors from load() reach the caller only when there is no
    // copy young enough to serve.
    async read(path, load) {
      if (!tagFor(path)) return load()
      const entry = await stored(path)
      if (entry) {
        if (entry.found && entry.age >= FRESH_MS) waitUntil(refresh(path, load))
        const { found, data, version, age } = entry
        return found ? { found, data, version, ageSeconds: Math.floor(age / 1000) } : { found }
      }
      const readAt = now()
      const result = await load()
      waitUntil(store(path, result, readAt))
      return result.found ? { ...result, ageSeconds: Math.floor((now() - readAt) / 1000) } : result
    },
  }
}

// Which stored data an admin write can change. A service page also shows other services and projects, so any of those
// edits drops every service entry.
export function purgeTagsFor(method, pathname) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return []
  const area = pathname.match(/^\/api\/admin\/(services|projects|settings|localities)(?:\/|$)/i)?.[1].toLowerCase()
  if (!area) return []
  return [area === 'projects' ? tags.services : tags[area]]
}

async function purgeOnce(env, purgeTags) {
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${env.CF_PURGE_ZONE_ID}/purge_cache`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.CF_PURGE_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: purgeTags }),
      redirect: 'manual',
      signal: AbortSignal.timeout(PURGE_TIMEOUT_MS),
    })
    const body = await response.json().catch(() => null)
    return { ok: response.ok && body?.success === true, status: response.status }
  } catch {
    return { ok: false, status: 0 }
  }
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Purges every location twice. The second purge removes a copy that was read before the edit and stored after the first.
// Even when every attempt times out, the sequence ends within the 30 seconds a Function may run after its response. If it fails, copies still expire
// at MAX_AGE_MS.
export async function purgeEdgeCache({ env, purgeTags, sleep = pause }) {
  if (!/^[a-f0-9]{32}$/.test(env.CF_PURGE_ZONE_ID ?? '') || !env.CF_PURGE_API_TOKEN) {
    report('edge_cache_purge_failed', { reason: 'not_configured' })
    return false
  }
  // Retrying cannot fix a rejected token or zone.
  const rejected = ({ status }) => [400, 401, 403, 404].includes(status)
  let result
  for (const [wait, onlyAfterFailure] of [[0, false], [2_000, true], [SECOND_PURGE_MS, false], [4_000, true]]) {
    if (onlyAfterFailure && result.ok) continue
    if (wait) await sleep(wait)
    result = await purgeOnce(env, purgeTags)
    if (rejected(result)) break
  }
  if (!result.ok) report('edge_cache_purge_failed', { reason: 'request_failed', status: result.status })
  return result.ok
}
