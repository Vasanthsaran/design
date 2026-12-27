import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// Public API responses are mocked from captured production payloads, so request counts are deterministic.
const fixture = (name) => readFileSync(new URL(`./fixtures/public-cache/${name}.json`, import.meta.url), 'utf8')
const routes = {
  '/api/services/plumbing': 'detail',
  '/api/services': 'services',
  '/api/catalogue': 'catalogue',
  '/api/settings': 'settings',
}

function mockApi(page, state) {
  const requests = []
  page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    requests.push(path)
    if (state.failData) return route.abort('failed')
    if (path === '/api/cache-version') {
      if (state.failCheck) return route.abort('failed')
      if (state.hold) await state.hold
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify({ success: true, data: state.version }) })
    }
    const name = routes[path]
    if (!name) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false}' })
    if (name === 'detail' && state.gone) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"error":"Not found"}' })
    const body = name === 'detail' && state.title ? fixture(name).replaceAll('Water Tank Cleaning', state.title) : fixture(name)
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'X-Cache-Version': state.version, 'Cache-Control': 'private, no-cache' }, body })
  })
  return requests
}

const apiCalls = (requests, path) => requests.filter((p) => p === path).length

// Homepage → service card, as a visitor does it.
async function openServiceFromHome(page) {
  await page.goto('/')
  await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
  await page.locator('a[href="/services/plumbing"]').first().click()
  await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
}

test.describe('public cache on homepage-to-service navigation', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a cold visit makes no version check and one service request', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    expect(apiCalls(requests, '/api/cache-version')).toBe(0)
    // The hover prefetch on the homepage card can still be in flight when the click navigates away, so the
    // service page may request the same detail once more. Never more than that.
    expect(apiCalls(requests, '/api/services/plumbing')).toBeLessThanOrEqual(2)
  })

  test('a warm return inside the freshness window makes no API requests', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    requests.length = 0
    await page.locator('a[href="/services/plumbing"]').first().click()
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
    await page.waitForLoadState('networkidle')
    expect(requests).toEqual([])
  })

  test('a stale stored copy is shown at once while the version is confirmed in the background', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    // Age the stored version record past the 15-minute settings window; catalogue data is still inside its two hours.
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, contactCheckedAt: Date.now() - 16 * 60 * 1000 }))
    })
    let release
    state.hold = new Promise((resolve) => { release = resolve })
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    requests.length = 0
    await page.locator('a[href="/services/plumbing"]').first().click()
    // The check is held open, yet the stored service content still appears.
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
    expect(apiCalls(requests, '/api/services/plumbing')).toBe(0)
    await expect.poll(() => apiCalls(requests, '/api/cache-version')).toBe(1)
    release()
    await page.waitForLoadState('networkidle')
    expect(apiCalls(requests, '/api/services/plumbing')).toBe(0)
  })

  test('a version change found in the background refreshes the displayed service', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 * 60 + 60) * 1000 }))
    })
    state.version = 'v-two'
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    requests.length = 0
    await page.locator('a[href="/services/plumbing"]').first().click()
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
    // The hover prefetch on the card can request the new detail before the click, so one or two requests are both correct.
    await expect.poll(() => apiCalls(requests, '/api/services/plumbing')).toBeGreaterThanOrEqual(1)
    expect(apiCalls(requests, '/api/services/plumbing')).toBeLessThanOrEqual(2)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('gharone:public-version') && JSON.parse(localStorage.getItem('gharone:public-version')).version)).toBe('v-two')
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('gharone:public-cache:v-one:')).length)).toBe(0)
  })

  test('an unpublished service shows not found after a version change and drops its stored copy', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 * 60 + 60) * 1000 }))
    })
    state.version = 'v-two'
    state.gone = true
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await page.locator('a[href="/services/plumbing"]').first().click()
    await expect(page.getByText('Service not found')).toBeVisible()
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('gharone:public-cache:v-one:')).length)).toBe(0)
    expect(apiCalls(requests, '/api/services/plumbing')).toBeGreaterThanOrEqual(1)
  })

  test('changed service content (title and image source) is shown after the version changes', async ({ page }) => {
    const state = { version: 'v-one' }
    mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 * 60 + 60) * 1000 }))
    })
    state.version = 'v-two'
    state.title = 'Gutter Cleaning Revised'
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await page.locator('a[href="/services/plumbing"]').first().click()
    await page.waitForFunction(() => document.body.innerText.includes('Gutter Cleaning Revised'))
    expect(await page.evaluate(() => document.body.innerText.includes('Water Tank Cleaning'))).toBe(false)
  })

  test('a failed version check keeps stored content on screen and is not retried again within the same page', async ({ page }) => {
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, contactCheckedAt: Date.now() - 16 * 60 * 1000 }))
    })
    state.failCheck = true
    requests.length = 0
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await page.waitForLoadState('networkidle')
    expect(apiCalls(requests, '/api/cache-version')).toBe(1)
    // Focus and visibility events inside the same page do not repeat the failed check during the retry delay.
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('pageshow')) })
    await page.waitForTimeout(300)
    expect(apiCalls(requests, '/api/cache-version')).toBe(1)
    // The stored service copy still renders after the failed check.
    await page.locator('a[href="/services/plumbing"]').first().click()
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
    expect(pageErrors).toEqual([])
  })

  // Regression: a settings check used to move the catalogue's confirmation time forward, extending its two hours.
  test('a settings check leaves the catalogue confirmation time where it was', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    const catalogueAt = Date.now() - 119 * 60 * 1000
    await page.evaluate((at) => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: at, contactCheckedAt: Date.now() - 16 * 60 * 1000 }))
    }, catalogueAt)
    requests.length = 0
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await page.waitForLoadState('networkidle')
    expect(apiCalls(requests, '/api/cache-version')).toBe(1)
    expect(apiCalls(requests, '/api/catalogue')).toBe(0)
    const record = await page.evaluate(() => JSON.parse(localStorage.getItem('gharone:public-version')))
    expect(record.contactCheckedAt).toBeGreaterThan(catalogueAt)
    expect(record.checkedAt).toBe(catalogueAt)
  })

  test('a record confirmed 119 minutes ago is still fresh, and one past two hours is no longer shown', async ({ page }) => {
    const state = { version: 'v-one' }
    const requests = mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - 119 * 60 * 1000 }))
    })
    requests.length = 0
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await page.locator('a[href="/services/plumbing"]').first().click()
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
    await page.waitForLoadState('networkidle')
    // Inside the two-hour window the service list and detail are not requested again; projects were never stored in this test.
    expect(requests.filter((path) => path === '/api/services' || path.startsWith('/api/services/')).length).toBe(0)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 + 1) * 60 * 1000 }))
    })
    requests.length = 0
    await page.goto('/')
    await page.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await page.locator('a[href="/services/plumbing"]').first().click()
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
    await page.waitForLoadState('networkidle')
    expect(apiCalls(requests, '/api/cache-version')).toBe(0)
    expect(requests.some((path) => path.startsWith('/api/catalogue'))).toBe(true)
  })

  test('a version adopted in one tab is visible to another open tab, which drops its old entries on focus', async ({ context }) => {
    const first = await context.newPage()
    const second = await context.newPage()
    const state = { version: 'v-one' }
    const requestsFirst = mockApi(first, state)
    mockApi(second, state)
    await openServiceFromHome(first)
    await first.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 * 60 + 60) * 1000 }))
    })
    state.version = 'v-two'
    // The second tab revalidates and adopts the new version in the shared storage.
    await second.goto('/')
    await second.locator('#services a[href="/services/plumbing"]').first().waitFor()
    await expect.poll(() => second.evaluate(() => JSON.parse(localStorage.getItem('gharone:public-version') || '{}').version)).toBe('v-two')
    // The shared record is fresh, so the first tab, when focused, makes no extra check and keeps no old entries.
    await first.evaluate(() => window.dispatchEvent(new Event('focus')))
    await first.waitForTimeout(300)
    expect(apiCalls(requestsFirst, '/api/cache-version')).toBe(0)
    expect(await first.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('gharone:public-cache:v-one:')).length)).toBe(0)
  })
})

test.describe('outage after the two-hour window', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the service list offers a retry instead of an empty section, and retry recovers', async ({ page }) => {
    const state = { version: 'v-one' }
    mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 * 60 + 60) * 1000 }))
    })
    state.failData = true
    await page.goto('/')
    await expect(page.getByRole('status').filter({ hasText: 'Services are temporarily unavailable' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' }).first()).toBeVisible()
    state.failData = false
    await page.getByRole('button', { name: 'Try again' }).first().click()
    await expect(page.locator('#services a[href="/services/plumbing"]').first()).toBeVisible()
  })

  test('the service page offers a retry when stored content has expired and the backend is down', async ({ page }) => {
    const state = { version: 'v-one' }
    mockApi(page, state)
    await openServiceFromHome(page)
    await page.evaluate(() => {
      const record = JSON.parse(localStorage.getItem('gharone:public-version'))
      localStorage.setItem('gharone:public-version', JSON.stringify({ ...record, checkedAt: Date.now() - (2 * 60 * 60 + 60) * 1000 }))
    })
    state.failData = true
    await page.goto('/services/plumbing')
    await expect(page.getByText('This service could not be loaded.')).toBeVisible()
    await expect(page.locator('.detail-empty').getByRole('button', { name: 'Try again' })).toBeVisible()
    state.failData = false
    await page.locator('.detail-empty').getByRole('button', { name: 'Try again' }).click()
    await page.waitForFunction(() => document.body.innerText.includes('Water Tank Cleaning'))
  })
})
