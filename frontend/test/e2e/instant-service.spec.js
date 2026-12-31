import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { count, fixture, hold, openList } from './instant-service-mocks.js'

// A tap on a directory card opens the service inside the page. The API is mocked, so a test decides when the detail arrives.
const intro = fixture('detail').data.intro
const option = 'Water Tank Cleaning'
const card = (page, slug = 'plumbing') => page.locator(`a.premium-directory-card[href="/services/${slug}"]`)
const heading = (page) => page.locator('.detail-hero h1')
const estimate = (page) => page.locator('.sticky-bar-estimate')
const canonical = (page) => page.locator('link[rel="canonical"]').getAttribute('href')

const openDirectory = (page, state) => openList(page, '/services.html', card(page), state)

test.describe('touch', () => {
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== 'mobile', 'touch only') })

  test('a tap shows the photo, title and introduction at once, and nothing unconfirmed', async ({ page }) => {
    const state = {}
    const release = hold(state)
    const seen = await openDirectory(page, state)
    await card(page).tap()

    await expect(heading(page)).toHaveText('Plumbing')
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    await expect(page.locator('.detail-hero img')).toBeVisible()
    expect(await page.locator('.detail-hero img').evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true)
    await expect(page.getByText(intro)).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(heading(page)).toBeFocused()
    await expect(page.getByRole('main')).toHaveCount(1)
    await expect(page.locator('#top')).toHaveCount(1)

    await expect(page.getByText('Loading service details…')).toBeVisible()
    await expect(page.locator('.sub-tile, .sub-tile-price, .detail-additional, .detail-faq-link')).toHaveCount(0)
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html')

    release()
    await expect(page.getByText(option)).toBeVisible()
    await expect(page.locator('.sub-tile-price').first()).toBeVisible()
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html?service=plumbing#enquire')
    await expect(page.getByText('Loading service details…')).toHaveCount(0)
    await expect(heading(page)).toBeFocused()
    await page.waitForTimeout(300)
    expect(seen).toEqual(['/api/services/plumbing'])
    await page.screenshot({ path: `test-results/instant-service-mobile.png` })
  })

  test('a copy stored by an earlier visit is confirmed before its options are shown', async ({ page }) => {
    const state = {}
    const seen = await openDirectory(page, state)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    const release = hold(state)
    await card(page).tap()
    await expect(heading(page)).toBeVisible()
    await page.waitForTimeout(200)
    await expect(page.getByText(option)).toHaveCount(0)
    release()
    await expect(page.getByText(option)).toBeVisible()
    expect(seen).toEqual(['/api/services/plumbing', '/api/services/plumbing'])
  })

  test('the shared address and description follow the open service, and Back restores the list, its place and its focus', async ({ page }) => {
    const seen = await openDirectory(page)
    const before = { title: await page.title(), canonical: await canonical(page) }
    await card(page).scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => scrollY)
    expect(place).toBeGreaterThan(200)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await expect(page).toHaveTitle(/^Plumbing/)
    expect(await canonical(page)).toBe('https://gharone.in/services/plumbing')
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://gharone.in/services/plumbing')

    await page.goBack()
    await expect(card(page)).toBeVisible()
    await expect(page.locator('.service-page')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(place)
    await expect(card(page)).toBeFocused()
    expect({ title: await page.title(), canonical: await canonical(page) }).toEqual(before)
    await page.waitForTimeout(400)
    expect(seen).toEqual(['/api/services/plumbing'])
    // Prefetches are not reported while requests are mocked, so the rule that would start one is looked for.
    await expect(page.locator('script[type="speculationrules"]')).toHaveCount(0)

    await page.goForward()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(place)
    expect(seen.filter((item) => item.startsWith('page'))).toEqual([])
  })

  test('after a reload the server page opens, and Back and Forward still match the address', async ({ page }) => {
    const seen = await openDirectory(page)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.reload()
    expect(count(seen, 'page /services/plumbing')).toBe(1)
    await expect(page.getByText(option).first()).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/services\.html$/)
    await expect(card(page)).toBeVisible()
    await page.goForward()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    await expect(heading(page)).toHaveText('Plumbing')
    await expect(card(page)).toBeHidden()
  })

  for (const list of ['/services.html', '/']) {
    test(`Forward to a service before the list at ${list} is ready opens the service, not the list`, async ({ page }) => {
      const seen = await openList(page, list, page.locator('a[href="/services/plumbing"]').first())
      // The address changes before any script of the page has run, as it does when Forward is pressed that early.
      await page.addInitScript((path) => { if (location.pathname === path) history.pushState(null, '', '/services/plumbing') }, list)
      await page.goto(list)
      await expect(heading(page)).toHaveText('Plumbing')
      await page.waitForLoadState('networkidle')
      expect(seen.filter((item) => item.startsWith('page'))).toEqual([`page ${list}`, 'page /services/plumbing'])
    })
  }

  test('the link back to all services shows the list without loading it, and Back returns to the service', async ({ page }) => {
    const seen = await openDirectory(page)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.getByRole('link', { name: 'All services', exact: true }).tap()
    await expect(page).toHaveURL(/\/services\.html$/)
    await expect(card(page)).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    await expect(heading(page)).toBeVisible()
    expect(seen.filter((item) => item.startsWith('page'))).toEqual([])
  })

  test('the FAQ link stays on the service, and Back leaves it one step at a time', async ({ page }) => {
    await openDirectory(page)
    await card(page).tap()
    await page.locator('.detail-faq-link').tap()
    await expect(page).toHaveURL(/\/services\/plumbing#faq$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    await expect(heading(page)).toHaveCount(1)
    await page.goBack()
    await expect(card(page)).toBeVisible()
  })

  test('a service that is no longer published shows no options, and leaves the list', async ({ page }) => {
    const state = {}
    const seen = await openDirectory(page, state)
    state.gone = true
    state.version = 'v-two'
    await card(page).tap()
    await expect(page.getByRole('heading', { name: 'Service not found' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Service not found' })).toBeFocused()
    await expect(page.locator('.detail-hero, .sub-tile')).toHaveCount(0)
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html')
    await page.getByRole('link', { name: 'Browse services' }).tap()
    await expect(card(page, 'electrical')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    expect(count(seen, '/api/services/plumbing')).toBe(1)
    expect(seen.filter((item) => item.startsWith('page'))).toEqual([])
  })

  test('a failed request falls back to the normal page once', async ({ page }) => {
    const state = {}
    const seen = await openDirectory(page, state)
    state.fail = true
    await card(page).tap()
    await expect.poll(() => count(seen, 'page /services/plumbing')).toBe(1)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    expect(count(seen, 'page /services/plumbing')).toBe(1)
    await expect(page).toHaveURL(/\/services\/plumbing$/)
  })

  test('leaving before the answer arrives keeps the list, whatever the answer is', async ({ page }) => {
    const state = { fail: true }
    const release = hold(state)
    const seen = await openDirectory(page, state)
    await card(page).tap()
    await expect(heading(page)).toBeVisible()
    await page.goBack()
    await expect(card(page)).toBeVisible()
    release()
    await page.waitForTimeout(500)
    await expect(page).toHaveURL(/\/services\.html$/)
    await expect(card(page)).toBeVisible()
    expect(seen).toEqual(['/api/services/plumbing'])
  })

  test('an owner change while the answer is on its way is asked again, not shown or lost', async ({ page, context }) => {
    const state = {}
    const release = hold(state)
    await openDirectory(page, state)
    await card(page).tap()
    await expect(heading(page)).toBeVisible()
    const other = await context.newPage()
    await other.goto('/privacy.html')
    await other.evaluate(() => localStorage.setItem('gharone:cache-change', JSON.stringify({ scopes: ['public'], id: Math.random() })))
    await other.close()
    release()
    await expect(page.getByText(option)).toBeVisible()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
  })

  test('two quick taps open the service once', async ({ page }) => {
    const seen = await openDirectory(page)
    const before = await page.evaluate(() => history.length)
    await card(page).evaluate((link) => {
      for (let index = 0; index < 2; index += 1) {
        for (const type of ['pointerdown', 'click']) link.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' }))
      }
    })
    await expect(page.getByText(option)).toBeVisible()
    expect(await page.evaluate(() => history.length)).toBe(before + 1)
    expect(seen).toEqual(['/api/services/plumbing'])
  })

  test('the second tap of a double tap does not press what the service shows in that place', async ({ page }) => {
    const seen = await openDirectory(page)
    // The place where the opened service has its row of links to other services.
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    const box = await page.locator('.service-page .detail-tabs a').nth(1).boundingBox()
    await page.goBack()
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await page.evaluate(({ y }) => {
      const target = document.querySelector('a.premium-directory-card[href="/services/plumbing"]')
      scrollTo({ top: scrollY + target.getBoundingClientRect().top - y + 60, behavior: 'instant' })
      const box = target.getBoundingClientRect()
      target.style.cssText = `position:relative;z-index:9;transform:translateX(${-box.left}px);width:100vw`
    }, point)
    seen.length = 0
    await page.touchscreen.tap(point.x, point.y)
    await page.touchscreen.tap(point.x, point.y)
    await expect(page.getByText(option)).toBeVisible()
    await page.waitForTimeout(300)
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    expect(seen).toEqual(['/api/services/plumbing'])
  })

  test('a failed request does not cancel a link the visitor has already followed', async ({ page }) => {
    const state = { fail: true }
    const release = hold(state)
    const seen = await openDirectory(page, state)
    let arrive
    await page.route('**/contact.html', async (route) => { await new Promise((resolve) => { arrive = resolve }); await route.continue() })
    await card(page).tap()
    await expect(heading(page)).toBeVisible()
    await estimate(page).evaluate((link) => setTimeout(() => link.click()))
    await expect.poll(() => count(seen, 'page /contact.html')).toBe(1)
    release()
    // The page cannot be inspected while it is being left, so the time a reload would need is simply waited out.
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(count(seen, 'page /services/plumbing')).toBe(0)
    arrive()
    await expect(page).toHaveURL(/\/contact\.html$/)
  })

  test('Back returns to the last card in the list, even while the service is still loading', async ({ page }) => {
    await openDirectory(page, {})
    const last = page.locator('a.premium-directory-card').last()
    await page.route('**/api/services/*', () => {})
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
    await last.scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => scrollY)
    await last.tap()
    await expect(heading(page)).toBeVisible()
    await page.goBack()
    await expect(last).toBeFocused()
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => scrollY)).toBe(place)
  })

  test('an uploaded photo shows the copy from the card while the larger one loads', async ({ page }) => {
    const state = { photo: '/api/media/test-photo' }
    hold(state)
    const photo = readFileSync(new URL('../../public/service-photos/premium-plumbing.webp', import.meta.url))
    const widths = []
    await openDirectory(page, state)
    await page.route('**/api/media/**', (route) => {
      const width = new URL(route.request().url()).searchParams.get('width')
      widths.push(width)
      return width === '480' ? route.fulfill({ contentType: 'image/webp', body: photo }) : undefined
    })
    await page.reload()
    await card(page).scrollIntoViewIfNeeded()
    await expect.poll(() => widths).toContain('480')
    await page.waitForTimeout(500)
    await card(page).tap()
    await expect(heading(page)).toBeVisible()
    expect(await page.locator('.detail-hero img').evaluate((image) => getComputedStyle(image).backgroundImage)).toContain('/api/media/test-photo?width=480')
  })

  test('trying again after an owner change confirms the service again', async ({ page, context }) => {
    const state = {}
    await openDirectory(page, state)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    state.fail = true
    const other = await context.newPage()
    await other.goto('/privacy.html')
    await other.evaluate(() => localStorage.setItem('gharone:cache-change', JSON.stringify({ scopes: ['public'], id: Math.random() })))
    await other.close()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    state.fail = false
    const release = hold(state)
    await page.getByRole('button', { name: 'Try again' }).tap()
    await expect(heading(page)).toBeVisible()
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html')
    await expect(page.locator('.detail-additional')).toHaveCount(0)
    release()
    await expect(page.getByText(option)).toBeVisible()
  })

  test('a tap opens the service in the page even when the browser calls its click a mouse click', async ({ page }) => {
    // WebKit does this in Playwright's iPhone emulation: the press is touch, and the click after it says mouse.
    await page.addInitScript(() => {
      const { get } = Object.getOwnPropertyDescriptor(PointerEvent.prototype, 'pointerType')
      Object.defineProperty(PointerEvent.prototype, 'pointerType', { get() { return this.type === 'click' ? 'mouse' : get.call(this) } })
    })
    const seen = await openDirectory(page)
    await card(page).tap()
    await expect(heading(page)).toHaveText('Plumbing')
    await expect(page.getByText(option)).toBeVisible()
    expect(seen).toEqual(['/api/services/plumbing'])
  })

  test('after a touch, a mouse click or Enter on the same page still loads the service page', async ({ page }) => {
    for (const act of [() => card(page).click(), async () => { await card(page).focus(); await page.keyboard.press('Enter') }]) {
      const seen = await openDirectory(page)
      await page.getByRole('heading', { level: 1 }).tap()
      await act()
      await expect.poll(() => count(seen, 'page /services/plumbing')).toBe(1)
      await page.waitForURL('**/services/plumbing')
      page.removeAllListeners('request')
      await page.unrouteAll()
    }
  })

  test('without the page code the tap follows the link', async ({ page }) => {
    await page.route('**/assets/ServiceDetailPage-*.js', (route) => route.abort())
    const seen = await openDirectory(page)
    await card(page).tap()
    await page.waitForURL('**/services/plumbing')
    await expect(heading(page)).toHaveCount(0)
    expect(count(seen, 'page /services/plumbing')).toBe(1)
  })
})

test('a mouse click and the Enter key load the service page as before', async ({ page }) => {
  for (const act of [() => card(page).click(), async () => { await card(page).focus(); await page.keyboard.press('Enter') }]) {
    const seen = await openDirectory(page)
    await act()
    await page.waitForURL('**/services/plumbing')
    expect(count(seen, 'page /services/plumbing')).toBeGreaterThanOrEqual(1)
    page.removeAllListeners('request')
    await page.unrouteAll()
  }
})

test('a computer without touch does not download the page code in advance', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'mouse only')
  const scripts = []
  page.on('request', (request) => scripts.push(request.url()))
  await openDirectory(page)
  await page.waitForTimeout(500)
  expect(scripts.filter((url) => url.includes('ServiceDetailPage'))).toEqual([])
})
