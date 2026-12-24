import { createHash } from 'node:crypto'
import type { RequestHandler } from 'express'
import { z } from 'zod'
import notice from '../../prisma/enquiry-notice.json' with { type: 'json' }
import { db, databaseTable } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { phoneNumber, serviceSlug as slug, validate } from './workspace-controller.ts'
import { liveService } from '../services/public-media.ts'

const submission = z.strictObject({
  submissionId: z.uuid(),
  subServiceId: z.uuid().optional(),
  name: z.string().trim().min(1).max(100).optional(),
  phone: phoneNumber.optional(),
  email: z.string().trim().pipe(z.email().max(254)).optional(),
  message: z.string().trim().min(1).max(1000),
  replyConsent: z.literal(notice.version),
  website: z.literal('').optional(),
})

// Each client may send 8 enquiries per 10 minutes. All clients together may send 600 in the same window.
const clientEnquiryLimit = 8
const globalEnquiryLimit = 600

export const limitEnquiry: RequestHandler = async (request, response, next) => {
  response.set('Cache-Control', 'no-store')
  if (!request.is('application/json')) throw new HttpError(415, 'INVALID_REQUEST', 'Send the enquiry as JSON.')
  // shortcut: clients can share a bucket, revisit if collisions affect legitimate enquiries.
  const bucket = createHash('sha256').update(response.locals.clientIp ?? request.ip ?? 'unknown').digest().readUInt16BE() % 4096 + 1
  const table = databaseTable('EnquiryRateLimit')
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
                          ELSE LEAST("EnquiryRateLimit"."attempts" + 1, 601) END,
        "windowEndsAt" = CASE WHEN "EnquiryRateLimit"."windowEndsAt" <= now() THEN now() + interval '10 minutes'
                              ELSE "EnquiryRateLimit"."windowEndsAt" END
      RETURNING "bucket", "attempts", "windowEndsAt"
    )
    SELECT "bucket", "attempts", CEIL(EXTRACT(EPOCH FROM "windowEndsAt" - now()))::int AS retry
    FROM (SELECT * FROM client UNION ALL SELECT * FROM shared) AS limits
  `
  const retry = Math.max(0, ...limits.filter((limit) => limit.attempts > (limit.bucket === 0 ? globalEnquiryLimit : clientEnquiryLimit)).map((limit) => limit.retry))
  if (retry) {
    response.set('Retry-After', String(retry))
    throw new HttpError(429, 'ENQUIRY_LIMIT', 'Too many attempts. Please wait a few minutes and try again.')
  }
  next()
}

export const submitEnquiry: RequestHandler = async (request, response) => {
  const serviceSlug = validate(slug, request.params.slug)
  const { submissionId, subServiceId, name, email, phone, message, replyConsent } = validate(submission, request.body)
  if (Boolean(email) === Boolean(phone)) {
    throw new HttpError(400, 'INVALID_CONTACT', 'Enter either an email address or a phone number for our reply.')
  }
  const data = { name: name ?? null, email: email ?? null, phone: phone ?? null, message }
  const created = await db.$transaction(async (tx) => {
    const prior = () => tx.enquiry.findUnique({
      where: { submissionId },
      select: { subService: true, name: true, phone: true, email: true, message: true, consentPurpose: true, consentNoticeVersion: true, service: { select: { slug: true } } },
    })
    let existing = await prior()
    if (!existing) {
      const service = await tx.service.findUnique({
        where: { slug: serviceSlug, ...liveService },
        select: { id: true },
      })
      if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', 'This service is no longer available for enquiries.')
      const option = subServiceId ? await tx.subService.findFirst({
        where: { id: subServiceId, serviceId: service.id, service: liveService },
        select: { id: true, title: true, priceType: true, pricePaise: true, priceUnit: true },
      }) : null
      if (subServiceId && !option) throw new HttpError(400, 'INVALID_REFERENCE', 'This sub-service is no longer available. Refresh the service page and choose again.')
      const { count } = await tx.enquiry.createMany({
        data: {
          ...data, serviceId: service.id, submissionId, ...(option && { subService: option }),
          consentPurpose: notice.purpose, consentAt: new Date(), consentNoticeVersion: replyConsent,
        },
        skipDuplicates: true,
      })
      if (count) return true
      existing = await prior()
    }
    if (existing?.service?.slug !== serviceSlug || (existing.subService as { id?: string } | null)?.id !== subServiceId || existing.name !== data.name || existing.phone !== data.phone || existing.email !== data.email ||
      existing.message !== data.message || existing.consentPurpose !== notice.purpose || existing.consentNoticeVersion !== replyConsent) {
      throw new HttpError(409, 'ENQUIRY_CONFLICT', 'This submission has already been used. Please try again.')
    }
    return false
  })
  ok(response.status(created ? 201 : 200), null)
}
