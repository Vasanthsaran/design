import { S3ServiceException } from '@aws-sdk/client-s3'
import { db } from './prisma-client.ts'
import { thumbnailWebp, webpContentType } from '../services/media-image.ts'
import { mediaStorage } from '../services/media-storage.ts'
import { mediaVariantKey, mediaWidths } from '../services/public-media.ts'

try {
  if (!mediaStorage) throw new Error('Configure the destination S3-compatible bucket.')
  const args = process.argv.slice(2)
  const write = args.length === 1 && args[0] === '--write'
  if (args.length && !write) throw new Error('Use no arguments to verify originals, or --write to prepare thumbnails.')

  const assets = await db.mediaAsset.findMany({
    where: { objectKey: { not: null } },
    select: { id: true, objectKey: true, contentType: true, sizeBytes: true },
  })
  const originalKeys = new Set(assets.map(({ objectKey }) => objectKey))
  for (const { id, objectKey, contentType, sizeBytes } of assets) {
    if (!objectKey) continue
    try {
      const original = await mediaStorage.get(objectKey)
      const bytes = await original.Body?.transformToByteArray()
      if (!bytes?.length || original.ContentType !== contentType
        || (sizeBytes !== null && BigInt(bytes.length) !== sizeBytes)) {
        throw new Error('Object does not match its database record.')
      }
      if (!write) continue

      for (const width of mediaWidths) {
        const key = mediaVariantKey(objectKey, width)
        if (originalKeys.has(key)) throw new Error('Thumbnail key conflicts with an original.')
        const thumbnail = await thumbnailWebp(bytes, Number(width))
        try {
          await mediaStorage.put(key, thumbnail, webpContentType, id)
        } catch (error) {
          if (!(error instanceof S3ServiceException) || error.$metadata.httpStatusCode !== 412) throw error
        }
        const variant = await mediaStorage.get(key)
        const stored = await variant.Body?.transformToByteArray()
        if (variant.ContentType !== webpContentType || variant.Metadata?.['ghardone-asset-id'] !== id
          || !stored || !thumbnail.equals(stored)) {
          throw new Error('Stored thumbnail does not match its expected content.')
        }
      }
    } catch (error) {
      console.error(`Media asset ${id} failed verification (${error instanceof Error ? error.name : 'unknown'}).`)
      process.exitCode = 1
    }
  }
  if (!process.exitCode) console.log(`Verified ${assets.length} originals${write ? ' and both thumbnail sizes for each' : ''}.`)
} finally {
  await db.$disconnect()
}
