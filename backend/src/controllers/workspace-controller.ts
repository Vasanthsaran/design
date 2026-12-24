import type { RequestHandler, Response } from 'express'
import { z } from 'zod'
import { db } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { coverFields, dashboard, readSettings, recordChange, settingsFields } from '../services/workspace-data.ts'
import { cachedEndpoint } from '../services/cache.ts'

export const text = (max: number) => z.string().trim().min(1).max(max)
const uuid = z.uuid()
const nullable = z.string().trim().max(500).nullable()
const url = z.url({ protocol: /^https?$/ }).max(500).nullable()
const cover = z.strictObject({ assetId: uuid, alt: text(250) })
export const serviceSlug = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const project = z.strictObject({
  title: text(150),
  slug: serviceSlug,
  position: z.number().int().min(0).max(10000),
  category: text(100),
  description: z.string().trim().max(5000),
  status: z.enum(['draft', 'published', 'upcoming']),
  cover: cover.nullable(),
  serviceIds: z.array(uuid).max(100).refine((ids) => new Set(ids).size === ids.length).optional(),
})
const projectStatus = z.strictObject({ status: z.literal('draft') })
export const phoneNumber = z.string().trim().max(35).regex(/^\+?[0-9(). -]+$/).refine((phone) => /^\d{7,15}$/.test(phone.replace(/\D/g, '')))
const settings = z.strictObject({
  businessName: text(100),
  contactEmail: z.email().max(254).nullable(),
  contactPhone: phoneNumber.nullable(),
  address: nullable,
  instagramUrl: url,
  linkedinUrl: url,
  legalName: text(150).nullable().optional(),
  privacyEmail: z.email().max(254).nullable().optional(),
  grievanceName: text(150).nullable().optional(),
  grievanceEmail: z.email().max(254).nullable().optional(),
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

export const getDashboard = cachedEndpoint('admin', 'dashboard', dashboard)
export const getSettings = cachedEndpoint('admin', 'settings', readSettings)
export const getPublicSettings = cachedEndpoint('public', 'settings', async () => {
  const { businessName, legalName, contactEmail, contactPhone, address, privacyEmail, grievanceName, grievanceEmail } = await readSettings()
  const approved = Boolean(legalName && contactEmail)
  return {
    businessName,
    legalName: approved ? legalName : null,
    contactEmail: approved ? contactEmail : null,
    contactPhone,
    // Ghar One is a service-area business. No physical address is published.
    address: null,
    privacyEmail,
    grievanceName: grievanceName && grievanceEmail ? grievanceName : null,
    grievanceEmail: grievanceName && grievanceEmail ? grievanceEmail : null,
  }
})

export const getProjects = cachedEndpoint('admin', 'projects', () =>
  db.project.findMany({
    orderBy: [...ordering],
    include: {
      media: { where: { position: 0 }, select: coverFields },
      services: { select: { serviceId: true } },
    },
  }))
export const getEnquiries = cachedEndpoint('admin', 'enquiries', () =>
  db.enquiry.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    omit: { submissionId: true },
    include: { service: { select: { id: true, title: true } } },
  }))

export const saveProject: RequestHandler = async (request, response) => {
  const id = request.params.id ? validate(uuid, request.params.id) : undefined
  if (id && projectStatus.safeParse(request.body).success) return unpublishProject(id, response)
  const { status, cover, serviceIds, ...fields } = validate(project, request.body)
  const data = { ...fields, published: status === 'published', upcoming: status === 'upcoming' }
  const saved = await recordChange(id ? 'Updated project' : 'Created project', async (tx) => {
    if (serviceIds?.length && await tx.service.count({ where: { id: { in: serviceIds } } }) !== serviceIds.length) {
      throw new HttpError(400, 'INVALID_REFERENCE', 'One of the selected services no longer exists.')
    }
    const links = serviceIds?.map((serviceId) => ({ serviceId }))
    if (!id) return tx.project.create({ data: {
      ...data,
      media: cover ? { create: { ...cover, position: 0 } } : undefined,
      services: links && { create: links },
    } })
    return tx.project.update({ where: { id }, data: {
      ...data,
      services: links && { deleteMany: {}, create: links },
      media: cover ? { upsert: {
        where: { projectId_position: { projectId: id, position: 0 } },
        create: { ...cover, position: 0 },
        update: cover,
      } } : { deleteMany: { position: 0 } },
    } })
  }, (row) => row.title)
  ok(response, saved)
}

async function unpublishProject(id: string, response: Response) {
  ok(response, await recordChange('Unpublished project', (tx) => tx.project.update({
    where: { id }, data: { published: false, upcoming: false }, select: { id: true, title: true },
  }), (row) => row.title))
}

export const deleteProject: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  await recordChange('Deleted project', (tx) => tx.project.delete({
    where: { id }, select: { title: true },
  }), (row) => row.title)
  ok(response, null)
}

export const saveEnquiry: RequestHandler = async (request, response) => {
  const id = validate(uuid, request.params.id)
  const data = validate(enquiry, request.body)
  const saved = await recordChange('Updated enquiry', (tx) => tx.enquiry.update({
    where: { id }, data, omit: { submissionId: true },
  }), () => 'Enquiry')
  ok(response, saved)
}

export const saveSettings: RequestHandler = async (request, response) => {
  const data = validate(settings, request.body)
  // Ghar One is a service-area business, so publishing the legal name needs only a contact email, never an address.
  if (data.legalName && !data.contactEmail) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Enter the approved public email before publishing the legal business name.')
  }
  if (data.grievanceName !== undefined && data.grievanceEmail !== undefined && Boolean(data.grievanceName) !== Boolean(data.grievanceEmail)) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Enter both the approved grievance contact name and email.')
  }
  ok(response, await recordChange('Updated settings', (tx) => tx.businessSettings.upsert({
    where: { id: 1 }, create: { id: 1, ...data }, update: data, select: settingsFields,
  }), (row) => row.businessName))
}
