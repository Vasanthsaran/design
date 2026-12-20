import { createHash, randomBytes } from 'node:crypto'
import { db, rateLimitTable } from '../database/prisma-client.ts'
import { HttpError } from '../middleware/http.ts'
import { verifyPassword } from './admin-passwords.ts'

const sessionLifetime = 8 * 60 * 60 * 1000
export const adminIdentity = { id: true, email: true, role: true } as const

export function sessionHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function signIn(email: string, password: string, previousHash?: string) {
  // This workspace has one account. A shared budget also bounds the work spent on unknown emails.
  const [limit] = await db.$queryRaw<{ attempts: number; retry: number }[]>`
    INSERT INTO ${rateLimitTable('AdminLoginLimit')} ("id", "attempts", "windowEndsAt")
    VALUES (1, 1, now() + interval '5 minutes')
    ON CONFLICT ("id") DO UPDATE SET
      "attempts" = CASE WHEN "AdminLoginLimit"."windowEndsAt" <= now() THEN 1
                        ELSE LEAST("AdminLoginLimit"."attempts" + 1, 9) END,
      "windowEndsAt" = CASE WHEN "AdminLoginLimit"."windowEndsAt" <= now() THEN now() + interval '5 minutes'
                            ELSE "AdminLoginLimit"."windowEndsAt" END
    RETURNING "attempts", CEIL(EXTRACT(EPOCH FROM "windowEndsAt" - now()))::int AS retry
  `
  if (limit.attempts > 8) return { retry: limit.retry } as const

  const admin = await db.admin.findUnique({
    where: { email },
    select: { ...adminIdentity, active: true, passwordHash: true },
  })
  const verified = await verifyPassword(password, admin?.passwordHash)
  if (!admin?.active || admin.role !== 'SUPER_ADMIN' || !verified) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.')
  }

  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + sessionLifetime)
  await db.$transaction(async (tx) => {
    await tx.adminSession.deleteMany({ where: { OR: [{ expiresAt: { lte: new Date() } }, ...(previousHash ? [{ tokenHash: previousHash }] : [])] } })
    await tx.adminSession.create({ data: { tokenHash: sessionHash(token), adminId: admin.id, expiresAt } })
    await tx.adminActivity.create({ data: { action: 'Signed in', subject: admin.email } })
  })
  return { token, expiresAt, admin: { id: admin.id, email: admin.email, role: admin.role } } as const
}
