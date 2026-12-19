import { db } from '../database/prisma-client.ts'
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
  const [totalProjects, publishedProjects, draftProjects, upcomingProjects, activeServices, hiddenServices, archivedServices, newEnquiries, recentActivity] = await db.$transaction([
    db.project.count(),
    db.project.count({ where: { published: true } }),
    db.project.count({ where: { published: false, upcoming: false } }),
    db.project.count({ where: { upcoming: true } }),
    db.service.count({ where: { published: true } }),
    db.service.count({ where: { published: false, archivedAt: null } }),
    db.service.count({ where: { archivedAt: { not: null } } }),
    db.enquiry.count({ where: { status: 'NEW' } }),
    db.adminActivity.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8 }),
  ], { isolationLevel: 'RepeatableRead' })

  return { totalProjects, publishedProjects, draftProjects, upcomingProjects, activeServices, hiddenServices, archivedServices, newEnquiries, recentActivity }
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
