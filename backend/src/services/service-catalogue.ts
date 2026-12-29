import { databaseTable, db } from '../database/prisma-client.ts'
import { Prisma } from '../generated/prisma/client.ts'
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

type PublicAsset = { id: string; publicPath: string | null }
type DetailMedia = { alt: string; uncropped: boolean; caption: string | null; position: number; asset: PublicAsset }
type RelatedRow = Omit<ServiceRow, 'createdAt' | 'updatedAt'> & { createdAt: string; updatedAt: string }
type ServiceDetailRow = Omit<ServiceRow, 'media'> & Prisma.ServiceGetPayload<{ select: { process: true; faqs: true; relatedSlugs: true } }> & {
  media: DetailMedia[]
  subServices: Prisma.SubServiceGetPayload<{ include: { asset: { select: { id: true; publicPath: true } } } }>[]
  subServiceCategories: { id: string; name: string; asset: PublicAsset | null }[]
  projects: (Prisma.ProjectGetPayload<{ select: typeof projectCardSelect }> & { description: string | null })[]
  related: RelatedRow[]
  translation: Prisma.ServiceTranslationGetPayload<{ select: {
    status: true; sourceRevision: true; title: true; summary: true; intro: true; items: true; process: true; faqs: true
    subServices: true; seoTitle: true; seoDescription: true
  } }> | null
}

// The database is in another region, so each statement costs a full round trip. This reads the whole page in one
// statement, which also sees a single snapshot, so the parts always belong together without a transaction.
// The filters repeat liveService, completedProject and publishedTranslations: keep them the same.
async function readServiceDetail(slug: string, locale?: PublicLocale): Promise<ServiceDetailRow | undefined> {
  const service = databaseTable('Service')
  const translation = databaseTable('ServiceTranslation')
  const serviceMedia = databaseTable('ServiceMedia')
  const asset = databaseTable('MediaAsset')
  const live = (alias: string) => Prisma.raw(`${alias}."published" AND ${alias}."archivedAt" IS NULL`)
  const assetJson = Prisma.raw(`CASE WHEN a."id" IS NULL THEN NULL ELSE json_build_object('id', a."id", 'publicPath', a."publicPath") END`)
  // Matches Date.prototype.toJSON for the UTC timestamp(3) columns.
  const isoTime = (column: string) => Prisma.raw(`to_char(${column}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
  const publishedLocales = (alias: string) => Prisma.sql`COALESCE((
      SELECT json_agg(json_build_object('locale', t."locale", 'sourceRevision', t."sourceRevision"))
      FROM ${translation} t WHERE t."serviceId" = ${Prisma.raw(alias)}."id" AND t."status"::text = 'PUBLISHED'
    ), '[]'::json)`

  const [row] = await db.$queryRaw<ServiceDetailRow[]>`
    SELECT s."id", s."slug", s."title", s."summary", s."intro", COALESCE(s."items", '{}') AS "items", s."position",
      s."published", s."createdAt", s."updatedAt", s."revision", s."seoTitle", s."seoDescription", s."seoIndexable",
      s."process", s."faqs", s."relatedSlugs",
      ${publishedLocales('s')} AS "translations",
      COALESCE((
        SELECT json_agg(json_build_object('alt', m."alt", 'uncropped', m."uncropped", 'caption', m."caption",
          'position', m."position", 'asset', ${assetJson}) ORDER BY m."position")
        FROM ${serviceMedia} m JOIN ${asset} a ON a."id" = m."assetId"
        WHERE m."serviceId" = s."id" AND (m."position" = 0 OR (m."position" > 0 AND a."objectKey" IS NOT NULL))
      ), '[]'::json) AS "media",
      COALESCE((
        SELECT json_agg(json_build_object('id', o."id", 'serviceId', o."serviceId", 'assetId', o."assetId",
          'categoryId', o."categoryId", 'title', o."title", 'description', o."description", 'alt', o."alt",
          'priceType', o."priceType", 'pricePaise', o."pricePaise", 'priceUnit', o."priceUnit",
          'position', o."position", 'asset', ${assetJson}) ORDER BY o."position")
        FROM ${databaseTable('SubService')} o LEFT JOIN ${asset} a ON a."id" = o."assetId"
        WHERE o."serviceId" = s."id"
      ), '[]'::json) AS "subServices",
      COALESCE((
        SELECT json_agg(json_build_object('id', c."id", 'name', c."name", 'asset', ${assetJson}) ORDER BY c."position")
        FROM ${databaseTable('SubServiceCategory')} c LEFT JOIN ${asset} a ON a."id" = c."assetId"
        WHERE c."serviceId" = s."id"
      ), '[]'::json) AS "subServiceCategories",
      COALESCE((
        SELECT json_agg(json_build_object('id', p."id", 'slug', p."slug", 'title', p."title", 'category', p."category",
          'description', p."description", 'media', COALESCE((
            SELECT json_agg(json_build_object('assetId', pm."assetId", 'alt', pm."alt",
              'asset', json_build_object('publicPath', a."publicPath")))
            FROM ${databaseTable('ProjectMedia')} pm JOIN ${asset} a ON a."id" = pm."assetId"
            WHERE pm."projectId" = p."id" AND pm."position" = 0
          ), '[]'::json)) ORDER BY p."position", p."slug")
        FROM ${databaseTable('ProjectService')} ps JOIN ${databaseTable('Project')} p ON p."id" = ps."projectId"
        WHERE ps."serviceId" = s."id" AND p."published" AND NOT p."upcoming"
      ), '[]'::json) AS "projects",
      COALESCE((
        SELECT json_agg(json_build_object('id', r."id", 'slug', r."slug", 'title', r."title", 'summary', r."summary",
          'intro', r."intro", 'items', COALESCE(r."items", '{}'), 'position', r."position", 'published', r."published",
          'createdAt', ${isoTime('r."createdAt"')}, 'updatedAt', ${isoTime('r."updatedAt"')}, 'revision', r."revision",
          'seoTitle', r."seoTitle", 'seoDescription', r."seoDescription", 'seoIndexable', r."seoIndexable",
          'translations', ${publishedLocales('r')}, 'media', COALESCE((
            SELECT json_agg(json_build_object('alt', m."alt", 'uncropped', m."uncropped", 'asset', ${assetJson}))
            FROM ${serviceMedia} m JOIN ${asset} a ON a."id" = m."assetId"
            WHERE m."serviceId" = r."id" AND m."position" = 0
          ), '[]'::json)))
        FROM ${service} r WHERE r."slug" = ANY(s."relatedSlugs") AND r."slug" <> s."slug" AND ${live('r')}
      ), '[]'::json) AS "related",
      (
        SELECT json_build_object('status', t."status", 'sourceRevision', t."sourceRevision", 'title', t."title",
          'summary', t."summary", 'intro', t."intro", 'items', COALESCE(t."items", '{}'), 'process', t."process",
          'faqs', t."faqs", 'subServices', t."subServices", 'seoTitle', t."seoTitle", 'seoDescription', t."seoDescription")
        FROM ${translation} t WHERE t."serviceId" = s."id" AND t."locale" = ${locale ?? null}::text
      ) AS "translation"
    FROM ${service} s WHERE s."slug" = ${slug} AND ${live('s')}`
  return row
}

// Returns null when the service is not public, or when the requested locale has no current published translation.
export async function findService(slug: string, locale?: PublicLocale) {
  const service = await readServiceDetail(slug, locale)
  if (!service) return null

  const { process, faqs, relatedSlugs, media, subServices, subServiceCategories, projects, related, translation, ...row } = service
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
  const slugs = [...new Set(relatedSlugs)].filter((relatedSlug) => relatedSlug !== slug)
  const relatedBySlug = new Map(related.map((entry) => [entry.slug, publicService({
    ...entry, createdAt: new Date(entry.createdAt), updatedAt: new Date(entry.updatedAt),
  })]))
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
}
