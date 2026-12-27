// Idempotent sub-service import. Dry run by default; pass --apply to commit.
// Usage: node --env-file-if-exists=.env src/database/import-sub-services.ts [--apply]
import { db } from './prisma-client.ts'
import { importSubServices } from './sub-service-import.ts'

const apply = process.argv.includes('--apply')
try {
  const reports = await importSubServices({ apply })
  console.table(reports.map((r) => ({
    service: r.slug,
    parent: r.parentFound ? 'yes' : 'MISSING',
    categories: `${r.existingCategories}+${r.createdCategories}/${r.expectedCategories}`,
    subServices: `${r.existingSubServices}+${r.createdSubServices}/${r.expectedSubServices}`,
    withoutImage: r.withoutImage,
    imagesReused: r.imagesReused,
    imagesCreated: r.imagesCreated,
    existingNowMapped: r.existingNowMappedButImageless,
  })))
  const totals = reports.reduce((sum, r) => ({
    created: sum.created + r.createdSubServices,
    existing: sum.existing + r.existingSubServices,
    expected: sum.expected + r.expectedSubServices,
    createdCategories: sum.createdCategories + r.createdCategories,
    imagesCreated: sum.imagesCreated + r.imagesCreated,
  }), { created: 0, existing: 0, expected: 0, createdCategories: 0, imagesCreated: 0 })
  console.log(`${apply ? 'APPLIED' : 'DRY RUN (rolled back)'}: expected=${totals.expected} existing=${totals.existing} created=${totals.created} categoriesCreated=${totals.createdCategories} mediaCreated=${totals.imagesCreated}`)
  if (reports.some((r) => !r.parentFound)) process.exitCode = 1
} catch (error) {
  console.error('Sub-service import failed; nothing was committed.', error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
