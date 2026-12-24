import { useEffect, useState } from 'react'
import { createResourceCache } from '../../shared/resourceCache.js'
import { createCatalogueLoader } from './catalogueRequests.js'

const cache = createResourceCache('public', { load: createCatalogueLoader() })
const loading = { status: 'loading' }

export const peekPublicData = cache.peek

export function prefetchPublicData(path, valid) {
  if (cache.peek(path, valid) === undefined) cache.read(path, { valid }).catch(() => {})
}

export function usePublicData(path, valid, { fallback } = {}) {
  function initialResult() {
    if (path === null) return loading
    const data = cache.peek(path, valid)
    if (data !== undefined) return { status: 'ready', data }
    return { ...loading, data: fallback?.(path) }
  }

  const [result, setResult] = useState(initialResult)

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
  }, [path, valid, fallback])

  return path === null ? { status: 'missing' } : result
}
