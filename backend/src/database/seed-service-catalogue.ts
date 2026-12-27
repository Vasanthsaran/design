import type { Prisma } from '../generated/prisma/client.ts'
import { db } from './prisma-client.ts'
import services from '../../prisma/services.json' with { type: 'json' }
import localities from '../../prisma/localities.json' with { type: 'json' }
import translations from '../../prisma/service-translations.json' with { type: 'json' }
import { importSubServices } from './sub-service-import.ts'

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
  // Same idempotent import the standalone sub-service command uses; existing rows are never overwritten.
  await importSubServices({ apply: true })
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
