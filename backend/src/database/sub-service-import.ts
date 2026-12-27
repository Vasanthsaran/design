import { createHash } from 'node:crypto'
import type { Prisma } from '../generated/prisma/client.ts'
import { db } from './prisma-client.ts'
import subServiceCatalogue from '../../prisma/sub-service-catalogue.json' with { type: 'json' }

// Seeded rows need stable ids so that a repeated import finds and skips them instead of duplicating them.
export function stableUuid(...parts: string[]) {
  const bytes = createHash('sha1').update(['ghar-one-sub-service', ...parts].join('/')).digest().subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const subServicePhotoPath = (file: string) => `/sub-service-photos/${file}`

export type SubServiceSeed = { name: string; image: string | null; alt: string }
export type CategorySeed = { name: string; image?: string; subServices: SubServiceSeed[] }
export type ServiceCatalogueSeed = { subServices?: SubServiceSeed[]; categories?: CategorySeed[] }

export type ServiceImportReport = {
  slug: string
  parentFound: boolean
  expectedCategories: number
  createdCategories: number
  existingCategories: number
  expectedSubServices: number
  createdSubServices: number
  existingSubServices: number
  withoutImage: number
  imagesReused: number
  imagesCreated: number
  existingNowMappedButImageless: number
}

// Imports sub-services, categories and image mappings from the catalogue. Existing rows are left unchanged, so
// admin edits, order and reviewed images survive. It never touches services, localities or translations.
export async function importSubServices({ apply }: { apply: boolean }) {
  const reports: ServiceImportReport[] = []
  const catalogue = subServiceCatalogue.services as Record<string, ServiceCatalogueSeed>
  const run = async (tx: Prisma.TransactionClient) => {
    for (const [slug, seed] of Object.entries(catalogue)) {
      const report: ServiceImportReport = {
        slug, parentFound: false, expectedCategories: (seed.categories ?? []).length, createdCategories: 0,
        existingCategories: 0, expectedSubServices: 0, createdSubServices: 0, existingSubServices: 0,
        withoutImage: 0, imagesReused: 0, imagesCreated: 0, existingNowMappedButImageless: 0,
      }
      reports.push(report)
      const service = await tx.service.findUnique({ where: { slug }, select: { id: true } })
      if (!service) continue
      report.parentFound = true

      const groups = [
        ...(seed.categories ?? []).map((category) => ({ category, subServices: category.subServices })),
        ...(seed.subServices?.length ? [{ category: null, subServices: seed.subServices }] : []),
      ]
      const photo = async (file: string) => {
        const publicPath = subServicePhotoPath(file)
        const existing = await tx.mediaAsset.findUnique({ where: { publicPath }, select: { id: true } })
        if (existing) { report.imagesReused += 1; return existing }
        report.imagesCreated += 1
        return tx.mediaAsset.create({ data: { publicPath, contentType: 'image/webp' }, select: { id: true } })
      }

      let position = 0
      let categoryPosition = 0
      for (const group of groups) {
        let categoryId: string | null = null
        if (group.category) {
          const id = stableUuid(slug, 'category', group.category.name)
          categoryId = id
          const found = await tx.subServiceCategory.findUnique({ where: { id }, select: { id: true } })
          if (found) {
            report.existingCategories += 1
          } else {
            const categoryAsset = group.category.image ? await photo(group.category.image) : null
            await tx.subServiceCategory.create({
              data: {
                id, serviceId: service.id, name: group.category.name, position: categoryPosition,
                assetId: categoryAsset?.id ?? null,
              },
            })
            report.createdCategories += 1
          }
          categoryPosition += 1
        }
        for (const option of group.subServices) {
          report.expectedSubServices += 1
          // A null image means none has been supplied yet: the sub-service is imported without one and flagged in the admin.
          if (!option.image) report.withoutImage += 1
          const id = stableUuid(slug, group.category?.name ?? '', option.name)
          const found = await tx.subService.findUnique({ where: { id }, select: { id: true, assetId: true } })
          if (found) {
            report.existingSubServices += 1
            // Existing rows are never changed. This only reports a row with no image where the catalogue now has one.
            if (option.image && !found.assetId) report.existingNowMappedButImageless += 1
          } else {
            const asset = option.image ? await photo(option.image) : null
            await tx.subService.create({
              data: {
                id, serviceId: service.id, categoryId, assetId: asset?.id ?? null, title: option.name, description: '',
                alt: asset ? option.alt : '', priceType: 'REQUEST', pricePaise: null, priceUnit: null, position,
              },
            })
            report.createdSubServices += 1
          }
          position += 1
        }
      }
    }
  }

  if (apply) {
    await db.$transaction(run, { timeout: 60_000 })
  } else {
    // Dry run: do the same work inside a transaction and roll it back, so the report reflects the real state.
    const rollback = new Error('dry-run rollback')
    await db.$transaction(async (tx) => { await run(tx); throw rollback }, { timeout: 60_000 }).catch((error) => {
      if (error !== rollback) throw error
    })
  }
  return reports
}
