import { databaseTable, db } from '../database/prisma-client.ts'
import type { Prisma } from '../generated/prisma/client.ts'
import defaults from '../../prisma/business-defaults.json' with { type: 'json' }

export const settingsFields = {
  businessName: true,
  contactEmail: true,
  contactPhone: true,
  address: true,
  instagramUrl: true,
  linkedinUrl: true,
  legalName: true,
  privacyEmail: true,
  grievanceName: true,
  grievanceEmail: true,
} satisfies Prisma.BusinessSettingsSelect

export async function readSettings() {
  return await db.businessSettings.findUnique({ where: { id: 1 }, select: settingsFields }) ?? {
    ...defaults, legalName: null, privacyEmail: null, grievanceName: null, grievanceEmail: null,
  }
}

export async function dashboard() {
  const [[projects], [services], newEnquiries, recentActivity] = await db.$transaction([
    db.$queryRaw<{ totalProjects: number; publishedProjects: number; draftProjects: number; upcomingProjects: number }[]>`
      SELECT
        COUNT(*)::int AS "totalProjects",
        COUNT(*) FILTER (WHERE "published")::int AS "publishedProjects",
        COUNT(*) FILTER (WHERE NOT "published" AND NOT "upcoming")::int AS "draftProjects",
        COUNT(*) FILTER (WHERE "upcoming")::int AS "upcomingProjects"
      FROM ${databaseTable('Project')}
    `,
    db.$queryRaw<{ activeServices: number; hiddenServices: number; archivedServices: number }[]>`
      SELECT
        COUNT(*) FILTER (WHERE "published")::int AS "activeServices",
        COUNT(*) FILTER (WHERE NOT "published" AND "archivedAt" IS NULL)::int AS "hiddenServices",
        COUNT(*) FILTER (WHERE "archivedAt" IS NOT NULL)::int AS "archivedServices"
      FROM ${databaseTable('Service')}
    `,
    db.enquiry.count({ where: { status: 'NEW' } }),
    db.adminActivity.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8 }),
  ], { isolationLevel: 'RepeatableRead' })

  return { ...projects, ...services, newEnquiries, recentActivity }
}

export async function recordChange<T>(action: string, save: (tx: Prisma.TransactionClient) => Promise<T>, subject: (row: T) => string, options?: { isolationLevel: Prisma.TransactionIsolationLevel }) {
  return db.$transaction(async (tx) => {
    const row = await save(tx)
    await tx.adminActivity.create({ data: { action, subject: subject(row) } })
    return row
  }, options)
}

export const coverFields = { assetId: true, alt: true } as const
export const serviceCoverFields = { ...coverFields, uncropped: true } as const
