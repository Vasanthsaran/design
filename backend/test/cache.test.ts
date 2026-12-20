import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Response } from 'express'
import { db } from '../src/database/prisma-client.ts'
import { cachedData } from '../src/services/cache.ts'

test('cached reads share a version lookup per response and check again for a new response', async (t) => {
  let version = 'first'
  const lookup = t.mock.fn(async () => ({ public: version, admin: version }))
  const original = db.cacheVersion
  Object.defineProperty(db, 'cacheVersion', { configurable: true, value: { findUniqueOrThrow: lookup } })
  t.after(() => Object.defineProperty(db, 'cacheVersion', { configurable: true, value: original }))
  const response = () => ({ set() {} }) as unknown as Response
  const first = response()
  const load = t.mock.fn(async () => version)

  assert.equal(await cachedData(first, 'admin', 'test:asset', load), 'first')
  assert.equal(await cachedData(first, 'admin', 'test:image', load), 'first')
  assert.equal(lookup.mock.callCount(), 1)

  assert.equal(await cachedData(response(), 'admin', 'test:asset', load), 'first')
  assert.equal(lookup.mock.callCount(), 2)
  assert.equal(load.mock.callCount(), 2)

  version = 'second'
  assert.equal(await cachedData(response(), 'admin', 'test:asset', load), 'second')
  assert.equal(lookup.mock.callCount(), 3)
  assert.equal(load.mock.callCount(), 3)
})
