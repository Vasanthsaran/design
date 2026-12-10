import { useEffect, useState } from 'react'
import bundledServices from '../../../backend/prisma/services.json'

const serviceUpdates = {
  'construction-works': {
    title: 'Construction',
    summary: 'Residential and commercial building construction.',
    intro: 'From foundations to finishing, we build residential and commercial buildings.',
    items: ['Residential construction', 'Commercial construction', 'Masonry, plastering and flooring', 'Site supervision'],
  },
  'interior-designs': {
    title: 'Interior Design',
    imageUrl: '/service-photos/interior-designs.webp',
    alt: 'Finished living room with timber cabinetry and a cream sofa',
    uncropped: false,
  },
  electrical: {
    imageUrl: '/service-photos/electrical.webp',
    alt: 'Electrician fitting a wall switchboard',
    uncropped: false,
  },
  plumbing: {
    summary: 'Borewell drilling, water supply, drainage, and plumbing fixtures.',
    items: ['Borewell drilling', 'Water supply', 'Drainage', 'Plumbing fixtures'],
  },
}

const additionalServices = [
  {
    id: 'plans-and-design',
    title: 'Plans & Design',
    summary: '2D and 3D plans for your home.',
    imageUrl: '/service-photos/plans-and-design.webp',
    alt: 'Printed CAD floor plan on a drafting table',
    intro: 'Plan your home layout and see how the rooms fit together before construction starts.',
    items: ['2D floor plans', '3D home designs'],
  },
  {
    id: 'services-and-material-supply',
    title: 'Services & Material Supply',
    summary: 'Sourcing and supplying materials for construction and interiors.',
    imageUrl: '/service-photos/services-and-material-supply.webp',
    alt: 'Construction and interior finishing materials',
    intro: 'We source and supply materials for building construction and interior projects.',
    items: ['Construction materials', 'Interior finishing materials'],
  },
]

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

export function useServiceCatalogue() {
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
