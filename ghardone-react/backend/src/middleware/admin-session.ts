import type { Request, RequestHandler } from 'express'
import { env } from '../config/env.ts'
import { db } from '../database/prisma-client.ts'
import { adminIdentity, sessionHash } from '../services/admin-sessions.ts'
import { HttpError } from './http.ts'

const secure = env.ADMIN_ORIGIN?.startsWith('https:') ?? process.env.NODE_ENV === 'production'
export const cookieName = secure ? '__Host-ghardone-admin' : 'ghardone-admin'
export const cookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: secure ? '/' : '/api/admin' } as const

const localOrigins = new Set(['localhost', '127.0.0.1'].flatMap((host) => [5173, 4173].map((port) => `http://${host}:${port}`)))
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export const adminRequest: RequestHandler = (request, response, next) => {
  response.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' })
  if (process.env.NODE_ENV === 'production' && !env.ADMIN_ORIGIN?.startsWith('https:')) {
    throw new HttpError(503, 'ADMIN_UNAVAILABLE', 'The admin workspace is unavailable.')
  }
  if (!safeMethods.has(request.method)) {
    const origin = request.get('origin') ?? ''
    const trusted = env.ADMIN_ORIGIN ? origin === env.ADMIN_ORIGIN : localOrigins.has(origin)
    if (!trusted) throw new HttpError(403, 'INVALID_ORIGIN', 'This request did not come from the admin workspace.')
  }
  next()
}

export function requestSessionHash(request: Request) {
  const cookie = request.get('cookie')?.split(';').find((pair) => pair.trimStart().startsWith(cookieName + '='))
  const token = cookie?.trim().slice(cookieName.length + 1)
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? sessionHash(token) : undefined
}

export const requireAdmin: RequestHandler = async (request, response, next) => {
  const tokenHash = requestSessionHash(request)
  const session = tokenHash && await db.adminSession.findUnique({
    where: { tokenHash, expiresAt: { gt: new Date() }, admin: { active: true, role: 'SUPER_ADMIN' } },
    select: { admin: { select: adminIdentity } },
  })
  if (!session) throw new HttpError(401, 'AUTH_REQUIRED', 'Sign in to continue.')
  response.locals.admin = session.admin
  response.locals.tokenHash = tokenHash
  next()
}
