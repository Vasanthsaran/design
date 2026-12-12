import { useEffect, useState } from 'react'

const emptyCatalogue = []
export const apiOrigin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/+$/, '')
export const serviceUrl = (slug) => `/services/${encodeURIComponent(slug)}`

function useServiceRequest(path) {
  const [result, setResult] = useState({ status: 'loading' })

  useEffect(() => {
    if (path === null) return
    let controller

    async function load(signal) {
      const response = await fetch(`${apiOrigin}/api/services${path}`, { signal })
      if (response.status === 404 && path) return { status: 'missing' }
      if (!response.ok) throw new Error('Service request failed')
      const result = await response.json()
      const validData = path ? typeof result.data?.title === 'string' : Array.isArray(result.data)
      if (result.success !== true || !validData) throw new Error('Invalid service response')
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
          if (!signal.aborted) setResult(next)
        })
    }

    function restore(event) {
      if (!event.persisted) return
      setResult({ status: 'loading' })
      refresh()
    }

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
