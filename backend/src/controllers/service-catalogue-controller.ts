import type { RequestHandler } from 'express'
import { HttpError, ok } from '../middleware/http.ts'
import { findProject, findService, listCompletedProjects, listServices } from '../services/service-catalogue.ts'
import { cachedData, cachedEndpoint } from '../services/cache.ts'
import { serviceSlug } from './workspace-controller.ts'

export const getServices = cachedEndpoint('public', 'services', listServices)
export const getCompletedProjects = cachedEndpoint('public', 'projects', listCompletedProjects)

export const getProject: RequestHandler = async (request, response) => {
  const slug = serviceSlug.safeParse(request.params.slug)
  if (!slug.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid project slug')
  const project = await cachedData(response, 'public', `projects/${slug.data}`, () => findProject(slug.data))
  if (!project) throw new HttpError(404, 'PROJECT_NOT_FOUND', 'Project not found')
  ok(response, project)
}

export const getService: RequestHandler = async (request, response) => {
  const slug = serviceSlug.safeParse(request.params.slug)
  if (!slug.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid service slug')
  const service = await cachedData(response, 'public', `services/${slug.data}`, () => findService(slug.data))
  if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found')
  ok(response, service)
}
