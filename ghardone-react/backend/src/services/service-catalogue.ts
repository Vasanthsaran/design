import { db } from '../database/prisma-client.ts'
import type { Prisma } from '../generated/prisma/client.ts'

const serviceSelect = {
  slug: true,
  title: true,
  summary: true,
  intro: true,
  items: true,
  media: {
    orderBy: { position: 'asc' },
    take: 1,
    select: { alt: true, uncropped: true, asset: { select: { id: true, publicPath: true } } },
  },
} satisfies Prisma.ServiceSelect

function publicService({ slug, media: [cover], ...content }: Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>) {
  return {
    id: slug,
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
  const service = await db.service.findUnique({
    where: { slug, published: true },
    select: serviceSelect,
  })
  return service ? publicService(service) : null
}
