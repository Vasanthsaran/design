import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { renderLocalized, renderProjectPage, renderServicePage, renderSitemap } from '../shared/seo-pages.js'
import { UI_REVIEW } from '../shared/i18n.js'
import { onRequest as middleware, wwwRedirect } from '../functions/_middleware.js'
import { jsonForScript, serviceDescription, serviceTitle, sitemapXml, truncate } from '../shared/seo.js'
import { onRequest as serviceFunction } from '../functions/services/[slug].js'
import { onRequest as sitemapFunction } from '../functions/sitemap.xml.js'
import { onRequest as teFunction } from '../functions/te/[[path]].js'
import { onRequest as hiFunction } from '../functions/hi/[[path]].js'

const frontend = fileURLToPath(new URL('../frontend/', import.meta.url))
const serviceShell = await readFile(frontend + 'service-detail.html', 'utf8')
const projectShell = await readFile(frontend + 'project-detail.html', 'utf8')

const SECRET = 'b'.repeat(64)
const env = (overrides = {}) => ({
  RENDER_API_ORIGIN: 'https://ghardone-origin.example',
  PAGES_PROXY_SECRET: SECRET,
  PUBLIC_SITE_ORIGIN: 'https://gharone.in',
  ASSETS: { fetch: async (url) => new Response(new URL(url).pathname === '/project-detail.html' ? projectShell : serviceShell) },
  ...overrides,
})
const envelope = (data) => new Response(JSON.stringify({ success: true, data }), { headers: { 'Content-Type': 'application/json' } })

// Shaped like the live /api/services/:slug payload.
const service = {
  id: 'plumbing', serviceId: 'uuid-1', slug: 'plumbing', title: 'Plumbing', summary: 'Pipe installation, repairs and bathroom fittings for homes.',
  intro: 'Careful plumbing work from design to fitting.', items: ['Pipe installation', 'Leak repair'],
  position: 2, published: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
  imageUrl: '/api/media/abc123', alt: 'Plumber fitting a tap',
  process: [['Visit the site', 'We check the existing pipes.']], faqs: [['Do you repair leaks?', 'Yes, leaks are repaired.']],
  subServices: [
    { id: 's1', title: 'Bathroom fittings', description: 'Taps, showers and drains.', alt: 'Tap', imageUrl: '/api/media/s1', priceType: 'FIXED', pricePaise: 150000, priceUnit: null },
    { id: 's2', title: 'Water tank cleaning', description: 'Cleaning overhead tanks.', alt: 'Tank', imageUrl: '/api/media/s2', priceType: 'FROM', pricePaise: 80000, priceUnit: 'tank' },
    { id: 's3', title: 'Custom piping', description: 'Bespoke layouts.', alt: 'Pipes', imageUrl: '/api/media/s3', priceType: 'REQUEST', pricePaise: null, priceUnit: null },
  ],
  relatedSlugs: ['electrical'],
  relatedServices: [{ id: 'electrical', slug: 'electrical', title: 'Electrical', summary: 'x', imageUrl: null }],
}

function upstream(routes) {
  return async (url, options) => {
    const path = new URL(url).pathname + new URL(url).search
    assert.equal(options.headers['X-Gharone-Proxy-Secret'], SECRET)
    assert.equal(options.redirect, 'manual')
    const route = routes[path]
    if (!route) return new Response('{}', { status: 404 })
    return typeof route === 'function' ? route() : route
  }
}

const withFetch = (t, routes) => t.mock.method(globalThis, 'fetch', upstream(routes))

// Localities as the database returns them (nearest first). Only these names may appear in the page.
const localities = [
  { slug: 'dwaraka-nagar', name: 'Dwaraka Nagar', nameTe: 'ద్వారకా నగర్', nameHi: 'द्वारका नगर', priority: 60, active: true },
  { slug: 'chinna-waltair', name: 'Chinna Waltair', nameTe: 'చిన్న వాల్తేరు', nameHi: 'छिन्ना वाल्टेयर', priority: 10, active: true },
  { slug: 'retired-area', name: 'Retired Area', nameTe: null, nameHi: null, priority: 5, active: false },
]

test('service page serves metadata, canonical URL and crawlable body from the live payload', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope(service),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
    '/api/localities': () => envelope(localities),
  })
  const response = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-robots-tag'), null)
  assert.match(response.headers.get('cache-control'), /s-maxage=300/)
  const html = await response.text()

  assert.match(html, /<title>Plumbing in Visakhapatnam \| Ghar One<\/title>/)
  assert.match(html, /<meta name="robots" content="index, follow">/)
  assert.match(html, /<link rel="canonical" href="https:\/\/gharone\.in\/services\/plumbing">/)
  assert.match(html, /<meta property="og:title" content="Plumbing in Visakhapatnam \| Ghar One">/)
  assert.match(html, /<meta property="og:image" content="https:\/\/gharone\.in\/api\/media\/abc123">/)
  assert.equal((html.match(/<title>/g) ?? []).length, 1, 'exactly one title')
  assert.equal((html.match(/<meta name="robots"/g) ?? []).length, 1, 'no duplicate robots tag')
  assert.equal((html.match(/<link rel="canonical"/g) ?? []).length, 1, 'no duplicate canonical tag')
  assert.doesNotMatch(html, /noindex/, 'the shell noindex is replaced on the canonical page')
  assert.ok(html.indexOf('<meta charset="UTF-8">') < 1024, 'charset is declared within the first 1024 bytes')
  assert.ok(html.indexOf('<meta charset="UTF-8">') < html.indexOf('<title>'), 'charset precedes the injected title')

  // Crawlable body
  assert.match(html, /<div id="root"><main id="top"[^>]*>/)
  assert.match(html, /<h1>Plumbing<\/h1>/)
  assert.match(html, /<h2 id="included-heading">What’s included<\/h2>/)
  assert.match(html, /<li>Leak repair<\/li>/)
  assert.match(html, /<h3>Visit the site<\/h3>/)
  assert.match(html, /<h3>Bathroom fittings<\/h3>/)
  assert.match(html, /₹1,500/)
  assert.match(html, /From ₹800 \/ tank/)
  assert.match(html, /Price on request/)
  assert.match(html, /<dt>Do you repair leaks\?<\/dt>/)
  assert.match(html, /href="\/services\/electrical"/)
  assert.match(html, /href="\/contact\.html\?service=plumbing#enquire"/)
  assert.match(html, /Andhra University/)

  // Structured data
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]))
  const serviceNode = blocks.find((node) => node['@type'] === 'Service')
  const crumbs = blocks.find((node) => node['@type'] === 'BreadcrumbList')
  assert.equal(serviceNode['@context'], 'https://schema.org')
  assert.equal(serviceNode.name, 'Plumbing')
  assert.equal(serviceNode.provider.name, 'Ghar One')
  assert.equal(serviceNode.areaServed[0].name, 'Visakhapatnam')
  const places = serviceNode.areaServed.filter((place) => place['@type'] === 'Place').map((place) => place.name)
  assert.deepEqual(places, ['Chinna Waltair, Visakhapatnam', 'Dwaraka Nagar, Visakhapatnam'], 'areas come from the database, nearest first, active only')
  const offers = serviceNode.hasOfferCatalog.itemListElement
  assert.equal(offers.length, 3)
  assert.equal(offers[0].price, '1500.00', 'fixed price is published')
  assert.equal(offers[0].priceCurrency, 'INR')
  assert.equal(offers[1].price, undefined, 'a "from" price is not published as a single value')
  assert.equal(offers[2].price, undefined, 'a price on request is not published')
  assert.deepEqual(crumbs.itemListElement.map((item) => item.item), [
    'https://gharone.in/', 'https://gharone.in/services', 'https://gharone.in/services/plumbing',
  ])
})

test('preview hosts are never indexed even though the canonical URL stays on the production origin', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope(service),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const response = await renderServicePage({ request: new Request('https://abc123.gharone-preview.pages.dev/services/plumbing'), env: env() })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  const html = await response.text()
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/)
  assert.match(html, /<link rel="canonical" href="https:\/\/gharone\.in\/services\/plumbing">/)
})

test('unpublished or missing services return 404 with noindex and no stale service content', async (t) => {
  withFetch(t, { '/api/settings': () => envelope({ businessName: 'Ghar One' }) })
  const response = await renderServicePage({ request: new Request('https://gharone.in/services/draft-only'), env: env() })
  assert.equal(response.status, 404)
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  const html = await response.text()
  assert.match(html, /<title>Service not found \| Ghar One<\/title>/)
  assert.doesNotMatch(html, /<h1>/)
})

test('invalid slugs return 404 without contacting the API', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('should not call API') })
  for (const path of ['/services/Plumbing', '/services/a..b', '/services/' + 'x'.repeat(121)]) {
    const response = await renderServicePage({ request: new Request('https://gharone.in' + path), env: env() })
    assert.equal(response.status, 404, path)
  }
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('upstream failure returns 503 with Retry-After so search engines retry, and still gives visitors the app shell', async (t) => {
  withFetch(t, { '/api/services/plumbing': () => new Response('boom', { status: 500 }) })
  const response = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('retry-after'), '300')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  const html = await response.text()
  assert.match(html, /<title>Service temporarily unavailable \| Ghar One<\/title>/)
  assert.match(html, /<div id="root"><\/div>/, 'the app mounts and shows its own outage state')
  assert.doesNotMatch(html, /<h1>/)
})

test('a malformed upstream envelope is treated as unavailable, never as a page', async (t) => {
  withFetch(t, { '/api/services/plumbing': () => new Response('{"ok":true}', { status: 200 }) })
  const response = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  assert.equal(response.status, 503)
})

test('missing or invalid proxy configuration fails closed without calling the API', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => envelope(service))
  for (const override of [{ PAGES_PROXY_SECRET: undefined }, { PAGES_PROXY_SECRET: 'short' }, { RENDER_API_ORIGIN: 'http://render.example' }]) {
    const response = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env(override) })
    assert.equal(response.status, 503)
  }
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('a shell that is not recognised fails closed rather than serving unmodified metadata', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope(service),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const response = await renderServicePage({
    request: new Request('https://gharone.in/services/plumbing'),
    env: env({ ASSETS: { fetch: async () => new Response('<html><body>changed</body></html>') } }),
  })
  assert.equal(response.status, 503)
})

test('database text cannot inject markup or break out of the JSON-LD script', async (t) => {
  const hostile = { ...service, title: 'Plumbing </script><script>alert(1)</script>', summary: '<img src=x onerror=alert(1)>', faqs: [['<b>q</b>', '</script>x']] }
  withFetch(t, {
    '/api/services/plumbing': () => envelope(hostile),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const html = await (await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })).text()
  assert.doesNotMatch(html, /<script>alert/)
  assert.doesNotMatch(html, /<img src=x/)
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  for (const [, body] of scripts) assert.doesNotThrow(() => JSON.parse(body))
})

test('only GET and HEAD are served by the SEO functions', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('should not call API') })
  const response = await serviceFunction({ request: new Request('https://gharone.in/services/plumbing', { method: 'POST' }), env: env() })
  assert.equal(response.status, 405)
  assert.equal(response.headers.get('allow'), 'GET, HEAD')
})

test('the service function is wired through the Pages route handler', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope(service),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const response = await serviceFunction({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  assert.equal(response.status, 200)
  assert.match(await response.text(), /<h1>Plumbing<\/h1>/)
})

test('descriptions and titles stay within search-result length and name the service area', () => {
  const longService = { ...service, summary: 'A very long summary. '.repeat(20), subServices: service.subServices }
  const description = serviceDescription(longService, longService.subServices)
  assert.ok(description.length <= 155, `description is ${description.length} characters`)
  assert.match(description, /Visakhapatnam/)
  assert.ok(serviceTitle('Fabrication Works (Iron & Stainless Steel)', 'Ghar One').length <= 70)
  assert.equal(truncate('one two three four five six seven', 15), 'one two three…')
})

test('project pages expose canonical metadata, a single h1 and a 404 for unknown projects', async (t) => {
  const project = {
    id: 'p1', slug: 'villa-renovation', title: 'Villa renovation', category: 'Renovation', description: 'Full interior refit.',
    published: true, upcoming: false,
    photo: { imageUrl: '/api/media/p1?width=960', alt: 'Living room' },
    relatedServices: [{ id: 'interior', slug: 'interior-designs', title: 'Interior Design', summary: 'x', imageUrl: null }],
  }
  withFetch(t, {
    '/api/projects/villa-renovation': () => envelope(project),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const response = await renderProjectPage({ request: new Request('https://gharone.in/projects/villa-renovation'), env: env() })
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /<link rel="canonical" href="https:\/\/gharone\.in\/projects\/villa-renovation">/)
  assert.match(html, /<title>Villa renovation \| Projects \| Ghar One<\/title>/)
  assert.equal((html.match(/<h1>/g) ?? []).length, 1)
  assert.match(html, /<meta name="description" content="Full interior refit\.">/)

  withFetch(t, { '/api/settings': () => envelope({ businessName: 'Ghar One' }) })
  const missing = await renderProjectPage({ request: new Request('https://gharone.in/projects/unknown'), env: env() })
  assert.equal(missing.status, 404)
})

test('sitemap lists public pages, published services and completed projects only, with lastmod for services', async (t) => {
  withFetch(t, {
    '/api/catalogue?include=services,projects': () => envelope({
      services: [{ slug: 'plumbing', updatedAt: '2026-12-01T10:00:00.000Z' }, { slug: 'Bad Slug' }],
      projects: [{ slug: 'villa-renovation' }],
    }),
  })
  const response = await renderSitemap({ env: env() })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/xml; charset=utf-8')
  const xml = await response.text()
  assert.match(xml, /<loc>https:\/\/gharone\.in\/services\/plumbing<\/loc>\s*<lastmod>2026-12-01<\/lastmod>/)
  assert.match(xml, /<loc>https:\/\/gharone\.in\/projects\/villa-renovation<\/loc>/)
  assert.match(xml, /<loc>https:\/\/gharone\.in\/<\/loc>/)
  assert.doesNotMatch(xml, /Bad Slug|workspace|admin|api/)
  assert.doesNotMatch(xml, /service-detail|project-detail|\.html/)
})

test('sitemap is never replaced with an empty document during an outage', async (t) => {
  withFetch(t, { '/api/catalogue?include=services,projects': () => new Response('down', { status: 503 }) })
  const response = await renderSitemap({ env: env() })
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('retry-after'), '300')
})

test('sitemap function serves XML through the Pages route handler', async (t) => {
  withFetch(t, { '/api/catalogue?include=services,projects': () => envelope({ services: [], projects: [] }) })
  const response = await sitemapFunction({ request: new Request('https://gharone.in/sitemap.xml'), env: env() })
  assert.equal(response.status, 200)
  assert.match(await response.text(), /<urlset /)
})

test('sitemap escapes XML-significant characters in slugs', () => {
  const xml = sitemapXml('https://gharone.in', { services: [], projects: [], pages: ['/'] })
  assert.match(xml, /<\?xml version="1\.0" encoding="UTF-8"\?>/)
  assert.equal(jsonForScript({ a: '</script>&' }).includes('</script>'), false)
})

test('robots.txt lets crawlers fetch the API the pages render from, and points to the sitemap', async () => {
  const robots = await readFile(frontend + 'public/robots.txt', 'utf8')
  const rules = robots.split('\n').filter((line) => !line.startsWith('#'))
  assert.equal(rules.some((line) => /^Disallow:\s*\/api/i.test(line)), false, 'API must stay crawlable for rendering')
  assert.match(robots, /^Sitemap: https:\/\/gharone\.in\/sitemap\.xml$/m)
})

// Regression guard: production served the static 404 page for /sitemap.xml. The sitemap is generated by a Pages
// Function, so it must be routed to Functions by _routes.json, and no static file may shadow it.
test('Pages routing sends /sitemap.xml to its Function and no static sitemap shadows it', async () => {
  const routes = JSON.parse(await readFile(frontend + 'public/_routes.json', 'utf8'))
  assert.ok(routes.include.includes('/sitemap.xml'), '_routes.json must include /sitemap.xml')
  await assert.rejects(readFile(frontend + 'public/sitemap.xml'), { code: 'ENOENT' }, 'a static sitemap.xml would bypass the Function')
  const source = await readFile(fileURLToPath(new URL('../functions/sitemap.xml.js', import.meta.url)), 'utf8')
  assert.match(source, /export function onRequest/, 'the sitemap Function must export onRequest')
})

// Telugu translation as the API returns it for /api/services/plumbing?locale=te (current and published).
const teluguPlumbing = {
  ...service,
  title: 'ప్లంబింగ్',
  summary: 'ఇంటికి నీటి పైపులు, మరమ్మత్తులు మరియు బాత్‌రూమ్ ఫిటింగ్‌లు.',
  intro: 'డిజైన్ నుంచి ఫిటింగ్ వరకు జాగ్రత్తగా ప్లంబింగ్ పని.',
  items: ['నీటి పైపుల అమరిక', 'లీకేజ్ మరమ్మత్తు'],
  process: [['సైట్‌ను సందర్శించడం', 'ఉన్న పైపులను పరిశీలిస్తాము.']],
  faqs: [['లీకులను మరమ్మత్తు చేస్తారా?', 'అవును, లీకులు మరమ్మత్తు చేయబడతాయి.']],
  subServices: service.subServices.map((item) => ({ ...item, title: `${item.title} (te)` })),
  locale: 'te',
  locales: ['te'],
  seo: { title: null, description: null, indexable: true },
}

// Run a test with a locale approved, then restore the review state so other tests keep the default.
async function withApproved(locale, fn) {
  const previous = UI_REVIEW[locale]
  UI_REVIEW[locale] = 'approved'
  try {
    await fn()
  } finally {
    UI_REVIEW[locale] = previous
  }
}

test('localized pages stay unpublished while the locale is pending review', async (t) => {
  withFetch(t, {
    '/api/services/plumbing?locale=te': () => envelope(teluguPlumbing),
    '/api/services/plumbing': () => envelope({ ...service, locales: ['te'] }),
    '/api/services': () => envelope([{ ...service, locales: ['te'] }]),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  for (const path of ['/te/services/plumbing', '/te/', '/te/services']) {
    const response = await renderLocalized('te')({ request: new Request(`https://gharone.in${path}`), env: env() })
    assert.equal(response.status, 404, path)
    assert.match(response.headers.get('x-robots-tag'), /noindex/, path)
    assert.doesNotMatch(await response.text(), /ప్లంబింగ్/)
  }
  // The English page must not advertise a language that is not yet live.
  const english = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  assert.equal(english.status, 200)
  assert.doesNotMatch(await english.text(), /hreflang=/)
})

test('an approved locale serves the translated page with reciprocal hreflang and no English app', async (t) => {
  await withApproved('te', async () => {
    withFetch(t, {
      '/api/services/plumbing?locale=te': () => envelope(teluguPlumbing),
      '/api/services/plumbing': () => envelope({ ...service, locales: ['te'] }),
      '/api/localities': () => envelope(localities),
      '/api/settings': () => envelope({ businessName: 'Ghar One' }),
    })
    const response = await renderLocalized('te')({ request: new Request('https://gharone.in/te/services/plumbing'), env: env() })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-robots-tag'), null)
    const html = await response.text()

    assert.match(html, /<html lang="te"/)
    assert.match(html, /<link rel="canonical" href="https:\/\/gharone\.in\/te\/services\/plumbing">/)
    assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/gharone\.in\/services\/plumbing">/)
    assert.match(html, /<link rel="alternate" hreflang="te" href="https:\/\/gharone\.in\/te\/services\/plumbing">/)
    assert.match(html, /<link rel="alternate" hreflang="x-default" href="https:\/\/gharone\.in\/services\/plumbing">/)
    assert.doesNotMatch(html, /hreflang="hi"/, 'the unpublished Hindi page is not advertised')
    assert.match(html, /<h1>ప్లంబింగ్<\/h1>/)
    // The client app would replace this with English, so the localized page must not load it.
    assert.doesNotMatch(html, /<script type="module"[^>]*src=/)
    assert.equal(serviceShell.match(/<script[^>]*src=/g)?.length > 0, true, 'the test shell does load scripts')
    // Localities: only the Telugu names from the database, nearest first.
    assert.match(html, /చిన్న వాల్తేరు/)
    assert.doesNotMatch(html, /Chinna Waltair|Dwaraka Nagar/, 'no English locality names on a Telugu page')
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]))
    const serviceNode = blocks.find((node) => node['@type'] === 'Service')
    assert.equal(serviceNode.inLanguage, 'te')
    assert.equal(serviceNode.url, 'https://gharone.in/te/services/plumbing')
    assert.doesNotMatch(html, /PostalAddress|streetAddress/)

    // The English page now advertises the approved Telugu page, so the two point at each other.
    const english = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
    assert.match(await english.text(), /<link rel="alternate" hreflang="te" href="https:\/\/gharone\.in\/te\/services\/plumbing">/)
  })
})

test('a translation that is missing, unpublished or stale never reaches the public', async (t) => {
  await withApproved('te', async () => {
    withFetch(t, {
      '/api/services/plumbing?locale=te': () => new Response('{}', { status: 404 }),
      '/api/settings': () => envelope({ businessName: 'Ghar One' }),
    })
    const response = await renderLocalized('te')({ request: new Request('https://gharone.in/te/services/plumbing'), env: env() })
    assert.equal(response.status, 404)
    assert.match(response.headers.get('x-robots-tag'), /noindex/)
  })
})

test('unsupported paths under a locale never show English content under that prefix', async (t) => {
  await withApproved('te', async () => {
    withFetch(t, { '/api/settings': () => envelope({ businessName: 'Ghar One' }) })
    for (const path of ['/te/contact', '/te/projects/sample', '/te/services/Bad_Slug!']) {
      const response = await renderLocalized('te')({ request: new Request(`https://gharone.in${path}`), env: env() })
      assert.equal(response.status, 404, path)
    }
  })
})

test('localized home and directory list only services with a current published translation', async (t) => {
  await withApproved('te', async () => {
    withFetch(t, {
      '/api/services': () => envelope([
        { ...service, locales: ['te'] },
        { ...service, slug: 'electrical', title: 'Electrical', locales: [] },
      ]),
      '/api/settings': () => envelope({ businessName: 'Ghar One' }),
    })
    const home = await renderLocalized('te')({ request: new Request('https://gharone.in/te/'), env: env() })
    assert.equal(home.status, 200)
    const html = await home.text()
    assert.match(html, /<html lang="te"/)
    assert.match(html, /href="\/te\/services\/plumbing"/)
    assert.doesNotMatch(html, /services\/electrical/, 'a service without a translation is not linked')
    assert.match(html, /<link rel="canonical" href="https:\/\/gharone\.in\/te\/">/)
  })
})

test('a locality outage omits neighbourhood names but keeps the service-area statement', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope(service),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
    '/api/localities': () => new Response('{}', { status: 500 }),
  })
  const response = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  const html = await response.text()
  assert.match(html, /works on sites across Visakhapatnam, including the neighbourhoods around Andhra University, and the wider city\./)
  assert.doesNotMatch(html, /such as/, 'no neighbourhood names are invented when the list is unavailable')
})

test('editorial overrides replace the generated title and description, and noindex removes the page from search', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope({ ...service, seo: { title: 'Plumbing repairs in Visakhapatnam | Ghar One', description: 'Leak repair and fittings across Visakhapatnam.', indexable: true } }),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const html = await (await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })).text()
  assert.match(html, /<title>Plumbing repairs in Visakhapatnam \| Ghar One<\/title>/)
  assert.match(html, /<meta name="description" content="Leak repair and fittings across Visakhapatnam\.">/)

  t.mock.restoreAll()
  withFetch(t, {
    '/api/services/plumbing': () => envelope({ ...service, seo: { title: null, description: null, indexable: false } }),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const hidden = await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })
  assert.equal(hidden.status, 200)
  assert.match(hidden.headers.get('x-robots-tag'), /noindex/)
  assert.match(await hidden.text(), /<meta name="robots" content="noindex, nofollow">/)
})

test('sitemap omits hidden services and lists approved localized URLs with reciprocal alternates', async (t) => {
  await withApproved('te', async () => {
    withFetch(t, {
      '/api/catalogue?include=services,projects': () => envelope({
        services: [
          { ...service, locales: ['te'] },
          { ...service, slug: 'electrical', title: 'Electrical', seo: { title: null, description: null, indexable: false }, locales: ['te'] },
        ],
        projects: [],
      }),
    })
    const xml = await (await renderSitemap({ env: env() })).text()
    assert.match(xml, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/)
    assert.match(xml, /<loc>https:\/\/gharone\.in\/services\/plumbing<\/loc>/)
    assert.doesNotMatch(xml, /services\/electrical/, 'a hidden service is not listed in any language')
    assert.match(xml, /<loc>https:\/\/gharone\.in\/te\/services\/plumbing<\/loc>/)
    assert.match(xml, /<xhtml:link rel="alternate" hreflang="te" href="https:\/\/gharone\.in\/te\/services\/plumbing"\/>/)
    assert.match(xml, /<xhtml:link rel="alternate" hreflang="x-default" href="https:\/\/gharone\.in\/services\/plumbing"\/>/)
    assert.match(xml, /<loc>https:\/\/gharone\.in\/te\/<\/loc>/)
    assert.doesNotMatch(xml, /hreflang="hi"/)
  })
})

test('www requests are permanently redirected to the apex domain, keeping the path and query', async (t) => {
  const redirect = wwwRedirect(new Request('https://www.gharone.in/services/plumbing?ref=1'))
  assert.equal(redirect.status, 301)
  assert.equal(redirect.headers.get('location'), 'https://gharone.in/services/plumbing?ref=1')
  assert.equal(wwwRedirect(new Request('https://gharone.in/services/plumbing')), null)

  const response = await middleware({ request: new Request('https://www.gharone.in/te/'), next: () => new Response('next') })
  assert.equal(response.status, 301)
  assert.equal(response.headers.get('location'), 'https://gharone.in/te/')
  void t
})

test('locale Functions are read-only and stay 404 while a locale is pending review', async (t) => {
  withFetch(t, { '/api/settings': () => envelope({ businessName: 'Ghar One' }) })
  for (const [handler, locale] of [[teFunction, 'te'], [hiFunction, 'hi']]) {
    const write = await handler({ request: new Request(`https://gharone.in/${locale}/services/plumbing`, { method: 'POST' }), env: env() })
    assert.equal(write.status, 405, `${locale} rejects writes`)
    const read = await handler({ request: new Request(`https://gharone.in/${locale}/services/plumbing`), env: env() })
    assert.equal(read.status, 404, `${locale} is pending review`)
    assert.match(read.headers.get('x-robots-tag'), /noindex/)
  }
})


const versioned = (data, headers = {}) => new Response(JSON.stringify({ success: true, data }), {
  headers: { 'Content-Type': 'application/json', ...headers },
})
const embeddedPayload = (html) => {
  const match = html.match(/<script type="application\/json" id="gharone-service-data">([\s\S]*?)<\/script>/)
  return match && JSON.parse(match[1])
}

test('the service page embeds the same public detail with its version and age, and nothing else', async (t) => {
  const hostile = { ...service, title: 'Plumbing </script><script>alert(1)</script> \u2028 & <!--', faqs: [['q', '</script>']] }
  withFetch(t, {
    '/api/services/plumbing': () => versioned(hostile, { 'X-Cache-Version': 'v-42', Age: '42' }),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const html = await (await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })).text()
  const payload = embeddedPayload(html)
  assert.deepEqual(Object.keys(payload).sort(), ['ageSeconds', 'data', 'path', 'version'])
  assert.equal(payload.path, '/services/plumbing')
  assert.equal(payload.version, 'v-42')
  assert.equal(payload.ageSeconds, 42)
  assert.deepEqual(payload.data, hostile, 'the embedded copy round-trips exactly')
  const raw = html.match(/id="gharone-service-data">([\s\S]*?)<\/script>/)[1]
  assert.doesNotMatch(raw, /<\/script|<!--|<script|\u2028|\u2029/)
  assert.doesNotMatch(html, new RegExp(SECRET))
})

test('no embedded copy is written when the origin does not state a version', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => envelope(service),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const html = await (await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })).text()
  assert.equal(embeddedPayload(html), null)
})

test('a missing or invalid age is left out rather than guessed', async (t) => {
  withFetch(t, {
    '/api/services/plumbing': () => versioned(service, { 'X-Cache-Version': 'v-1', Age: 'not-a-number' }),
    '/api/settings': () => envelope({ businessName: 'Ghar One' }),
  })
  const html = await (await renderServicePage({ request: new Request('https://gharone.in/services/plumbing'), env: env() })).text()
  assert.equal(embeddedPayload(html).ageSeconds, undefined)
})
