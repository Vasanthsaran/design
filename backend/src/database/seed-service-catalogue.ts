import { db } from './prisma-client.ts'
import services from '../../prisma/services.json' with { type: 'json' }

try {
  for (const [position, service] of services.entries()) {
    const { id: slug, alt, uncropped, ...content } = service
    const publicPath = `/service-photos/${slug}.webp`
    await db.service.upsert({
      where: { slug },
      update: {},
      create: {
        ...content,
        slug,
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
} finally {
  await db.$disconnect()
}
