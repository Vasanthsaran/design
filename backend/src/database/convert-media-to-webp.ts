import { db } from './prisma-client.ts'
import { toWebp, webpContentType } from '../services/media-image.ts'
import { mediaStorage } from '../services/media-storage.ts'

try {
  if (!mediaStorage) throw new Error('Configure S3 storage before converting existing images.')
  const assets = await db.mediaAsset.findMany({
    where: { objectKey: { not: null }, contentType: { in: ['image/jpeg', 'image/png'] } },
    select: { id: true, objectKey: true },
  })
  let converted = 0
  for (const { id, objectKey } of assets) {
    if (!objectKey) continue
    try {
      const { Body } = await mediaStorage.get(objectKey)
      if (!Body) throw new Error('The stored object has no body.')
      const webp = await toWebp(Buffer.from(await Body.transformToByteArray()))
      const webpKey = `${objectKey}.webp`
      await mediaStorage.put(webpKey, webp, webpContentType)
      // Keep the source available to requests that started before the database update.
      const { count } = await db.mediaAsset.updateMany({
        where: { id, objectKey },
        data: { objectKey: webpKey, contentType: webpContentType, sizeBytes: webp.length },
      })
      converted += count
    } catch (error) {
      console.error(`Could not convert image ${id}`, error)
      process.exitCode = 1
    }
  }
  console.log(`Converted ${converted} existing images to WebP.`)
} finally {
  await db.$disconnect()
}
