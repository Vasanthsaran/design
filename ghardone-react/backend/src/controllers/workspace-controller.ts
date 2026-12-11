import type { RequestHandler } from 'express'
import { z } from 'zod'
import { db } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { coverFields, dashboard, readSettings, recordChange, serviceCoverFields, settingsFields } from '../services/workspace-data.ts'

const text = (max: number) => z.string().trim().min(1).max(max)
const uuid = z.uuid()
const nullable = z.string().trim().max(500).nullable()
const url = z.url({ protocol: /^https?$/ }).max(500).nullable()
const cover = z.strictObject({ assetId: uuid, alt: text(250) })
const slug = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const detailPairs = z.array(z.tuple([text(200), text(1000)])).max(12)
const listing = {
  title: text(150),
  slug,
  position: z.number().int().min(0).max(10000),
}
const project = z.strictObject({
  ...listing,
  category: text(100),
  description: z.string().trim().max(5000),
  status: z.enum(['draft', 'published', 'upcoming']),
  cover: cover.nullable(),
})
const service = z.strictObject({
  ...listing,
  summary: text(300),
  intro: text(5000),
  items: z.array(text(200)).max(40),
  process: detailPairs.optional(),
  faqs: detailPairs.optional(),
  relatedSlugs: z.array(slug).max(12).optional(),
  published: z.boolean(),
  cover: cover.extend({ uncropped: z.boolean() }).nullable(),
})
const settings = z.strictObject({
  businessName: text(100),
  contactEmail: z.email().max(254).nullable(),
  contactPhone: z.string().trim().regex(/^\+?[0-9(). -]{5,35}$/).nullable(),
  address: nullable,
  instagramUrl: url,
  linkedinUrl: url,
})
const enquiry = z.strictObject({ status: z.enum(['NEW', 'IN_PROGRESS', 'CLOSED']) })
const ordering = [{ position: 'asc' }, { slug: 'asc' }] as const

export function validate<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input)
  if (!result.success) {
    const field = result.error.issues[0].path[0]
    throw new HttpError(400, 'INVALID_REQUEST', field ? `Check the ${String(field).replace(/[A-Z]/g, ' $&').toLowerCase()} field.` : 'Check the information you entered.')
  }
  return result.data
}

export const getDashboard: RequestHandler = async (_request, response) => ok(response, await dashboard())
export const getSettings: RequestHandler = async (_request, response) => ok(response, await readSettings())

export const getProjects: RequestHandler = async (_request, response) => {
  ok(response, await db.project.findMany({
    orderBy: [...ordering],
    include: { media: { where: { position: 0 }, select: coverFields } },
  }))
}
export const getServices: RequestHandler = async (_request, response) => {
  ok(response, await db.service.findMany({
    orderBy: [...ordering],
    include: { media: { where: { position: 0 }, select: serviceCoverFields } },
  }))
}
export const getEnquiries: RequestHandler = async (_request, response) => {
  ok(response, await db.enquiry.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }))
}

export const saveProject: RequestHandler = async (request, response) => {
  const id = request.params.id ? validate(uuid, request.params.id) : undefined
  const { status, cover, ...fields } = validate(project, request.body)
  const data = { ...fields, published: status === 'published', upcoming: status === 'upcoming' }
  const saved = await recordChange(id ? 'Updated project' : 'Created project', (tx) => {
    if (!id) return tx.project.create({ data: { ...data, media: cover ? { create: { ...cover, position: 0 } } : undefined } })
    return tx.project.update({ where: { id }, data: {
      ...data,
      media: cover ? { upsert: {
        where: { projectId_position: { projectId: id, position: 0 } },
        create: { ...cover, position: 0 },
        update: cover,
      } } : { deleteMany: { position: 0 } },
    } })
  }, (row) => row.title)
  ok(response, saved)
}

export const saveService: RequestHandler = async (request, response) => {
  const id = request.params.id ? validate(uuid, request.params.id) : undefined
  const { cover, ...data } = validate(service, request.body)
  const saved = await recordChange(id ? 'Updated service' : 'Created service', (tx) => {
    if (!id) return tx.service.create({ data: { ...data, media: cover ? { create: { ...cover, position: 0 } } : undefined } })
    return tx.service.update({ where: { id }, data: {
      ...data,
      media: cover ? { upsert: {
        where: { serviceId_position: { serviceId: id, position: 0 } },
        create: { ...cover, position: 0 },
        update: cover,
      } } : { deleteMany: { position: 0 } },
    } })
  }, (row) => row.title)
  ok(response, saved)
}

export const saveEnquiry: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  const data = validate(enquiry, request.body)
  ok(response, await recordChange('Updated enquiry', (tx) => tx.enquiry.update({ where: { id }, data }), (row) => row.name))
}

export const saveSettings: RequestHandler = async (request, response) => {
  const data = validate(settings, request.body)
  ok(response, await recordChange('Updated settings', (tx) => tx.businessSettings.upsert({
    where: { id: 1 }, create: { id: 1, ...data }, update: data, select: settingsFields,
  }), (row) => row.businessName))
}
