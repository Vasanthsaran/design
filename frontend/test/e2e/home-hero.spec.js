import { expect, test } from '@playwright/test'

const SCREENSHOT_DIR = process.env.HOME_SCREENSHOT_DIR

async function gotoHome(page) {
  await page.goto('/')
  await expect(page.locator('.editorial-hero h1')).toBeVisible()
}

async function box(locator) {
  const value = await locator.boundingBox()
  if (!value) throw new Error('element has no bounding box')
  return value
}

test.describe('home scroll cue', () => {
  test('sits at the bottom centre of the hero in olive with a white chevron', async ({ page }, testInfo) => {
    await gotoHome(page)
    const cue = page.locator('.home-scroll-cue')
    await expect(cue).toBeVisible()
    await expect(cue).toHaveAttribute('href', '#services')
    await expect(cue).toHaveAttribute('aria-label', 'Scroll to services')

    const hero = await box(page.locator('.editorial-hero'))
    const arrow = await box(cue)
    const heroCentre = hero.x + hero.width / 2
    expect(Math.abs(arrow.x + arrow.width / 2 - heroCentre)).toBeLessThanOrEqual(2)
    expect(arrow.y + arrow.height).toBeLessThanOrEqual(hero.y + hero.height)
    expect(hero.y + hero.height - (arrow.y + arrow.height)).toBeGreaterThanOrEqual(8)

    const colours = await cue.evaluate((node) => ({
      background: getComputedStyle(node).backgroundColor,
      colour: getComputedStyle(node).color,
    }))
    expect(colours.background).toBe('rgb(86, 99, 46)')
    expect(colours.colour).toBe('rgb(255, 255, 255)')

    // The cue must not cover the hero's call to action.
    const cta = await box(page.locator('.editorial-hero .editorial-button--primary'))
    const overlaps = arrow.x < cta.x + cta.width && arrow.x + arrow.width > cta.x &&
      arrow.y < cta.y + cta.height && arrow.y + arrow.height > cta.y
    expect(overlaps).toBe(false)

    if (SCREENSHOT_DIR) await page.screenshot({ path: `${SCREENSHOT_DIR}/${testInfo.project.name}-hero.png` })
  })

  test('clicking the cue scrolls to the services section', async ({ page }) => {
    await gotoHome(page)
    // Wait for the homepage data to finish loading, since it can move the services section after the click.
    await page.waitForLoadState('networkidle')
    const servicesTop = () => page.evaluate(() => document.getElementById('services').getBoundingClientRect().top)
    await expect.poll(async () => {
      const first = await servicesTop()
      await page.waitForTimeout(250)
      return (await servicesTop()) === first
    }, { timeout: 10_000 }).toBe(true)
    await page.locator('.home-scroll-cue').click()
    await expect.poll(async () => Math.round(await page.evaluate(() => document.getElementById('services').getBoundingClientRect().top)))
      .toBeLessThan(120)
    await expect(page).toHaveURL(/#services$/)
  })

  test('is hidden once the visitor has scrolled past the hero', async ({ page }) => {
    await gotoHome(page)
    const cue = page.locator('.home-scroll-cue')
    await expect(cue).toBeVisible()
    // Scroll until the hero's bottom edge is just above the viewport.
    await page.evaluate(() => window.scrollTo({ top: document.querySelector('.editorial-hero').offsetHeight + 1, behavior: 'instant' }))
    await expect(cue).toBeHidden()
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(cue).toBeVisible()
  })

  test('bounce animation is disabled when reduced motion is requested', async ({ page }) => {
    await gotoHome(page)
    const animation = await page.locator('.home-scroll-cue').evaluate((node) => getComputedStyle(node).animationName)
    expect(animation).toBe('none')
  })
})

test.describe('two-second automatic scroll', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('scrolls once after about two seconds when the visitor does nothing', async ({ page }) => {
    await gotoHome(page)
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    // The old 5-second delay would still be waiting at 3 seconds, so this fails on the previous timing.
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  })

  test('is cancelled by a manual wheel scroll', async ({ page }) => {
    await gotoHome(page)
    await page.mouse.move(200, 300)
    await page.mouse.wheel(0, 60)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    const afterWheel = await page.evaluate(() => window.scrollY)
    await page.waitForTimeout(3000)
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(afterWheel + 40)
  })

  test('is cancelled by a keypress before it fires', async ({ page }) => {
    await gotoHome(page)
    await page.keyboard.press('Shift')
    await page.waitForTimeout(3000)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})

test.describe('reduced motion', () => {
  test('never starts automatic scrolling', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await gotoHome(page)
    await page.waitForTimeout(3000)
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})

test.describe('about statement', () => {
  test('highlights the workforce promise', async ({ page }) => {
    await gotoHome(page)
    const statement = page.locator('.editorial-about-statement')
    await expect(statement).toHaveText('Our skilled and experienced workforce delivers quality work you can trust.')
    await statement.scrollIntoViewIfNeeded()
    const style = await statement.evaluate((node) => ({
      border: getComputedStyle(node).borderLeftWidth,
      font: getComputedStyle(node).fontFamily,
    }))
    expect(style.border).toBe('3px')
    expect(style.font).toContain('Cormorant Garamond')
    if (SCREENSHOT_DIR) {
      await page.locator('#about').screenshot({ path: `${SCREENSHOT_DIR}/${test.info().project.name}-about.png` })
    }
  })
})
