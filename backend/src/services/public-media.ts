import type { Prisma } from '../generated/prisma/client.ts'
import { z } from 'zod'

export const liveService = { published: true, archivedAt: null } as const
export const completedProject = { published: true, upcoming: false } as const

export const publicMediaReferences = {
  OR: [
    { subServices: { some: { service: liveService } } },
    { serviceMedia: { some: { service: liveService } } },
    { projectMedia: { some: { position: 0, project: {
      ...completedProject,
      services: { some: { service: liveService } },
    } } } },
  ],
} satisfies Prisma.MediaAssetWhereInput

export const mediaWidths = ['480', '960'] as const
export const mediaQuery = z.strictObject({ width: z.enum(mediaWidths).optional() })
export const mediaVariantKey = (objectKey: string, width: typeof mediaWidths[number]) => `variants/v1/${width}/${objectKey}`
