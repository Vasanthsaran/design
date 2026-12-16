import { useEffect, useState } from 'react'

const defaultBusiness = { businessName: 'Ghar One' }
const KEY = 'business-settings'
// Show last known settings instantly, then refresh from the API.
const cached = () => { try { return JSON.parse(localStorage.getItem(KEY)) || defaultBusiness } catch { return defaultBusiness } }

export function useBusinessSettings() {
  const [business, setBusiness] = useState(cached)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/settings', { signal: controller.signal })
      if (!response.ok) return
      const { success, data } = await response.json()
      if (!controller.signal.aborted && success === true && data?.businessName) { setBusiness(data); localStorage.setItem(KEY, JSON.stringify(data)) }
    }
    load().catch(() => {})
    return () => controller.abort()
  }, [])

  return business
}
