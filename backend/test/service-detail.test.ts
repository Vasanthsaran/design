import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import pg from 'pg'
import { app } from '../src/app.ts'
import { db } from '../src/database/prisma-client.ts'

// Everything here uses its own rows, removed afterwards, so the seeded catalogue other tests read is unchanged.
const server = app.listen(0, '127.0.0.1')
const run = randomUUID().slice(0, 8)
const name = (label: string) => `detail-${label}-${run}`
const proxyHeaders = process.env.PAGES_PROXY_SECRET ? { 'X-Gharone-Proxy-Secret': process.env.PAGES_PROXY_SECRET } : {}
const ids = { main: randomUUID(), live: randomUUID(), second: randomUUID(), hidden: randomUUID(), archived: randomUUID() }
const assets = { stored: randomUUID(), stored2: randomUUID(), bundled: randomUUID() }
const projects = { b: randomUUID(), a: randomUUID(), first: randomUUID(), draft: randomUUID(), upcoming: randomUUID() }
const category = randomUUID()
let base: string

async function get(path: string) {
  const response = await fetch(base + path, { headers: proxyHeaders })
  const json = await response.json() as { data?: any }
  return { status: response.status, version: response.headers.get('x-cache-version'), data: json.data }
}

async function cleanUp() {
  await db.project.deleteMany({ where: { id: { in: Object.values(projects) } } })
  await db.service.deleteMany({ where: { id: { in: Object.values(ids) } } })
  await db.mediaAsset.deleteMany({ where: { id: { in: Object.values(assets) } } })
}

before(async () => {
  if (!server.listening) await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  base = `http://127.0.0.1:${address.port}`

  await db.mediaAsset.createMany({ data: [
    { id: assets.stored, objectKey: name('stored'), contentType: 'image/webp' },
    { id: assets.stored2, objectKey: name('stored2'), contentType: 'image/webp' },
    { id: assets.bundled, publicPath: `/${name('bundled')}.webp`, contentType: 'image/webp' },
  ] })
  const text = { summary: 'Summary', intro: 'Intro', items: ['One, "two"', 'మూడు'] }
  await db.service.createMany({ data: [
    { id: ids.live, slug: name('live'), title: 'Live', published: true, position: 902, seoIndexable: false, ...text },
    { id: ids.second, slug: name('second'), title: 'Second', published: true, position: 901, ...text },
    { id: ids.hidden, slug: name('hidden'), title: 'Hidden', published: false, ...text },
    // The database refuses a published archived service or a published upcoming project, so both are drafts here.
    { id: ids.archived, slug: name('archived'), title: 'Archived', published: false, archivedAt: new Date(), ...text },
    {
      id: ids.main, slug: name('main'), title: 'Main', published: true, position: 900, revision: 3, ...text,
      process: [['Step', 'Text']], faqs: [['Q?', 'A']], seoTitle: 'SEO title',
      // The chosen order is kept; itself, repeats, unpublished, archived and unknown services are left out.
      relatedSlugs: [name('live'), name('main'), name('hidden'), name('second'), name('archived'), name('live'), 'unknown-service'],
    },
  ] })
  await db.serviceMedia.createMany({ data: [
    { serviceId: ids.main, assetId: assets.stored2, position: 2, alt: 'Second photo' },
    { serviceId: ids.main, assetId: assets.bundled, position: 3, alt: 'Not a stored photo' },
    { serviceId: ids.main, assetId: assets.stored, position: 1, alt: 'First photo', caption: 'Caption' },
    { serviceId: ids.main, assetId: assets.bundled, position: 0, alt: 'Cover', uncropped: true },
    { serviceId: ids.live, assetId: assets.stored, position: 0, alt: 'Live cover' },
  ] })
  await db.subServiceCategory.create({ data: { id: category, serviceId: ids.main, name: 'Category', position: 0, assetId: assets.stored } })
  await db.subService.createMany({ data: [
    { id: randomUUID(), serviceId: ids.main, title: 'Later', description: 'D', alt: '', priceType: 'REQUEST', position: 1 },
    { id: randomUUID(), serviceId: ids.main, title: 'Earlier', description: 'D', alt: 'A', priceType: 'FROM', pricePaise: 12345,
      priceUnit: 'sq ft', position: 0, categoryId: category, assetId: assets.bundled },
  ] })
  await db.project.createMany({ data: [
    { id: projects.b, slug: name('b'), title: 'B', category: 'C', published: true, position: 5 },
    { id: projects.a, slug: name('a'), title: 'A', category: 'C', published: true, position: 5, description: 'Text' },
    { id: projects.first, slug: name('z'), title: 'Z', category: 'C', published: true, position: 1 },
    { id: projects.draft, slug: name('draft'), title: 'Draft', category: 'C', published: false },
    { id: projects.upcoming, slug: name('upcoming'), title: 'Upcoming', category: 'C', published: false, upcoming: true },
  ] })
  await db.projectService.createMany({ data: Object.values(projects).map((projectId) => ({ projectId, serviceId: ids.main })) })
  await db.projectMedia.create({ data: { projectId: projects.a, assetId: assets.stored, position: 0, alt: 'Project photo' } })
  await db.serviceTranslation.createMany({ data: [
    { serviceId: ids.main, locale: 'te', status: 'PUBLISHED', sourceRevision: 3, title: 'తెలుగు', summary: 'S', intro: 'I', items: ['అ'] },
    { serviceId: ids.main, locale: 'hi', status: 'PUBLISHED', sourceRevision: 2, title: 'पुराना', summary: 'S', intro: 'I', items: [] },
  ] })
})

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await cleanUp()
  await db.$disconnect()
})

test('an uncached service page needs two database statements: the version check and one read', async (t) => {
  await db.service.update({ where: { id: ids.main }, data: { position: 900 } }) // A write starts a new cache version.
  const statements = t.mock.method(pg.Client.prototype, 'query')
  assert.equal((await get(`/api/services/${name('main')}`)).status, 200)
  assert.equal(statements.mock.callCount(), 2)
  // The next read of the same version comes from memory and only checks the version.
  assert.equal((await get(`/api/services/${name('main')}`)).status, 200)
  assert.equal(statements.mock.callCount(), 3)
})

test('a service page keeps its complete public shape and ordering', async () => {
  const record = await db.service.findUniqueOrThrow({ where: { id: ids.main } })
  const { status, data } = await get(`/api/services/${name('main')}`)
  assert.equal(status, 200)
  const { subServices, subCategories, projects: shown, gallery, relatedServices, ...page } = data
  assert.deepEqual(page, {
    id: name('main'), serviceId: ids.main, slug: name('main'), title: 'Main', summary: 'Summary', intro: 'Intro',
    items: ['One, "two"', 'మూడు'], position: 900, published: true,
    createdAt: record.createdAt.toISOString(), updatedAt: record.updatedAt.toISOString(),
    imageUrl: `/${name('bundled')}.webp`, alt: 'Cover', uncropped: true,
    seo: { title: 'SEO title', description: null, indexable: true }, locales: ['te'],
    process: [['Step', 'Text']], faqs: [['Q?', 'A']],
  })
  assert.deepEqual(gallery, [
    { alt: 'First photo', caption: 'Caption', imageUrl: `/api/media/${assets.stored}` },
    { alt: 'Second photo', caption: null, imageUrl: `/api/media/${assets.stored2}` },
  ])
  assert.deepEqual(subCategories, [{ id: category, name: 'Category', imageUrl: `/api/media/${assets.stored}` }])
  assert.deepEqual(subServices.map(({ id, ...option }: { id: string }) => option), [
    { categoryId: category, title: 'Earlier', description: 'D', alt: 'A', priceType: 'FROM', pricePaise: 12345, priceUnit: 'sq ft', imageUrl: `/${name('bundled')}.webp` },
    { categoryId: null, title: 'Later', description: 'D', alt: '', priceType: 'REQUEST', pricePaise: null, priceUnit: null, imageUrl: null },
  ])
  // Position first, then slug. Drafts and upcoming projects are left out.
  assert.deepEqual(shown, [
    { id: projects.first, slug: name('z'), title: 'Z', category: 'C', description: null, photo: null },
    { id: projects.a, slug: name('a'), title: 'A', category: 'C', description: 'Text', photo: { imageUrl: `/api/media/${assets.stored}`, alt: 'Project photo' } },
    { id: projects.b, slug: name('b'), title: 'B', category: 'C', description: null, photo: null },
  ])
  // Each related card is the same object the catalogue lists.
  const { data: catalogue } = await get('/api/services')
  assert.deepEqual(relatedServices, [name('live'), name('second')].map((slug) => catalogue.find((item: { slug: string }) => item.slug === slug)))
})

test('only a published translation of the current revision is served', async () => {
  const telugu = await get(`/api/services/${name('main')}?locale=te`)
  assert.equal(telugu.status, 200)
  assert.equal(telugu.data.locale, 'te')
  assert.equal(telugu.data.title, 'తెలుగు')
  assert.deepEqual(telugu.data.items, ['అ'])
  assert.equal((await get(`/api/services/${name('main')}?locale=hi`)).status, 404)
})

test('unpublished, archived and unknown services are not served, and unpublishing takes effect on the next request', async () => {
  for (const slug of [name('hidden'), name('archived'), name('unknown')]) {
    assert.equal((await get(`/api/services/${slug}`)).status, 404, slug)
  }
  const before = await get(`/api/services/${name('main')}`)
  await db.service.update({ where: { id: ids.live }, data: { published: false } })
  const edited = await get(`/api/services/${name('main')}`)
  assert.notEqual(edited.version, before.version)
  assert.deepEqual(edited.data.relatedServices.map(({ slug }: { slug: string }) => slug), [name('second')])
  await db.service.update({ where: { id: ids.main }, data: { published: false } })
  assert.equal((await get(`/api/services/${name('main')}`)).status, 404)
})
