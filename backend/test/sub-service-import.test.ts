import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { db } from '../src/database/prisma-client.ts'
import { importSubServices } from '../src/database/sub-service-import.ts'
import catalogue from '../prisma/sub-service-catalogue.json' with { type: 'json' }

const expectedSubServices = Object.values(catalogue.services).reduce((total, seed) => {
  const fromCategories = (seed.categories ?? []).reduce((sum, category) => sum + category.subServices.length, 0)
  return total + fromCategories + (seed.subServices?.length ?? 0)
}, 0)

async function counts() {
  const [subServices, categories, media] = await Promise.all([
    db.subService.count(),
    db.subServiceCategory.count(),
    db.mediaAsset.count({ where: { publicPath: { startsWith: '/sub-service-photos/' } } }),
  ])
  return { subServices, categories, media }
}

before(async () => {
  // Bring the database to the catalogue state, as a production import would.
  await importSubServices({ apply: true })
})

after(async () => {
  await db.$disconnect()
})

test('the catalogue defines 92 sub-services and 11 categories across 10 parents, with 97 image slots', () => {
  assert.equal(expectedSubServices, 92)
  assert.equal(Object.keys(catalogue.services).length, 10)
  const seeds = Object.values(catalogue.services)
  const categories = seeds.reduce((sum, seed) => sum + (seed.categories ?? []).length, 0)
  assert.equal(categories, 11)
  const subImages = seeds.reduce((sum, seed) => {
    const groups = [...(seed.categories ?? []).map((c) => c.subServices), seed.subServices ?? []]
    return sum + groups.flat().filter((option) => option.image).length
  }, 0)
  const categoryImages = seeds.reduce((sum, seed) => sum + (seed.categories ?? []).filter((c) => c.image).length, 0)
  // Every sub-service now has an image; the five fabrication category images make up the rest of the 97 slots.
  assert.equal(subImages, 92)
  assert.equal(categoryImages, 5)
})

test('every catalogue image is a file that the frontend deploys', () => {
  const root = new URL('../../frontend/public/sub-service-photos/', import.meta.url)
  const files = Object.values(catalogue.services).flatMap((seed) => [
    ...(seed.categories ?? []).flatMap((c) => [c.image, ...c.subServices.map((o) => o.image)]),
    ...(seed.subServices ?? []).map((o) => o.image),
  ]).filter((file): file is string => typeof file === 'string')
  assert.equal(files.length, 97)
  const missing = files.filter((file) => !existsSync(new URL(file, root)))
  assert.deepEqual(missing, [])
})

test('a dry run reports the catalogue and leaves the database unchanged', async () => {
  const initial = await counts()
  const reports = await importSubServices({ apply: false })
  assert.deepEqual(await counts(), initial)
  assert.equal(reports.reduce((sum, r) => sum + r.expectedSubServices, 0), expectedSubServices)
  assert.ok(reports.every((r) => r.parentFound))
})

test('importing again creates nothing and never duplicates rows or media', async () => {
  const reports = await importSubServices({ apply: true })
  assert.equal(reports.reduce((sum, r) => sum + r.createdSubServices + r.createdCategories + r.imagesCreated, 0), 0)
  assert.equal(reports.reduce((sum, r) => sum + r.existingSubServices, 0), expectedSubServices)
  const state = await counts()
  assert.equal(state.subServices, expectedSubServices)
  assert.equal(state.categories, 11)
  const duplicates = await db.mediaAsset.groupBy({ by: ['publicPath'], _count: { _all: true }, having: { publicPath: { _count: { gt: 1 } } } })
  assert.equal(duplicates.length, 0)
})

test('an admin edit to a sub-service survives a re-import', async () => {
  const row = await db.subService.findFirstOrThrow({ orderBy: { position: 'asc' }, select: { id: true, title: true } })
  try {
    await db.subService.update({ where: { id: row.id }, data: { title: 'Admin Edited Title' } })
    await importSubServices({ apply: true })
    const after = await db.subService.findUniqueOrThrow({ where: { id: row.id }, select: { title: true } })
    assert.equal(after.title, 'Admin Edited Title')
  } finally {
    await db.subService.update({ where: { id: row.id }, data: { title: row.title } })
  }
})
