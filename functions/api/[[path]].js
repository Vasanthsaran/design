const requestHeaders = new Set([
  'accept', 'authorization', 'cache-control', 'content-type', 'content-encoding', 'cookie', 'origin', 'pragma',
  'if-match', 'if-none-match', 'if-modified-since', 'if-unmodified-since', 'if-range', 'range',
  'access-control-request-method', 'access-control-request-headers', 'x-file-name',
])

export async function onRequest({ request, env }) {
  const incoming = new URL(request.url)

  try {
    if (env.PUBLIC_MEDIA && ['GET', 'HEAD'].includes(request.method)
      && /^\/api\/media\/[^/]+$/.test(incoming.pathname)) {
      const media = await env.PUBLIC_MEDIA.fetch(request)
      if (media.status !== 204) return media
    }

    const upstream = new URL(env.RENDER_API_ORIGIN)
    const loopback = ['localhost', '127.0.0.1'].includes(upstream.hostname)
      && ['localhost', '127.0.0.1'].includes(incoming.hostname)
    if (!/^[a-f0-9]{64}$/.test(env.PAGES_PROXY_SECRET)
      || upstream.href !== upstream.origin + '/' || upstream.origin === incoming.origin
      || (upstream.protocol !== 'https:' && !(upstream.protocol === 'http:' && loopback))) {
      throw new Error('Invalid Render API origin')
    }

    upstream.pathname = incoming.pathname
    upstream.search = incoming.search
    const forwarded = new Request(upstream, request)
    for (const header of [...forwarded.headers.keys()]) {
      if (!requestHeaders.has(header)) forwarded.headers.delete(header)
    }
    forwarded.headers.set('X-Gharone-Proxy-Secret', env.PAGES_PROXY_SECRET)
    const visitor = request.headers.get('CF-Connecting-IP')
    if (visitor) forwarded.headers.set('X-Gharone-Client-IP', visitor)

    // Avoid injecting Cache-Control: no-cache, which disables Express conditional responses.
    const response = await fetch(forwarded, {
      cf: { cacheTtlByStatus: { '200-599': -1 } },
      redirect: 'manual',
    })
    if (response.status >= 300 && response.status < 400 && response.status !== 304) {
      throw new Error('Unexpected API redirect')
    }

    const headers = new Headers(response.headers)
    if (/^\/api\/admin(?:\/|$)/i.test(incoming.pathname)
      || request.headers.has('cookie') || request.headers.has('authorization') || headers.has('set-cookie')
      || headers.get('cache-control') !== 'private, no-cache') {
      headers.set('Cache-Control', 'no-store')
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  } catch {
    // Return the same API error for configuration errors and unavailable upstreams.
  }

  return Response.json({
    success: false,
    error: { code: 'API_UNAVAILABLE', message: 'The Ghar One API is temporarily unavailable.' },
  }, { status: 502, headers: { 'Cache-Control': 'no-store' } })
}
