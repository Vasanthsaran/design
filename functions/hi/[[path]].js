import { renderLocalized } from '../../shared/seo-pages.js'
import { readOnly } from '../../shared/seo-routing.js'

// Hindi pages: /hi/ home, /hi/services and /hi/services/:slug. Other paths under /hi/ return 404.
const handler = renderLocalized('hi')

export function onRequest({ request, env, waitUntil }) {
  return readOnly(request, () => handler({ request, env, waitUntil }))
}
