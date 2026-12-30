import { useMemo } from 'react'
import { sortServices } from '../../../../shared/service-order.js'
import { confirmPublicData, peekPublicData, usePublicData } from '../shared/publicCache.js'

const emptyCatalogue = []
export const serviceUrl = (slug) => `/services/${encodeURIComponent(slug)}`
const validDetail = (data) => typeof data?.title === 'string' && (data.projects === undefined ||
  Array.isArray(data.projects) && data.projects.every((project) => typeof project.slug === 'string'))

function catalogueDetail(path) {
  return peekPublicData('/services', Array.isArray)?.find((service) =>
    validDetail(service) && serviceUrl(service.slug) === path)
}

export function useServiceCatalogue() {
  const { data, status, retry } = usePublicData('/services', Array.isArray)
  const services = useMemo(() => (data ? sortServices(data) : emptyCatalogue), [data])
  return { services, status, retry }
}

export function useServiceDetail(slug) {
  const { data: service, status, retry } = usePublicData(slug ? serviceUrl(slug) : null, validDetail, { fallback: catalogueDetail })
  return { service, status, retry }
}

export const confirmService = (slug) => confirmPublicData(serviceUrl(slug), validDetail)
export const refreshCatalogue = () => confirmPublicData('/services', Array.isArray).catch(() => {})

export function catalogueStatus(services, status) {
  if (status === 'loading') return 'Loading services…'
  if (status === 'error') return 'Services are temporarily unavailable.'
  if (!services.length) return 'No services are currently published.'
}
