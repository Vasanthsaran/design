import { db } from '../database/prisma-client.ts'
import type { Prisma } from '../generated/prisma/client.ts'
import { completedProject, liveService } from './public-media.ts'

const mediaUrl = (id: string) => `/api/media/${id}`

export const publicLocales = ['te', 'hi'] as const
export type PublicLocale = typeof publicLocales[number]

// Only translations written against the current English revision and marked published are public.
const publishedTranslations = {
  where: { status: 'PUBLISHED' as const },
  select: { locale: true, sourceRevision: true },
}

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
  revision: true,
  seoTitle: true,
  seoDescription: true,
  seoIndexable: true,
  translations: publishedTranslations,
  media: {
    where: { position: 0 },
    select: { alt: true, uncropped: true, asset: { select: { id: true, publicPath: true } } },
  },
} satisfies Prisma.ServiceSelect

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>

export function currentLocales(service: Pick<ServiceRow, 'revision' | 'translations'>) {
  return service.translations
    .filter((translation) => translation.sourceRevision === service.revision)
    .map((translation) => translation.locale)
    .sort()
}

function publicService({ id: serviceId, slug, media: [cover], revision, seoTitle, seoDescription, seoIndexable, translations, ...content }: ServiceRow) {
  return {
    id: slug,
    serviceId,
    slug,
    ...content,
    imageUrl: cover ? cover.asset.publicPath ?? mediaUrl(cover.asset.id) : null,
    alt: cover?.alt ?? '',
    uncropped: cover?.uncropped ?? false,
    seo: { title: seoTitle, description: seoDescription, indexable: seoIndexable },
    locales: currentLocales({ revision, translations }),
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

export async function listLocalities() {
  const localities = await db.locality.findMany({
    where: { active: true },
    orderBy: [{ priority: 'asc' }, { slug: 'asc' }],
    select: { slug: true, name: true, nameTe: true, nameHi: true, priority: true },
  })
  return localities
}

const projectCardSelect = {
  id: true, slug: true, title: true, category: true,
  media: { where: { position: 0 }, select: { assetId: true, alt: true, asset: { select: { publicPath: true } } } },
} satisfies Prisma.ProjectSelect
const projectSelect = { ...projectCardSelect, published: true, upcoming: true } satisfies Prisma.ProjectSelect

type ProjectPhoto = Prisma.ProjectGetPayload<{ select: typeof projectCardSelect }>['media'][number]

function publicProject<T extends { media: ProjectPhoto[] }>({ media: [photo], ...project }: T, mediaQuery = '') {
  return {
    ...project,
    photo: photo ? { imageUrl: photo.asset.publicPath ?? mediaUrl(photo.assetId) + mediaQuery, alt: photo.alt } : null,
  }
}

export async function listCompletedProjects() {
  const projects = await db.project.findMany({
    where: completedProject,
    orderBy: [{ position: 'asc' }, { slug: 'asc' }],
    select: projectSelect,
  })
  return projects.map((project) => publicProject(project, '?width=960'))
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
    return { ...publicProject(project, '?width=960'), relatedServices: related.map(publicService) }
  }, { isolationLevel: 'RepeatableRead' })
}

// Returns null when the service is not public, or when the requested locale has no current published translation.
export async function findService(slug: string, locale?: PublicLocale) {
  return db.$transaction(async (tx) => {
    const service = await tx.service.findUnique({
      where: { slug, ...liveService },
      select: {
        ...serviceSelect, process: true, faqs: true, relatedSlugs: true,
        subServices: { orderBy: { position: 'asc' }, include: { asset: { select: { id: true, publicPath: true } } } },
        subServiceCategories: {
          orderBy: { position: 'asc' },
          select: { id: true, name: true, asset: { select: { id: true, publicPath: true } } },
        },
        media: {
          where: { OR: [{ position: 0 }, { position: { gt: 0 }, asset: { objectKey: { not: null } } }] },
          orderBy: { position: 'asc' },
          select: { ...serviceSelect.media.select, caption: true, position: true },
        },
      },
    })
    if (!service) return null

    const { process, faqs, relatedSlugs, media, subServices, subServiceCategories, ...row } = service
    const translation = locale ? await tx.serviceTranslation.findUnique({
      where: { serviceId_locale: { serviceId: service.id, locale } },
    }) : null
    if (locale && (!translation || translation.status !== 'PUBLISHED' || translation.sourceRevision !== service.revision)) {
      return null
    }

    const base = publicService({ ...row, media: media.slice(0, 1).filter(({ position }) => position === 0) })
    const subTranslations = (translation?.subServices ?? {}) as Record<string, { title?: string; description?: string }>
    const localizedSubServices = subServices.map(({ serviceId, assetId, position, asset, ...option }) => {
      const localized = translation ? subTranslations[option.id] : undefined
      return {
        ...option,
        title: localized?.title || option.title,
        description: localized?.description || option.description,
        imageUrl: asset ? asset.publicPath ?? mediaUrl(asset.id) : null,
      }
    })
    // Category names are shown as written in English; the localised page does not translate them yet.
    const subCategories = subServiceCategories.map(({ id, name, asset }) => ({
      id, name, imageUrl: asset ? asset.publicPath ?? mediaUrl(asset.id) : null,
    }))

    const gallery = media.filter(({ position }) => position > 0)
    const projects = await tx.project.findMany({
      where: { ...completedProject, services: { some: { serviceId: service.id } } },
      orderBy: [{ position: 'asc' }, { slug: 'asc' }],
      select: { ...projectCardSelect, description: true },
    })
    const slugs = [...new Set(relatedSlugs)].filter((relatedSlug) => relatedSlug !== slug)
    const related = slugs.length ? await tx.service.findMany({
      where: { slug: { in: slugs }, ...liveService },
      select: serviceSelect,
    }) : []
    const relatedBySlug = new Map(related.map((entry) => [entry.slug, publicService(entry)]))
    const detail = {
      ...base,
      ...(translation ? {
        locale,
        title: translation.title,
        summary: translation.summary,
        intro: translation.intro,
        items: translation.items,
        seo: { title: translation.seoTitle ?? base.seo.title, description: translation.seoDescription ?? base.seo.description, indexable: base.seo.indexable },
      } : {}),
    }
    return {
      ...detail,
      process: translation ? translation.process : process,
      faqs: translation ? translation.faqs : faqs,
      subCategories,
      subServices: localizedSubServices,
      gallery: gallery.map(({ asset, alt, caption }) => ({ alt, caption, imageUrl: mediaUrl(asset.id) })),
      projects: projects.map((project) => publicProject(project)),
      relatedServices: slugs.map((relatedSlug) => relatedBySlug.get(relatedSlug)).filter(Boolean),
    }
  }, {
    isolationLevel: 'RepeatableRead',
  })
}
