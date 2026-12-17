import { usePublicData } from './publicCache.js'

const defaultBusiness = { businessName: 'Ghar One' }
const valid = (data) => typeof data?.businessName === 'string'

export function useBusinessSettings() {
  return usePublicData('/settings', valid).data ?? defaultBusiness
}
