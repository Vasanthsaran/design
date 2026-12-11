import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { NoSuchKey } from '@aws-sdk/client-s3'
import type { RequestHandler, Response } from 'express'
import { z } from 'zod'
import { log } from '../config/logger.ts'
import { db } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { recordChange } from '../services/workspace-data.ts'
import { mediaStorage } from '../services/media-storage.ts'
import { toWebp, webpContentType } from '../services/media-image.ts'
import { validate } from './workspace-controller.ts'

const mediaFields = { id: true, name: true, contentType: true, publicPath: true, createdAt: true } as const
const supported = ['image/jpeg', 'image/png', webpContentType] as const

function imageType(data: Buffer) {
  if (data.length < 16) return undefined
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return webpContentType
}

export const getMedia: RequestHandler = async (_request, response) => {
  const assets = await db.mediaAsset.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: mediaFields })
  ok(response, { assets, uploadsEnabled: Boolean(mediaStorage) })
}

export const uploadMedia: RequestHandler = async (request, response) => {
  if (!mediaStorage) throw new HttpError(503, 'STORAGE_UNAVAILABLE', 'Image uploads are unavailable until storage is configured.')
  const data: unknown = request.body
  const type = Buffer.isBuffer(data) ? imageType(data) : undefined
  if (!type || !Buffer.isBuffer(data) || request.get('content-type') !== type) {
    throw new HttpError(415, 'INVALID_IMAGE', 'Choose a JPEG, PNG or WebP image.')
  }
  const name = validate(z.string().trim().min(1).max(150), decodeURIComponent(request.get('x-file-name') ?? ''))
  const webp = await toWebp(data).catch(() => {
    throw new HttpError(415, 'INVALID_IMAGE', 'Choose a valid JPEG, PNG or WebP image that can be converted (up to 50 megapixels).')
  })
  const objectKey = `media/${randomUUID()}.webp`
  await mediaStorage.put(objectKey, webp, webpContentType)
  try {
    const saved = await recordChange('Uploaded image', (tx) => tx.mediaAsset.create({
      data: { name, objectKey, contentType: webpContentType, sizeBytes: webp.length },
      select: mediaFields,
    }), (row) => row.name ?? 'Image')
    ok(response, saved)
  } catch (error) {
    // A database commit may have succeeded before a connection dropped. Check before removing the object.
    try {
      if (!await db.mediaAsset.findUnique({ where: { objectKey }, select: { id: true } })) await mediaStorage.remove(objectKey)
    } catch {
      log('error', 'media_cleanup_failed', { objectKey })
    }
    throw error
  }
}

async function sendObject(response: Response, asset: { objectKey: string | null; contentType: string } | null) {
  if (!asset?.objectKey) throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Image not found.')
  if (!mediaStorage) throw new HttpError(503, 'STORAGE_UNAVAILABLE', 'Image storage is unavailable.')
  const contentType = z.enum(supported).safeParse(asset.contentType)
  if (!contentType.success) throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Image not found.')
  const object = await mediaStorage.get(asset.objectKey).catch((error: unknown) => {
    if (error instanceof NoSuchKey) throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Image not found.')
    throw error
  })
  if (!(object.Body instanceof Readable)) throw new HttpError(502, 'MEDIA_UNAVAILABLE', 'The image could not be loaded.')
  response.set('Content-Type', contentType.data)
  if (object.ContentLength !== undefined) response.set('Content-Length', String(object.ContentLength))
  await pipeline(object.Body, response)
}

export const getAdminImage: RequestHandler = async (request, response) => {
  const id = validate(z.uuid(), request.params.id)
  await sendObject(response, await db.mediaAsset.findUnique({
    where: { id }, select: { objectKey: true, contentType: true },
  }))
}

export const getPublicImage: RequestHandler = async (request, response) => {
  const id = validate(z.uuid(), request.params.id)
  const asset = await db.mediaAsset.findUnique({
    where: { id, serviceMedia: { some: { service: { published: true } } } },
    select: { objectKey: true, contentType: true },
  })
  response.set({ 'Cross-Origin-Resource-Policy': 'cross-origin', 'Cache-Control': 'no-store' })
  await sendObject(response, asset)
}
