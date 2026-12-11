import { db } from '../database/prisma-client.ts'
import type { Prisma } from '../generated/prisma/client.ts'

const serviceSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  intro: true,
  items: true,
  position: true,
  published: true,
  createdAt: true,
  updatedAt: true,
  media: {
    where: { position: 0 },
    select: { alt: true, uncropped: true, asset: { select: { id: true, publicPath: true } } },
  },
} satisfies Prisma.ServiceSelect

function publicService({ id: serviceId, slug, media: [cover], ...content }: Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>) {
  return {
    id: slug,
    serviceId,
    slug,
    ...content,
    imageUrl: cover ? cover.asset.publicPath ?? `/api/media/${cover.asset.id}` : null,
    alt: cover?.alt ?? '',
    uncropped: cover?.uncropped ?? false,
  }
}

export async function listServices() {
  const services = await db.service.findMany({
    where: { published: true },
    orderBy: [{ position: 'asc' }, { slug: 'asc' }],
    select: serviceSelect,
  })
  return services.map(publicService)
}

export async function findService(slug: string) {
  return db.$transaction(async (tx) => {
    const service = await tx.service.findUnique({
      where: { slug, published: true },
      select: { ...serviceSelect, process: true, faqs: true, relatedSlugs: true },
    })
    if (!service) return null

    const { process, faqs, relatedSlugs, ...content } = service
    const slugs = [...new Set(relatedSlugs)].filter((relatedSlug) => relatedSlug !== slug)
    const related = slugs.length ? await tx.service.findMany({
      where: { slug: { in: slugs }, published: true },
      select: serviceSelect,
    }) : []
    const relatedBySlug = new Map(related.map((entry) => [entry.slug, publicService(entry)]))
    return {
      ...publicService(content),
      process,
      faqs,
      relatedServices: slugs.map((relatedSlug) => relatedBySlug.get(relatedSlug)).filter(Boolean),
    }
  }, {
    isolationLevel: 'RepeatableRead',
  })
}
