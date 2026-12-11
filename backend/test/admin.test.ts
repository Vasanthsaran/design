import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { app } from '../src/app.ts'
import { db } from '../src/database/prisma-client.ts'

test('admin endpoints require a live session and writes require the workspace origin', async (t) => {
  const { ADMIN_TEST_EMAIL: email, ADMIN_TEST_PASSWORD: password } = process.env
  assert.ok(email && password, 'Provision a test admin and set ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD')
  const origin = process.env.ADMIN_ORIGIN ?? 'http://localhost:5173'
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await db.$disconnect()
  })

  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}/api/admin`
  const signIn = (clientOrigin: string, suppliedPassword: string) => fetch(`${base}/login`, {
    method: 'POST',
    headers: { Origin: clientOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: suppliedPassword }),
  })

  for (const endpoint of ['session', 'dashboard', 'projects', 'services', 'media', 'enquiries', 'settings']) {
    const response = await fetch(`${base}/${endpoint}`)
    assert.equal(response.status, 401, endpoint)
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }
  const anonymousWrite = await fetch(`${base}/projects`, { method: 'POST', headers: { Origin: origin } })
  assert.equal(anonymousWrite.status, 401)
  assert.equal((await fetch(`${base}/services`, { method: 'POST', headers: { Origin: origin } })).status, 401)
  for (const [path, method] of [['services/order', 'PUT'], [`services/${randomUUID()}/status`, 'PATCH']]) {
    assert.equal((await fetch(`${base}/${path}`, { method, headers: { Origin: origin } })).status, 401)
  }
  assert.equal((await signIn('https://untrusted.invalid', password)).status, 403)
  assert.equal((await signIn(origin, password + 'wrong')).status, 401)

  const response = await signIn(origin, password)
  assert.equal(response.status, 200)
  assert.equal((await response.json()).data.role, 'SUPER_ADMIN')
  const setCookie = response.headers.get('set-cookie')
  assert.ok(setCookie)
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=Strict/i)
  if (origin.startsWith('https:')) assert.match(setCookie, /(?:^__Host-.*; Secure;|; Secure$)/i)
  const cookie = setCookie.split(';')[0]
  const dashboard = await fetch(`${base}/dashboard`, { headers: { Cookie: cookie } })
  const { data } = await dashboard.json()
  assert.equal(dashboard.status, 200)
  assert.equal(data.totalProjects, await db.project.count())
  assert.equal(data.activeServices, await db.service.count({ where: { published: true } }))
  assert.equal(data.totalProjects, data.publishedProjects + data.draftProjects + data.upcomingProjects)
  assert.ok(data.recentActivity.some((event: { action: string }) => event.action === 'Signed in'))

  const slug = `service-test-${randomUUID()}`
  const hiddenSlug = `${slug}-hidden`
  const related = await db.service.findFirstOrThrow({ where: { published: true } })
  const payload = {
    slug, title: 'Test service', summary: 'Short description', intro: 'Detailed description',
    items: ['Offering'], position: 3, published: false,
    process: [['Review', 'Review the brief']], faqs: [['When?', 'After review']],
    relatedSlugs: [hiddenSlug, related.slug, slug],
    cover: null,
  }
  const saveService = (values: object, id?: string, clientOrigin = origin) => fetch(
    `${base}/services${id ? '/' + id : ''}`,
    { method: id ? 'PUT' : 'POST', headers: { Cookie: cookie, Origin: clientOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(values) },
  )
  const write = (path: string, method: string, values: object, clientOrigin = origin) => fetch(base + path, {
    method, headers: { Cookie: cookie, Origin: clientOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(values),
  })
  const list = async () => (await (await fetch(`${base}/services`, { headers: { Cookie: cookie } })).json()).data as
    Awaited<ReturnType<typeof db.service.findMany>>
  const original = await list()
  const publicCatalogue = base.replace(/\/admin$/, '') + '/services'
  const bySlug = `${publicCatalogue}/${slug}`
  const asset = await db.mediaAsset.findFirstOrThrow({ where: { publicPath: { not: null } } })
  const cover = { assetId: asset.id, alt: 'Example cover', uncropped: true }
  try {
    assert.equal((await saveService(payload, undefined, 'https://untrusted.invalid')).status, 403)
    assert.equal((await saveService({ ...payload, process: [['Missing description']] })).status, 400)
    assert.equal((await saveService({ ...payload, faqs: [['Question', '   ']] })).status, 400)
    assert.equal((await saveService({ ...payload, position: -1 })).status, 400)
    const badCover = await saveService({ ...payload, cover: { ...cover, assetId: randomUUID() } })
    assert.equal(badCover.status, 400)
    assert.equal((await badCover.json()).error.code, 'INVALID_REFERENCE')

    const created = await saveService({ ...payload, cover })
    assert.equal(created.status, 200)
    const { data: service } = await created.json()
    assert.equal((await saveService({ ...payload, slug: hiddenSlug })).status, 200)
    assert.equal((await saveService(payload)).status, 409)
    assert.equal((await fetch(bySlug)).status, 404)
    assert.equal((await list()).find(({ id }) => id === service.id)?.published, false)

    const { process, faqs, ...legacyPayload } = payload
    assert.equal((await saveService({ ...legacyPayload, published: true, cover }, service.id)).status, 200)
    const detail = await fetch(bySlug)
    assert.equal(detail.status, 200)
    const published = (await detail.json()).data
    assert.equal(published.serviceId, service.id)
    assert.equal(published.imageUrl, asset.publicPath)
    assert.deepEqual(published.process, process)
    assert.deepEqual(published.faqs, faqs)
    assert.deepEqual(published.relatedServices.map((entry: { slug: string }) => entry.slug), [related.slug])

    const publishedRecord = (await list()).find(({ id }) => id === service.id)!
    const revision = publishedRecord.revision
    assert.equal((await saveService({ ...payload, slug: slug + '-new' }, service.id)).status, 400)
    assert.equal((await saveService({ ...payload, published: true, intro: '' }, service.id)).status, 400)

    const edits = { ...payload, title: 'Renamed service', items: ['Second offering', 'Offering'], cover: null }
    assert.equal((await saveService({ ...edits, saveDraft: true, revision }, service.id)).status, 200)
    const pending = (await list()).find(({ id }) => id === service.id)!
    assert.equal(pending.published, true)
    assert.equal((pending.draft as { title: string }).title, edits.title)
    assert.deepEqual((await (await fetch(bySlug)).json()).data, published)
    assert.equal((await saveService({ ...edits, published: true, revision }, service.id)).status, 409)
    assert.equal((await saveService({ ...edits, published: true, revision: pending.revision }, service.id)).status, 200)
    const renamed = (await (await fetch(bySlug)).json()).data
    assert.equal(renamed.title, edits.title)
    assert.equal(renamed.slug, slug)
    assert.equal(renamed.imageUrl, null)
    assert.deepEqual(renamed.items, edits.items)

    const previousIds = (await list()).filter((entry) => !entry.archivedAt).map(({ id }) => id)
    const ids = [service.id, ...previousIds.filter((id) => id !== service.id)]
    assert.equal((await write('/services/order', 'PUT', { ids: [...ids, service.id], previousIds })).status, 400)
    assert.equal((await write('/services/order', 'PUT', { ids, previousIds })).status, 200)
    assert.equal((await write('/services/order', 'PUT', { ids, previousIds })).status, 409)
    const catalogue = (await (await fetch(publicCatalogue)).json()).data
    assert.equal(catalogue[0].serviceId, service.id)

    const statusPath = `/services/${service.id}/status`
    const current = () => db.service.findUniqueOrThrow({ where: { id: service.id } })
    const status = async (action: string, clientOrigin = origin) => write(
      statusPath, 'PATCH', { action, revision: (await current()).revision }, clientOrigin,
    )
    assert.equal((await status('archive', 'https://untrusted.invalid')).status, 403)
    assert.equal((await status('unpublish')).status, 200)
    assert.equal((await fetch(bySlug)).status, 404)
    assert.equal((await saveService({ ...payload, published: true, cover }, service.id)).status, 200)
    assert.equal((await status('archive')).status, 200)
    assert.equal((await fetch(bySlug)).status, 404)
    assert.equal((await current()).slug, slug)
    assert.equal(await db.serviceMedia.count({ where: { serviceId: service.id } }), 1)
    assert.equal((await saveService({ ...edits, published: true }, service.id)).status, 409)
    assert.equal((await saveService(payload)).status, 409)
    assert.equal((await status('restore')).status, 200)
    assert.equal((await current()).archivedAt, null)
    assert.equal((await fetch(bySlug)).status, 404)
  } finally {
    await db.service.deleteMany({ where: { slug: { in: [slug, hiddenSlug] } } })
    await db.$transaction(original.map(({ id, position, revision, updatedAt }) =>
      db.service.update({ where: { id }, data: { position, revision, updatedAt } })))
  }

  const logout = (clientOrigin: string) => fetch(`${base}/logout`, {
    method: 'POST', headers: { Origin: clientOrigin, Cookie: cookie },
  })
  assert.equal((await logout('https://untrusted.invalid')).status, 403)
  assert.equal((await logout(origin)).status, 200)
  assert.equal((await fetch(`${base}/session`, { headers: { Cookie: cookie } })).status, 401)
})
