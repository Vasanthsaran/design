import sharp from 'sharp'

export const webpContentType = 'image/webp'

export function toWebp(data: Buffer) {
  return sharp(data, { autoOrient: true, animated: true, limitInputPixels: 50_000_000 })
    .webp()
    .toBuffer()
}

export function uploadWebp(data: Buffer) {
  return sharp(data, { autoOrient: true, limitInputPixels: 32_000_000 })
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
    .webp()
    .toBuffer()
}

export function thumbnailWebp(data: Uint8Array, width: number) {
  return sharp(data, { autoOrient: true, limitInputPixels: 50_000_000 })
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer()
}
