import { renderLocalized } from '../../shared/seo-pages.js'
import { readOnly } from '../../shared/seo-routing.js'

// Telugu pages: /te/ home, /te/services and /te/services/:slug. Other paths under /te/ return 404.
const handler = renderLocalized('te')

export function onRequest({ request, env, waitUntil }) {
  return readOnly(request, () => handler({ request, env, waitUntil }))
}
