import { useEffect, useState } from 'react'
import { additionalServices, services as bundledServices, serviceUpdates } from './data.js'

// shortcut: apply the rebrand in the frontend until the published catalogue carries the updates.
function publicCatalogue(services) {
  return [
    ...services.map((service) => ({ ...service, ...serviceUpdates[service.id] })),
    ...additionalServices.filter(({ id }) => !services.some((service) => service.id === id)),
  ]
}

const fallback = publicCatalogue(bundledServices.map((service) => ({
  ...service,
  imageUrl: `/service-photos/${service.id}.webp`,
})))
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
        setServices(publicCatalogue(result.data))
      }
    }

    // Keep the bundled catalogue visible during API outages and static-only hosting.
    load().catch(() => {})
    return () => controller.abort()
  }, [])

  return services
}
