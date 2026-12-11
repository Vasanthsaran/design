import type { RequestHandler } from 'express'
import { db } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'

export const getHealth: RequestHandler = async (_request, response) => {
  response.setHeader('Cache-Control', 'no-store')
  try {
    await db.$queryRaw`SELECT 1`
  } catch {
    throw new HttpError(503, 'DATABASE_UNAVAILABLE', 'Database unavailable')
  }
  ok(response, { status: 'ok' })
}
