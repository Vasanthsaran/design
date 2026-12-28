import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

// Public API responses come from the captured production payload. Service page documents are held until a test releases them,
// so the spinner state is read from inside the page: Playwright cannot query the DOM while a navigation is pending.
const fixture = (name) => readFileSync(new URL(`./fixtures/public-cache/${name}.json`, import.meta.url), 'utf8')
const json = (body, cache = 'private, no-cache') => ({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': cache }, body })
const card = (page, slug = 'plumbing') => page.locator(`a[href="/services/${slug}"]`).first()

// The project default is reduced motion; the normal-motion checks switch it off, and the reduced-motion block turns it on again.
test.use({ reducedMotion: 'no-preference' })

let release = () => {}
let documentRequests = 0

// Records the clicked card's state 50 ms after each click, from inside the page. Survives navigations because it is an init script.
async function trackCards(page) {
  const snapshots = []
  await page.exposeFunction('reportCard', (snapshot) => snapshots.push(snapshot))
  await page.addInitScript(() => {
    document.addEventListener('click', (event) => {
      const link = event.target.closest?.('a')
      setTimeout(() => {
        if (!link) return
        const after = getComputedStyle(link, '::after')
        window.reportCard({
          href: link.getAttribute('href'),
          busy: link.getAttribute('aria-busy'),
          opening: link.classList.contains('is-opening'),
          openingCount: document.querySelectorAll('.is-opening').length,
          content: after.content,
          width: after.width,
          color: after.borderTopColor,
          borderStyle: after.borderTopStyle,
          pointerEvents: getComputedStyle(link).pointerEvents,
          animation: after.animationName,
        })
      }, 50)
    }, true)
  })
  return snapshots
}

test.beforeEach(async ({ page }) => {
  release = () => {}
  documentRequests = 0
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/services') return route.fulfill(json(fixture('services')))
    if (path === '/api/catalogue') return route.fulfill(json(fixture('catalogue')))
    if (path === '/api/settings') return route.fulfill(json(fixture('settings')))
    if (path === '/api/cache-version') return route.fulfill(json(JSON.stringify({ success: true, data: 'card-test' }), 'no-store'))
    if (path === '/api/services/plumbing') return route.fulfill(json(fixture('detail')))
    return route.abort('failed')
  })
  await page.route('**/services/**', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback()
    documentRequests += 1
    await new Promise((resolve) => { release = resolve })
    return route.continue()
  })
})

for (const [label, path, selector] of [
  ['homepage', '/', '.project-card.reveal-card'],
  ['services directory', '/services.html', '.premium-directory-card'],
]) {
  test(`${label}: the clicked card shows a spinner and no other card does, then the page opens`, async ({ page }) => {
    const snapshots = await trackCards(page)
    await page.goto(path)
    await page.locator(selector).first().waitFor({ state: 'attached' })
    await card(page).click({ noWaitAfter: true })
    await expect.poll(() => snapshots.length).toBe(1)
    const [state] = snapshots
    expect(state.href).toBe('/services/plumbing')
    expect(state.opening).toBe(true)
    expect(state.busy).toBe('true')
    expect(state.openingCount).toBe(1)
    expect(state.content).not.toBe('none')
    expect(state.width).toBe('28px')
    expect(state.color).toBe('rgb(86, 99, 46)')
    expect(state.borderStyle).toBe('solid')
    expect(state.pointerEvents).toBe('none')
    expect(state.animation).toBe('service-card-spin')
    release()
    await page.waitForURL('**/services/plumbing')
  })
}

test('repeated clicks start only one navigation', async ({ page }) => {
  await trackCards(page)
  await page.goto('/')
  await card(page).dblclick({ noWaitAfter: true })
  await page.waitForTimeout(300)
  expect(documentRequests).toBe(1)
  release()
  await page.waitForURL('**/services/plumbing')
})

test('a modified click opens a new tab and gives this page no spinner', async ({ page }) => {
  const snapshots = await trackCards(page)
  await page.goto('/')
  const [popup] = await Promise.all([page.context().waitForEvent('page'), card(page).click({ modifiers: ['Control'], noWaitAfter: true })])
  await expect.poll(() => snapshots.length).toBe(1)
  expect(snapshots[0].opening).toBe(false)
  expect(snapshots[0].openingCount).toBe(0)
  await popup.close()
})

test('the back button returns to a page with no spinner', async ({ page }) => {
  await page.goto('/services.html')
  await card(page, 'electrical').click({ noWaitAfter: true })
  await expect.poll(() => documentRequests).toBe(1)
  release()
  await page.waitForURL('**/services/electrical')
  await page.goBack()
  await expect(page.locator('.is-opening')).toHaveCount(0)
})

test('a navigation that is stopped clears the spinner', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the watchdog timing is checked once, on desktop')
  test.setTimeout(90_000)
  const snapshots = await trackCards(page)
  await page.goto('/')
  await card(page).click({ noWaitAfter: true })
  await expect.poll(() => snapshots.length).toBe(1)
  expect(snapshots[0].opening).toBe(true)
  const session = await page.context().newCDPSession(page)
  await session.send('Page.stopLoading')
  await expect.poll(async () => page.evaluate(() => document.querySelectorAll('.is-opening').length), { timeout: 60_000 }).toBe(0)
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('the spinner does not rotate', async ({ page }) => {
    const snapshots = await trackCards(page)
    await page.goto('/')
    await card(page).click({ noWaitAfter: true })
    await expect.poll(() => snapshots.length).toBe(1)
    expect(snapshots[0].animation).toBe('none')
    expect(snapshots[0].opening).toBe(true)
    release()
    await page.waitForURL('**/services/plumbing')
  })
})
