import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { jsonForScript } from '../../../shared/seo.js'

// The service page HTML is the built shell with the same embedded public detail the server writes. The API is mocked
// from captured production payloads, so request counts are deterministic.
const fixture = JSON.parse(readFileSync(new URL('./fixtures/public-cache/detail.json', import.meta.url), 'utf8'))
const shell = readFileSync(new URL('../../dist/service-detail.html', import.meta.url), 'utf8')
const SERVICE_PHOTO = 'img[src*="sub-service-photos"]'

function servicePage({ version, ageSeconds } = {}) {
  if (!version) return shell
  const payload = { path: '/services/plumbing', version, ageSeconds, data: fixture.data }
  return shell.replace('</head>', `<script type="application/json" id="gharone-service-data">${jsonForScript(payload)}</script>\n</head>`)
}

function mockApi(page, { version = 'v-one', failVersion = false } = {}) {
  const requests = []
  page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    requests.push(path)
    if (path === '/api/cache-version') {
      if (failVersion) return route.abort('failed')
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: version }) })
    }
    if (path === '/api/services/plumbing') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'X-Cache-Version': version, 'Cache-Control': 'private, no-cache' }, body: JSON.stringify(fixture) })
    if (path === '/api/settings') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { businessName: 'Ghar One' } }) })
    if (path === '/api/catalogue') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { services: [], projects: [] } }) })
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false}' })
  })
  return requests
}

const detailCalls = (requests) => requests.filter((path) => path === '/api/services/plumbing').length
const versionCalls = (requests) => requests.filter((path) => path === '/api/cache-version').length

async function openServicePage(page, html) {
  // Match the page path only: '**/services/plumbing' would also catch the API call to /api/services/plumbing.
  await page.route((url) => new URL(url).pathname === '/services/plumbing', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }))
  await page.goto('/services/plumbing')
}

test.describe('embedded service data', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a first visit shows the embedded service with no data request, and confirms its version once in the background', async ({ page }) => {
    const requests = mockApi(page)
    await openServicePage(page, servicePage({ version: 'v-one', ageSeconds: 10 }))
    await expect(page.locator(SERVICE_PHOTO).first()).toBeAttached()
    await page.waitForLoadState('networkidle')
    expect(detailCalls(requests)).toBe(0)
    // With no stored version record, the copy is adopted as confirmed only up to the ceiling's edge window, so it is
    // trusted for a few minutes without a check, and it never outlives the two-hour ceiling.
    expect(versionCalls(requests)).toBe(0)
  })

  test('an embedded copy whose page is old is still shown without a data request, because the browser never trusts the page age', async ({ page }) => {
    const requests = mockApi(page)
    await openServicePage(page, servicePage({ version: 'v-one', ageSeconds: 300 }))
    await expect(page.locator(SERVICE_PHOTO).first()).toBeAttached()
    await page.waitForLoadState('networkidle')
    expect(detailCalls(requests)).toBe(0)
  })

  test('an embedded copy for a version other than the one the browser confirmed is ignored', async ({ page }) => {
    const requests = mockApi(page, { version: 'v-two' })
    await page.goto('/')
    await page.evaluate(() => localStorage.setItem('gharone:public-version', JSON.stringify({ version: 'v-two', checkedAt: Date.now() })))
    requests.length = 0
    await openServicePage(page, servicePage({ version: 'v-one', ageSeconds: 10 }))
    await expect(page.locator(SERVICE_PHOTO).first()).toBeAttached()
    await page.waitForLoadState('networkidle')
    expect(detailCalls(requests)).toBe(1)
  })

  test('a page without an embedded copy still loads the detail as before', async ({ page }) => {
    const requests = mockApi(page)
    await openServicePage(page, servicePage())
    await expect(page.locator(SERVICE_PHOTO).first()).toBeAttached()
    await page.waitForLoadState('networkidle')
    expect(detailCalls(requests)).toBe(1)
  })

  test('a failing version service keeps the embedded service on screen without errors', async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const requests = mockApi(page, { failVersion: true })
    await openServicePage(page, servicePage({ version: 'v-one', ageSeconds: 300 }))
    await expect(page.locator(SERVICE_PHOTO).first()).toBeAttached()
    await page.waitForLoadState('networkidle')
    expect(detailCalls(requests)).toBe(0)
    expect(page.url()).toContain('/services/plumbing')
    expect(await page.locator(SERVICE_PHOTO).count()).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })
})
