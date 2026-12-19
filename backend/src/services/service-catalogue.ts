import { db } from '../database/prisma-client.ts'
import type { Prisma } from '../generated/prisma/client.ts'
import { completedProject, liveService } from './public-media.ts'

const mediaUrl = (id: string) => `/api/media/${id}`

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
    imageUrl: cover ? cover.asset.publicPath ?? mediaUrl(cover.asset.id) : null,
    alt: cover?.alt ?? '',
    uncropped: cover?.uncropped ?? false,
  }
}

export async function listServices() {
  const services = await db.service.findMany({
    where: liveService,
    orderBy: [{ position: 'asc' }, { slug: 'asc' }],
    select: serviceSelect,
  })
  return services.map(publicService)
}

const projectSelect = {
  id: true, slug: true, title: true, category: true, published: true, upcoming: true,
  media: { where: { position: 0 }, select: { assetId: true, alt: true, asset: { select: { publicPath: true } } } },
} satisfies Prisma.ProjectSelect

function publicProject({ media: [photo], ...project }: Prisma.ProjectGetPayload<{ select: typeof projectSelect }>) {
  return {
    ...project,
    photo: photo ? { imageUrl: photo.asset.publicPath ?? `${mediaUrl(photo.assetId)}?width=960`, alt: photo.alt } : null,
  }
}

export async function listCompletedProjects() {
  const projects = await db.project.findMany({
    where: completedProject,
    orderBy: [{ position: 'asc' }, { slug: 'asc' }],
    select: projectSelect,
  })
  return projects.map(publicProject)
}

export async function findProject(slug: string) {
  return db.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { slug, ...completedProject },
      select: { ...projectSelect, description: true },
    })
    if (!project) return null
    const related = await tx.service.findMany({
      where: { ...liveService, projects: { some: { projectId: project.id } } },
      orderBy: [{ position: 'asc' }, { slug: 'asc' }],
      select: serviceSelect,
    })
    const { description, ...summary } = project
    return { ...publicProject(summary), description, relatedServices: related.map(publicService) }
  }, { isolationLevel: 'RepeatableRead' })
}

export async function findService(slug: string) {
  return db.$transaction(async (tx) => {
    const service = await tx.service.findUnique({
      where: { slug, ...liveService },
      select: {
        ...serviceSelect, process: true, faqs: true, relatedSlugs: true,
        subServices: { orderBy: { position: 'asc' }, include: { asset: { select: { id: true, publicPath: true } } } },
        media: {
          where: { OR: [{ position: 0 }, { position: { gt: 0 }, asset: { objectKey: { not: null } } }] },
          orderBy: { position: 'asc' },
          select: { ...serviceSelect.media.select, caption: true, position: true },
        },
      },
    })
    if (!service) return null

    const { process, faqs, relatedSlugs, media, subServices, ...content } = service
    const gallery = media.filter(({ position }) => position > 0)
    const projects = await tx.project.findMany({
      where: { ...completedProject, services: { some: { serviceId: service.id } } },
      orderBy: [{ position: 'asc' }, { slug: 'asc' }],
      select: {
        id: true, slug: true, title: true, category: true, description: true,
        media: {
          where: { position: 0 },
          select: { assetId: true, alt: true, asset: { select: { publicPath: true } } },
        },
      },
    })
    const slugs = [...new Set(relatedSlugs)].filter((relatedSlug) => relatedSlug !== slug)
    const related = slugs.length ? await tx.service.findMany({
      where: { slug: { in: slugs }, ...liveService },
      select: serviceSelect,
    }) : []
    const relatedBySlug = new Map(related.map((entry) => [entry.slug, publicService(entry)]))
    return {
      ...publicService({ ...content, media: media.slice(0, 1).filter(({ position }) => position === 0) }),
      process,
      faqs,
      subServices: subServices.map(({ serviceId, assetId, position, asset, ...option }) => ({
        ...option, imageUrl: asset.publicPath ?? mediaUrl(asset.id),
      })),
      gallery: gallery.map(({ asset, alt, caption }) => ({ alt, caption, imageUrl: mediaUrl(asset.id) })),
      projects: projects.map(({ media: [cover], ...project }) => ({
        ...project,
        photo: cover ? { imageUrl: cover.asset.publicPath ?? mediaUrl(cover.assetId), alt: cover.alt } : null,
      })),
      relatedServices: slugs.map((relatedSlug) => relatedBySlug.get(relatedSlug)).filter(Boolean),
    }
  }, {
    isolationLevel: 'RepeatableRead',
  })
}
