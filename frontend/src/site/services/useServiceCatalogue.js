import { peekPublicData, prefetchPublicData, usePublicData } from '../shared/publicCache.js'

const emptyCatalogue = []
export const serviceUrl = (slug) => `/services/${encodeURIComponent(slug)}`
const validDetail = (data) => typeof data?.title === 'string' && (data.projects === undefined ||
  Array.isArray(data.projects) && data.projects.every((project) => typeof project.slug === 'string'))

function catalogueDetail(path) {
  return peekPublicData('/services', Array.isArray)?.find((service) =>
    validDetail(service) && serviceUrl(service.slug) === path)
}

export function prefetchService(event) {
  prefetchPublicData(event.currentTarget.pathname, validDetail)
}

export function useServiceCatalogue() {
  const { data: services = emptyCatalogue, status } = usePublicData('/services', Array.isArray, { cached: true })
  return { services, status }
}

export function useServiceDetail(slug) {
  const { data: service, status } = usePublicData(slug ? serviceUrl(slug) : null, validDetail, { cached: true, fallback: catalogueDetail })
  return { service, status }
}

export function catalogueStatus(services, status) {
  if (status === 'loading') return 'Loading services…'
  if (status === 'error') return 'Services are temporarily unavailable.'
  if (!services.length) return 'No services are currently published.'
}
