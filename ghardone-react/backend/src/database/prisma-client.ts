import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '../config/env.ts'
import { PrismaClient } from '../generated/prisma/client.ts'

export const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 3000,
    query_timeout: 3000,
  }, { schema: new URL(env.DATABASE_URL).searchParams.get('schema') ?? undefined }),
})
