import { expect, test } from '@playwright/test'

// The owner workspace shell: overview, navigation, search, catalogue menus and leaving an editor.
const workspace = '/workspace/0123456789abcdef0123456789abcdef/'

async function signIn(page) {
  await page.goto(workspace)
  await page.getByLabel('Email address').fill(process.env.ADMIN_TEST_EMAIL)
  await page.getByLabel('Password').fill(process.env.ADMIN_TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible()
}

// Runs in the page, so it uses the signed-in session and the browser's own origin.
const api = (page, path, method = 'GET', data) => page.evaluate(async ([path, method, data]) => {
  const response = await fetch('/api/admin' + path, { method, headers: { 'Content-Type': 'application/json' }, body: data && JSON.stringify(data) })
  return (await response.json()).data
}, [path, method, data])

const service = (title, slug, published = true) => ({
  title, slug, category: 'Verification', summary: 'Synthetic summary.', intro: 'Synthetic details.', items: [], process: [], faqs: [],
  relatedSlugs: [], cover: null, gallery: [], subCategories: [], published, saveDraft: published ? undefined : true,
  subServices: [{ id: crypto.randomUUID(), title: `${title} option`, description: '', assetId: null, categoryId: null, alt: '', priceType: 'FROM', pricePaise: 125000, priceUnit: 'sq. ft.' }],
})

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', (route) => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort())
})

test('overview shows real totals, sections in order, and nothing hidden behind the navigation', async ({ page, isMobile }, info) => {
  await signIn(page)
  const services = (await api(page, '/services')).filter((item) => !item.archivedAt)
  const projects = await api(page, '/projects')
  const overview = page.getByRole('region', { name: 'Overview' })
  await expect(overview.locator('dd')).toHaveText([services, projects].map((list) => String(list.length).padStart(2, '0')))
  await expect(page.locator('.tile')).toHaveCount(4)
  await expect(page.locator('.tile h3')).toHaveText(services.slice(0, 4).map((item) => (item.draft ?? item).title))

  const tops = []
  for (const region of [overview, page.getByRole('region', { name: 'Quick actions' }), page.getByRole('region', { name: 'Services' }), page.getByRole('region', { name: 'Recent Projects' })]) {
    tops.push((await region.boundingBox()).y)
  }
  expect(tops).toEqual([...tops].sort((a, b) => a - b))
  const [project, add] = await Promise.all(['Add Project', 'Add Service'].map((name) => page.getByRole('link', { name, exact: true }).boundingBox()))
  expect([project.width, project.height]).toEqual([add.width, add.height])

  await expect(page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link')).toHaveText(isMobile
    ? ['Home', 'Services', 'Projects', /^More/]
    : ['Ghar One', 'Home', 'Services', 'Projects', 'Sub-services & pricing', /^Enquiries/, 'Media library', 'Business settings', 'View website'])
  if (isMobile) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const last = await page.locator('.row-list li').last().boundingBox()
    const nav = await page.locator('.admin-nav').boundingBox()
    expect(last.y + last.height).toBeLessThanOrEqual(nav.y)
  }
  const path = info.outputPath('overview.png')
  await page.screenshot({ path })
  await info.attach('overview', { path, contentType: 'image/png' })
  await page.getByRole('link', { name: 'Add Service', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Add Service', exact: true })).toBeVisible()
})

test('search opens a record, a menu unpublishes and archives it, and prices are listed', async ({ page }, info) => {
  const title = `Menu service (${info.project.name})`
  await signIn(page)
  await api(page, '/services', 'POST', service(title, `menu-service-${info.project.name}`))
  await page.reload()

  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Search the workspace' })
  await dialog.getByRole('searchbox').fill('no such record')
  await expect(dialog.getByText('Nothing matches')).toBeVisible()
  await dialog.getByRole('searchbox').fill(title)
  await dialog.getByRole('region', { name: 'Services', exact: true }).getByRole('link').click()
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(title)

  await page.goto(`${workspace}#sub-services`)
  await page.getByRole('searchbox', { name: 'Search sub-services' }).fill(`${title} option`)
  await expect(page.getByText('From ₹1,250 / sq. ft.')).toBeVisible()

  await page.goto(`${workspace}#services`)
  const tile = page.locator('.tile').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
  await expect(tile.getByText('Published', { exact: true })).toBeVisible()
  page.on('dialog', (prompt) => prompt.accept())
  await tile.getByRole('button', { name: `More actions for ${title}` }).click()
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Unpublish' }).click()
  await expect(page.getByText('Service unpublished.')).toBeVisible()
  await expect(tile.getByText('Draft', { exact: true })).toBeVisible()
  await tile.getByRole('button', { name: `More actions for ${title}` }).click()
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByRole('region', { name: 'Archived services' }).getByRole('heading', { name: title })).toBeVisible()
  await tile.getByRole('button', { name: `More actions for ${title}` }).click()
  await page.getByRole('dialog', { name: title }).getByRole('button', { name: 'Restore as draft' }).click()
  await expect(tile.getByText('Draft', { exact: true })).toBeVisible()
})

test('unsaved service edits are confirmed before leaving, and a save leaves without asking', async ({ page }, info) => {
  const title = `Guard service (${info.project.name})`
  await signIn(page)
  const { id } = await api(page, '/services', 'POST', service(title, `guard-service-${info.project.name}`, false))
  const prompts = []
  let accept = false
  page.on('dialog', (prompt) => { prompts.push(prompt.message()); return accept ? prompt.accept() : prompt.dismiss() })

  await page.goto(`${workspace}#services`)
  await page.getByRole('button', { name: `Manage ${title}`, exact: true }).click()
  await page.getByLabel('Short description').fill('Edited once.')
  await page.goBack()
  await expect.poll(() => prompts.length).toBe(1)
  await expect(page.getByLabel('Short description')).toHaveValue('Edited once.')
  await expect(page).toHaveURL(new RegExp(`#services/${id}$`))
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByText('Service saved as a draft.')).toBeVisible()
  expect(prompts).toHaveLength(1)

  await page.getByRole('button', { name: `Manage ${title}`, exact: true }).click()
  await expect(page.getByLabel('Short description')).toHaveValue('Edited once.')
  await page.getByLabel('Short description').fill('Discarded.')
  accept = true
  await page.getByRole('button', { name: 'Back to services' }).click()
  await expect(page.getByRole('region', { name: 'Service catalogue' })).toBeVisible()
  expect(prompts).toHaveLength(2)
})

test('a service changed elsewhere while its editor is open is not overwritten', async ({ page }, info) => {
  const title = `Conflict service (${info.project.name})`
  await signIn(page)
  const created = await api(page, '/services', 'POST', service(title, `conflict-service-${info.project.name}`))
  await page.goto(`${workspace}#services/${created.id}`)
  await page.getByLabel('Short description').fill('Edit from the first device.')
  const { revision } = (await api(page, '/services')).find(({ id }) => id === created.id)
  await api(page, `/services/${created.id}`, 'PUT', { action: 'unpublish', revision })
  // Focus makes the workspace fetch the newer revision behind the open editor.
  const refreshed = page.waitForResponse((response) => response.url().endsWith('/api/admin/services'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await refreshed
  await page.getByRole('button', { name: 'Save draft', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('changed')
  await expect(page.getByLabel('Short description')).toHaveValue('Edit from the first device.')
})

test('a missing required field is explained next to the field', async ({ page }) => {
  await signIn(page)
  await page.goto(`${workspace}#projects/new`)
  await page.getByRole('button', { name: 'Save changes' }).click()
  const field = page.locator('.field').filter({ has: page.getByLabel('Title', { exact: true }) })
  await expect(field.getByRole('alert')).toBeVisible()
  await field.getByRole('textbox').fill('Named')
  await expect(field.getByRole('alert')).toHaveCount(0)
})
