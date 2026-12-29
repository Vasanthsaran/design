// Checks every published service and project page against a running backend and the built frontend shell.
// Usage: RENDER_API_ORIGIN=http://127.0.0.1:4000 PAGES_PROXY_SECRET=<64 hex> node scripts/verify-seo-pages.mjs
// Read-only: it only issues GET requests through the same functions Cloudflare Pages runs.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { SERVICE_ORDER } from '../shared/service-order.js'
import { renderProjectPage, renderServicePage, renderSitemap } from '../shared/seo-pages.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const env = {
  RENDER_API_ORIGIN: process.env.RENDER_API_ORIGIN,
  PAGES_PROXY_SECRET: process.env.PAGES_PROXY_SECRET,
  PUBLIC_SITE_ORIGIN: 'https://gharone.in',
  ASSETS: {
    fetch: async (url) => {
      const file = new URL(url).pathname.replace(/^\//, '')
      return new Response(await readFile(root + 'frontend/dist/' + file, 'utf8'), { status: 200 })
    },
  },
}
assert.ok(env.RENDER_API_ORIGIN && env.PAGES_PROXY_SECRET, 'Set RENDER_API_ORIGIN and PAGES_PROXY_SECRET')

const site = 'https://gharone.in'
const get = (path) => fetch(new URL(path, env.RENDER_API_ORIGIN), {
  headers: { 'X-Gharone-Proxy-Secret': env.PAGES_PROXY_SECRET },
}).then((response) => response.json()).then((body) => body.data)

const catalogue = await get('/api/catalogue?include=services,projects')
const report = []
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => JSON.parse(match[1]))

for (const service of catalogue.services) {
  const detail = await get(`/api/services/${service.slug}`)
  const request = new Request(`${site}/services/${service.slug}`)
  const response = await renderServicePage({ request, env })
  const html = await response.text()
  const titleMatch = html.match(/<title>([^<]*)<\/title>/)
  const description = html.match(/<meta name="description" content="([^"]*)">/)?.[1] ?? ''
  const h1s = [...html.matchAll(/<h1>([\s\S]*?)<\/h1>/g)]
  const problems = []
  if (response.status !== 200) problems.push(`status ${response.status}`)
  if (!titleMatch || titleMatch[1].length > 70) problems.push('title missing or over 70 characters')
  if (description.length === 0 || description.length > 160) problems.push(`description length ${description.length}`)
  if (!html.includes(`<link rel="canonical" href="${site}/services/${service.slug}">`)) problems.push('canonical missing')
  if (h1s.length !== 1) problems.push(`expected one h1, found ${h1s.length}`)
  if (!html.includes('<meta name="robots" content="index, follow">')) problems.push('not indexable')
  if (!html.includes('<div id="root"><main')) problems.push('crawlable body missing')
  if (!/<script type="module"/.test(html)) problems.push('app script missing')
  for (const sub of detail.subServices ?? []) {
    if (!html.includes(sub.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))) problems.push(`sub-service "${sub.title}" not in parent page`)
  }
  const blocks = jsonLd(html)
  if (!blocks.some((node) => node['@type'] === 'Service')) problems.push('Service structured data missing')
  if (!blocks.some((node) => node['@type'] === 'BreadcrumbList')) problems.push('BreadcrumbList structured data missing')
  report.push({ page: `/services/${service.slug}`, status: response.status, title: titleMatch?.[1], descriptionLength: description.length, subServices: (detail.subServices ?? []).length, problems })
}

for (const project of catalogue.projects) {
  const response = await renderProjectPage({ request: new Request(`${site}/projects/${project.slug}`), env })
  const html = await response.text()
  const problems = []
  if (response.status !== 200) problems.push(`status ${response.status}`)
  if (!html.includes(`<link rel="canonical" href="${site}/projects/${project.slug}">`)) problems.push('canonical missing')
  if (!html.includes('<meta name="robots" content="index, follow">')) problems.push('not indexable')
  report.push({ page: `/projects/${project.slug}`, status: response.status, problems })
}

// Pages that must not exist: a slug no service uses, and any main service the backend does not list as published.
const published = new Set(catalogue.services.map((service) => service.slug))
const hidden = ['no-such-service', ...SERVICE_ORDER.filter((slug) => !published.has(slug))]
for (const slug of hidden) {
  const response = await renderServicePage({ request: new Request(`${site}/services/${slug}`), env })
  const problems = []
  if (response.status !== 404) problems.push(`status ${response.status}`)
  if (response.headers.get('X-Robots-Tag') !== 'noindex, nofollow') problems.push('indexable')
  report.push({ page: `/services/${slug} (not published)`, status: response.status, problems })
}

const sitemap = await (await renderSitemap({ env })).text()
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
for (const service of catalogue.services) {
  if (!listed.includes(`${site}/services/${service.slug}`)) report.push({ page: `sitemap missing ${service.slug}`, problems: ['not in sitemap'] })
}
for (const slug of hidden) {
  if (listed.includes(`${site}/services/${slug}`)) report.push({ page: `sitemap lists ${slug}`, problems: ['unpublished service listed'] })
}

const failures = report.filter((row) => row.problems?.length)
console.table(report.map(({ page, status, descriptionLength, subServices, problems }) => ({ page, status, descriptionLength, subServices, problems: problems?.join('; ') ?? '' })))
console.log(`pages checked: ${report.length}, sitemap URLs: ${listed.length}, failures: ${failures.length}`)
if (failures.length) process.exitCode = 1
