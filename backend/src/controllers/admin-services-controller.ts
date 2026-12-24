import type { RequestHandler, Response } from 'express'
import { z } from 'zod'
import { db } from '../database/prisma-client.ts'
import { Prisma } from '../generated/prisma/client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { recordChange, serviceCoverFields } from '../services/workspace-data.ts'
import { serviceSlug as slug, text, validate } from './workspace-controller.ts'
import { cachedEndpoint } from '../services/cache.ts'

const uuid = z.uuid()
const detailPairs = z.array(z.tuple([text(200), text(1000)])).max(12)
const gallery = z.array(z.strictObject({
  assetId: uuid,
  alt: text(250),
  caption: z.string().trim().max(500),
})).max(30).refine((images) => new Set(images.map(({ assetId }) => assetId)).size === images.length)
// An image is optional: a sub-service without one shows a placeholder on the page and is flagged in the admin.
const subServices = z.array(z.strictObject({
  id: uuid,
  title: text(150),
  description: z.string().trim().max(500),
  assetId: uuid.nullable(),
  categoryId: uuid.nullish(),
  alt: z.string().trim().max(250),
  priceType: z.enum(['FIXED', 'FROM', 'REQUEST']),
  pricePaise: z.number().int().min(0).max(2147483647).nullable(),
  priceUnit: text(60).nullable(),
}).refine((item) => item.priceType === 'REQUEST'
  ? item.pricePaise === null && item.priceUnit === null
  : item.pricePaise !== null, 'Enter a valid price or choose price on request.')
  .refine((item) => !item.assetId || item.alt.length > 0, 'Describe the image for people using screen readers.'))
  .max(40).refine((items) => new Set(items.map(({ id }) => id)).size === items.length)

const subCategories = z.array(z.strictObject({
  id: uuid,
  name: text(60),
  assetId: uuid.nullable(),
})).max(12)
  .refine((items) => new Set(items.map(({ id }) => id)).size === items.length, 'Each category must appear once.')
  .refine((items) => new Set(items.map(({ name }) => name.toLowerCase())).size === items.length, 'Category names must be unique.')

const revision = z.number().int().min(0).max(2147483647)
const service = z.strictObject({
  title: text(150),
  category: text(60).optional(),
  slug,
  position: z.number().int().min(0).max(2147483647).optional(),
  revision: revision.optional(),
  summary: z.string().trim().max(300),
  intro: z.string().trim().max(5000),
  items: z.array(text(200)).max(40),
  process: detailPairs.optional(),
  faqs: detailPairs.optional(),
  relatedSlugs: z.array(slug).max(12).optional(),
  published: z.boolean(),
  saveDraft: z.literal(true).optional(),
  cover: z.strictObject({ assetId: uuid, alt: text(250), uncropped: z.boolean() }).nullable(),
  gallery: gallery.optional(),
  subCategories: subCategories.optional(),
  subServices: subServices.optional(),
}).refine((value) => {
  const categoryIds = new Set((value.subCategories ?? []).map(({ id }) => id))
  return (value.subServices ?? []).every(({ categoryId }) => !categoryId || categoryIds.has(categoryId))
}, { message: 'Choose a category from this service.', path: ['subServices'] })

const status = z.strictObject({
  action: z.enum(['unpublish', 'archive', 'restore']),
  revision,
})
const order = z.strictObject({ ids: z.array(uuid).min(2), previousIds: z.array(uuid).min(2) })
const orderBy = [{ position: 'asc' }, { slug: 'asc' }] as const
const conflict = () => new HttpError(409, 'SERVICE_CHANGED', 'The service catalogue changed. Return to the list and reload before saving again.')

export const getServices = cachedEndpoint('admin', 'services', async () => {
  const services = await db.service.findMany({
    orderBy: [...orderBy],
    include: {
      subServices: { orderBy: { position: 'asc' } },
      subServiceCategories: { orderBy: { position: 'asc' } },
      media: { orderBy: { position: 'asc' }, select: {
        ...serviceCoverFields, position: true, caption: true, asset: { select: { publicPath: true } },
      } },
    },
  })
  const draftCoverIds = services.flatMap(({ draft }) => {
    const cover = (draft as { cover?: { assetId: string } } | null)?.cover
    return cover ? [cover.assetId] : []
  })
  const draftAssets = draftCoverIds.length ? await db.mediaAsset.findMany({
    where: { id: { in: draftCoverIds } }, select: { id: true, publicPath: true },
  }) : []
  const draftPaths = new Map(draftAssets.map(({ id, publicPath }) => [id, publicPath]))

  return services.map(({ media, subServices, subServiceCategories, ...row }) => {
    const liveCover = media.find(({ position }) => position === 0)
    const draft = row.draft as { cover?: { assetId: string; alt: string } | null } | null
    const cover = draft && draft.cover !== undefined ? draft.cover : liveCover
    const publicPath = cover && (cover.assetId === liveCover?.assetId ? liveCover.asset.publicPath : draftPaths.get(cover.assetId))
    const imageUrl = cover ? publicPath ?? (row.published && cover.assetId === liveCover?.assetId
      ? `/api/media/${cover.assetId}?width=480` : `/api/admin/media/${cover.assetId}`) : null
    return {
      ...row,
      coverImageUrl: imageUrl,
      subServices: subServices.map(({ serviceId, position, ...entry }) => entry),
      subCategories: subServiceCategories.map(({ serviceId, position, ...entry }) => entry),
      media: media.filter(({ position }) => position === 0).map(({ assetId, alt, uncropped }) => ({ assetId, alt, uncropped })),
      gallery: media.filter(({ position }) => position > 0).map(({ assetId, alt, caption }) => ({ assetId, alt, caption: caption ?? '' })),
    }
  })
})

export const saveService: RequestHandler = async (request, response) => {
  const id = request.params.id ? validate(uuid, request.params.id) : undefined
  if (id && Object.hasOwn(request.body ?? {}, 'action')) return changeServiceStatus(id, request.body, response)
  const { cover, gallery: images, subCategories: categories, subServices: options, slug, revision, position, published, saveDraft, ...content } = validate(service, request.body)
  const publish = published && !saveDraft
  if (publish && (!content.summary || !content.intro)) {
    throw new HttpError(400, 'INVALID_REQUEST', 'Enter a short and detailed description before publishing.')
  }
  const action = publish ? 'Published service' : saveDraft ? 'Saved service draft' : id ? 'Updated service' : 'Created service'
  const saved = await recordChange(action, async (tx) => {
    if (images?.length && await tx.mediaAsset.count({
      where: { id: { in: images.map(({ assetId }) => assetId) }, objectKey: { not: null } },
    }) !== images.length) {
      throw new HttpError(400, 'INVALID_REFERENCE', 'Choose uploaded photographs from the media library.')
    }
    const optionAssetIds = [...new Set((options ?? []).flatMap(({ assetId }) => assetId ? [assetId] : []))]
    if (optionAssetIds.length && await tx.mediaAsset.count({ where: { id: { in: optionAssetIds } } }) !== optionAssetIds.length) {
      throw new HttpError(400, 'INVALID_REFERENCE', 'Choose existing sub-service images from the media library.')
    }
    if (options?.length && await tx.subService.count({ where: { id: { in: options.map(({ id }) => id) }, ...(id && { serviceId: { not: id } }) } })) {
      throw new HttpError(400, 'INVALID_REFERENCE', 'A sub-service belongs to another service.')
    }
    const categoryAssetIds = [...new Set((categories ?? []).flatMap(({ assetId }) => assetId ? [assetId] : []))]
    if (categoryAssetIds.length && await tx.mediaAsset.count({ where: { id: { in: categoryAssetIds } } }) !== categoryAssetIds.length) {
      throw new HttpError(400, 'INVALID_REFERENCE', 'Choose existing category images from the media library.')
    }
    if (categories?.length && await tx.subServiceCategory.count({ where: { id: { in: categories.map(({ id }) => id) }, ...(id && { serviceId: { not: id } }) } })) {
      throw new HttpError(400, 'INVALID_REFERENCE', 'A category belongs to another service.')
    }
    const optionRows = options?.map((option, position) => ({ ...option, categoryId: option.categoryId ?? null, position }))
    const galleryRows = images?.map((image, index) => ({ ...image, position: index + 1 }))
    if (!id) {
      const last = position === undefined ? await tx.service.findFirst({
        where: { archivedAt: null },
        orderBy: { position: 'desc' },
        select: { position: true },
      }) : null
      const created = await tx.service.create({
        data: {
          ...content, slug, published: publish,
          position: position ?? Math.min((last?.position ?? -1) + 1, 2147483647),
          media: { create: [...(cover ? [{ ...cover, position: 0 }] : []), ...(galleryRows ?? [])] },
        },
      })
      await replaceSubServices(tx, created.id, categories, optionRows)
      return created
    }
    const current = await tx.service.findUnique({ where: { id } })
    if (!current) throw new HttpError(404, 'NOT_FOUND', 'This service no longer exists.')
    if (slug !== current.slug) throw new HttpError(400, 'SERVICE_SLUG_LOCKED', 'The page address is fixed to preserve existing links.')
    if (current.archivedAt) throw new HttpError(409, 'SERVICE_ARCHIVED', 'Restore this service before editing it.')
    if (revision !== undefined && revision !== current.revision) throw conflict()

    const changes = { where: { id, revision: current.revision } }
    if (saveDraft && current.published) {
      if (cover && !await tx.mediaAsset.count({ where: { id: cover.assetId } })) {
        throw new HttpError(400, 'INVALID_REFERENCE', 'The selected image no longer exists.')
      }
      const draftCategory = content.category ?? (current.draft as { category?: string } | null)?.category
      const draftOptions = options ?? (current.draft as { subServices?: Prisma.JsonArray } | null)?.subServices
      const draftSubCategories = categories ?? (current.draft as { subCategories?: Prisma.JsonArray } | null)?.subCategories
      const draftGallery = images ?? (current.draft as { gallery?: Prisma.JsonArray } | null)?.gallery
      return tx.service.update({
        ...changes,
        data: {
          draft: {
            ...content, ...(draftCategory && { category: draftCategory }), cover,
            ...(draftSubCategories && { subCategories: draftSubCategories }),
            ...(draftOptions && { subServices: draftOptions }), ...(draftGallery && { gallery: draftGallery }),
          },
          revision: { increment: 1 }, updatedAt: current.updatedAt,
        },
      })
    }
    const updated = await tx.service.update({
      ...changes,
      data: {
        ...content, published: publish, position, draft: Prisma.DbNull, revision: { increment: 1 },
        media: cover ? { upsert: {
          where: { serviceId_position: { serviceId: id, position: 0 } },
          create: { ...cover, position: 0 },
          update: cover,
        } } : { deleteMany: { position: 0 } },
      },
    })
    if (galleryRows) {
      await tx.serviceMedia.deleteMany({ where: { serviceId: id, position: { gt: 0 } } })
      await tx.serviceMedia.createMany({ data: galleryRows.map((image) => ({ ...image, serviceId: id })) })
    }
    if (optionRows || categories) await replaceSubServices(tx, id, categories, optionRows)
    return updated
  }, (row) => row.title).catch((error) => {
    // A missing row in the update can also mean its revision changed after the read.
    if (error.code === 'P2025' && id && revision !== undefined) throw conflict()
    throw error
  })
  const { draft: _draft, ...record } = saved
  ok(response, record)
}

type CategoryRow = NonNullable<z.infer<typeof service>['subCategories']>[number]
type OptionRow = NonNullable<z.infer<typeof service>['subServices']>[number] & { position: number }

// Only collections that were sent are replaced. Categories are written first because sub-services point at them.
async function replaceSubServices(tx: Prisma.TransactionClient, serviceId: string, categories?: CategoryRow[], options?: OptionRow[]) {
  if (categories) {
    await tx.subServiceCategory.deleteMany({ where: { serviceId } })
    if (categories.length) {
      await tx.subServiceCategory.createMany({
        data: categories.map((category, position) => ({ ...category, serviceId, position, assetId: category.assetId })),
      })
    }
  }
  if (options) {
    await tx.subService.deleteMany({ where: { serviceId } })
    if (options.length) {
      await tx.subService.createMany({
        data: options.map((option) => ({ ...option, categoryId: option.categoryId ?? null, serviceId })),
      })
    }
  }
}

async function changeServiceStatus(id: string, body: unknown, response: Response) {
  const { action, revision } = validate(status, body)
  const actions = { unpublish: 'Unpublished service', archive: 'Archived service', restore: 'Restored service' }
  const saved = await recordChange(actions[action], async (tx) => {
    const { count } = await tx.service.updateMany({
      where: { id, revision, archivedAt: action === 'restore' ? { not: null } : null, ...(action === 'unpublish' && { published: true }) },
      data: { published: false, archivedAt: action === 'archive' ? new Date() : null, revision: { increment: 1 } },
    })
    if (!count) throw conflict()
    return tx.service.findUniqueOrThrow({ where: { id }, select: { id: true, title: true } })
  }, (row) => row.title)
  ok(response, saved)
}

export const reorderServices: RequestHandler = async (request, response) => {
  const { ids, previousIds } = validate(order, request.body)
  const proposed = new Set(ids)
  if (proposed.size !== ids.length || ids.length !== previousIds.length || previousIds.some((id) => !proposed.has(id))) {
    throw new HttpError(400, 'INVALID_ORDER', 'Include each service once in the new order.')
  }
  await recordChange('Reordered services', async (tx) => {
    const rows = await tx.service.findMany({ where: { archivedAt: null }, orderBy: [...orderBy], select: { id: true, position: true } })
    if (rows.length !== previousIds.length || rows.some(({ id }, index) => id !== previousIds[index])) throw conflict()

    const positions = new Map(rows.map(({ id, position }) => [id, position]))
    for (const [position, id] of ids.entries()) {
      if (positions.get(id) !== position) {
        await tx.service.update({ where: { id }, data: { position, revision: { increment: 1 } } })
      }
    }
  }, () => 'Service catalogue', { isolationLevel: 'Serializable' })
  ok(response, null)
}
