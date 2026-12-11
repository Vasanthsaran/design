import { db } from './prisma-client.ts'
import { adminEmail, hashPassword, newPassword } from '../services/admin-passwords.ts'

try {
  const email = adminEmail.parse(process.argv[2])
  if (process.stdin.isTTY) throw new Error('Pass the password through standard input as documented')
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of process.stdin) {
    length += chunk.length
    if (length > 1024) throw new Error('Password input is too long')
    chunks.push(chunk)
  }
  const password = newPassword.safeParse(Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, ''))
  if (!password.success) throw new Error('Use a password between 15 and 256 characters')
  const passwordHash = await hashPassword(password.data)
  await db.admin.create({ data: { email, passwordHash } })
  console.log('Super admin created')
} catch (error) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
  if (code === 'P2002') console.error('A super admin already exists')
  else if (error instanceof Error && (error.message.startsWith('Password') || error.message.startsWith('Use ') || error.message.startsWith('Pass '))) console.error(error.message)
  else console.error('Could not create the super admin. Check the email, database connection and migrations.')
  process.exitCode = 1
} finally {
  await db.$disconnect()
}
