import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// Requests are observed, never routed: Playwright switches the browser's HTTP cache off while a route is active, and
// reuse of the prefetched response is what these tests check.
const card = (page, slug = 'plumbing') => page.locator(`a[href="/services/${slug}"]`).first()

function track(page) {
  const seen = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/services/') || pathname.startsWith('/api/services/')) seen.push(pathname)
  })
  return seen
}

async function openDirectory(page) {
  await page.goto('/services.html')
  await card(page).scrollIntoViewIfNeeded()
  await page.mouse.move(1, 1)
  await page.waitForLoadState('networkidle')
}

test.describe('with a mouse', () => {
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== 'desktop', 'mouse only') })

  test('resting on a card fetches its page once, and the click reuses that response', async ({ page }) => {
    const seen = track(page)
    await openDirectory(page)
    expect(seen).toEqual([])
    await card(page).hover()
    await expect.poll(() => seen).toEqual(['/services/plumbing'])
    await page.waitForLoadState('networkidle')
    await card(page).click()
    await page.waitForURL('**/services/plumbing')
    await expect(page.locator('.detail-hero')).toBeVisible()
    expect(await page.evaluate(() => performance.getEntriesByType('navigation')[0].deliveryType)).toBe('navigational-prefetch')
    expect(seen.filter((path) => path.startsWith('/api/services/'))).toHaveLength(await page.locator('#gharone-service-data').count() ? 0 : 1)
  })

  test('passing over cards sends nothing, and hovering again does not repeat a fetch', async ({ page }) => {
    // Time stands still while the mouse passes, so a slow machine cannot turn a pass into a rest.
    await page.clock.install()
    const seen = track(page)
    await openDirectory(page)
    const box = await card(page).boundingBox()
    let entered = 0
    await page.exposeFunction('entered', () => { entered += 1 })
    await card(page).evaluate((link) => link.addEventListener('pointerenter', () => window.entered()))
    await page.clock.pauseAt(new Date(Date.now() + 60_000))
    for (let pass = 0; pass < 3; pass += 1) {
      await page.mouse.move(box.x + box.width / 2, box.y + 40)
      await page.mouse.move(1, 1)
    }
    await page.clock.runFor(300)
    expect(entered).toBe(3)
    expect(seen).toEqual([])
    for (let visit = 0; visit < 2; visit += 1) {
      await card(page).hover()
      await page.clock.runFor(200)
      await page.mouse.move(1, 1)
    }
    await expect.poll(() => seen).toEqual(['/services/plumbing'])
  })

  test('a click straight after arriving loads the page once', async ({ page }) => {
    const seen = track(page)
    await openDirectory(page)
    await card(page).evaluate((link) => {
      link.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', relatedTarget: document.body }))
      link.click()
    })
    await page.waitForURL('**/services/plumbing')
    expect(seen.filter((path) => path === '/services/plumbing')).toHaveLength(1)
  })

  test('keyboard focus fetches the page and Enter opens it, then Back returns', async ({ page }) => {
    const seen = track(page)
    await openDirectory(page)
    await card(page).focus()
    await expect.poll(() => seen).toEqual(['/services/plumbing'])
    await page.keyboard.press('Enter')
    await page.waitForURL('**/services/plumbing')
    expect(await page.evaluate(() => performance.getEntriesByType('navigation')[0].deliveryType)).toBe('navigational-prefetch')
    await page.goBack()
    await expect(card(page)).toBeVisible()
  })

  test('an unused copy is dropped after 30 seconds and can be fetched again', async ({ page }) => {
    await page.clock.install()
    const seen = track(page)
    await openDirectory(page)
    await card(page).hover()
    await page.clock.runFor(100)
    await expect.poll(() => seen).toEqual(['/services/plumbing'])
    await expect(page.locator('script[type=speculationrules]')).toHaveCount(1)
    await page.clock.runFor(30_000)
    await expect(page.locator('script[type=speculationrules]')).toHaveCount(0)
    await page.mouse.move(1, 1)
    await card(page).hover()
    await page.clock.runFor(100)
    await expect.poll(() => seen).toEqual(['/services/plumbing', '/services/plumbing'])
  })

  test('Ctrl-click after a prefetch opens a new tab and leaves this page alone', async ({ page, context }) => {
    await openDirectory(page)
    await card(page).hover()
    await page.waitForTimeout(200)
    const [popup] = await Promise.all([context.waitForEvent('page'), card(page).click({ modifiers: ['Control'] })])
    await expect(popup.locator('.detail-hero')).toBeVisible()
    await expect(page).toHaveURL(/services\.html$/)
    await expect(page.locator('.is-opening')).toHaveCount(0)
  })

  test('tabbing slowly through the cards fetches at most three pages', async ({ page }) => {
    const seen = track(page)
    await openDirectory(page)
    const cards = page.locator('.premium-directory-card')
    for (let index = 0; index < 6; index += 1) {
      await cards.nth(index).focus()
      await page.waitForTimeout(120)
    }
    expect(seen).toHaveLength(3)
  })

  test('nothing is fetched while another card is opening', async ({ page }) => {
    const seen = track(page)
    await openDirectory(page)
    await card(page, 'electrical').evaluate((link) => link.classList.add('is-opening'))
    await card(page).hover()
    await page.waitForTimeout(300)
    expect(seen).toEqual([])
  })

  test('copies made before leaving are dropped when the page comes back from the back/forward cache', async ({ page }) => {
    await openDirectory(page)
    await card(page).hover()
    await expect(page.locator('script[type=speculationrules]')).toHaveCount(1)
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
    await expect(page.locator('script[type=speculationrules]')).toHaveCount(0)
  })

  test('a copy that outlived a stopped timer is not opened', async ({ page }) => {
    const seen = track(page)
    await openDirectory(page)
    await card(page).hover()
    await expect.poll(() => seen).toEqual(['/services/plumbing'])
    await page.waitForLoadState('networkidle')
    // The clock moves on without the timer having run, as after the computer slept.
    await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 3_600_000 })
    await card(page).click()
    await page.waitForURL('**/services/plumbing')
    await expect(page.locator('.detail-hero')).toBeVisible()
    expect(await page.evaluate(() => performance.getEntriesByType('navigation')[0].deliveryType)).not.toBe('navigational-prefetch')
    expect(seen.filter((path) => path === '/services/plumbing')).toHaveLength(2)
  })

  test('an owner change in another tab drops the copy', async ({ page, context }) => {
    await openDirectory(page)
    await card(page).hover()
    await expect(page.locator('script[type=speculationrules]')).toHaveCount(1)
    const other = await context.newPage()
    await other.goto('/privacy.html')
    await other.evaluate(() => localStorage.setItem('gharone:cache-change', JSON.stringify({ scopes: ['admin', 'public'], id: 1 })))
    await expect(page.locator('script[type=speculationrules]')).toHaveCount(0)
  })

  test('a browser without Speculation Rules sends nothing ahead, and the click loads the page once', async ({ page }) => {
    await page.addInitScript(() => { HTMLScriptElement.supports = () => false })
    const seen = track(page)
    await openDirectory(page)
    await card(page).hover()
    await page.waitForTimeout(300)
    expect(seen).toEqual([])
    await card(page).click()
    await page.waitForURL('**/services/plumbing')
    await expect(page.locator('.detail-hero')).toBeVisible()
    expect(seen.filter((path) => path === '/services/plumbing')).toHaveLength(1)
  })

  test('data saver sends nothing ahead of the click', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
    const seen = track(page)
    await openDirectory(page)
    await card(page).hover()
    await page.waitForTimeout(300)
    expect(seen).toEqual([])
  })
})

test('the published security policy allows speculation rules but no inline scripts', () => {
  const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
  expect(headers).toContain("script-src 'self' 'inline-speculation-rules';")
})

test('touch scrolling over cards sends nothing, and a tap asks for the service once', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'touch only')
  const seen = track(page)
  await openDirectory(page)
  const before = await page.evaluate(() => scrollY)
  const box = await card(page).boundingBox()
  const session = await page.context().newCDPSession(page)
  const touch = (type, y) => session.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: box.x + box.width / 2, y }] })
  const start = Math.max(box.y, 0) + 60
  await touch('touchStart', start)
  for (let step = 1; step <= 8; step += 1) { await touch('touchMove', start + step * 25); await page.waitForTimeout(20) }
  await touch('touchEnd')
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => scrollY)).not.toBe(before)
  expect(seen).toEqual([])
  await card(page).tap()
  await page.waitForURL('**/services/plumbing')
  await expect(page.locator('.sub-tile').first()).toBeVisible()
  // The service opens inside the page (instant-service.spec.js), so only its data is requested.
  expect(seen).toEqual(['/api/services/plumbing'])
})
