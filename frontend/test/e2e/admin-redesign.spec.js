import { expect, test } from '@playwright/test'

// The workspace sign-in limit is shared per database (8 attempts per 5 minutes), so each project signs in once.
const workspace = '/workspace/0123456789abcdef0123456789abcdef/'
const widths = [320, 360, 390, 430]
// Route and the tab that is highlighted for it.
const screens = [
  ['dashboard', 'Home'],
  ['services', 'Services'],
  ['services/new', 'Services'],
  ['projects', 'Projects'],
  ['projects/new', 'Projects'],
  ['more', 'More'],
  ['sub-services', 'More'],
  ['enquiries', 'More'],
  ['media', 'More'],
  ['settings', 'More'],
]

async function screenshot(page, info, name) {
  const path = info.outputPath(name + '.png')
  await page.screenshot({ path, fullPage: true })
  await info.attach(name, { path, contentType: 'image/png' })
}

async function signIn(page) {
  await page.goto(workspace)
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible()
  await page.getByLabel('Email address').fill(process.env.ADMIN_TEST_EMAIL)
  await page.getByLabel('Password').fill(process.env.ADMIN_TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
}

async function expectScreensFitWidths(page, info) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    for (const [route, label] of screens) {
      await page.goto(`${workspace}#${route}`)
      await expect(page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link')).toHaveText(['Home', 'Services', 'Projects', /^More/])
      await expect(page.locator('.admin-nav a[aria-current]:visible')).toHaveText(new RegExp('^' + label))
      await expect(page.locator('.loading, .skeleton')).toHaveCount(0)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${route} at ${width}px`).toBeLessThanOrEqual(0)
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${workspace}#dashboard`)
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
  await screenshot(page, info, 'admin-dashboard-390')
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    return route.abort()
  })
})

test('owner adds a sub-service from the bottom sheet and saves it with the service', async ({ page, isMobile }, info) => {
  const title = `Sheet service (${info.project.name})`
  const option = `Sheet option (${info.project.name})`
  await signIn(page)
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Services', exact: true }).click()
  await page.getByRole('button', { name: 'Add Service', exact: true }).click()
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Category').fill('Verification')
  await page.getByLabel('Page address').fill(`sheet-service-${info.project.name}`)
  await page.getByRole('button', { name: 'Manage Sub-services' }).click()
  await expect(page.getByRole('heading', { name: 'Manage Sub-services' })).toBeVisible()

  await page.getByRole('button', { name: 'Add sub-service' }).click()
  const sheet = page.getByRole('dialog', { name: 'Add sub-service' })
  await expect(sheet).toBeVisible()
  await sheet.getByLabel('Sub-service name').fill(option)
  await sheet.getByLabel('Sub-service image').selectOption({ index: 1 })
  await sheet.getByLabel('Image description').fill('Synthetic sub-service photograph.')
  await screenshot(page, info, 'sub-service-sheet')
  await sheet.getByRole('button', { name: 'Add sub-service' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('heading', { name: option })).toBeVisible()

  await page.getByRole('button', { name: 'Back to service', exact: true }).click()
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Service saved as a draft.')).toBeVisible()
  await page.getByRole('button', { name: `Manage ${title}`, exact: true }).click()
  await page.getByRole('button', { name: 'Manage Sub-services' }).click()
  await expect(page.getByRole('heading', { name: option })).toBeVisible()

  if (isMobile) await expectScreensFitWidths(page, info)
})
