const retiredAdminPath = /^\/admin(?:\.html)?(?:\/|$)/i
const notFound = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found | Ghar One</title><h1>Page not found</h1><a href="/">Return to Ghar One</a></html>'

export function onRequest({ request, next }) {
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
