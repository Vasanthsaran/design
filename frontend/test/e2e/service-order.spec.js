import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { SERVICE_ORDER } from '../../../shared/service-order.js'

// Public API responses are mocked from the captured production payload, which is in the old order.
const fixture = (name) => readFileSync(new URL(`./fixtures/public-cache/${name}.json`, import.meta.url), 'utf8')
const services = JSON.parse(fixture('services')).data
const titleBySlug = new Map(services.map((service) => [service.slug, service.title]))
const expected = SERVICE_ORDER.filter((slug) => titleBySlug.has(slug)).map((slug) => titleBySlug.get(slug))

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/services') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-cache' }, body: fixture('services') })
    if (path === '/api/catalogue') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-cache' }, body: fixture('catalogue') })
    if (path === '/api/settings') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'private, no-cache' }, body: fixture('settings') })
    if (path === '/api/cache-version') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify({ success: true, data: 'order-test' }) })
    return route.abort('failed')
  })
})

test('the homepage lists the main services in the agreed order', async ({ page }) => {
  await page.goto('/')
  const titles = page.locator('.home-service-title > span:first-child')
  await expect(titles).toHaveCount(expected.length)
  expect(await titles.allInnerTexts()).toEqual(expected)
})

test('the services directory lists the main services in the agreed order, in the navigation and the cards', async ({ page }) => {
  await page.goto('/services.html')
  const cards = page.locator('.premium-directory-card h2')
  await expect(cards).toHaveCount(expected.length)
  expect(await cards.allInnerTexts()).toEqual(expected)
  const nav = page.locator('.services-directory nav.detail-tabs a')
  expect(await nav.allInnerTexts()).toEqual(expected)
})
