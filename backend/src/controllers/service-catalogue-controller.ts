import type { RequestHandler } from 'express'
import { HttpError, ok } from '../middleware/http.ts'
import { findProject, findService, listCompletedProjects, listServices } from '../services/service-catalogue.ts'
import { cachedData, cachedEndpoint } from '../services/cache.ts'
import { serviceSlug } from './workspace-controller.ts'

export const getServices = cachedEndpoint('public', 'services', listServices)
export const getCompletedProjects = cachedEndpoint('public', 'projects', listCompletedProjects)

export const getCatalogue: RequestHandler = async (request, response) => {
  const { include } = request.query
  const requested = typeof include === 'string' ? include.split(',') : []
  const services = requested.includes('services')
  const projects = requested.includes('projects')
  if (!requested.length || requested.length !== Number(services) + Number(projects)) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Include services, projects, or both.')
  }

  const [serviceList, projectList] = await Promise.all([
    services ? cachedData(response, 'public', 'services', listServices) : undefined,
    projects ? cachedData(response, 'public', 'projects', listCompletedProjects) : undefined,
  ])
  ok(response, { services: serviceList, projects: projectList })
}

function publicDetail(label: 'Project' | 'Service', find: (slug: string) => Promise<unknown>): RequestHandler {
  const kind = label.toLowerCase()
  return async (request, response) => {
    const slug = serviceSlug.safeParse(request.params.slug)
    if (!slug.success) throw new HttpError(400, 'INVALID_REQUEST', `Invalid ${kind} slug`)
    const data = await cachedData(response, 'public', `${kind}s/${slug.data}`, () => find(slug.data))
    if (!data) throw new HttpError(404, `${kind.toUpperCase()}_NOT_FOUND`, `${label} not found`)
    ok(response, data)
  }
}

export const getProject = publicDetail('Project', findProject)
export const getService = publicDetail('Service', findService)
