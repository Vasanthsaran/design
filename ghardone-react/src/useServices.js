import { useEffect, useState } from 'react'
import { services as bundledServices } from './data.js'

const fallback = bundledServices.map((service) => ({
  ...service,
  imageUrl: `/service-photos/${service.id}.webp`,
}))
export const apiOrigin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/+$/, '')

export function useServices() {
  const [services, setServices] = useState(fallback)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      const response = await fetch(`${apiOrigin}/api/services`, { signal: controller.signal })
      if (!response.ok) return
      const result = await response.json()
      if (!controller.signal.aborted && result.success === true && Array.isArray(result.data)) {
        setServices(result.data)
      }
    }

    // Keep the bundled catalogue visible during API outages and static-only hosting.
    load().catch(() => {})
    return () => controller.abort()
  }, [])

  return services
}
