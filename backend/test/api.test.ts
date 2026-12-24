import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request } from 'node:http'
import { after, before, test } from 'node:test'
import { app } from '../src/app.ts'
import { env } from '../src/config/env.ts'
import { db } from '../src/database/prisma-client.ts'
import fixture from '../prisma/services.json' with { type: 'json' }
import notice from '../prisma/enquiry-notice.json' with { type: 'json' }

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

test('APP_ORIGIN selects the browser host and authorizes admin writes', { skip: !env.APP_ORIGIN }, async () => {
  const canonical = env.APP_ORIGIN
  assert.ok(canonical)
  for (const path of ['/', '/services/interior-designs?ref=direct']) {
    const response = await fetch(base + path, {
      redirect: 'manual', headers: { 'X-Forwarded-Host': new URL(canonical).host },
    })
    assert.equal(response.status, 307)
    assert.equal(response.headers.get('location'), canonical + path)
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }
  const location = await new Promise<string | undefined>((resolve, reject) => {
    const head = request(base + '/', { headers: { Host: new URL(canonical).host }, method: 'HEAD' }, (response) => {
      response.resume()
      resolve(response.headers.location)
    })
    head.on('error', reject).end()
  })
  assert.equal(location, undefined)
  const login = (origin: string) => fetch(`${base}/api/admin/login`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}', redirect: 'manual',
  })
  assert.equal((await login(canonical)).status, 400)
  const unsupported = await fetch(`${base}/api/admin/login`, {
    method: 'POST', headers: { Origin: canonical, 'Content-Type': 'application/json; charset=iso-8859-1' }, body: '{}',
  })
  assert.equal(unsupported.status, 415)
  assert.equal((await unsupported.json()).error.code, 'INVALID_REQUEST')
  assert.equal((await login(env.ADMIN_ORIGIN && env.ADMIN_ORIGIN !== canonical ? env.ADMIN_ORIGIN : 'https://alternate.example')).status, 403)
})

test('obsolete admin pages return 404 without redirecting', async () => {
  for (const path of ['/admin', '/admin/', '/admin.html', '/admin/dashboard', '/admin.html#services',
    '/workspace', '/workspace/', '/workspace/old/index.html']) {
    const response = await fetch(base + path, { redirect: 'manual' })
    assert.equal(response.status, 404, path)
    assert.match(await response.text(), /Page not found/i)
  }
})

test('health and the ordered public catalogue are served from PostgreSQL', async () => {
  const health = await fetch(`${base}/api/health`)
  assert.equal(health.status, 200)
  assert.equal(health.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await health.json(), { success: true, data: { status: 'ok' } })

  const catalogue = await fetch(`${base}/api/services`)
  assert.equal(catalogue.status, 200)
  assert.equal(catalogue.headers.get('cache-control'), 'private, no-cache')
  const version = await fetch(`${base}/api/cache-version`)
  assert.equal(version.headers.get('cache-control'), 'no-store')
  assert.equal((await version.json()).data, catalogue.headers.get('x-cache-version'))
  const records = await db.service.findMany({ orderBy: { position: 'asc' } })
  const expected = fixture.map(({ process, faqs, relatedSlugs, ...service }, position) => {
    const record = records[position]
    return {
      ...service,
      slug: service.id,
      serviceId: record.id,
      published: true,
      position,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
      imageUrl: `/service-photos/premium-${service.id}.webp`,
      uncropped: service.uncropped ?? false,
      // SEO overrides are additive; no translations are published in the seed, so no locales are advertised.
      seo: { title: null, description: null, indexable: true },
      locales: [],
    }
  })
  assert.deepEqual(await catalogue.json(), { success: true, data: expected })

  const { id, process, faqs, relatedSlugs } = fixture[0]
  const detail = await fetch(`${base}/api/services/${id}`)
  assert.equal(detail.status, 200)
  assert.equal(detail.headers.get('cache-control'), 'private, no-cache')
  assert.equal(detail.headers.get('x-cache-version'), catalogue.headers.get('x-cache-version'))
  const tag = detail.headers.get('etag')
  assert.ok(tag)
  assert.equal((await fetch(`${base}/api/services/${id}`, { headers: { 'If-None-Match': tag, 'Cache-Control': 'max-age=0' } })).status, 304)
  const { data: { subServices, subCategories, ...page } } = await detail.json()
  // The seed adds the Construction sub-services in their catalogue order, without categories.
  assert.deepEqual(subCategories, [])
  assert.deepEqual(subServices.map(({ title }: { title: string }) => title),
    ['Residential', 'Commercial', 'Steel Structures', 'Warehouse', 'Canopy'])
  assert.equal(subServices[0].imageUrl, '/sub-service-photos/01-construction/01-residential.webp')
  assert.deepEqual(page, {
    ...expected[0], process, faqs,
    gallery: [], projects: [],
    relatedServices: relatedSlugs.map((slug) => expected.find((entry) => entry.slug === slug)),
  })
})

test('validation and missing resources share the error envelope', async () => {
  for (const [path, status, code] of [
    ['/api/services/Invalid%20Slug', 400, 'INVALID_REQUEST'],
    ['/api/services/%ZZ', 400, 'INVALID_REQUEST'],
    ['/api/services/missing-service', 404, 'SERVICE_NOT_FOUND'],
    ['/api/missing', 404, 'NOT_FOUND'],
  ] as const) {
    const response = await fetch(base + path)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.match(response.headers.get('content-type') ?? '', /^application\/json/)
    const body = await response.json()
    assert.equal(body.success, false)
    assert.equal(body.error.code, code)
    assert.ok(body.error.requestId)
    assert.equal(body.error.requestId, response.headers.get('x-request-id'))
  }
})

test('a deployed frontend origin is allowed without credentialed CORS', async () => {
  const allowed = process.env.FRONTEND_ORIGIN
  if (!allowed) return
  for (const origin of [allowed, 'https://unlisted.invalid']) {
    const response = await fetch(`${base}/api/services`, { headers: { Origin: origin } })
    assert.equal(response.headers.get('access-control-allow-origin'), origin === allowed ? allowed : null)
    assert.equal(response.headers.get('access-control-allow-credentials'), null)
    if (origin === allowed) assert.match(response.headers.get('access-control-expose-headers') ?? '', /x-cache-version/i)
    await response.body?.cancel()
    const preflight = await fetch(`${base}/api/services/${fixture[0].id}/enquiries`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    })
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin === allowed ? allowed : null)
    assert.equal(preflight.headers.get('access-control-allow-methods'), 'POST')
    assert.equal(preflight.headers.get('access-control-allow-credentials'), null)
  }
})

test('service enquiries validate input, store one receipt across retries and limit abuse', async (t) => {
  const service = await db.service.findUniqueOrThrow({ where: { slug: fixture[0].id } })
  const archived = await db.service.create({
    data: { slug: `enquiry-test-${randomUUID()}`, title: 'Archived service', summary: '', intro: '', items: [], archivedAt: new Date() },
  })
  const submissionId = randomUUID()
  const emailSubmissionId = randomUUID()
  t.after(async () => {
    await db.enquiry.deleteMany({ where: { submissionId: { in: [submissionId, emailSubmissionId] } } })
    await db.service.delete({ where: { id: archived.id } })
    await db.enquiryRateLimit.deleteMany()
  })
  await db.enquiryRateLimit.deleteMany()
  const data = { submissionId, name: '  Sample Customer  ', phone: '+91 90000 00000', message: 'Interior design for one room.', replyConsent: notice.version }
  const path = (slug = service.slug) => `${base}/api/services/${slug}/enquiries`
  const post = (body: object, slug?: string) => fetch(path(slug), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  assert.equal((await fetch(path(), { method: 'POST', body: 'name=Test' })).status, 415)
  for (const invalid of [
    { replyConsent: undefined }, { replyConsent: 'older-notice' }, { phone: undefined },
    { email: 'test@example.test' }, { phone: '000' }, { message: 'a'.repeat(1001) },
    { location: 'Unneeded address' }, { website: 'https://spam.invalid' },
  ]) {
    assert.equal((await post({ ...data, ...invalid })).status, 400)
  }
  assert.equal(await db.enquiry.count({ where: { submissionId } }), 0)
  await db.enquiryRateLimit.deleteMany()
  const receipts = await Promise.all([post(data), post(data)])
  assert.deepEqual(receipts.map(({ status }) => status).sort(), [200, 201])
  for (const receipt of receipts) {
    assert.equal(receipt.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await receipt.json(), { success: true, data: null })
  }
  const saved = await db.enquiry.findUniqueOrThrow({ where: { submissionId } })
  assert.equal(saved.serviceId, service.id)
  assert.equal(saved.name, 'Sample Customer')
  assert.equal(saved.location, null)
  assert.equal(saved.email, null)
  assert.equal(saved.phone, data.phone)
  assert.equal(saved.status, 'NEW')
  assert.equal(saved.consentPurpose, notice.purpose)
  assert.equal(saved.consentNoticeVersion, notice.version)
  assert.ok(saved.consentAt)
  assert.equal((await post(data)).status, 200)
  assert.deepEqual((await db.enquiry.findUniqueOrThrow({ where: { submissionId } })).consentAt, saved.consentAt)
  assert.equal((await post({ ...data, submissionId: emailSubmissionId, name: undefined, phone: undefined, email: 'fixture@example.test' })).status, 201)
  const emailOnly = await db.enquiry.findUniqueOrThrow({ where: { submissionId: emailSubmissionId } })
  assert.equal(emailOnly.phone, null)
  assert.equal(emailOnly.email, 'fixture@example.test')
  assert.equal(emailOnly.name, null)
  assert.equal((await post({ ...data, message: 'Different enquiry' })).status, 409)
  assert.equal((await post({ ...data, submissionId: randomUUID() }, 'missing-service')).status, 404)
  assert.equal((await post({ ...data, submissionId: randomUUID() }, archived.slug)).status, 404)
  assert.equal((await post({ ...data, message: 'a'.repeat(17000) })).status, 413)
  const limited = await post(data)
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get('retry-after')) > 0)
  assert.equal(await db.enquiry.count({ where: { submissionId } }), 1)
  assert.equal((await fetch(path())).status, 404)
  await db.enquiryRateLimit.deleteMany()
  assert.equal((await post({ ...data, name: ' ' })).status, 400)
  assert.equal((await post({ ...data, name: 'Different Customer' })).status, 409)
})

test('public catalogue returns only requested lists and preserves revalidation', async () => {
  const read = (path: string, headers?: HeadersInit) => fetch(base + '/api/' + path, { headers })
  const [oldServices, oldProjects] = await Promise.all([
    read('services').then((response) => response.json()),
    read('projects').then((response) => response.json()),
  ])
  const path = 'catalogue?include=projects,services'
  const combined = await read(path, env.FRONTEND_ORIGIN ? { Origin: env.FRONTEND_ORIGIN } : undefined)
  assert.equal(combined.status, 200)
  assert.equal(combined.headers.get('cache-control'), 'private, no-cache')
  const version = combined.headers.get('x-cache-version')
  assert.ok(version)
  if (env.FRONTEND_ORIGIN) assert.equal(combined.headers.get('access-control-allow-origin'), env.FRONTEND_ORIGIN)
  assert.deepEqual((await combined.json()).data, { services: oldServices.data, projects: oldProjects.data })
  const etag = combined.headers.get('etag')
  assert.ok(etag)
  const unchanged = await read(path, { 'If-None-Match': etag, 'Cache-Control': 'max-age=0' })
  assert.equal(unchanged.status, 304)
  assert.equal(unchanged.headers.get('x-cache-version'), version)

  for (const [list, data] of [['services', oldServices.data], ['projects', oldProjects.data]]) {
    const single = await read('catalogue?include=' + list)
    assert.equal(single.status, 200)
    assert.deepEqual((await single.json()).data, { [list]: data })
  }
  for (const query of ['', '?include=', '?include=admin', '?include=services,services', '?include=services&include=projects']) {
    const invalid = await read('catalogue' + query)
    assert.equal(invalid.status, 400, query)
    assert.equal(invalid.headers.get('cache-control'), 'no-store')
  }
})
