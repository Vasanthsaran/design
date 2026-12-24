import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { app } from '../src/app.ts'
import { adminOrigin } from '../src/config/env.ts'
import { db } from '../src/database/prisma-client.ts'

const server = app.listen(0, '127.0.0.1')
let base: string

before(async () => {
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  base = `http://127.0.0.1:${address.port}/api/admin`
})

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  await db.$disconnect()
})

const origin = adminOrigin ?? 'http://localhost:5173'

test('the SEO, translation and locality endpoints require an admin session', async () => {
  const id = randomUUID()
  for (const [path, method] of [
    ['seo', 'GET'],
    [`services/${id}/seo`, 'PUT'],
    [`services/${id}/translations/te`, 'GET'],
    [`services/${id}/translations/te`, 'PUT'],
    ['localities', 'POST'],
    [`localities/${id}`, 'PUT'],
  ]) {
    const response = await fetch(`${base}/${path}`, {
      method,
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : '{}',
    })
    assert.equal(response.status, 401, `${method} ${path}`)
  }
})

test('admin SEO flows validate input and enforce translation publishing rules', async (t) => {
  const { ADMIN_TEST_EMAIL: email, ADMIN_TEST_PASSWORD: password } = process.env
  if (!email || !password) {
    t.skip('Set ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD to run the admin SEO flow tests')
    return
  }
  const login = await fetch(`${base}/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  assert.equal(login.status, 200)
  const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]
  const call = (path: string, init: { method?: string; body?: unknown } = {}) => fetch(`${base}/${path}`, {
    method: init.method ?? 'GET',
    headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })

  const list = await (await call('seo')).json() as { data: { locales: string[]; services: { id: string; slug: string; seoIndexable: boolean; targetPhrases: string[] }[]; localities: unknown[] } }
  assert.deepEqual(list.data.locales, ['te', 'hi'])
  const electrical = list.data.services.find((service) => service.slug === 'electrical')
  assert.ok(electrical, 'the seeded electrical service is listed')
  const original = { seoTitle: null, seoDescription: null, seoIndexable: electrical.seoIndexable, targetPhrases: electrical.targetPhrases }
  // Snapshot the seeded Telugu draft so the test can put it back exactly as it was.
  const seededTranslation = await db.serviceTranslation.findUnique({ where: { serviceId_locale: { serviceId: electrical.id, locale: 'te' } } })

  try {
    // Overrides: accepted, duplicates rejected, and nothing else changes.
    const duplicate = await call(`services/${electrical.id}/seo`, { method: 'PUT', body: { seoTitle: null, seoDescription: null, seoIndexable: true, targetPhrases: ['wiring', 'Wiring'] } })
    assert.equal(duplicate.status, 400)
    const saved = await call(`services/${electrical.id}/seo`, { method: 'PUT', body: { seoTitle: 'Electrical work in Visakhapatnam | Ghar One', seoDescription: null, seoIndexable: true, targetPhrases: ['electrician visakhapatnam'] } })
    assert.equal(saved.status, 200)
    const row = await db.service.findUniqueOrThrow({ where: { id: electrical.id }, select: { seoTitle: true, revision: true } })
    assert.equal(row.seoTitle, 'Electrical work in Visakhapatnam | Ghar One')

    // A translation cannot be published until every section is translated. The seeded draft has three steps.
    const incomplete = await call(`services/${electrical.id}/translations/te`, {
      method: 'PUT',
      body: { status: 'PUBLISHED', title: 'ఎలక్ట్రికల్', summary: 'సారాంశం', intro: 'పరిచయం', items: ['వైరింగ్'], process: [['దశ', 'వివరం']], faqs: [['ప్రశ్న', 'జవాబు']], subServices: {}, seoTitle: null, seoDescription: null },
    })
    assert.equal(incomplete.status, 400)
    assert.equal((await incomplete.json() as { error?: { code?: string } }).error?.code, 'TRANSLATION_INCOMPLETE')

    // A complete draft is saved for review and is not public.
    const draft = await call(`services/${electrical.id}/translations/te`, {
      method: 'PUT',
      body: { status: 'DRAFT', title: 'ఎలక్ట్రికల్', summary: 'సారాంశం', intro: 'పరిచయం', items: ['వైరింగ్'], process: [['దశ 1', 'వివరం'], ['దశ 2', 'వివరం'], ['దశ 3', 'వివరం']], faqs: [['ప్రశ్న', 'జవాబు'], ['ప్రశ్న 2', 'జవాబు 2']], subServices: {}, seoTitle: null, seoDescription: null },
    })
    assert.equal(draft.status, 200)
    const publicBefore = await fetch(`http://127.0.0.1:${(server.address() as { port: number }).port}/api/services/electrical?locale=te`)
    assert.equal(publicBefore.status, 404, 'a draft translation is not served')

    // Locality management: invalid slugs are rejected; a valid one is created and can be archived by deactivating it.
    const badSlug = await call('localities', { method: 'POST', body: { slug: 'Not A Slug', name: 'Test', nameTe: null, nameHi: null, priority: 5, active: true } })
    assert.equal(badSlug.status, 400)
    const slug = `test-locality-${Date.now()}`
    const created = await call('localities', { method: 'POST', body: { slug, name: 'Test Locality', nameTe: null, nameHi: null, priority: 999, active: true } })
    assert.equal(created.status, 200)
    const locality = await db.locality.findUniqueOrThrow({ where: { slug } })
    const archived = await call(`localities/${locality.id}`, { method: 'PUT', body: { active: false } })
    assert.equal(archived.status, 200)
    assert.equal((await db.locality.findUniqueOrThrow({ where: { slug } })).active, false)

    // The audit trail records each change.
    const audit = await db.adminActivity.findMany({ where: { subject: { in: ['electrical', 'electrical (te)', slug] } }, select: { action: true } })
    assert.ok(audit.some((entry) => entry.action === 'Updated search settings'))
    assert.ok(audit.some((entry) => entry.action === 'Saved te translation draft'))
    assert.ok(audit.some((entry) => entry.action === 'Added locality'))
  } finally {
    // Restore the seeded service and its Telugu draft exactly, so other tests see the original data.
    await db.service.update({ where: { id: electrical.id }, data: original })
    if (seededTranslation) {
      const { id: _id, serviceId: _serviceId, updatedAt: _updatedAt, ...fields } = seededTranslation
      await db.serviceTranslation.update({ where: { id: seededTranslation.id }, data: fields })
    } else {
      await db.serviceTranslation.deleteMany({ where: { serviceId: electrical.id, locale: 'te' } })
    }
  }
})
