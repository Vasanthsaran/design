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
  const expected = fixture.map((service) => ({
    ...service,
    imageUrl: `/service-photos/${service.id}.webp`,
    uncropped: service.uncropped ?? false,
  }))
  assert.deepEqual(await catalogue.json(), { success: true, data: expected })

  const detail = await fetch(`${base}/api/services/${fixture.at(-1)?.id}`)
  assert.equal(detail.status, 200)
  assert.deepEqual(await detail.json(), { success: true, data: expected.at(-1) })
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
