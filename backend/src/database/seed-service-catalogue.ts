import { db } from './prisma-client.ts'
import services from '../../prisma/services.json' with { type: 'json' }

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
} finally {
  await db.$disconnect()
}
