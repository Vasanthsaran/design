import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { app } from '../src/app.ts'
import { db } from '../src/database/prisma-client.ts'
import fixture from '../prisma/services.json' with { type: 'json' }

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

test('health and the ordered public catalogue are served from PostgreSQL', async () => {
  const health = await fetch(`${base}/api/health`)
  assert.equal(health.status, 200)
  assert.equal(health.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await health.json(), { success: true, data: { status: 'ok' } })

  const catalogue = await fetch(`${base}/api/services`)
  assert.equal(catalogue.status, 200)
  assert.equal(catalogue.headers.get('cache-control'), 'no-store')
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
      imageUrl: `/service-photos/${service.id}.webp`,
      uncropped: service.uncropped ?? false,
    }
  })
  assert.deepEqual(await catalogue.json(), { success: true, data: expected })

  const { id, process, faqs, relatedSlugs } = fixture[0]
  const detail = await fetch(`${base}/api/services/${id}`)
  assert.equal(detail.status, 200)
  assert.equal(detail.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await detail.json(), {
    success: true,
    data: {
      ...expected[0], process, faqs,
      relatedServices: relatedSlugs.map((slug) => expected.find((entry) => entry.slug === slug)),
    },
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
    await response.body?.cancel()
  }
})
