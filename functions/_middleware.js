const retiredAdminPath = /^\/admin(?:\.html)?(?:\/|$)/i
const notFound = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found | Ghar One</title><h1>Page not found</h1><a href="/">Return to Ghar One</a></html>'

// The canonical host is the apex domain. The Cloudflare redirect rule is the primary control for www; this
// covers requests that are served by Functions. Static files are redirected by the Cloudflare rule only.
const CANONICAL_HOST = 'gharone.in'
const WWW_HOST = `www.${CANONICAL_HOST}`

export function wwwRedirect(request) {
  const url = new URL(request.url)
  if (url.hostname.toLowerCase() !== WWW_HOST) return null
  url.hostname = CANONICAL_HOST
  url.protocol = 'https:'
  return Response.redirect(url.href, 301)
}

export function onRequest({ request, next }) {
  const redirect = wwwRedirect(request)
  if (redirect) return redirect

  if (!retiredAdminPath.test(new URL(request.url).pathname)) return next()

  // Stop these requests before Pages can serve or redirect a legacy static asset.
  return new Response(request.method === 'HEAD' ? null : notFound, {
    status: 404,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
