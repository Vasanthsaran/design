import { useEffect, useState } from 'react'
import { createResourceCache } from '../../shared/resourceCache.js'

const cache = createResourceCache('public')

export function usePublicData(path, valid) {
  const [result, setResult] = useState({ status: 'loading' })

  useEffect(() => {
    if (path === null) return
    let active = true
    let sequence = 0
    let displayedVersion
    function refresh() {
      const current = ++sequence
      cache.read(path, { valid }).then((data) => {
        if (active && current === sequence) {
          displayedVersion = cache.currentVersion()
          setResult({ status: 'ready', data })
        }
      }).catch((error) => {
        if (!active || current !== sequence || error.name === 'AbortError') return
        setResult((previous) => error.status === 404 ? { status: 'missing' } :
          previous.status === 'ready' && displayedVersion === cache.currentVersion() ? previous : { status: 'error' })
      })
    }
    setResult({ status: 'loading' })
    refresh()
    const unwatch = cache.watch(refresh)
    return () => { active = false; unwatch() }
  }, [path, valid])

  return path === null ? { status: 'missing' } : result
}
