import { PrismaPg } from '@prisma/adapter-pg'
import { z } from 'zod'
import { PrismaClient } from './generated/prisma/client.ts'
import { mediaQuery, mediaVariantKey, publicMediaReferences } from '../src/services/public-media.ts'

const path = /^\/api\/media\/([^/]+)$/
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

function failure(status, code, message) {
  return Response.json({ success: false, error: { code, message } }, {
    status, headers: { 'Cache-Control': 'no-store' },
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const match = url.pathname.match(path)
    if (!match || !['GET', 'HEAD'].includes(request.method)) {
      return failure(404, 'NOT_FOUND', 'Route not found')
    }
    const id = z.uuid().safeParse(match[1])
    const query = mediaQuery.safeParse(Object.fromEntries(url.searchParams))
    if (!id.success || !query.success || url.searchParams.size > 1) {
      return failure(400, 'INVALID_REQUEST', 'Invalid image address or width.')
    }
    const { width } = query.data

    const db = new PrismaClient({ adapter: new PrismaPg({
      connectionString: env.HYPERDRIVE.connectionString,
      connectionTimeoutMillis: 3000,
      query_timeout: 3000,
      max: 1,
    }, { schema: env.DB_SCHEMA }) })
    try {
      const asset = await db.mediaAsset.findUnique({
        where: { id: id.data, ...publicMediaReferences },
        select: { objectKey: true, contentType: true, sizeBytes: true },
      })
      if (!asset?.objectKey || !imageTypes.has(asset.contentType)) {
        return failure(404, 'MEDIA_NOT_FOUND', 'Image not found.')
      }

      const key = width ? mediaVariantKey(asset.objectKey, width) : asset.objectKey
      const object = await env.MEDIA_BUCKET[request.method === 'HEAD' ? 'head' : 'get'](key)
      // shortcut: Render generates missing thumbnails until the next variant preparation run.
      if (width && object?.customMetadata?.['ghardone-asset-id'] !== id.data.toLowerCase()) {
        await object?.body?.cancel()
        return new Response(null, { status: 204 })
      }
      if (!object) return failure(404, 'MEDIA_NOT_FOUND', 'Image not found.')
      if (!width && asset.sizeBytes !== null && BigInt(object.size) !== asset.sizeBytes) {
        await object.body?.cancel()
        return failure(502, 'MEDIA_UNAVAILABLE', 'The image could not be loaded.')
      }

      const headers = new Headers({
        'Cache-Control': request.headers.has('cookie') || request.headers.has('authorization') ? 'no-store' : 'private, no-cache',
        'Content-Type': width ? 'image/webp' : asset.contentType,
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'X-Content-Type-Options': 'nosniff',
        ETag: object.httpEtag,
      })
      const validators = request.headers.get('if-none-match')?.split(',').map((tag) => tag.trim().replace(/^W\//, ''))
      if (validators?.some((tag) => tag === '*' || tag === object.httpEtag)
        && !/\bno-cache\b/i.test(request.headers.get('cache-control') ?? '')) {
        await object.body?.cancel()
        return new Response(null, { status: 304, headers })
      }
      headers.set('Content-Length', String(object.size))
      return new Response(object.body ?? null, { headers })
    } catch {
      return failure(502, 'MEDIA_UNAVAILABLE', 'The image could not be loaded.')
    } finally {
      await db.$disconnect()
    }
  },
}
