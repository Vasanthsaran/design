import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { toWebp } from '../src/services/media-image.ts'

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
