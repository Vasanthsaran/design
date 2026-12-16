import { useEffect, useState } from 'react'

const emptyCatalogue = []
export const serviceUrl = (slug) => `/services/${encodeURIComponent(slug)}`

const valid = (path, data) => path ? typeof data?.title === 'string' : Array.isArray(data)
const storeKey = (path) => 'gharone:services' + path

// Show the last good response at once, then refresh it in the background.
function cached(path) {
  try {
    const data = JSON.parse(localStorage.getItem(storeKey(path)))
    if (valid(path, data)) return { status: 'ready', data }
  } catch { /* storage unavailable or corrupt: load normally */ }
  return { status: 'loading' }
}

function useServiceRequest(path) {
  const [result, setResult] = useState(() => cached(path))

  useEffect(() => {
    if (path === null) return
    let controller

    async function load(signal) {
      const response = await fetch(`/api/services${path}`, { signal })
      if (response.status === 404 && path) return { status: 'missing' }
      if (!response.ok) throw new Error('Service request failed')
      const result = await response.json()
      if (result.success !== true || !valid(path, result.data)) throw new Error('Invalid service response')
      try { localStorage.setItem(storeKey(path), JSON.stringify(result.data)) } catch { /* quota or private mode */ }
      return { status: 'ready', data: result.data }
    }

    function refresh() {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      const timeout = AbortSignal.timeout?.(12_000)
      const requestSignal = timeout && AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal
      load(requestSignal)
        .catch(() => ({ status: 'error' })).then((next) => {
          if (signal.aborted) return
          // Keep showing cached data if the refresh fails.
          setResult((current) => next.status === 'error' && current.status === 'ready' ? current : next)
        })
    }

    function restore(event) {
      if (!event.persisted) return
      refresh()
    }

    setResult(cached(path))
    refresh()
    window.addEventListener('pageshow', restore)
    return () => {
      controller.abort()
      window.removeEventListener('pageshow', restore)
    }
  }, [path])

  return path === null ? { status: 'missing' } : result
}

export function useServiceCatalogue() {
  const { data: services = emptyCatalogue, status } = useServiceRequest('')
  return { services, status }
}

export function useServiceDetail(slug) {
  const { data: service, status } = useServiceRequest(slug ? `/${encodeURIComponent(slug)}` : null)
  return { service, status }
}

export function catalogueStatus(services, status) {
  if (status === 'loading') return 'Loading services…'
  if (status === 'error') return 'Services are temporarily unavailable.'
  if (!services.length) return 'No services are currently published.'
}
