import assert from 'node:assert/strict'
import { test } from 'node:test'
import { db } from '../src/database/prisma-client.ts'
import { HttpError } from '../src/middleware/http.ts'
import { loginBucket, sessionHash, signIn } from '../src/services/admin-sessions.ts'

const { ADMIN_TEST_EMAIL: email = '', ADMIN_TEST_PASSWORD: password = '' } = process.env
const clientA = '203.0.113.10'
const clientB = '198.51.100.20'
const buckets = [loginBucket(clientA), loginBucket(clientB)]

type Outcome = { status: 401 } | { retry: number } | { signedIn: true }

async function attempt(client: string, suppliedPassword: string): Promise<Outcome> {
  try {
    const result = await signIn(email, suppliedPassword, undefined, client)
    if ('retry' in result) return { retry: result.retry }
    await db.adminSession.deleteMany({ where: { tokenHash: sessionHash(result.token) } })
    return { signedIn: true }
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) return { status: 401 }
    throw error
  }
}

// Let the client's penalty pass without waiting for real time. The failure count is kept,
// because it was last set moments ago.
async function expireBlock(client: string) {
  await db.adminLoginLimit.updateMany({ where: { id: loginBucket(client) }, data: { windowEndsAt: new Date(Date.now() - 1000) } })
}

// Keep the client's penalty active while the test checks other behaviour. Scrypt checks take
// real time, so a short delay could expire between steps.
async function pinBlock(client: string) {
  await db.adminLoginLimit.updateMany({ where: { id: loginBucket(client) }, data: { windowEndsAt: new Date(Date.now() + 60_000) } })
}

// Seconds from now until the client's penalty ends, read from the stored row.
async function secondsUntilPenaltyEnds(client: string) {
  const row = await db.adminLoginLimit.findUniqueOrThrow({ where: { id: loginBucket(client) } })
  return (row.windowEndsAt.getTime() - Date.now()) / 1000
}

test.before(() => {
  assert.ok(email && password, 'Set ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD to run the login limit tests')
})

test.beforeEach(async () => {
  await db.adminLoginLimit.deleteMany({ where: { id: { in: buckets } } })
})

test.after(async () => {
  await db.adminLoginLimit.deleteMany({ where: { id: { in: buckets } } })
})

test('a client that keeps failing is delayed, and the delay grows', async () => {
  for (let i = 0; i < 2; i++) assert.deepEqual(await attempt(clientA, password + 'x'), { status: 401 })
  // The third failure starts a 2 second delay.
  assert.deepEqual(await attempt(clientA, password + 'x'), { status: 401 })
  const afterThird = await secondsUntilPenaltyEnds(clientA)
  assert.ok(afterThird > 0 && afterThird <= 2.5, `third failure delay was ${afterThird}s`)

  await expireBlock(clientA)
  // The fourth failure doubles the delay to 4 seconds.
  assert.deepEqual(await attempt(clientA, password + 'x'), { status: 401 })
  const afterFourth = await secondsUntilPenaltyEnds(clientA)
  assert.ok(afterFourth > 2.5 && afterFourth <= 4.5, `fourth failure delay was ${afterFourth}s`)

  await expireBlock(clientA)
  assert.deepEqual(await attempt(clientA, password + 'x'), { status: 401 })
  const afterFifth = await secondsUntilPenaltyEnds(clientA)
  assert.ok(afterFifth > 4.5 && afterFifth <= 8.5, `fifth failure delay was ${afterFifth}s`)
})

test('a delayed client cannot sign in even with the correct password', async () => {
  for (let i = 0; i < 3; i++) await attempt(clientA, password + 'x')
  await pinBlock(clientA)
  const outcome = await attempt(clientA, password)
  assert.ok('retry' in outcome, 'the correct password is still refused during the delay')
})

test('one client being delayed does not lock out the owner for other clients', async () => {
  for (let i = 0; i < 4; i++) await attempt(clientA, password + 'x')
  await pinBlock(clientA)
  assert.ok('retry' in await attempt(clientA, password))
  assert.deepEqual(await attempt(clientB, password), { signedIn: true })
})

test('a successful sign in clears the failures recorded for that client', async () => {
  await attempt(clientA, password + 'x')
  await attempt(clientA, password + 'x')
  assert.deepEqual(await attempt(clientA, password), { signedIn: true })
  assert.equal(await db.adminLoginLimit.count({ where: { id: loginBucket(clientA) } }), 0)
  assert.deepEqual(await attempt(clientA, password + 'x'), { status: 401 })
})

test('failures older than an hour start a new count', async () => {
  await db.adminLoginLimit.create({
    data: { id: loginBucket(clientA), attempts: 30, windowEndsAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
  })
  assert.deepEqual(await attempt(clientA, password + 'x'), { status: 401 })
  const row = await db.adminLoginLimit.findUniqueOrThrow({ where: { id: loginBucket(clientA) } })
  assert.equal(row.attempts, 1)
})
