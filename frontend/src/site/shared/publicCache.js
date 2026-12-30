import { useCallback, useEffect, useState } from 'react'
import { createResourceCache } from '../../shared/resourceCache.js'
import { createCatalogueLoader } from './catalogueRequests.js'

const cache = createResourceCache('public', { load: createCatalogueLoader() })
const loading = { status: 'loading' }

// The server-rendered service page carries the same public detail the page would request. Seed it before the first
// render, so the page can show it at once; the cache then confirms its version in the background as usual.
export function seedEmbeddedData(doc = globalThis.document, pathname = globalThis.location?.pathname) {
  const element = doc?.getElementById?.('gharone-service-data')
  if (!element) return false
  let payload
  try {
    payload = JSON.parse(element.textContent)
  } catch {
    return false
  }
  const path = payload?.path
  if (typeof path !== 'string' || !path.startsWith('/services/') || typeof payload.version !== 'string' || !payload.data) return false
  if (pathname?.replace(/\/$/, '') !== path) return false
  return cache.seed(path, payload.data, {
    version: payload.version,
    ageSeconds: Number.isFinite(payload.ageSeconds) ? payload.ageSeconds : undefined,
    valid: (data) => typeof data?.title === 'string',
  })
}
seedEmbeddedData()

export const peekPublicData = cache.peek

export function prefetchPublicData(path, valid) {
  if (cache.peek(path, valid) === undefined) cache.read(path, { valid }).catch(() => {})
}

// Always asks the server, even when a copy is stored. Reads of the same path share one request.
export const confirmPublicData = (path, valid) => cache.read(path, { force: true, valid })

export function usePublicData(path, valid, { fallback } = {}) {
  function initialResult() {
    if (path === null) return loading
    const data = cache.peek(path, valid)
    if (data !== undefined) return { status: 'ready', data }
    return { ...loading, data: fallback?.(path) }
  }

  const [result, setResult] = useState(initialResult)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  useEffect(() => {
    if (path === null) return
    let sequence = 0
    let displayedVersion
    function refresh(invalidated = false) {
      if (invalidated) {
        displayedVersion = undefined
        setResult(loading)
      }
      const current = ++sequence
      cache.read(path, { valid }).then((data) => {
        if (current === sequence) {
          displayedVersion = cache.currentVersion()
          setResult({ status: 'ready', data })
        }
      }).catch((error) => {
        if (current !== sequence || error.name === 'AbortError') return
        setResult((previous) => error.status === 404 ? { status: 'missing' } :
          previous.status === 'ready' && displayedVersion !== undefined && displayedVersion === cache.currentVersion() ? previous : { status: 'error' })
      })
    }
    setResult(initialResult())
    refresh()
    const unwatch = cache.watch(refresh)
    return () => { sequence++; unwatch() }
  }, [path, valid, fallback, attempt])

  return path === null ? { status: 'missing', retry } : { ...result, retry }
}
