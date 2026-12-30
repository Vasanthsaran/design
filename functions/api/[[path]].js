import { edgeCacheEnabled, purgeEdgeCache, purgeTagsFor } from '../../shared/edge-cache.js'
import { PREVIEW_UPSTREAM_ORIGIN, isPreviewReadOnly, isPublicReadOnlyRequest, serverEnvFor } from '../../shared/preview-public-api.js'

const requestHeaders = new Set([
  'accept', 'authorization', 'cache-control', 'content-type', 'content-encoding', 'cookie', 'origin', 'pragma',
  'if-match', 'if-none-match', 'if-modified-since', 'if-unmodified-since', 'if-range', 'range',
  'access-control-request-method', 'access-control-request-headers', 'x-file-name',
])

function unavailable(reason, upstreamStatus) {
  // Log only fixed reason codes and HTTP status. URLs, headers and exceptions can contain secrets.
  console.error(JSON.stringify({ event: 'pages_api_unavailable', reason, upstreamStatus }))
  return Response.json({
    success: false,
    error: { code: 'API_UNAVAILABLE', message: 'The Ghar One API is temporarily unavailable.' },
  }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
}

function previewBlocked() {
  console.error(JSON.stringify({ event: 'pages_preview_read_only_blocked' }))
  return Response.json({
    success: false,
    error: { code: 'PREVIEW_READ_ONLY', message: 'This preview only serves public read-only API data.' },
  }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
}

// Preview deployments forward public reads to the production site, with no credentials of their own.
async function previewRequest(request, incoming) {
  const upstream = new URL(PREVIEW_UPSTREAM_ORIGIN + incoming.pathname + incoming.search)
  const forwarded = new Request(upstream, { method: request.method })
  for (const header of ['accept', 'if-none-match', 'if-modified-since']) {
    const value = request.headers.get(header)
    if (value !== null) forwarded.headers.set(header, value)
  }
  const response = await fetch(forwarded, {
    cf: { cacheTtlByStatus: { '200-599': -1 } },
    redirect: 'manual',
  })
  if (response.status >= 300 && response.status < 400 && response.status !== 304) {
    return unavailable('upstream_redirect', response.status)
  }
  const headers = new Headers(response.headers)
  headers.delete('set-cookie')
  headers.set('Cache-Control', headers.get('cache-control') === 'private, no-cache' ? 'private, no-cache' : 'no-store')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

export async function onRequest({ request, env: bindings, waitUntil }) {
  const env = serverEnvFor(bindings, request)
  const incoming = new URL(request.url)
  let reason = 'public_media_fetch_failed'

  if (isPreviewReadOnly(env)) {
    if (!isPublicReadOnlyRequest(request.method, incoming.pathname)) return previewBlocked()
    try {
      return await previewRequest(request, incoming)
    } catch {
      return unavailable('preview_upstream_failed')
    }
  }

  try {
    if (env.PUBLIC_MEDIA && ['GET', 'HEAD'].includes(request.method)
      && /^\/api\/media\/[^/]+$/.test(incoming.pathname)) {
      const media = await env.PUBLIC_MEDIA.fetch(request)
      if (media.status !== 204) return media
    }

    const { RENDER_API_ORIGIN: origin, PAGES_PROXY_SECRET: secret } = env
    if (!origin) return unavailable('render_origin_missing')
    reason = 'render_origin_invalid_url'
    const upstream = new URL(origin)
    const loopback = ['localhost', '127.0.0.1'].includes(upstream.hostname)
      && ['localhost', '127.0.0.1'].includes(incoming.hostname)
    if (upstream.href !== upstream.origin + '/') return unavailable('render_origin_not_bare')
    if (upstream.origin === incoming.origin) return unavailable('render_origin_matches_pages')
    if (upstream.protocol !== 'https:' && !(upstream.protocol === 'http:' && loopback)) {
      return unavailable('render_origin_not_https')
    }
    if (!secret) return unavailable('proxy_secret_missing')
    if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) return unavailable('proxy_secret_invalid_format')

    reason = 'upstream_request_failed'
    upstream.pathname = incoming.pathname
    upstream.search = incoming.search
    const forwarded = new Request(upstream, request)
    for (const header of [...forwarded.headers.keys()]) {
      if (!requestHeaders.has(header)) forwarded.headers.delete(header)
    }
    forwarded.headers.set('X-Gharone-Proxy-Secret', secret)
    const visitor = request.headers.get('CF-Connecting-IP')
    if (visitor) forwarded.headers.set('X-Gharone-Client-IP', visitor)

    // A saved admin change drops the edge copies it can affect. The response does not wait for the purge.
    const purgeAfterChange = () => {
      if (!waitUntil || !edgeCacheEnabled(env, request)) return
      const purgeTags = purgeTagsFor(request.method, incoming.pathname)
      if (purgeTags.length) waitUntil(purgeEdgeCache({ env, purgeTags }))
    }

    // Avoid injecting Cache-Control: no-cache, which disables Express conditional responses.
    reason = 'upstream_fetch_failed'
    const response = await fetch(forwarded, {
      cf: { cacheTtlByStatus: { '200-599': -1 } },
      redirect: 'manual',
    }).catch((error) => {
      // The change may have been saved even though its answer was lost.
      purgeAfterChange()
      throw error
    })
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      return unavailable('upstream_redirect', response.status)
    }

    // A 5xx can also follow a saved change, such as a gateway timeout. A 4xx means nothing was saved.
    if (response.ok || response.status >= 500) purgeAfterChange()

    reason = 'upstream_response_failed'
    const headers = new Headers(response.headers)
    if (/^\/api\/admin(?:\/|$)/i.test(incoming.pathname)
      || request.headers.has('cookie') || request.headers.has('authorization') || headers.has('set-cookie')
      || !['GET', 'HEAD'].includes(request.method)
      || ![200, 304].includes(response.status)
      || headers.get('cache-control') !== 'private, no-cache') {
      headers.set('Cache-Control', 'no-store')
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  } catch {
    return unavailable(reason)
  }
}
