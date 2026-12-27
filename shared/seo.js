// Pure SEO helpers shared by the Pages Functions and their tests. No Node-only or Worker-only APIs here.
import { fill, strings } from './i18n.js'
import { clean, serviceTitle, truncate } from './seo-text.js'

export { clean, projectTitle, serviceTitle, truncate } from './seo-text.js'

export const DEFAULT_SITE_ORIGIN = 'https://gharone.in'
export const BRAND_FALLBACK = 'Ghar One'
export const CITY = 'Visakhapatnam'
export const STATE = 'Andhra Pradesh'

const LOOPBACK = new Set(['localhost', '127.0.0.1'])
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const isServiceSlug = (value) => typeof value === 'string' && value.length <= 120 && SLUG.test(value)

export function siteOrigin(value = DEFAULT_SITE_ORIGIN) {
  const url = new URL(value)
  const loopback = url.protocol === 'http:' && LOOPBACK.has(url.hostname)
  if (url.protocol !== 'https:' && !loopback) throw new Error('site origin must use HTTPS')
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('site origin must be bare')
  return url.origin
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

// JSON placed inside a <script> element must not be able to close it.
export function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}

const joinNames = (names, and = 'and') => names.length <= 1 ? names.join('') :
  `${names.slice(0, -1).join(', ')} ${and} ${names.at(-1)}`

const formatRupees = (paise) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', trailingZeroDisplay: 'stripIfInteger',
}).format(paise / 100)

export function subServicePriceText({ priceType, pricePaise, priceUnit }, t = strings('en')) {
  if (priceType === 'REQUEST' || pricePaise == null) return t.priceOnRequest
  return `${priceType === 'FROM' ? t.from + ' ' : ''}${formatRupees(pricePaise)}${priceUnit ? ' / ' + priceUnit : ''}`
}

// Localities come from the database, nearest Andhra University first. A locality without a name in the
// requested language is left out rather than shown in English on a localized page.
export function localityNames(localities = [], locale = 'en') {
  const key = locale === 'te' ? 'nameTe' : locale === 'hi' ? 'nameHi' : 'name'
  return localities
    .filter((item) => item && item.active !== false)
    .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
    .map((item) => clean(item[key], 80))
    .filter(Boolean)
}

// Keep only well-formed [heading, text] pairs from stored JSON.
const pairs = (value) => (Array.isArray(value) ? value : [])
  .filter((entry) => Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string')
  .map(([first, second]) => [clean(first, 300), clean(second, 1200)])

// The service-area sentence always stays, so the local targeting is never truncated away.
export function serviceDescription(service, subServices = [], t = strings('en')) {
  const names = subServices.map((item) => clean(item.title, 80)).filter(Boolean)
  const summary = truncate(clean(service.summary, 300), 155 - t.areaSentence.length - 1)
  const withOptions = names.length ? `${summary} ${t.optionsInclude} ${joinNames(names.slice(0, 4), t.and)}.` : summary
  const full = `${withOptions} ${t.areaSentence}`
  return full.length <= 155 ? full : `${summary} ${t.areaSentence}`
}

const absolute = (origin, path) => path && (path.startsWith('http') ? path : new URL(path, origin).href)

// Normalise a public service payload from the existing catalogue API.
export function normaliseService(raw) {
  const subServices = Array.isArray(raw.subServices) ? raw.subServices : []
  return {
    slug: raw.slug,
    title: clean(raw.title, 120),
    summary: clean(raw.summary, 400),
    intro: clean(raw.intro, 1200),
    items: Array.isArray(raw.items) ? raw.items.map((item) => clean(item, 120)).filter(Boolean) : [],
    process: pairs(raw.process),
    faqs: pairs(raw.faqs).map(([question, answer]) => ({ question, answer })),
    imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : null,
    alt: clean(raw.alt, 200),
    subServices: subServices.map((item) => ({
      title: clean(item.title, 120),
      description: clean(item.description, 600),
      alt: clean(item.alt, 200),
      imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : null,
      priceType: item.priceType,
      pricePaise: Number.isInteger(item.pricePaise) ? item.pricePaise : null,
      priceUnit: clean(item.priceUnit, 40) || null,
    })),
    relatedServices: Array.isArray(raw.relatedServices)
      ? raw.relatedServices.filter((item) => isServiceSlug(item?.slug)).map((item) => ({ slug: item.slug, title: clean(item.title, 120) }))
      : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    // Manual overrides from the admin SEO settings. Null means "use the generated value".
    seo: {
      title: clean(raw.seo?.title, 70) || null,
      description: clean(raw.seo?.description, 155) || null,
      indexable: raw.seo?.indexable !== false,
    },
    locales: Array.isArray(raw.locales) ? raw.locales.filter((locale) => typeof locale === 'string') : [],
  }
}

function organization(origin, brand) {
  return { '@type': 'Organization', '@id': `${origin}/#organization`, name: brand, url: `${origin}/` }
}

// Service area: the city plus the database localities. No physical address is ever published.
const areaServed = (localities, locale) => [
  { '@type': 'City', name: CITY, containedInPlace: { '@type': 'State', name: STATE } },
  ...localityNames(localities, locale).map((name) => ({ '@type': 'Place', name: `${name}, ${CITY}` })),
]

export function breadcrumbs(origin, trail) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((entry, index) => ({
      '@type': 'ListItem', position: index + 1, name: entry.name, item: `${origin}${entry.path}`,
    })),
  }
}

export function serviceStructuredData({ service, origin, brand, canonical, description, localities = [], locale = 'en', pathPrefix = '' }) {
  const t = strings(locale)
  const offers = service.subServices.map((item) => {
    const offer = { '@type': 'Offer', itemOffered: { '@type': 'Service', name: item.title, description: item.description || undefined } }
    // Only publish a price when it is fixed. "From" and "on request" prices are not accurate as a single value.
    if (item.priceType === 'FIXED' && item.pricePaise != null) {
      offer.price = (item.pricePaise / 100).toFixed(2)
      offer.priceCurrency = 'INR'
    }
    return offer
  })
  const serviceNode = {
    '@type': 'Service',
    '@id': `${canonical}#service`,
    name: service.title,
    description,
    url: canonical,
    ...(locale !== 'en' ? { inLanguage: locale } : {}),
    provider: organization(origin, brand),
    areaServed: areaServed(localities, locale),
    ...(service.imageUrl ? { image: absolute(origin, service.imageUrl) } : {}),
    ...(offers.length ? { hasOfferCatalog: { '@type': 'OfferCatalog', name: `${service.title} options`, itemListElement: offers } } : {}),
  }
  return [
    serviceNode,
    breadcrumbs(origin, [
      { name: t.home, path: `${pathPrefix}/` },
      { name: t.services, path: `${pathPrefix}/services` },
      { name: service.title, path: `${pathPrefix}/services/${service.slug}` },
    ]),
  ]
}

const serviceList = (items) => items.length ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''

export function serviceBody({ service, origin, brand, canonical, description, localities = [], locale = 'en', pathPrefix = '' }) {
  const t = strings(locale)
  const names = localityNames(localities, locale).slice(0, 5)
  // Raw names here: the whole sentence is escaped once when it is written out below.
  const areas = names.length ? fill(t.areaSuffix, { areas: joinNames(names, t.and) }) : ''
  const related = service.relatedServices.length ? `<section aria-labelledby="related-heading">
      <h2 id="related-heading">${escapeHtml(t.related)}</h2>
      <ul>${service.relatedServices.map((item) => `<li><a href="${pathPrefix}/services/${escapeHtml(item.slug)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul>
    </section>` : ''
  const subServices = service.subServices.length ? `<section aria-labelledby="options-heading">
      <h2 id="options-heading">${escapeHtml(t.options)}</h2>
      <ul>${service.subServices.map((item) => `<li>
        <h3>${escapeHtml(item.title)}</h3>
        ${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}
        <p>${escapeHtml(subServicePriceText(item, t))}</p>
      </li>`).join('')}</ul>
    </section>` : ''
  const process = service.process.length ? `<section aria-labelledby="process-heading">
      <h2 id="process-heading">${escapeHtml(t.process)}</h2>
      <ol>${service.process.map(([step, detail]) => `<li><h3>${escapeHtml(step)}</h3><p>${escapeHtml(detail)}</p></li>`).join('')}</ol>
    </section>` : ''
  const faqs = service.faqs.length ? `<section id="faq" aria-labelledby="faq-heading">
      <h2 id="faq-heading">${escapeHtml(t.faq)}</h2>
      <dl>${service.faqs.map(({ question, answer }) => `<dt>${escapeHtml(question)}</dt><dd>${escapeHtml(answer)}</dd>`).join('')}</dl>
    </section>` : ''
  const image = service.imageUrl ? `<img src="${escapeHtml(absolute(origin, service.imageUrl))}" alt="${escapeHtml(service.alt)}">` : ''
  // The enquiry form exists only in English, so localized pages link to it without a language prefix.
  const estimateHref = `/contact.html?service=${encodeURIComponent(service.slug)}#enquire`
  return `<main id="top" class="recent service-page"${locale !== 'en' ? ` lang="${locale}"` : ''}>
  <div class="frame">
    <nav aria-label="Breadcrumb"><ol>
      <li><a href="${pathPrefix}/">${escapeHtml(t.home)}</a></li>
      <li><a href="${pathPrefix}/services">${escapeHtml(t.services)}</a></li>
      <li aria-current="page">${escapeHtml(service.title)}</li>
    </ol></nav>
    <article>
      <h1>${escapeHtml(service.title)}</h1>
      <p>${escapeHtml(service.summary)}</p>
      ${image}
      ${service.intro ? `<p>${escapeHtml(service.intro)}</p>` : ''}
      ${service.items.length ? `<section aria-labelledby="included-heading"><h2 id="included-heading">${escapeHtml(t.included)}</h2>${serviceList(service.items)}</section>` : ''}
      ${process}
      ${subServices}
      ${faqs}
      <section aria-labelledby="area-heading">
        <h2 id="area-heading">${escapeHtml(t.area)}</h2>
        <p>${escapeHtml(fill(t.areaBody, { brand, areas }))}</p>
      </section>
      ${related}
      <p><a href="${estimateHref}">${escapeHtml(t.estimate)} ${escapeHtml(service.title)}</a></p>
    </article>
  </div>
</main>`
}

// Build the head tags for a page. `robots` is 'index' or 'noindex'.
// `alternates` lists { hreflang, href }; pass it only when the corresponding translated pages are published.
export function pageHead({ title, description, canonical, robots, ogImage, structuredData = [], brand, alternates = [], lang = 'en' }) {
  const ogLocale = { en: 'en_IN', te: 'te_IN', hi: 'hi_IN' }[lang] ?? 'en_IN'
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta name="robots" content="${robots === 'index' ? 'index, follow' : 'noindex, nofollow'}">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    ...alternates.map(({ hreflang, href }) => `<link rel="alternate" hreflang="${escapeHtml(hreflang)}" href="${escapeHtml(href)}">`),
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escapeHtml(brand)}">`,
    `<meta property="og:locale" content="${ogLocale}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">`,
    ...(ogImage ? [`<meta property="og:image" content="${escapeHtml(ogImage)}">`] : []),
    ...structuredData.map((data) => `<script type="application/ld+json">${jsonForScript({ '@context': 'https://schema.org', ...data })}</script>`),
  ]
  return tags.join('\n  ')
}

// Replace the metadata and root element of the known SPA shell. Returns null when the shell is not recognised.
// `staticOnly` removes the app scripts, so a localized page is not replaced by the English client app.
export function applyShell(shell, { head, body, lang = 'en', staticOnly = false }) {
  if (!/<head>/.test(shell) || !/<div id="root"><\/div>/.test(shell)) return null
  let stripped = shell
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/\s*<meta name="(?:description|robots)"[^>]*>/gi, '')
    .replace(/\s*<link rel="canonical"[^>]*>/gi, '')
  if (staticOnly) stripped = stripped.replace(/\s*<script\b[^>]*\bsrc=[^>]*><\/script>/gi, '')
  if (lang !== 'en') stripped = stripped.replace(/<html lang="[^"]*"/i, `<html lang="${lang}"`)
  // Insert before </head> so the charset and viewport declarations stay within the first 1024 bytes.
  return stripped
    .replace('</head>', `  ${head}\n</head>`)
    .replace('<div id="root"></div>', `<div id="root">${body ?? ''}</div>`)
}

// Sitemap entries. A URL lists its language alternates only when those translated pages are published.
export function sitemapXml(origin, { services = [], projects = [], pages = [], localizedPages = [] }) {
  const urls = [
    ...pages.map((path) => ({ loc: `${origin}${path}` })),
    ...localizedPages.map((page) => ({ loc: `${origin}${page.path}`, alternates: page.alternates })),
    ...services.map((service) => ({
      loc: `${origin}/services/${service.slug}`,
      lastmod: dateOnly(service.updatedAt),
      alternates: service.alternates,
    })),
    ...projects.map((project) => ({ loc: `${origin}/projects/${project.slug}` })),
  ]
  const entries = urls.map(({ loc, lastmod, alternates = [] }) => [
    '  <url>',
    `    <loc>${escapeXml(loc)}</loc>`,
    ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
    ...alternates.map(({ hreflang, href }) => `    <xhtml:link rel="alternate" hreflang="${escapeXml(hreflang)}" href="${escapeXml(href)}"/>`),
    '  </url>',
  ].join('\n'))
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`
}

export const indexablePages = ['/', '/services', '/projects', '/contact', '/privacy', '/terms']

// Language alternates for one service: English plus each enabled locale that has a published translation.
export function serviceAlternates(origin, slug, locales = []) {
  if (!locales.length) return []
  return [
    { hreflang: 'en', href: `${origin}/services/${slug}` },
    ...locales.map((locale) => ({ hreflang: locale, href: `${origin}/${locale}/services/${slug}` })),
    { hreflang: 'x-default', href: `${origin}/services/${slug}` },
  ]
}

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character])
}

function dateOnly(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}
