import type { RequestHandler } from 'express'
import { z } from 'zod'
import { HttpError, ok } from '../middleware/http.ts'
import { findService, listCompletedProjects, listServices } from '../services/service-catalogue.ts'
import { cachedData, cachedEndpoint } from '../services/cache.ts'

const serviceSlug = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

export const getServices = cachedEndpoint('public', 'services', listServices)
export const getCompletedProjects = cachedEndpoint('public', 'projects', listCompletedProjects)

export const getService: RequestHandler = async (request, response) => {
  const slug = serviceSlug.safeParse(request.params.slug)
  if (!slug.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid service slug')
  const service = await cachedData(response, 'public', `services/${slug.data}`, () => findService(slug.data))
  if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found')
  ok(response, service)
}
