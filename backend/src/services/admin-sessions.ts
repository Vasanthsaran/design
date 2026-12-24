import { createHash, randomBytes } from 'node:crypto'
import { db, databaseTable } from '../database/prisma-client.ts'
import { Prisma } from '../generated/prisma/client.ts'
import { HttpError } from '../middleware/http.ts'
import { verifyPassword } from './admin-passwords.ts'

const sessionLifetime = 8 * 60 * 60 * 1000
export const adminIdentity = { id: true, email: true, role: true } as const

// Failed sign-ins are counted per client, in hashed buckets. One client's failures
// cannot block another client, so the owner is never locked out globally.
const loginBuckets = 4096
// The first two failures carry no delay. After that the delay doubles, up to 15 minutes.
const delayAfterFailures = 3
const maxDelaySeconds = 900
// A client that has been quiet for an hour starts again from zero failures.
const forgetAfter = '1 hour'

export function loginBucket(clientKey: string) {
  // Dual-stack sockets report IPv4 clients as ::ffff:a.b.c.d. Both forms are the same client.
  const normalized = clientKey.replace(/^::ffff:/i, '')
  return createHash('sha256').update(normalized).digest().readUInt16BE() % loginBuckets + 1
}

export function sessionHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

async function activeDelay(bucket: number) {
  const [row] = await db.$queryRaw<{ retry: number }[]>`
    SELECT CEIL(EXTRACT(EPOCH FROM "windowEndsAt" - (now() AT TIME ZONE 'UTC')))::int AS retry
    FROM ${databaseTable('AdminLoginLimit')}
    WHERE "id" = ${bucket} AND "windowEndsAt" > (now() AT TIME ZONE 'UTC')
  `
  return row?.retry
}

async function recordFailure(bucket: number) {
  const table = databaseTable('AdminLoginLimit')
  // Constant SQL fragments only; the client's address never enters the SQL text.
  const failures = Prisma.raw(`CASE WHEN "AdminLoginLimit"."windowEndsAt" < (now() AT TIME ZONE 'UTC') - interval '${forgetAfter}' THEN 1 ELSE "AdminLoginLimit"."attempts" + 1 END`)
  const delay = Prisma.raw(`CASE WHEN (${failuresText()}) < ${delayAfterFailures} THEN 0 ELSE LEAST(${maxDelaySeconds}, power(2, (${failuresText()}) - ${delayAfterFailures - 1})) END`)
  await db.$executeRaw`
    INSERT INTO ${table} ("id", "attempts", "windowEndsAt")
    VALUES (${bucket}, 1, (now() AT TIME ZONE 'UTC'))
    ON CONFLICT ("id") DO UPDATE SET
      "attempts" = ${failures},
      "windowEndsAt" = (now() AT TIME ZONE 'UTC') + make_interval(secs => ${delay})
  `
}

function failuresText() {
  return `CASE WHEN "AdminLoginLimit"."windowEndsAt" < (now() AT TIME ZONE 'UTC') - interval '${forgetAfter}' THEN 1 ELSE "AdminLoginLimit"."attempts" + 1 END`
}

export async function signIn(email: string, password: string, previousHash?: string, clientKey = 'unknown') {
  const bucket = loginBucket(clientKey)
  const retry = await activeDelay(bucket)
  if (retry) return { retry } as const

  const admin = await db.admin.findUnique({
    where: { email },
    select: { ...adminIdentity, active: true, passwordHash: true },
  })
  const verified = await verifyPassword(password, admin?.passwordHash)
  if (!admin?.active || admin.role !== 'SUPER_ADMIN' || !verified) {
    await recordFailure(bucket)
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.')
  }

  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + sessionLifetime)
  await db.$transaction(async (tx) => {
    await tx.adminLoginLimit.deleteMany({ where: { id: bucket } })
    await tx.adminSession.deleteMany({ where: { OR: [{ expiresAt: { lte: new Date() } }, ...(previousHash ? [{ tokenHash: previousHash }] : [])] } })
    await tx.adminSession.create({ data: { tokenHash: sessionHash(token), adminId: admin.id, expiresAt } })
    await tx.adminActivity.create({ data: { action: 'Signed in', subject: admin.email } })
  })
  return { token, expiresAt, admin: { id: admin.id, email: admin.email, role: admin.role } } as const
}
