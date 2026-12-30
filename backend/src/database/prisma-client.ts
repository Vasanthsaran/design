import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '../config/env.ts'
import { Prisma, PrismaClient } from '../generated/prisma/client.ts'

const schema = new URL(env.DATABASE_URL).searchParams.get('schema') ?? undefined

type TableName = 'AdminLoginLimit' | 'EnquiryRateLimit' | 'MediaAsset' | 'Project' | 'ProjectMedia' | 'ProjectService'
  | 'Service' | 'ServiceMedia' | 'ServiceTranslation' | 'SubService' | 'SubServiceCategory'

export function databaseTable(name: TableName) {
  // Prisma's schema option qualifies model queries, so raw queries also need the configured identifier.
  return Prisma.raw(schema ? `"${schema.replaceAll('"', '""')}"."${name}"` : `"${name}"`)
}

export const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: env.DATABASE_POOL_MAX,
    connectionTimeoutMillis: 3000,
    query_timeout: 3000,
  }, { schema }),
})
