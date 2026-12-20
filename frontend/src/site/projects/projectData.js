import { prefetchPublicData, usePublicData } from '../shared/publicCache.js'

export const projectUrl = (slug) => `/projects/${encodeURIComponent(slug)}`
const validProject = (data) => typeof data?.title === 'string' && typeof data.slug === 'string'
const validProjectList = (data) => Array.isArray(data) && data.every(validProject)

const emptyProjects = []

export function useProjectList() {
  const { data: projects = emptyProjects, status } = usePublicData('/projects', validProjectList)
  return { projects, status }
}

export function prefetchProject(event) {
  prefetchPublicData(event.currentTarget.pathname, validProject)
}

export function useProjectDetail(slug) {
  return usePublicData(slug ? projectUrl(slug) : null, validProject)
}
