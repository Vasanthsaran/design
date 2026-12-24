import { renderServicePage } from '../../shared/seo-pages.js'
import { readOnly } from '../../shared/seo-routing.js'

export function onRequest({ request, env }) {
  return readOnly(request, () => renderServicePage({ request, env }))
}
