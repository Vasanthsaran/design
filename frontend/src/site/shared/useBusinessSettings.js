import { useEffect, useState } from 'react'

const defaultBusiness = { businessName: 'Ghar One' }

export function useBusinessSettings() {
  const [business, setBusiness] = useState(defaultBusiness)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/settings', { signal: controller.signal })
      if (!response.ok) return
      const { success, data } = await response.json()
      if (!controller.signal.aborted && success === true && data?.businessName) setBusiness(data)
    }
    load().catch(() => {})
    return () => controller.abort()
  }, [])

  return business
}
