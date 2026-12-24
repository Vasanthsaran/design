import type { RequestHandler } from 'express'
import { z } from 'zod'
import { db } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { recordChange } from '../services/workspace-data.ts'
import { serviceSlug, text, validate } from './workspace-controller.ts'

// Locales that can have translated service content. Public display of a locale is additionally gated in the
// Pages code until its interface strings have been reviewed.
export const translationLocales = ['te', 'hi'] as const
const localeSchema = z.enum(translationLocales)
const uuid = z.uuid()

const optionalText = (max: number) => z.string().trim().max(max).nullable().transform((value) => value || null)
const pairs = (max: number, body: number) => z.array(z.tuple([text(max), text(body)])).max(12)

const seoBody = z.strictObject({
  seoTitle: optionalText(70),
  seoDescription: optionalText(155),
  seoIndexable: z.boolean(),
  targetPhrases: z.array(z.string().trim().min(1).max(80)).max(10)
    .refine((phrases) => new Set(phrases.map((phrase) => phrase.toLowerCase())).size === phrases.length, 'Remove duplicate phrases.'),
})

const translationBody = z.strictObject({
  status: z.enum(['DRAFT', 'PUBLISHED']),
  title: text(150),
  summary: text(300),
  intro: text(5000),
  items: z.array(text(120)).min(1).max(20),
  process: pairs(200, 1000),
  faqs: pairs(300, 1000),
  subServices: z.record(z.uuid(), z.strictObject({
    title: z.string().trim().max(150),
    description: z.string().trim().max(500),
  })),
  seoTitle: optionalText(70),
  seoDescription: optionalText(155),
})

const localityBody = z.strictObject({
  slug: serviceSlug,
  name: text(80),
  nameTe: optionalText(80),
  nameHi: optionalText(80),
  priority: z.number().int().min(0).max(100000),
  active: z.boolean(),
})

const localityPatch = localityBody.partial()

const parseLocale = (value: unknown) => {
  const parsed = localeSchema.safeParse(value)
  if (!parsed.success) throw new HttpError(400, 'INVALID_REQUEST', 'Unsupported locale')
  return parsed.data
}

async function serviceById(id: string) {
  const service = await db.service.findFirst({
    where: { id, archivedAt: null },
    select: { id: true, slug: true, revision: true, items: true, process: true, faqs: true, subServices: { select: { id: true, title: true } } },
  })
  if (!service) throw new HttpError(404, 'SERVICE_NOT_FOUND', 'Service not found')
  return service
}

function sameShape(english: unknown, translated: unknown) {
  return Array.isArray(english) && Array.isArray(translated) && english.length === translated.length
}

// GET /api/admin/seo: every active service with its SEO fields and translation status, plus the locality list.
export const getSeo: RequestHandler = async (_request, response) => {
  const [services, localities] = await Promise.all([
    db.service.findMany({
      where: { archivedAt: null },
      orderBy: [{ position: 'asc' }, { slug: 'asc' }],
      select: {
        id: true, slug: true, title: true, revision: true, published: true,
        seoTitle: true, seoDescription: true, seoIndexable: true, targetPhrases: true,
        subServices: { select: { id: true, title: true }, orderBy: { position: 'asc' } },
        translations: { select: { locale: true, status: true, sourceRevision: true, publishedAt: true, updatedAt: true } },
      },
    }),
    db.locality.findMany({ orderBy: [{ priority: 'asc' }, { slug: 'asc' }] }),
  ])
  ok(response, {
    locales: translationLocales,
    services: services.map(({ translations, ...service }) => ({
      ...service,
      translations: translationLocales.map((locale) => {
        const row = translations.find((item) => item.locale === locale)
        return row
          ? { locale, status: row.status, current: row.sourceRevision === service.revision, publishedAt: row.publishedAt, updatedAt: row.updatedAt }
          : { locale, status: 'MISSING', current: false, publishedAt: null, updatedAt: null }
      }),
    })),
    localities,
  })
}

// PUT /api/admin/services/:id/seo: manual search overrides. These do not change the English content revision,
// so existing translations stay current.
export const saveServiceSeo: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  const body = validate(seoBody, request.body)
  const service = await serviceById(id)
  const saved = await recordChange('Updated search settings', (tx) => tx.service.update({
    where: { id: service.id },
    data: body,
    select: { slug: true, seoTitle: true, seoDescription: true, seoIndexable: true, targetPhrases: true },
  }), (row) => row.slug)
  ok(response, saved)
}

// GET /api/admin/services/:id/translations/:locale: the translation draft for the editor, or null.
export const getTranslation: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  const locale = parseLocale(request.params.locale)
  const service = await serviceById(id)
  const row = await db.serviceTranslation.findUnique({
    where: { serviceId_locale: { serviceId: service.id, locale } },
  })
  ok(response, row ? { ...row, current: row.sourceRevision === service.revision, englishRevision: service.revision } : null)
}

// PUT /api/admin/services/:id/translations/:locale: save a draft, or publish a reviewed translation.
// Publishing requires every section and sub-service to be translated. The translation is tied to the current
// English revision, so editing the English service hides it until it is reviewed again.
export const saveTranslation: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  const locale = parseLocale(request.params.locale)
  const body = validate(translationBody, request.body)
  const service = await serviceById(id)

  if (body.status === 'PUBLISHED') {
    const missingOption = service.subServices.some((option) => !body.subServices[option.id]?.title)
    if (missingOption) {
      throw new HttpError(400, 'TRANSLATION_INCOMPLETE', 'Translate every sub-service before publishing.')
    }
    if (!sameShape(service.process, body.process) || !sameShape(service.faqs, body.faqs)) {
      throw new HttpError(400, 'TRANSLATION_INCOMPLETE', 'Translate every step and question before publishing.')
    }
  }

  const { status, ...content } = body
  const action = status === 'PUBLISHED' ? `Published ${locale} translation` : `Saved ${locale} translation draft`
  const saved = await recordChange(action, (tx) => tx.serviceTranslation.upsert({
    where: { serviceId_locale: { serviceId: service.id, locale } },
    create: {
      serviceId: service.id, locale, status, sourceRevision: service.revision, ...content,
      publishedAt: status === 'PUBLISHED' ? new Date() : null,
    },
    update: {
      status, sourceRevision: service.revision, ...content,
      publishedAt: status === 'PUBLISHED' ? new Date() : null,
    },
    select: { locale: true, status: true, sourceRevision: true, publishedAt: true, updatedAt: true },
  }), () => `${service.slug} (${locale})`)
  ok(response, { ...saved, current: true })
}

// POST /api/admin/localities
export const createLocality: RequestHandler = async (request, response) => {
  const body = validate(localityBody, request.body)
  const saved = await recordChange('Added locality', (tx) => tx.locality.create({ data: body }), (row) => row.slug)
  ok(response, saved)
}

// PUT /api/admin/localities/:id
export const updateLocality: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  const body = validate(localityPatch, request.body)
  const existing = await db.locality.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw new HttpError(404, 'LOCALITY_NOT_FOUND', 'Locality not found')
  const saved = await recordChange('Updated locality', (tx) => tx.locality.update({ where: { id }, data: body }), (row) => row.slug)
  ok(response, saved)
}
