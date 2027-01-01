import { expect, test } from '@playwright/test'

const workspace = '/workspace/0123456789abcdef0123456789abcdef/'

async function screenshot(page, info, name) {
  const path = info.outputPath(name + '.png')
  await page.screenshot({ path })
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

// On phones, screens that are not one of the four tabs open from More.
async function navigateWorkspace(page, name) {
  const nav = page.getByRole('navigation', { name: 'Admin navigation' })
  const link = nav.getByRole('link', { name, exact: true })
  if (await link.isVisible()) return link.click()
  await nav.getByRole('link', { name: 'More', exact: true }).click()
  await page.getByRole('main').getByRole('link', { name: new RegExp('^' + name) }).click()
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    return route.abort()
  })
})

test('visitor navigates to a project and reloads its public detail', async ({ page, isMobile }, info) => {
  await page.goto('/')
  if (isMobile) {
    const menu = page.getByRole('button', { name: 'Open menu' })
    await menu.click()
    await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')
    await screenshot(page, info, 'open-mobile-menu')
  }
  await page.locator('#editorial-nav-links').getByRole('link', { name: 'Projects', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Our Projects' })).toBeVisible()
  const title = 'Sample concept — Contemporary living room'
  await page.getByRole('link', { name: new RegExp(title) }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await screenshot(page, info, 'public-project')
})

test('visitor submits an estimate and the owner updates its status', async ({ page, isMobile }, info) => {
  await page.goto('/services.html')
  await expect(page.getByRole('heading', { name: 'Our Services' })).toBeVisible()
  await page.locator('a[href="/services/interior-designs"]').click()
  await expect(page.getByRole('heading', { name: 'Interior Design', exact: true })).toBeVisible()
  await page.getByRole('complementary', { name: 'Contact actions' }).getByRole('link', { name: 'Get an estimate' }).click()
  const form = page.getByRole('region', { name: 'Request an estimate' })
  await expect(form.getByRole('radio', { name: 'Interior Design', exact: true })).toBeChecked()
  const name = `Verification visitor (${info.project.name})`
  await form.getByLabel('Your name').fill(name)
  const phone = form.getByLabel('Phone number')
  await phone.fill('123')
  await expect.poll(() => phone.evaluate((field) => field.validity.valid)).toBe(false)
  await phone.fill('2025550142')
  await form.getByLabel('Project details').fill('Synthetic estimate for verification.')
  const consent = form.getByRole('checkbox')
  await expect(consent).toHaveJSProperty('required', true)
  await expect(consent).not.toBeChecked()
  await consent.check()
  await screenshot(page, info, 'estimate-form')
  await form.getByRole('button', { name: 'Send my request' }).click()
  await expect(form.getByRole('status')).toHaveText('Thanks. Your enquiry has been received.')
  await screenshot(page, info, 'estimate-receipt')

  await signIn(page)
  await navigateWorkspace(page, 'Enquiries')
  const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
  await expect(card).toContainText('Synthetic estimate for verification.')
  await card.getByRole('link', { name: 'View', exact: true }).click()
  const entry = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) })
  await expect(entry).toContainText('Permission to reply')
  await expect(entry).toContainText('Synthetic estimate for verification.')
  await entry.getByLabel('Status').selectOption('IN_PROGRESS')
  await entry.getByRole('button', { name: 'Update status' }).click()
  await expect(entry.getByText('Enquiry updated.')).toBeVisible()
  await page.reload()
  await expect(entry.getByLabel('Status')).toHaveValue('IN_PROGRESS')
  await screenshot(page, info, 'owner-enquiry')
  if (isMobile) {
    await page.getByRole('button', { name: 'Admin profile' }).click()
    await page.getByRole('button', { name: 'Logout' }).click()
  } else {
    await page.getByRole('button', { name: 'Sign out' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible()
})

test('owner saves a draft and publishes it to the public directory', async ({ page }, info) => {
  const slug = `verification-project-${info.project.name}`
  const title = `Verification project (${info.project.name})`
  await signIn(page)
  await navigateWorkspace(page, 'Projects')
  await page.getByRole('button', { name: 'Add project' }).click()
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Category').fill('Verification')
  const address = page.getByLabel('Page address')
  await address.fill(slug)
  await expect(address).toHaveValue(slug)
  await page.getByLabel('Status').selectOption('draft')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Project saved.')).toBeVisible()
  await expect(page.getByText(slug, { exact: true })).toBeVisible()

  const visitor = await page.context().newPage()
  await visitor.goto(`/projects/${slug}`)
  await expect(visitor.getByRole('heading', { name: 'Project not found' })).toBeVisible()
  await page.getByRole('button', { name: `Edit ${title}` }).click()
  await page.getByLabel('Status').selectOption('published')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Project saved.')).toBeVisible()
  await visitor.goto('/projects.html')
  await visitor.locator(`a[href="/projects/${slug}"]`).click()
  await expect(visitor.getByRole('heading', { name: title })).toBeVisible()
  await screenshot(visitor, info, 'published-project')
})

test('owner publishes and archives a service from the catalogue editor', async ({ page }, info) => {
  const slug = `verification-service-${info.project.name}`
  const title = `Verification service (${info.project.name})`
  await signIn(page)
  await navigateWorkspace(page, 'Services')
  await page.getByRole('button', { name: 'Add Service', exact: true }).click()
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Category').fill('Verification')
  await page.getByLabel('Page address').fill(slug)
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Service saved as a draft.')).toBeVisible()

  const visitor = await page.context().newPage()
  const detail = `/services/${slug}`
  await visitor.goto(detail)
  await expect(visitor.getByRole('heading', { name: 'Service not found' })).toBeVisible()
  const edit = page.getByRole('button', { name: `Edit ${title}`, exact: true })
  await edit.click()
  await page.getByLabel('Short description').fill('Synthetic service summary.')
  await page.getByLabel('Detailed description').fill('Synthetic service details for verification.')
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('Service published.')).toBeVisible()
  await visitor.goto('/services.html')
  await visitor.locator(`a[href="${detail}"]`).click()
  await expect(visitor.getByRole('heading', { name: title })).toBeVisible()
  await screenshot(visitor, info, 'published-service')

  await edit.click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Archive', exact: true }).click()
  await expect(page.getByText('Service archived.')).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByRole('heading', { name: 'Service not found' })).toBeVisible()
})
