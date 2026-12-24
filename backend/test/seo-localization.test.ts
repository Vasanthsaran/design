import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { app } from '../src/app.ts'
import { db } from '../src/database/prisma-client.ts'

const server = app.listen(0, '127.0.0.1')
let base: string

before(async () => {
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  base = `http://127.0.0.1:${address.port}`
})

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await db.$disconnect()
})

const slug = 'electrical'

// Requests behave like the Pages proxy: when a proxy secret is configured, it must be sent.
const proxyHeaders = process.env.PAGES_PROXY_SECRET ? { 'X-Gharone-Proxy-Secret': process.env.PAGES_PROXY_SECRET } : {}

async function getJson(path: string) {
  const response = await fetch(base + path, { headers: proxyHeaders })
  const json = await response.json() as { success?: boolean; data?: Record<string, any> }
  return { status: response.status, body: json.data ?? {} }
}

async function serviceId() {
  const service = await db.service.findUniqueOrThrow({ where: { slug }, select: { id: true, revision: true } })
  return service
}

// Restores a translation row to the seeded draft state after a test changes it.
async function setTranslation(locale: 'te' | 'hi', change: { status: 'DRAFT' | 'PUBLISHED'; sourceRevision?: number }) {
  const service = await serviceId()
  await db.serviceTranslation.update({
    where: { serviceId_locale: { serviceId: service.id, locale } },
    data: { status: change.status, sourceRevision: change.sourceRevision ?? service.revision, publishedAt: change.status === 'PUBLISHED' ? new Date() : null },
  })
}

test('a draft translation is never served; the English page is unaffected', async () => {
  await setTranslation('te', { status: 'DRAFT' })
  const localized = await getJson(`/api/services/${slug}?locale=te`)
  assert.equal(localized.status, 404)
  const english = await getJson(`/api/services/${slug}`)
  assert.equal(english.status, 200)
  assert.equal(english.body.title, 'Electrical')
  assert.deepEqual(english.body.locales, [])
})

test('a published translation is served only while it matches the current English revision', async () => {
  const service = await serviceId()
  await setTranslation('te', { status: 'PUBLISHED' })
  const current = await getJson(`/api/services/${slug}?locale=te`)
  assert.equal(current.status, 200)
  assert.equal(current.body.locale, 'te')
  assert.equal(current.body.title, 'ఎలక్ట్రికల్')
  assert.deepEqual(current.body.locales, ['te'])

  // An English edit bumps the revision, so the older translation must be hidden until it is reviewed again.
  await setTranslation('te', { status: 'PUBLISHED', sourceRevision: service.revision - 1 })
  const stale = await getJson(`/api/services/${slug}?locale=te`)
  assert.equal(stale.status, 404)
  const english = await getJson(`/api/services/${slug}`)
  assert.deepEqual(english.body.locales, [])
  await setTranslation('te', { status: 'DRAFT' })
})

test('an unsupported locale is rejected before any lookup', async () => {
  const response = await getJson(`/api/services/${slug}?locale=fr`)
  assert.equal(response.status, 400)
})

test('localities are returned active and ordered by distance priority', async () => {
  const { status, body } = await getJson('/api/localities')
  assert.equal(status, 200)
  const items = body as unknown as { slug: string; priority: number; nameTe: string | null }[]
  assert.equal(items.length, 32)
  const priorities = items.map((item) => item.priority)
  assert.deepEqual(priorities, [...priorities].sort((a, b) => a - b))
  assert.equal(items[0].slug, 'chinna-waltair')
})

test('public settings never publish a physical address', async () => {
  const original = await db.businessSettings.findUnique({ where: { id: 1 } })
  try {
    await db.businessSettings.upsert({
      where: { id: 1 },
      update: { businessName: 'Ghar One', address: '1 Test Street, Ahmedabad', legalName: 'Ghar One', contactEmail: 'owner@example.com' },
      create: { id: 1, businessName: 'Ghar One', address: '1 Test Street, Ahmedabad', legalName: 'Ghar One', contactEmail: 'owner@example.com' },
    })
    const { body } = await getJson('/api/settings')
    assert.equal(body.businessName, 'Ghar One')
    assert.equal(body.address, null)
  } finally {
    // Put back exactly what was there. With no settings row before the test, remove the row the test created.
    if (original) {
      const { id: _id, ...fields } = original
      await db.businessSettings.update({ where: { id: 1 }, data: fields })
    } else {
      await db.businessSettings.deleteMany({ where: { id: 1 } })
    }
  }
})
