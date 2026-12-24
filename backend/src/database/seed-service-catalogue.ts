import { createHash } from 'node:crypto'
import type { Prisma } from '../generated/prisma/client.ts'
import { db } from './prisma-client.ts'
import services from '../../prisma/services.json' with { type: 'json' }
import localities from '../../prisma/localities.json' with { type: 'json' }
import translations from '../../prisma/service-translations.json' with { type: 'json' }
import subServiceCatalogue from '../../prisma/sub-service-catalogue.json' with { type: 'json' }

// Seeded rows need stable ids so that a repeated seed finds and skips them instead of duplicating them.
function stableUuid(...parts: string[]) {
  const bytes = createHash('sha1').update(['ghar-one-sub-service', ...parts].join('/')).digest().subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const subServicePhotoPath = (file: string) => `/sub-service-photos/${file}`

async function seedSubServices() {
  for (const [slug, catalogue] of Object.entries(subServiceCatalogue.services) as [string, { subServices?: SeedSubService[]; categories?: SeedCategory[] }][]) {
    const service = await db.service.findUnique({ where: { slug }, select: { id: true } })
    if (!service) continue
    const groups = [
      ...(catalogue.categories ?? []).map((category) => ({ category, subServices: category.subServices })),
      ...(catalogue.subServices?.length ? [{ category: null, subServices: catalogue.subServices }] : []),
    ]
    const photo = (file: string) => db.mediaAsset.upsert({
      where: { publicPath: subServicePhotoPath(file) },
      update: {},
      create: { publicPath: subServicePhotoPath(file), contentType: 'image/webp' },
      select: { id: true },
    })
    let position = 0
    let categoryPosition = 0
    for (const group of groups) {
      let categoryId: string | null = null
      if (group.category) {
        const categoryAsset = group.category.image ? await photo(group.category.image) : null
        categoryId = stableUuid(slug, 'category', group.category.name)
        await db.subServiceCategory.upsert({
          where: { id: categoryId },
          update: {},
          create: {
            id: categoryId, serviceId: service.id, name: group.category.name, position: categoryPosition,
            assetId: categoryAsset?.id ?? null,
          },
        })
        categoryPosition += 1
      }
      for (const option of group.subServices) {
        // A null image means none has been supplied yet: the sub-service is seeded without one and flagged in the admin.
        const asset = option.image ? await photo(option.image) : null
        await db.subService.upsert({
          where: { id: stableUuid(slug, group.category?.name ?? '', option.name) },
          update: {},
          create: {
            id: stableUuid(slug, group.category?.name ?? '', option.name),
            serviceId: service.id, categoryId, assetId: asset?.id ?? null, title: option.name, description: '',
            alt: asset ? option.alt : '', priceType: 'REQUEST', pricePaise: null, priceUnit: null, position,
          },
        })
        position += 1
      }
    }
  }
}

type SeedSubService = { name: string; image: string | null; alt: string }
type SeedCategory = { name: string; image?: string; subServices: SeedSubService[] }

const categories: Record<string, string> = {
  'construction-works': 'Construction',
  'interior-designs': 'Interiors',
  'doors-and-windows': 'Construction',
  'paint-works': 'Maintenance',
  'fabrication-works': 'Construction',
  electrical: 'Maintenance',
  plumbing: 'Maintenance',
  'tiles-and-granites': 'Construction',
  'plans-and-design': 'Design',
  'services-and-material-supply': 'Supply',
}

try {
  for (const [position, service] of services.entries()) {
    const { id: slug, alt, uncropped, ...content } = service
    const publicPath = `/service-photos/premium-${slug}.webp`
    await db.service.upsert({
      where: { slug },
      update: {},
      create: {
        ...content,
        slug,
        category: categories[slug] ?? 'Uncategorized',
        published: true,
        position,
        media: {
          create: {
            position: 0,
            alt,
            uncropped,
            asset: { connectOrCreate: { where: { publicPath }, create: { publicPath, contentType: 'image/webp' } } },
          },
        },
      },
    })
  }
  await seedSubServices()
  // Localities and draft translations are idempotent: existing rows, including reviewed edits, are never overwritten.
  for (const locality of localities) {
    await db.locality.upsert({ where: { slug: locality.slug }, update: {}, create: { ...locality, active: true } })
  }
  for (const [locale, bySlug] of Object.entries(translations) as [string, Record<string, Record<string, unknown>>][]) {
    for (const [slug, content] of Object.entries(bySlug)) {
      const service = await db.service.findUnique({ where: { slug }, select: { id: true, revision: true } })
      if (!service) continue
      const fields = content as Omit<Prisma.ServiceTranslationUncheckedCreateInput, 'serviceId' | 'locale' | 'status' | 'sourceRevision' | 'subServices'>
      await db.serviceTranslation.upsert({
        where: { serviceId_locale: { serviceId: service.id, locale } },
        update: {},
        create: { ...fields, serviceId: service.id, locale, status: 'DRAFT', sourceRevision: service.revision, subServices: {} },
      })
    }
  }
} finally {
  await db.$disconnect()
}
