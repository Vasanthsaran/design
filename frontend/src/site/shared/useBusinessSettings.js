import { usePublicData } from './publicCache.js'

const defaultBusiness = { businessName: 'Ghar One' }
const loadingBusiness = { ...defaultBusiness, contactLoading: true }
const valid = (data) => typeof data?.businessName === 'string'

export function useBusinessSettings() {
  const { data, status } = usePublicData('/settings', valid, { cached: true })
  return data ?? (status === 'loading' ? loadingBusiness : defaultBusiness)
}
