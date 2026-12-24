import type { RequestHandler } from 'express'
import { z } from 'zod'
import { db } from '../database/prisma-client.ts'
import { cookieName, cookieOptions, requestSessionHash } from '../middleware/admin-session.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { getCacheVersion } from '../services/cache.ts'
import { signIn } from '../services/admin-sessions.ts'
import { adminEmail, loginPassword } from '../services/admin-passwords.ts'

const credentials = z.strictObject({ email: adminEmail, password: loginPassword })

export const login: RequestHandler = async (request, response) => {
  const input = credentials.safeParse(request.body)
  if (!input.success) throw new HttpError(400, 'INVALID_REQUEST', 'Enter a valid email and password.')
  const { email, password } = input.data
  const clientKey = response.locals.clientIp ?? request.ip ?? 'unknown'
  const result = await signIn(email, password, requestSessionHash(request), clientKey)
  if ('retry' in result) {
    response.setHeader('Retry-After', String(result.retry))
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many sign in attempts. Try again in a few minutes.')
  }
  response.cookie(cookieName, result.token, { ...cookieOptions, expires: result.expiresAt })
  ok(response, result.admin)
}

export const session: RequestHandler = async (_request, response) => {
  response.set('X-Cache-Version', await getCacheVersion(response, 'admin'))
  ok(response, response.locals.admin)
}

export const logout: RequestHandler = async (_request, response) => {
  await db.$transaction(async (tx) => {
    const revoked = await tx.adminSession.deleteMany({ where: { tokenHash: response.locals.tokenHash } })
    if (revoked.count) await tx.adminActivity.create({ data: { action: 'Signed out', subject: response.locals.admin.email } })
  })
  response.clearCookie(cookieName, cookieOptions)
  ok(response, null)
}
