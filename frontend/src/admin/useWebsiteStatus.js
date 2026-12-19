import { useEffect, useState } from 'react'

const refreshInterval = 60_000
const checkTimeout = 10_000

async function homepageAvailable(signal) {
  const response = await fetch('/', { cache: 'no-store', credentials: 'omit', signal })
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return false
  const html = new DOMParser().parseFromString(await response.text(), 'text/html')
  return Boolean(html.getElementById('root') && html.title.startsWith('Ghar One'))
}

async function apiAvailable(signal) {
  const response = await fetch('/api/health', { cache: 'no-store', credentials: 'omit', signal })
  if (!response.ok) return false
  const result = await response.json()
  return result.success === true && result.data?.status === 'ok'
}

export function useWebsiteStatus() {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    let active = true
    let pending = null

    async function check() {
      if (!active || pending || document.hidden) return
      if (!navigator.onLine) {
        setStatus('offline')
        return
      }

      const controller = new AbortController()
      pending = controller
      const timeout = window.setTimeout(() => controller.abort(), checkTimeout)
      try {
        const [home, api] = await Promise.allSettled([
          homepageAvailable(controller.signal),
          apiAvailable(controller.signal),
        ])
        if (!active || pending !== controller) return
        const homeReady = home.status === 'fulfilled' && home.value
        const apiReady = api.status === 'fulfilled' && api.value
        setStatus(!homeReady ? 'offline' : apiReady ? 'live' : 'degraded')
      } finally {
        window.clearTimeout(timeout)
        if (pending === controller) pending = null
      }
    }

    function offline() {
      pending?.abort()
      pending = null
      setStatus('offline')
    }

    check()
    const timer = window.setInterval(check, refreshInterval)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', check)
    return () => {
      active = false
      pending?.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return status
}
