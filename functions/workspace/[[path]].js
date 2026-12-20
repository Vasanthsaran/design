const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'strict-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; base-uri 'self'; font-src 'self' https: data:; form-action 'self'; frame-ancestors 'none'; img-src 'self' data:; object-src 'none'; script-src 'self'; style-src 'self' https: 'unsafe-inline'",
}

const notFound = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Page not found | Ghar One</title><h1>Page not found</h1><a href="/">Return to Ghar One</a></html>'
const assetPath = /^assets\/[a-zA-Z0-9_.-]+\.(?:js|css)$/

export async function onRequest({ request, env }) {
  const isHead = request.method === 'HEAD'
  const html = (body, status) => new Response(isHead ? null : body, { status, headers })
  const route = env.ADMIN_ROUTE
  const url = new URL(request.url)
  if ((!isHead && request.method !== 'GET') || typeof route !== 'string' ||
      !/^[a-f0-9]{32,64}$/.test(route) || url.pathname !== `/workspace/${route}/`) {
    return html(notFound, 404)
  }

  try {
    const response = await env.ASSETS.fetch(new Request(new URL('/build-manifest.json', url.origin), { redirect: 'manual' }))
    if (!response.ok) return html(notFound, 404)
    const manifest = await response.json()
    const entry = manifest['src/admin/AdminApp.jsx']
    if (!entry?.isEntry || !assetPath.test(entry.file) || !entry.file.endsWith('.js')) return html(notFound, 404)

    const styles = new Set()
    const visited = new Set()
    function collectStyles(chunk) {
      if (visited.has(chunk)) return
      visited.add(chunk)
      for (const key of chunk.imports ?? []) collectStyles(manifest[key])
      for (const file of chunk.css ?? []) {
        if (!assetPath.test(file) || !file.endsWith('.css')) throw new Error('Invalid stylesheet')
        styles.add(file)
      }
    }
    collectStyles(entry)

    return html(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Ghar One Admin</title>
  <link rel="stylesheet" href="/fonts/fonts.css">
  ${[...styles].map((file) => `<link rel="stylesheet" href="/${file}">`).join('\n  ')}
</head>
<body>
  <div id="admin"></div>
  <script type="module" src="/${entry.file}"></script>
</body>
</html>`, 200)
  } catch {
    // The request URL contains the workspace path. Keep it out of application logs.
    return html(notFound, 404)
  }
}
