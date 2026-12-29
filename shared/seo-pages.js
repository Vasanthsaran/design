// Request handlers for crawlable service, project, localized and sitemap responses on Cloudflare Pages.
// They read public catalogue data from the Render API through the same proxy secret as functions/api.
import { createEdgeCache, edgeCacheEnabled } from './edge-cache.js'
import { LOCALES, localeEnabled, strings } from './i18n.js'
import { sortServices } from './service-order.js'
import { PREVIEW_UPSTREAM_ORIGIN, isPreviewReadOnly, isPublicReadOnlyRequest, serverEnvFor } from './preview-public-api.js'
import {
  BRAND_FALLBACK, DEFAULT_SITE_ORIGIN, applyShell, breadcrumbs, clean, escapeHtml, indexablePages, isServiceSlug,
  jsonForScript, normaliseService, pageHead, projectTitle, serviceAlternates, serviceBody, serviceDescription,
  serviceStructuredData, serviceTitle, siteOrigin, sitemapXml, truncate,
} from './seo.js'

export class UpstreamError extends Error {}
export class ConfigError extends Error {}

const SERVICE_SHELL = '/service-detail.html'
const PROJECT_SHELL = '/project-detail.html'
const HOME_SHELL = '/index.html'
const DIRECTORY_SHELL = '/services.html'
const CACHE_SECONDS = 300
const NOT_FOUND_CACHE_SECONDS = 60

function upstreamConfig(env) {
  // Preview deployments read through the public site, with no proxy secret and no direct backend origin.
  if (isPreviewReadOnly(env)) return { origin: PREVIEW_UPSTREAM_ORIGIN, secret: undefined }
  const origin = env.RENDER_API_ORIGIN
  const secret = env.PAGES_PROXY_SECRET
  if (!origin || !secret || !/^[a-f0-9]{64}$/.test(secret)) throw new ConfigError('proxy_not_configured')
  const url = new URL(origin)
  const loopback = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.href !== url.origin + '/' || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) {
    throw new ConfigError('origin_invalid')
  }
  return { origin: url.origin, secret }
}

// Returns { found: false } for a 404 and { found: true, data } for a successful envelope.
// With live set, the read bypasses the subrequest cache, because the edge cache keeps the copy and its age instead.
export async function fetchPublicJson(env, path, { cacheSeconds = CACHE_SECONDS, live = false, signal } = {}) {
  const { origin, secret } = upstreamConfig(env)
  if (isPreviewReadOnly(env) && !isPublicReadOnlyRequest('GET', new URL(path, origin).pathname)) throw new UpstreamError('preview_path_blocked')
  const headers = { Accept: 'application/json' }
  if (secret) headers['X-Gharone-Proxy-Secret'] = secret
  let response
  try {
    response = await fetch(new URL(path, origin), {
      headers,
      redirect: 'manual',
      ...(signal && { signal }),
      cf: live
        ? { cacheTtlByStatus: { '200-599': -1 } }
        : { cacheEverything: true, cacheTtlByStatus: { '200-299': cacheSeconds, 404: NOT_FOUND_CACHE_SECONDS, '400-599': 0 } },
    })
  } catch {
    throw new UpstreamError('fetch_failed')
  }
  if (response.status === 404) return { found: false }
  if (!response.ok) throw new UpstreamError(`status_${response.status}`)
  let body
  try {
    body = await response.json()
  } catch {
    throw new UpstreamError('invalid_json')
  }
  if (body?.success !== true || body.data === undefined) throw new UpstreamError('bad_envelope')
  // The version the data was produced under, and how long the proxy has held this copy, when the origin reports them.
  const version = response.headers.get('X-Cache-Version') || undefined
  const age = Number(response.headers.get('Age'))
  return { found: true, data: body.data, version, ageSeconds: Number.isFinite(age) && age >= 0 ? age : undefined }
}

// Reads through the edge cache when it is on for this request, and exactly as before when it is not.
function readPublic(env, edge, path) {
  return edge ? edge.read(path, (options) => fetchPublicJson(env, path, { ...options, live: true })) : fetchPublicJson(env, path)
}

async function loadSettings(env, edge) {
  try {
    const result = await readPublic(env, edge, '/api/settings')
    const name = result.found ? clean(result.data?.businessName, 80) : ''
    return name || BRAND_FALLBACK
  } catch {
    return BRAND_FALLBACK
  }
}

// Localities are optional content: when they cannot be read, the area text simply names no neighbourhoods.
async function loadLocalities(env, edge) {
  try {
    const result = await readPublic(env, edge, '/api/localities')
    return result.found && Array.isArray(result.data) ? result.data : []
  } catch {
    return []
  }
}

function publicSite(env) {
  try {
    return siteOrigin(env.PUBLIC_SITE_ORIGIN || DEFAULT_SITE_ORIGIN)
  } catch {
    return siteOrigin(DEFAULT_SITE_ORIGIN)
  }
}

async function loadShell(env, request, path) {
  if (!env.ASSETS) throw new ConfigError('assets_missing')
  const response = await env.ASSETS.fetch(new URL(path, request.url))
  if (!response.ok) throw new ConfigError('shell_unavailable')
  return response.text()
}

const absoluteUrl = (site, path) => (path ? new URL(path, site).href : null)

// Indexing is allowed only on the canonical host, so preview deployments stay out of search results.
const robotsFor = (request, site, status) =>
  (status === 200 && new URL(request.url).hostname === new URL(site).hostname ? 'index' : 'noindex')

function htmlResponse(html, { status, robots, cacheControl }) {
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cacheControl }
  if (robots !== 'index') headers['X-Robots-Tag'] = 'noindex, nofollow'
  return new Response(html, { status, headers })
}

function unavailableResponse() {
  return new Response('Temporarily unavailable', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300', 'X-Robots-Tag': 'noindex' },
  })
}

// Serve the SPA shell with the metadata and body for a page. The shell is still returned when the
// browser app can take over, so the existing client-side behaviour is unchanged.
async function renderShell({ request, env, shellPath, status, head, body, robots, lang = 'en', staticOnly = false }) {
  const shell = await loadShell(env, request, shellPath)
  const html = applyShell(shell, { head, body, lang, staticOnly })
  if (!html) throw new ConfigError('shell_unrecognised')
  const cacheControl = status === 200
    ? 'public, max-age=0, s-maxage=300'
    : 'public, max-age=0, s-maxage=60'
  return htmlResponse(html, { status, robots, cacheControl })
}

function notFoundPage({ request, env, shellPath, brand, label, site, lang = 'en', staticOnly = false }) {
  const head = pageHead({
    title: `${label} not found | ${brand}`,
    description: lang === 'en'
      ? `This ${label.toLowerCase()} page is not available. Browse Ghar One services in Visakhapatnam.`
      : strings(lang).notFoundBody,
    canonical: `${site}/`,
    robots: 'noindex',
    brand,
    lang,
  })
  return renderShell({ request, env, shellPath, status: 404, head, body: '', robots: 'noindex', lang, staticOnly })
}

// Outage for a detail page: the crawler gets 503 with Retry-After, and a visitor still gets the app shell,
// which shows its own "temporarily unavailable" state as it did before this change.
async function unavailableDetail({ request, env, shellPath, label, brand, site }) {
  try {
    const head = pageHead({
      title: `${label} temporarily unavailable | ${brand}`,
      description: 'This page is temporarily unavailable. Please try again shortly.',
      canonical: `${site}/`,
      robots: 'noindex',
      brand,
    })
    const response = await renderShell({ request, env, shellPath, status: 503, head, body: '', robots: 'noindex' })
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Retry-After', '300')
    return response
  } catch {
    return unavailableResponse()
  }
}

// Wrap every handler so a missing shell or bad configuration becomes a 503 rather than an uncaught error.
const guarded = (handler, { edgeCached = false } = {}) => async (context) => {
  try {
    const env = serverEnvFor(context.env, context.request)
    const response = await handler({ ...context, env })
    // The edge cache holds the data and is purged on edits. A shared copy of the finished page would escape that.
    if (edgeCached && edgeCacheEnabled(env, context.request) && response.headers.get('Cache-Control')?.includes('s-maxage')) {
      response.headers.set('Cache-Control', 'public, max-age=0, must-revalidate')
    }
    return response
  } catch {
    return unavailableResponse()
  }
}

// A locale is advertised (hreflang, sitemap) only when its review is approved. The service-level check
// (a current published translation) comes from the API's `locales` list.
const enabledLocales = (locales = []) => locales.filter((locale) => localeEnabled(locale) && LOCALES.includes(locale))

export const renderServicePage = guarded(async ({ request, env, waitUntil }) => {
  const site = publicSite(env)
  const edge = createEdgeCache({ env, request, waitUntil })
  const slug = new URL(request.url).pathname.match(/^\/services\/([^/]+)\/?$/)?.[1]
  if (!isServiceSlug(slug)) {
    return notFoundPage({ request, env, shellPath: SERVICE_SHELL, brand: BRAND_FALLBACK, label: 'Service', site })
  }

  let detail
  let brand = BRAND_FALLBACK
  let localities = []
  try {
    ;[detail, brand, localities] = await Promise.all([
      readPublic(env, edge, `/api/services/${slug}`), loadSettings(env, edge), loadLocalities(env, edge),
    ])
  } catch {
    return unavailableDetail({ request, env, shellPath: SERVICE_SHELL, label: 'Service', brand, site })
  }
  if (!detail.found) return notFoundPage({ request, env, shellPath: SERVICE_SHELL, brand, label: 'Service', site })

  const service = normaliseService(detail.data)
  if (service.slug !== slug || !service.title) {
    return unavailableDetail({ request, env, shellPath: SERVICE_SHELL, label: 'Service', brand, site })
  }

  const canonical = `${site}/services/${slug}`
  // Manual overrides from the admin SEO settings take precedence over the generated text.
  const description = service.seo.description ?? serviceDescription(service, service.subServices)
  const robots = service.seo.indexable ? robotsFor(request, site, 200) : 'noindex'
  const head = pageHead({
    title: service.seo.title ?? serviceTitle(service.title, brand),
    description,
    canonical,
    robots,
    ogImage: absoluteUrl(site, service.imageUrl),
    structuredData: serviceStructuredData({ service, origin: site, brand, canonical, description, localities }),
    brand,
    alternates: serviceAlternates(site, slug, enabledLocales(service.locales)),
  })
  const body = serviceBody({ service, origin: site, brand, canonical, description, localities })
  // The same public detail the browser would request next, labelled with its version and age, so the page can show
  // it at once and check the version in the background. Only what this endpoint already makes public is included.
  const embedded = detail.version ? serviceDataScript({ path: `/services/${slug}`, version: detail.version, ageSeconds: detail.ageSeconds, data: detail.data }) : ''
  return renderShell({ request, env, shellPath: SERVICE_SHELL, status: 200, head: head + embedded, body, robots })
}, { edgeCached: true })

export const SERVICE_DATA_ID = 'gharone-service-data'
export function serviceDataScript(payload) {
  return `<script type="application/json" id="${SERVICE_DATA_ID}">${jsonForScript(payload)}</script>`
}

// Localized service page, e.g. /te/services/plumbing. It is published only while the locale is approved
// and the translation is published and matches the current English revision; otherwise it is a 404.
async function renderLocalizedService({ request, env, edge, locale, slug, site, brand }) {
  const t = strings(locale)
  const [detail, localities] = await Promise.all([
    readPublic(env, edge, `/api/services/${slug}?locale=${locale}`),
    loadLocalities(env, edge),
  ])
  if (!detail.found) {
    return notFoundPage({ request, env, shellPath: SERVICE_SHELL, brand, label: t.services, site, lang: locale, staticOnly: true })
  }
  const service = normaliseService(detail.data)
  if (service.slug !== slug || !service.title) {
    return unavailableDetail({ request, env, shellPath: SERVICE_SHELL, label: t.services, brand, site })
  }

  const prefix = `/${locale}`
  const canonical = `${site}${prefix}/services/${slug}`
  const description = service.seo.description ?? serviceDescription(service, service.subServices, t)
  const robots = service.seo.indexable ? robotsFor(request, site, 200) : 'noindex'
  const head = pageHead({
    title: service.seo.title ?? truncate(`${service.title} | ${brand}`, 70),
    description,
    canonical,
    robots,
    ogImage: absoluteUrl(site, service.imageUrl),
    structuredData: serviceStructuredData({
      service, origin: site, brand, canonical, description, localities, locale, pathPrefix: prefix,
    }),
    brand,
    lang: locale,
    alternates: serviceAlternates(site, slug, enabledLocales(service.locales)),
  })
  const body = serviceBody({ service, origin: site, brand, canonical, description, localities, locale, pathPrefix: prefix })
  return renderShell({ request, env, shellPath: SERVICE_SHELL, status: 200, head, body, robots, lang: locale, staticOnly: true })
}

// Alternates for the home and directory pages. They are emitted only while a localized listing is live.
function listingAlternates(site, kind) {
  const english = kind === 'home' ? `${site}/` : `${site}/services`
  const live = LOCALES.filter(localeEnabled)
  if (!live.length) return []
  return [
    { hreflang: 'en', href: english },
    ...live.map((locale) => ({ hreflang: locale, href: kind === 'home' ? `${site}/${locale}/` : `${site}/${locale}/services` })),
    { hreflang: 'x-default', href: english },
  ]
}

// Localized home and services directory. They are served only after the locale's interface strings are approved.
async function renderLocalizedListing({ request, env, edge, locale, kind, site, brand }) {
  const t = strings(locale)
  const prefix = `/${locale}`
  const result = await readPublic(env, edge, '/api/services')
  const services = sortServices((result.found && Array.isArray(result.data) ? result.data : [])
    .map(normaliseService)
    .filter((item) => isServiceSlug(item.slug) && item.seo.indexable))
  const cards = services.filter((item) => item.locales.includes(locale))
  const canonical = kind === 'home' ? `${site}${prefix}/` : `${site}${prefix}/services`
  const list = cards.length
    ? `<ul>${cards.map((item) => `<li><a href="${prefix}/services/${escapeHtml(item.slug)}">${escapeHtml(item.title)}</a><p>${escapeHtml(item.summary)}</p></li>`).join('')}</ul>`
    : ''
  const body = `<main id="top" class="recent service-page" lang="${locale}">
  <div class="frame">
    <nav aria-label="Breadcrumb"><ol>
      <li><a href="${prefix}/">${escapeHtml(t.home)}</a></li>
      ${kind === 'home' ? '' : `<li aria-current="page">${escapeHtml(t.services)}</li>`}
    </ol></nav>
    <article>
      <h1>${escapeHtml(kind === 'home' ? t.homeHeading : t.directoryHeading)}</h1>
      <p>${escapeHtml(kind === 'home' ? t.homeIntro : t.directoryIntro)}</p>
      ${list}
    </article>
  </div>
</main>`
  const head = pageHead({
    title: kind === 'home' ? t.homeTitle : t.directoryTitle,
    description: kind === 'home' ? t.homeDescription : t.directoryDescription,
    canonical,
    robots: robotsFor(request, site, 200),
    brand,
    lang: locale,
    structuredData: [breadcrumbs(site, [
      { name: t.home, path: `${prefix}/` },
      ...(kind === 'home' ? [] : [{ name: t.services, path: `${prefix}/services` }]),
    ])],
    alternates: listingAlternates(site, kind),
  })
  return renderShell({
    request, env, shellPath: kind === 'home' ? HOME_SHELL : DIRECTORY_SHELL, status: 200, head, body,
    robots: robotsFor(request, site, 200), lang: locale, staticOnly: true,
  })
}

// Dispatch for /te/... and /hi/... Only the service, home and directory pages are localized. Any other
// path under a locale returns 404, so a locale never shows an English page under its own prefix.
export function renderLocalized(locale) {
  return guarded(async ({ request, env, waitUntil }) => {
    const site = publicSite(env)
    const edge = createEdgeCache({ env, request, waitUntil })
    const brand = await loadSettings(env, edge)
    const rest = new URL(request.url).pathname.slice(`/${locale}`.length)
    const notEnabled = () => notFoundPage({
      request, env, shellPath: HOME_SHELL, brand, label: strings(locale).home, site, lang: locale, staticOnly: true,
    })

    if (!localeEnabled(locale)) return notEnabled()
    if (rest === '' || rest === '/') return renderLocalizedListing({ request, env, edge, locale, kind: 'home', site, brand })
    if (rest === '/services' || rest === '/services/') {
      return renderLocalizedListing({ request, env, edge, locale, kind: 'directory', site, brand })
    }
    const slug = rest.match(/^\/services\/([^/]+)\/?$/)?.[1]
    if (isServiceSlug(slug)) return renderLocalizedService({ request, env, edge, locale, slug, site, brand })
    return notEnabled()
  }, { edgeCached: true })
}

function projectBody({ project, brand, site }) {
  const related = project.relatedServices.length ? `<section aria-labelledby="related-heading">
      <h2 id="related-heading">Related services</h2>
      <ul>${project.relatedServices.map((item) => `<li><a href="/services/${escapeHtml(item.slug)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul>
    </section>` : ''
  const photo = project.photo?.imageUrl ? `<img src="${escapeHtml(absoluteUrl(site, project.photo.imageUrl))}" alt="${escapeHtml(project.photo.alt)}">` : ''
  return `<main id="top" class="recent service-page project-page">
  <div class="frame">
    <nav aria-label="Breadcrumb"><ol>
      <li><a href="/">Home</a></li>
      <li><a href="/projects">Projects</a></li>
      <li aria-current="page">${escapeHtml(project.title)}</li>
    </ol></nav>
    <article>
      <h1>${escapeHtml(project.title)}</h1>
      <p>${escapeHtml(project.category)}</p>
      ${photo}
      ${project.description ? `<p>${escapeHtml(project.description)}</p>` : ''}
      ${related}
      <p><a href="/projects">All projects</a> · ${escapeHtml(brand)}</p>
    </article>
  </div>
</main>`
}

export const renderProjectPage = guarded(async ({ request, env }) => {
  const site = publicSite(env)
  const slug = new URL(request.url).pathname.match(/^\/projects\/([^/]+)\/?$/)?.[1]
  if (!isServiceSlug(slug)) {
    return notFoundPage({ request, env, shellPath: PROJECT_SHELL, brand: BRAND_FALLBACK, label: 'Project', site })
  }

  let detail
  let brand = BRAND_FALLBACK
  try {
    ;[detail, brand] = await Promise.all([fetchPublicJson(env, `/api/projects/${slug}`), loadSettings(env)])
  } catch {
    return unavailableDetail({ request, env, shellPath: PROJECT_SHELL, label: 'Project', brand, site })
  }
  if (!detail.found) return notFoundPage({ request, env, shellPath: PROJECT_SHELL, brand, label: 'Project', site })

  const raw = detail.data
  const project = {
    slug: raw.slug,
    title: clean(raw.title, 150),
    category: clean(raw.category, 100),
    description: clean(raw.description, 1200) || null,
    photo: raw.photo ?? null,
    relatedServices: Array.isArray(raw.relatedServices)
      ? raw.relatedServices.filter((item) => isServiceSlug(item?.slug)).map((item) => ({ slug: item.slug, title: clean(item.title, 120) }))
      : [],
  }
  if (project.slug !== slug || !project.title) {
    return unavailableDetail({ request, env, shellPath: PROJECT_SHELL, label: 'Project', brand, site })
  }

  const canonical = `${site}/projects/${slug}`
  const description = truncate(project.description || `${project.category} project completed by ${brand}.`, 155)
  const robots = robotsFor(request, site, 200)
  const head = pageHead({
    title: projectTitle(project.title, brand),
    description,
    canonical,
    robots,
    ogImage: project.photo?.imageUrl ? absoluteUrl(site, project.photo.imageUrl) : null,
    structuredData: [breadcrumbs(site, [
      { name: 'Home', path: '/' },
      { name: 'Projects', path: '/projects' },
      { name: project.title, path: `/projects/${slug}` },
    ])],
    brand,
  })
  const body = projectBody({ project, brand, site })
  return renderShell({ request, env, shellPath: PROJECT_SHELL, status: 200, head, body, robots })
})

export const renderSitemap = guarded(async ({ env }) => {
  const site = publicSite(env)
  // Never publish an empty sitemap during an outage; that would look like every page was removed.
  const result = await fetchPublicJson(env, '/api/catalogue?include=services,projects')
  if (!result.found) return unavailableResponse()
  // Services hidden from search (seo.indexable false) are left out entirely.
  const services = (result.data.services ?? [])
    .filter((service) => isServiceSlug(service?.slug) && service.seo?.indexable !== false)
    .map((service) => ({ ...service, locales: enabledLocales(service.locales ?? []) }))
  const projects = (result.data.projects ?? []).filter((project) => isServiceSlug(project?.slug))

  const localizedPages = [
    { path: '/', alternates: listingAlternates(site, 'home') },
    { path: '/services', alternates: listingAlternates(site, 'directory') },
  ]
  for (const locale of LOCALES.filter(localeEnabled)) {
    localizedPages.push({ path: `/${locale}/`, alternates: listingAlternates(site, 'home') })
    localizedPages.push({ path: `/${locale}/services`, alternates: listingAlternates(site, 'directory') })
  }
  for (const service of services) {
    for (const locale of service.locales) {
      localizedPages.push({
        path: `/${locale}/services/${service.slug}`,
        alternates: serviceAlternates(site, service.slug, service.locales),
      })
    }
  }

  const xml = sitemapXml(site, {
    services: services.map((service) => ({ ...service, alternates: serviceAlternates(site, service.slug, service.locales) })),
    projects,
    pages: indexablePages.filter((path) => path !== '/' && path !== '/services'),
    localizedPages,
  })
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300',
    },
  })
})
