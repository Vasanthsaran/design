import { timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import type { RequestHandler } from 'express'
import { env } from '../config/env.ts'
import { HttpError } from './http.ts'

const secret = env.PAGES_PROXY_SECRET && Buffer.from(env.PAGES_PROXY_SECRET)

export const pagesProxy: RequestHandler = (request, response, next) => {
  // Render's health probe connects directly to the service.
  if (!secret || ((request.method === 'GET' || request.method === 'HEAD') && request.path === '/health')) {
    return next()
  }

  const provided = Buffer.from(request.get('X-Gharone-Proxy-Secret') ?? '')
  if (provided.length !== secret.length || !timingSafeEqual(provided, secret)) {
    throw new HttpError(403, 'PROXY_REQUIRED', 'Use the Ghar One website to access this API.')
  }

  const clientIp = request.get('X-Gharone-Client-IP')
  if (clientIp && isIP(clientIp)) response.locals.clientIp = clientIp
  next()
}
