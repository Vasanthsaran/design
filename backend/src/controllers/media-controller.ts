import { createHash, randomUUID } from 'node:crypto'
import { addAbortSignal, Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { NoSuchKey, S3ServiceException } from '@aws-sdk/client-s3'
import type { Request, RequestHandler, Response } from 'express'
import { z } from 'zod'
import { log } from '../config/logger.ts'
import { db } from '../database/prisma-client.ts'
import { HttpError, ok } from '../middleware/http.ts'
import { recordChange } from '../services/workspace-data.ts'
import { mediaStorage } from '../services/media-storage.ts'
import { thumbnailWebp, uploadWebp, webpContentType } from '../services/media-image.ts'
import { mediaQuery, publicMediaReferences } from '../services/public-media.ts'
import { createSlotPool, SlotBusyError } from '../services/slot-pool.ts'
import { validate } from './workspace-controller.ts'
import { cachedData, cachedEndpoint } from '../services/cache.ts'

const mediaFields = { id: true, name: true, contentType: true, publicPath: true, createdAt: true } as const
const supported = ['image/jpeg', 'image/png', webpContentType] as const
// The version cache holds at most 128 entries. Limit each cached original
// to 256 KiB so private image bytes cannot dominate server memory.
const maxCachedImageBytes = 256 * 1024
// Public thumbnails and admin uploads use separate slots, so anonymous thumbnail
// requests cannot make an upload fail with MEDIA_BUSY.
const uploadSlots = createSlotPool({ slots: 1, queue: 0 })
const thumbnailSlots = createSlotPool({ slots: 2, queue: 24 })

async function processImage<T>(job: () => Promise<T>, thumbnail = false): Promise<T> {
  const pool = thumbnail ? thumbnailSlots : uploadSlots
  try {
    return await pool.run(job, thumbnail)
  } catch (error) {
    if (error instanceof SlotBusyError) {
      throw new HttpError(503, 'MEDIA_BUSY', 'Image processing is busy. Please try again shortly.')
    }
    throw error
  }
}

function imageType(data: Buffer) {
  if (data.length < 16) return undefined
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return webpContentType
}

export const getMedia = cachedEndpoint('admin', 'media', async () => {
  const assets = await db.mediaAsset.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: mediaFields })
  return { assets, uploadsEnabled: Boolean(mediaStorage) }
})

export const uploadMedia: RequestHandler = async (request, response) => {
  if (!mediaStorage) throw new HttpError(503, 'STORAGE_UNAVAILABLE', 'Image uploads are unavailable until storage is configured.')
  const data: unknown = request.body
  const type = Buffer.isBuffer(data) ? imageType(data) : undefined
  if (!type || !Buffer.isBuffer(data) || request.get('content-type') !== type) {
    throw new HttpError(415, 'INVALID_IMAGE', 'Choose a JPEG, PNG or WebP image.')
  }
  const name = validate(z.string().trim().min(1).max(150).regex(/^[^\x00-\x1f\x7f]+$/), decodeURIComponent(request.get('x-file-name') ?? ''))
  const webpName = `${name.replace(/\.(?:jpe?g|png|webp)$/i, '').slice(0, 145)}.webp`
  const webp = await processImage(() => uploadWebp(data).catch(() => {
    throw new HttpError(415, 'INVALID_IMAGE', 'Choose a valid JPEG, PNG or WebP image up to 32 megapixels.')
  }))
  const objectKey = `media/${randomUUID()}.webp`
  try {
    await mediaStorage.put(objectKey, webp, webpContentType)
  } catch (error) {
    log('error', 'media_upload_storage_failed', {
      requestId: response.getHeader('X-Request-Id'),
      errorName: error instanceof Error ? error.name : undefined,
      storageStatus: error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined,
    })
    if (error instanceof Error && error.name === 'CredentialsProviderError') {
      throw new HttpError(503, 'STORAGE_CREDENTIALS_MISSING', 'Image storage credentials are missing. Configure S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or the AWS SDK credentials, on the backend.')
    }
    throw new HttpError(502, 'STORAGE_WRITE_FAILED', 'Image storage could not save the photo. Please try again shortly.')
  }
  try {
    const saved = await recordChange('Uploaded image', (tx) => tx.mediaAsset.create({
      data: { name: webpName, objectKey, contentType: webpContentType, sizeBytes: webp.length },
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

async function sendObject(request: Request, response: Response, asset: { objectKey: string | null; contentType: string; sizeBytes?: bigint | null } | null, publicImage = false, width?: number) {
  if (!asset?.objectKey) throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Image not found.')
  if (!mediaStorage) throw new HttpError(503, 'STORAGE_UNAVAILABLE', 'Image storage is unavailable.')
  const contentType = z.enum(supported).safeParse(asset.contentType)
  if (!contentType.success) throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Image not found.')
  const signal = AbortSignal.timeout(15_000)
  const key = asset.objectKey
  const storage = mediaStorage
  async function getObject() {
    const object = await storage.get(key, signal).catch((error: unknown) => {
      if (error instanceof NoSuchKey) throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Image not found.')
      throw new HttpError(502, 'MEDIA_UNAVAILABLE', 'The image could not be loaded.')
    })
    if (!(object.Body instanceof Readable)) throw new HttpError(502, 'MEDIA_UNAVAILABLE', 'The image could not be loaded.')
    return { ...object, Body: object.Body }
  }

  // Keep private image responses no-store. Repeated authenticated requests for
  // small originals can reuse the bytes in the server's versioned memory cache.
  if (!publicImage && asset.sizeBytes != null && asset.sizeBytes <= BigInt(maxCachedImageBytes)) {
    const bytes = await cachedData(response, 'admin', `image:${key}`, async () => {
      const { Body, ContentLength } = await getObject()
      try {
        if (ContentLength == null || ContentLength > maxCachedImageBytes) return null
        return Buffer.from(await Body.transformToByteArray())
      } finally {
        Body.destroy()
      }
    })
    if (bytes) {
      response.set('Content-Type', contentType.data)
      response.set('Content-Length', String(bytes.length))
      response.end(request.method === 'HEAD' ? undefined : bytes)
      return
    }
  }
  const object = await getObject()
  const body = object.Body
  try {
    if (publicImage) {
      response.set('Cache-Control', 'private, no-cache')
      if (object.ETag) {
        const tag = createHash('sha256').update(JSON.stringify([asset.objectKey, object.ETag, width, 1])).digest('base64url')
        response.set('ETag', `W/"${tag}"`)
      }
      if (request.fresh) {
        response.status(304).end()
        return
      }
    }
    response.set('Content-Type', width ? webpContentType : contentType.data)
    if (!width && object.ContentLength !== undefined) response.set('Content-Length', String(object.ContentLength))
    if (request.method === 'HEAD') {
      response.end()
    } else if (width) {
      // shortcut: resize on cache misses, store variants if thumbnail volume outgrows this budget.
      const thumbnail = await processImage(async () => {
        signal.throwIfAborted()
        addAbortSignal(signal, body)
        const input = await body.transformToByteArray()
        return thumbnailWebp(input, width)
      }, true).catch((error: unknown) => {
        if (error instanceof HttpError) throw error
        throw new HttpError(502, 'MEDIA_UNAVAILABLE', 'The image could not be resized.')
      })
      response.send(thumbnail)
    } else {
      await pipeline(body, response, { signal })
    }
  } catch (error) {
    if (!response.headersSent) response.removeHeader('ETag')
    throw error
  } finally {
    body.destroy()
  }
}

export const getAdminImage: RequestHandler = async (request, response) => {
  const id = validate(z.uuid(), request.params.id)
  const asset = await cachedData(response, 'admin', `media-asset:${id}`, () => db.mediaAsset.findUnique({
    where: { id }, select: { objectKey: true, contentType: true, sizeBytes: true },
  }))
  await sendObject(request, response, asset)
}

export const getPublicImage: RequestHandler = async (request, response) => {
  const id = validate(z.uuid(), request.params.id)
  const { width } = validate(mediaQuery, request.query)
  const asset = await db.mediaAsset.findUnique({
    where: { id, ...publicMediaReferences },
    select: { objectKey: true, contentType: true },
  })
  response.set('Cross-Origin-Resource-Policy', 'cross-origin')
  await sendObject(request, response, asset, true, width && Number(width))
}
