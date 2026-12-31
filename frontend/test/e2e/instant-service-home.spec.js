import { expect, test } from '@playwright/test'
import { count, fixture, hold, openList } from './instant-service-mocks.js'

// The homepage opens a tapped service the same way as the directory (instant-service.spec.js). These tests cover the
// journey from the homepage and what differs there: its page-wide styles, its own scroll handling and its links.
const intro = fixture('detail').data.intro
const option = 'Water Tank Cleaning'
const card = (page, slug = 'plumbing') => page.locator(`.home-services a.project-card[href="/services/${slug}"]`)
const heading = (page) => page.locator('.detail-hero h1')
const estimate = (page) => page.locator('.sticky-bar-estimate')
const openHome = (page, state, path = '/') => openList(page, path, card(page), state)
const pages = (seen) => seen.filter((item) => item.startsWith('page'))

// What every visible element of a page part looks like. Colours and sizes are compared, not pixels, so photos do not matter.
function appearance(page, selectors) {
  return page.evaluate((list) => {
    const names = ['display', 'position', 'boxSizing', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color',
      'backgroundColor', 'textDecorationLine', 'maxWidth', 'margin', 'padding', 'webkitFontSmoothing']
    return list.flatMap((selector) => [...document.querySelectorAll(selector)]).flatMap((part) => [part, ...part.querySelectorAll('*')])
      .filter((element) => element.getClientRects().length)
      .map((element) => {
        const style = getComputedStyle(element)
        const box = element.getBoundingClientRect()
        const size = [box.left, box.top + scrollY, box.width, box.height].map((value) => Math.round(value * 10) / 10).join(' ')
        return `${element.tagName}.${element.getAttribute('class') ?? ''} ${size} ${names.map((name) => style[name]).join('|')}`
      })
  }, selectors)
}

test.describe('touch', () => {
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== 'mobile', 'touch only') })

  test('a tap shows the photo, title and introduction at once, and nothing unconfirmed', async ({ page }) => {
    const state = {}
    const release = hold(state)
    const seen = await openHome(page, state)
    await card(page).tap()

    await expect(heading(page)).toHaveText('Plumbing')
    await expect(heading(page)).toBeFocused()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    expect(await page.locator('.detail-hero img').evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true)
    await expect(page.getByText(intro)).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    await expect(page.locator('.editorial-hero')).toBeHidden()
    await expect(page.getByRole('main')).toHaveCount(1)
    for (const id of ['top', 'contact']) await expect(page.locator('#' + id)).toHaveCount(1)
    await expect(page.locator('.sub-tile, .sub-tile-price, .detail-additional, .detail-faq-link')).toHaveCount(0)
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html')

    release()
    await expect(page.getByText(option)).toBeVisible()
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html?service=plumbing#enquire')
    await page.waitForTimeout(300)
    expect(seen).toEqual(['/api/services/plumbing'])
    await page.screenshot({ path: 'test-results/instant-service-home-mobile.png' })
  })

  test('the opened service looks exactly like its own page', async ({ page }) => {
    await openHome(page)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    const parts = ['html', '.service-page', '.site-footer', '.sticky-bar']
    const look = async () => {
      await page.evaluate(async () => {
        for (const image of document.querySelectorAll('.service-page img')) image.loading = 'eager'
        await document.fonts.ready
        scrollTo({ top: 0, behavior: 'instant' })
      })
      await page.waitForLoadState('networkidle')
      return (await appearance(page, parts)).filter((line) => !/^(HTML|HEAD|META|LINK|SCRIPT|STYLE|TITLE)\./.test(line))
    }
    const inside = await look()
    await page.reload()
    await expect(page.getByText(option)).toBeVisible()
    expect(inside).toEqual(await look())
    expect(inside.length).toBeGreaterThan(100)
  })

  test('loading the service page code in the background does not change the homepage', async ({ page, context }) => {
    const parts = ['body']
    const look = async (tab) => {
      await tab.evaluate(async () => { await document.fonts.ready; scrollTo({ top: 0, behavior: 'instant' }) })
      return appearance(tab, parts)
    }
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openHome(page)
    const styles = (tab) => tab.evaluate(() => document.querySelectorAll('link[rel="stylesheet"][href*="DetailTopbar"]').length)
    await expect.poll(() => styles(page)).toBe(1)
    const without = await context.newPage()
    await without.emulateMedia({ reducedMotion: 'reduce' })
    await without.route(/ServiceDetailPage|DetailTopbar/, (route) => route.abort())
    await openHome(without)
    expect(await look(page)).toEqual(await look(without))
  })

  test('Back restores the homepage, its place, focus and address, and Forward opens the service again', async ({ page }) => {
    const seen = await openHome(page)
    const details = () => page.evaluate(() => [document.title, ...['link[rel="canonical"]', 'meta[property="og:url"]', 'meta[property="og:title"]',
      'meta[property="og:description"]', 'meta[name="description"]'].map((selector) => document.querySelector(selector).outerHTML)])
    const before = await details()
    await card(page).scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => scrollY)
    expect(place).toBeGreaterThan(200)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await expect(page).toHaveTitle(/^Plumbing/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://gharone.in/services/plumbing')

    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('.editorial-hero')).toHaveCount(1)
    await expect(page.locator('.service-page')).toHaveCount(0)
    await expect(card(page)).toBeFocused()
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(place)
    expect(await details()).toEqual(before)
    await expect(page.locator('script[type="speculationrules"]')).toHaveCount(0)
    expect(seen).toEqual(['/api/services/plumbing'])

    await page.goForward()
    await expect(page).toHaveURL(/\/services\/plumbing$/)
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(place)
    expect(pages(seen)).toEqual([])
  })

  test('a service opened from a section link goes back to where the visitor was', async ({ page }) => {
    const seen = await openHome(page)
    await page.getByRole('link', { name: 'Explore services' }).tap()
    await expect(page).toHaveURL(/#services$/)
    await page.waitForTimeout(900)
    await card(page).scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    const place = await page.evaluate(() => scrollY)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/#services$/)
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => scrollY)).toBe(place)
    expect(pages(seen)).toEqual([])
  })

  test('after a reload the server page opens, keeps its place, and Back opens the homepage', async ({ page }) => {
    const seen = await openHome(page)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    expect(await page.evaluate(() => history.scrollRestoration)).toBe('auto')
    await page.reload()
    expect(count(seen, 'page /services/plumbing')).toBe(1)
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    await expect(page.locator('.editorial-hero')).toBeVisible()
    await expect(page).toHaveURL(/\/$/)
    await expect(card(page)).toHaveCount(1)
  })

  test('Back after a reload still returns to the section the visitor came from', async ({ page }) => {
    await openHome(page, {}, '/#services')
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.reload()
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    await expect(page.locator('#services')).toBeVisible()
    await expect(page).toHaveURL(/\/#services$/)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
    // Refreshing the homepage itself still opens the hero.
    await page.reload()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('.editorial-hero')).toBeInViewport()
  })

  test('Back does not play the opening animation again', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openHome(page)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.goBack()
    await expect(card(page)).toBeVisible()
    expect(await page.evaluate(() => document.getAnimations().map(({ animationName }) => animationName).filter((name) => /hero/.test(name ?? '')))).toEqual([])
  })

  test('a change to the page behind an open service does not move it on return', async ({ page }) => {
    const state = {}
    await openHome(page, state, '/#contact')
    await page.waitForTimeout(300)
    await card(page).scrollIntoViewIfNeeded()
    await page.evaluate(() => {
      window.anchors = 0
      const scroll = Element.prototype.scrollIntoView
      Element.prototype.scrollIntoView = function (...args) { if (this.id === 'contact') window.anchors++; return scroll.apply(this, args) }
      // Every measurement of the footer while the service is open would be of the service's own footer.
      const measure = Element.prototype.getBoundingClientRect
      Element.prototype.getBoundingClientRect = function () { if (this.id === 'contact' && document.querySelector('.service-page')) window.anchors++; return measure.call(this) }
    })
    state.gone = true
    state.version = 'v-two'
    await page.route('**/api/settings', (route) => {
      const body = fixture('settings')
      body.data.businessName = 'Ghar One Two'
      return route.fulfill({ contentType: 'application/json', headers: { 'X-Cache-Version': 'v-two' }, body: JSON.stringify(body) })
    })
    await card(page).tap()
    await expect(page.getByRole('heading', { name: 'Service not found' })).toBeVisible()
    await expect(page).toHaveTitle(/Ghar One Two/)
    expect(await page.evaluate(() => window.anchors)).toBe(0)
  })

  test('a service that is no longer published shows no options, and leaves the homepage', async ({ page }) => {
    const state = {}
    const seen = await openHome(page, state)
    state.gone = true
    state.version = 'v-two'
    await card(page).tap()
    await expect(page.getByRole('heading', { name: 'Service not found' })).toBeFocused()
    await expect(page.locator('.detail-hero, .sub-tile')).toHaveCount(0)
    await expect(estimate(page)).toHaveAttribute('href', '/contact.html')
    expect(count(seen, '/api/services/plumbing')).toBe(1)
    await page.goBack()
    await expect(card(page, 'electrical')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
    expect(pages(seen)).toEqual([])
  })

  test('a failed request falls back to the normal page once', async ({ page }) => {
    const state = { fail: true }
    const seen = await openHome(page, state)
    await card(page).tap()
    await expect.poll(() => count(seen, 'page /services/plumbing')).toBe(1)
    await page.waitForTimeout(600)
    expect(count(seen, 'page /services/plumbing')).toBe(1)
  })

  test('two quick taps open the service once', async ({ page }) => {
    const seen = await openHome(page)
    const before = await page.evaluate(() => history.length)
    await card(page).evaluate((link) => {
      const tap = () => {
        for (const type of ['pointerdown', 'click']) link.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' }))
      }
      tap()
      tap()
    })
    await expect(page.getByText(option)).toBeVisible()
    expect(await page.evaluate(() => history.length)).toBe(before + 1)
    expect(seen).toEqual(['/api/services/plumbing'])
  })

  test('the logo loads the homepage from its top, as it does on the service page', async ({ page }) => {
    const seen = await openHome(page)
    await card(page).tap()
    await expect(page.getByText(option)).toBeVisible()
    await page.locator('.detail-topbar a[href="/"]').tap()
    await expect(page.locator('.editorial-hero')).toBeInViewport()
    expect(count(seen, 'page /')).toBe(1)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })

  test('without the service page code, a tap loads the normal page', async ({ page }) => {
    await page.route(/ServiceDetailPage/, (route) => route.abort())
    const seen = await openHome(page)
    await card(page).tap()
    await expect.poll(() => pages(seen)).toEqual(['page /services/plumbing'])
  })
})

test('mouse and keyboard visitors load the normal page and download nothing extra', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'mouse only')
  const code = []
  page.on('request', (request) => { if (/ServiceDetailPage/.test(request.url())) code.push(request.url()) })
  const seen = await openHome(page)
  await page.waitForTimeout(500)
  expect(code).toEqual([])
  await card(page).click()
  await expect.poll(() => pages(seen)).toEqual(['page /services/plumbing'])
  await openHome(page)
  await card(page).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/services\/plumbing$/)
  await expect.poll(() => pages(seen).filter((item) => item === 'page /services/plumbing').length).toBe(2)
})
