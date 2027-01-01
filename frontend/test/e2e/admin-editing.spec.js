import { expect, test } from '@playwright/test'

// Regression tests for editing in the owner workspace. Each one failed before its fix.
const workspace = '/workspace/0123456789abcdef0123456789abcdef/'

const api = (page, path, method, data) => page.evaluate(async ([path, method, data]) => {
  const response = await fetch('/api/admin' + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  return (await response.json()).data
}, [path, method, data])

const project = (title, slug) => ({ title, slug, position: 50, category: 'Verification', description: '', status: 'published', cover: null, serviceIds: [] })
const service = (title, slug) => ({
  title, slug, category: 'Verification', summary: 'Summary.', intro: 'Details.', items: [], process: [], faqs: [], relatedSlugs: [],
  cover: null, gallery: [], subCategories: [], published: true,
  subServices: [{ id: crypto.randomUUID(), title: `${title} option`, description: '', assetId: null, categoryId: null, alt: '', priceType: 'REQUEST', pricePaise: null, priceUnit: null }],
})

test.beforeEach(async ({ context, page, baseURL }) => {
  await context.route('**/*', (route) => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort())
  await page.goto(workspace)
  await page.getByLabel('Email address').fill(process.env.ADMIN_TEST_EMAIL)
  await page.getByLabel('Password').fill(process.env.ADMIN_TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
})

test('a project opened right after unpublishing shows the new status', async ({ page }, info) => {
  const title = `Stale project (${info.project.name})`
  await api(page, '/projects', 'POST', project(title, `stale-project-${info.project.name}`))
  await page.goto(`${workspace}#projects`)
  await page.reload()
  await page.getByRole('button', { name: `More actions for ${title}` }).click()
  await page.route('**/api/admin/projects', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  page.once('dialog', (prompt) => prompt.accept())
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Unpublish' }).click()
  await page.getByRole('button', { name: `Edit ${title}`, exact: true }).click()
  await expect(page.getByLabel('Status')).toHaveValue('draft')
})

test('unsaved project edits are confirmed before leaving', async ({ page }) => {
  const prompts = []
  page.on('dialog', (prompt) => { prompts.push(prompt.message()); return prompt.dismiss() })
  await page.goto(`${workspace}#projects/new`)
  await page.getByLabel('Title', { exact: true }).fill('Unsaved project')
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Services', exact: true }).click()
  await expect.poll(() => prompts.length).toBe(1)
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Unsaved project')
})

test('a link to the sub-services of the open service switches to them', async ({ page }, info) => {
  const title = `Switch service (${info.project.name})`
  const { id } = await api(page, '/services', 'POST', service(title, `switch-service-${info.project.name}`))
  await page.goto(`${workspace}#services/${id}`)
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(title)
  await page.goto(`${workspace}#services/${id}/sub`)
  await expect(page.getByRole('heading', { name: 'Manage Sub-services' })).toBeVisible()
})

test('a field message clears when the field is filled automatically', async ({ page }) => {
  await page.goto(`${workspace}#projects/new`)
  await page.getByRole('button', { name: 'Save changes' }).click()
  const address = page.locator('.field').filter({ has: page.getByLabel('Page address') })
  await expect(address.getByRole('alert')).toBeVisible()
  await page.getByLabel('Title', { exact: true }).fill('Automatic address')
  await page.getByLabel('Category').focus()
  await expect(page.getByLabel('Page address')).toHaveValue('automatic-address')
  await expect(address.getByRole('alert')).toHaveCount(0)
})

test('a catalogue message does not return after opening a service, and a closed menu returns focus', async ({ page }, info) => {
  const title = `Message service (${info.project.name})`
  await api(page, '/services', 'POST', service(title, `message-service-${info.project.name}`))
  await page.goto(`${workspace}#services`)
  await page.reload()
  const menu = page.getByRole('button', { name: `More actions for ${title}` })
  await menu.click()
  page.once('dialog', (prompt) => prompt.dismiss())
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Archive' }).click()
  await expect(menu).toBeFocused()
  await menu.click()
  page.once('dialog', (prompt) => prompt.accept())
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Unpublish' }).click()
  await expect(page.getByText('Service unpublished.')).toBeVisible()
  await page.getByRole('button', { name: `Manage ${title}`, exact: true }).click()
  await page.getByRole('button', { name: 'Back to services' }).click()
  await expect(page.getByRole('region', { name: 'Service catalogue' })).toBeVisible()
  await expect(page.getByText('Service unpublished.')).toHaveCount(0)
})
