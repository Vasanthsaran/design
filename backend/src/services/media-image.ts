import sharp from 'sharp'

export const webpContentType = 'image/webp'

export function toWebp(data: Buffer) {
  return sharp(data, { autoOrient: true, animated: true, limitInputPixels: 50_000_000 })
    .webp()
    .toBuffer()
}
