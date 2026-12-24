// Shared request guard for the SEO Pages Functions. Trailing-slash redirects stay in _redirects.

const readMethods = new Set(['GET', 'HEAD'])

export function methodNotAllowed() {
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' } })
}

export function readOnly(request, handler) {
  return readMethods.has(request.method) ? handler() : methodNotAllowed()
}
