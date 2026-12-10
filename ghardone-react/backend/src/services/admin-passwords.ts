import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number, options: {
  N: number
  r: number
  p: number
  maxmem: number
}) => Promise<Buffer>
const algorithm = 'scrypt-v1'
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const dummySalt = randomBytes(16)
const dummyDigest = randomBytes(64)

export const adminEmail = z.string().trim().toLowerCase().max(254).pipe(z.email())
export const loginPassword = z.string().min(1).max(256)
export const newPassword = loginPassword.min(15)

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const digest = await derive(password, salt, 64, options)
  return [algorithm, salt.toString('hex'), digest.toString('hex')].join('$')
}

export async function verifyPassword(password: string, hash: string | undefined) {
  const [version, salt, digest] = hash?.split('$') ?? []
  const valid = version === algorithm && /^[0-9a-f]{32}$/.test(salt) && /^[0-9a-f]{128}$/.test(digest)
  const actual = await derive(password, valid ? Buffer.from(salt, 'hex') : dummySalt, 64, options)
  return timingSafeEqual(actual, valid ? Buffer.from(digest, 'hex') : dummyDigest) && valid
}
