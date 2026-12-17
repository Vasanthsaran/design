import { usePublicData } from '../shared/publicCache.js'

const emptyCatalogue = []
export const serviceUrl = (slug) => `/services/${encodeURIComponent(slug)}`
const validDetail = (data) => typeof data?.title === 'string'

export function useServiceCatalogue() {
  const { data: services = emptyCatalogue, status } = usePublicData('/services', Array.isArray)
  return { services, status }
}

export function useServiceDetail(slug) {
  const { data: service, status } = usePublicData(slug ? `/services/${encodeURIComponent(slug)}` : null, validDetail)
  return { service, status }
}

export function catalogueStatus(services, status) {
  if (status === 'loading') return 'Loading services…'
  if (status === 'error') return 'Services are temporarily unavailable.'
  if (!services.length) return 'No services are currently published.'
}
