import { createHash } from 'node:crypto'
import type { RequestHandler } from 'express'
import { z } from 'zod'
import { db, rateLimitTable } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { validate } from './workspace-controller.ts'

const required = (length: number) => z.string().trim().min(1).max(length)
const submission = z.strictObject({
  submissionId: z.uuid(),
  name: required(100),
  phone: z.string().trim().max(35).regex(/^\+?[0-9(). -]+$/).refine((phone) => /^\d{7,15}$/.test(phone.replace(/\D/g, ''))),
  email: z.string().trim().pipe(z.union([z.literal(''), z.email().max(254)])).optional(),
  location: required(160),
  message: required(3000),
  website: z.literal('').optional(),
})
const slug = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

export const limitEnquiry: RequestHandler = async (request, response, next) => {
  response.set('Cache-Control', 'no-store')
  if (!request.is('application/json')) throw new HttpError(415, 'INVALID_REQUEST', 'Send the enquiry as JSON.')
  // shortcut: clients can share a bucket, revisit if collisions affect legitimate enquiries.
  const bucket = createHash('sha256').update(response.locals.clientIp ?? request.ip ?? 'unknown').digest().readUInt16BE() % 4096 + 1
  const table = rateLimitTable('EnquiryRateLimit')
  const limits = await db.$queryRaw<{ bucket: number; attempts: number; retry: number }[]>`
    WITH client AS (
      INSERT INTO ${table} ("bucket", "attempts", "windowEndsAt")
      VALUES (${bucket}, 1, now() + interval '10 minutes')
      ON CONFLICT ("bucket") DO UPDATE SET
        "attempts" = CASE WHEN "EnquiryRateLimit"."windowEndsAt" <= now() THEN 1
                          ELSE LEAST("EnquiryRateLimit"."attempts" + 1, 9) END,
        "windowEndsAt" = CASE WHEN "EnquiryRateLimit"."windowEndsAt" <= now() THEN now() + interval '10 minutes'
                              ELSE "EnquiryRateLimit"."windowEndsAt" END
      RETURNING "bucket", "attempts", "windowEndsAt"
    ), shared AS (
      INSERT INTO ${table} ("bucket", "attempts", "windowEndsAt")
      SELECT 0, 1, now() + interval '10 minutes' FROM client WHERE "attempts" <= 8
      ON CONFLICT ("bucket") DO UPDATE SET
        "attempts" = CASE WHEN "EnquiryRateLimit"."windowEndsAt" <= now() THEN 1
                          ELSE LEAST("EnquiryRateLimit"."attempts" + 1, 121) END,
        "windowEndsAt" = CASE WHEN "EnquiryRateLimit"."windowEndsAt" <= now() THEN now() + interval '10 minutes'
                              ELSE "EnquiryRateLimit"."windowEndsAt" END
      RETURNING "bucket", "attempts", "windowEndsAt"
    )
    SELECT "bucket", "attempts", CEIL(EXTRACT(EPOCH FROM "windowEndsAt" - now()))::int AS retry
    FROM (SELECT * FROM client UNION ALL SELECT * FROM shared) AS limits
  `
  const retry = Math.max(0, ...limits.filter((limit) => limit.attempts > (limit.bucket === 0 ? 120 : 8)).map((limit) => limit.retry))
  if (retry) {
    response.set('Retry-After', String(retry))
    throw new HttpError(429, 'ENQUIRY_LIMIT', 'Too many attempts. Please wait a few minutes and try again.')
  }
  next()
}

export const submitEnquiry: RequestHandler = async (request, response) => {
  const serviceSlug = validate(slug, request.params.slug)
  const { submissionId, email, website: _website, ...fields } = validate(submission, request.body)
  const data = { ...fields, email: email || null }
  const created = await db.$transaction(async (tx) => {
    const prior = () => tx.enquiry.findUnique({
      where: { submissionId },
      select: { name: true, phone: true, email: true, location: true, message: true, service: { select: { slug: true } } },
    })
    let existing = await prior()
    if (!existing) {
      const service = await tx.service.findUnique({
        where: { slug: serviceSlug, published: true, archivedAt: null },
        select: { id: true },
      })
      if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', 'This service is no longer available for enquiries.')
      const { count } = await tx.enquiry.createMany({
        data: { ...data, serviceId: service.id, submissionId }, skipDuplicates: true,
      })
      if (count) return true
      existing = await prior()
    }
    if (existing?.service?.slug !== serviceSlug || existing.name !== data.name || existing.phone !== data.phone ||
      existing.email !== data.email || existing.location !== data.location || existing.message !== data.message) {
      throw new HttpError(409, 'ENQUIRY_CONFLICT', 'This submission has already been used. Please try again.')
    }
    return false
  })
  ok(response.status(created ? 201 : 200), null)
}
