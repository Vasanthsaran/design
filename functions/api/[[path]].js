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

const publicCatalogue = /^\/api\/services(?:\/[a-z0-9-]+)?\/?$/
const catalogueCache = 'public, max-age=60, stale-while-revalidate=600'

export async function onRequest({ request, env, waitUntil }) {
  const incoming = new URL(request.url)
  let reason = 'public_media_fetch_failed'

  try {
    if (env.PUBLIC_MEDIA && ['GET', 'HEAD'].includes(request.method)
      && /^\/api\/media\/[^/]+$/.test(incoming.pathname)) {
      const media = await env.PUBLIC_MEDIA.fetch(request)
      if (media.status !== 204) return media
    }

    // Anonymous catalogue reads are served from Cloudflare's edge for 60s; admin edits show up within a minute.
    const cacheable = request.method === 'GET' && publicCatalogue.test(incoming.pathname)
      && !request.headers.has('cookie') && !request.headers.has('authorization')
    const cacheKey = new Request(incoming.origin + incoming.pathname + incoming.search)
    if (cacheable) {
      const hit = await caches.default.match(cacheKey)
      if (hit) return hit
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

    // Avoid injecting Cache-Control: no-cache, which disables Express conditional responses.
    reason = 'upstream_fetch_failed'
    const response = await fetch(forwarded, {
      cf: { cacheTtlByStatus: { '200-599': -1 } },
      redirect: 'manual',
    })
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      return unavailable('upstream_redirect', response.status)
    }

    reason = 'upstream_response_failed'
    const headers = new Headers(response.headers)
    if (/^\/api\/admin(?:\/|$)/i.test(incoming.pathname)
      || request.headers.has('cookie') || request.headers.has('authorization') || headers.has('set-cookie')
      || (headers.get('cache-control') !== 'private, no-cache'
        && !(cacheable && response.status === 200 && headers.get('cache-control') === catalogueCache))) {
      headers.set('Cache-Control', 'no-store')
    }
    if (cacheable && response.status === 200 && headers.get('cache-control') === catalogueCache) {
      const [body, copy] = response.body.tee()
      waitUntil(caches.default.put(cacheKey, new Response(copy, { status: 200, headers })))
      return new Response(body, { status: 200, headers })
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  } catch {
    return unavailable(reason)
  }
}
