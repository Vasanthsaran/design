import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { thumbnailWebp, toWebp, uploadWebp } from '../src/services/media-image.ts'

test('JPEG, PNG and WebP uploads produce WebP with the correct orientation and transparency', async () => {
  const image = sharp({ create: { width: 3, height: 2, channels: 4, background: '#12345680' } })
  const jpeg = await image.clone().jpeg().withMetadata({ orientation: 6 }).toBuffer()
  const rotated = await sharp(await toWebp(jpeg)).metadata()
  assert.deepEqual([rotated.format, rotated.width, rotated.height], ['webp', 2, 3])

  for (const format of ['png', 'webp'] as const) {
    const source = await image.clone().toFormat(format).toBuffer()
    const converted = await sharp(await toWebp(source)).metadata()
    assert.deepEqual([converted.format, converted.width, converted.height, converted.hasAlpha], ['webp', 3, 2, true])
    await assert.rejects(toWebp(source.subarray(0, 16)))
  }
})

test('gallery thumbnails preserve aspect ratio and avoid upscaling', async () => {
  const source = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#123456' } }).png().toBuffer()
  for (const [width, height] of [[480, 360], [960, 600]]) {
    const image = await sharp(await thumbnailWebp(source, width)).metadata()
    assert.deepEqual([image.format, image.width, image.height], ['webp', Math.min(width, 800), height])
  }
})

test('new uploads are bounded in both dimensions and omit metadata', async () => {
  const source = await sharp({ create: { width: 100, height: 3200, channels: 3, background: '#123456' } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer()
  const photo = await sharp(await uploadWebp(source)).metadata()
  assert.deepEqual([photo.format, photo.width, photo.height, photo.exif], ['webp', 2560, 80, undefined])
})
