import type { RequestHandler } from 'express'
import { z } from 'zod'
import { HttpError, ok } from '../middleware/http.ts'
import { findService, listServices } from '../services/service-catalogue.ts'

const serviceSlug = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

export const getServices: RequestHandler = async (_request, response) => {
  const services = await listServices()
  response.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600')
  ok(response, services)
}

export const getService: RequestHandler = async (request, response) => {
  const slug = serviceSlug.safeParse(request.params.slug)
  if (!slug.success) throw new HttpError(400, 'INVALID_REQUEST', 'Invalid service slug')
  const service = await findService(slug.data)
  if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found')
  response.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600')
  ok(response, service)
}
