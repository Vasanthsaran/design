import { expect, test } from '@playwright/test'

// Sub-services on the public service page and their admin management. Runs against the seeded catalogue.
const workspace = '/workspace/0123456789abcdef0123456789abcdef/'
const doors = ['Flush Door', 'Teak Wood Door', 'WPC Door', 'PVC Door', 'Moulded Panel Door', 'Aluminium Glass Door']
const windows = ['UPVC Sliding Window', 'UPVC Openable Window', 'Aluminium Sliding Window', 'Aluminium Openable Window', 'MS Steel Window', 'Wooden Window']
const glass = ['Toughened Glass Railing', 'Glass Partitions', 'Shower Cubicles', 'Glass Doors', 'Glass Office Cabins', 'Glass Canopies', 'Glass Display Cabinets', 'Glass Staircase Railings']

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

async function tileNames(panel) {
  return panel.locator('.sub-tile-name').allTextContents()
}

async function expectNoOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `${label} overflows horizontally`).toBeLessThanOrEqual(0)
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    return route.abort()
  })
})

test('visitor switches Doors and Windows tabs and sees only that category as square tiles', async ({ page, isMobile }, info) => {
  await page.goto('/services/doors-and-windows')
  const tabs = page.getByRole('tablist', { name: 'Sub-service categories' })
  const panel = page.getByRole('tabpanel')
  await expect(tabs.getByRole('tab', { name: /^Doors/ })).toHaveAttribute('aria-selected', 'true')
  await expect(panel.locator('.sub-tile')).toHaveCount(6)
  expect(await tileNames(panel)).toEqual(doors)

  await tabs.getByRole('tab', { name: /^Windows/ }).click()
  await expect(tabs.getByRole('tab', { name: /^Windows/ })).toHaveAttribute('aria-selected', 'true')
  await expect(panel.locator('.sub-tile')).toHaveCount(6)
  expect(await tileNames(panel)).toEqual(windows)
  await expect(page.getByText('Flush Door', { exact: true })).toHaveCount(0)

  // Every tile image decodes, is square, and keeps its name underneath.
  const tiles = panel.locator('.sub-tile')
  for (let index = 0; index < 6; index += 1) {
    const tile = tiles.nth(index)
    const photo = await tile.locator('.sub-tile-photo').boundingBox()
    const name = await tile.locator('.sub-tile-name').boundingBox()
    expect(Math.abs(photo.width - photo.height), 'photo is square').toBeLessThanOrEqual(1)
    expect(name.y, 'name sits under the photo').toBeGreaterThanOrEqual(photo.y + photo.height)
    const loaded = await tile.locator('img').evaluate((image) => image.complete && image.naturalWidth > 0)
    expect(loaded, `image ${index} loaded`).toBe(true)
  }
  await expectNoOverflow(page, 'doors and windows page')
  await panel.scrollIntoViewIfNeeded()
  await screenshot(page, info, isMobile ? 'sub-tabs-windows-mobile' : 'sub-tabs-windows-desktop')
})

test('fabrication shows five category tabs, and arrow keys move between them', async ({ page, isMobile }, info) => {
  await page.goto('/services/fabrication-works')
  const tabs = page.getByRole('tablist', { name: 'Sub-service categories' })
  const panel = page.getByRole('tabpanel')
  await expect(tabs.getByRole('tab')).toHaveCount(5)
  await expect(tabs.getByRole('tab', { name: /^Glass/ })).toBeVisible()

  await tabs.getByRole('tab', { name: /^Stainless Steel/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.getByRole('tab', { name: /^Mild Steel/ })).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.getByRole('tab', { name: /^Mild Steel/ })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.getByRole('tab', { name: /^Glass/ })).toHaveAttribute('aria-selected', 'true')
  expect(await tileNames(panel)).toEqual(glass)
  await page.keyboard.press('End')
  await expect(tabs.getByRole('tab', { name: /^Decorative/ })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Home')
  await expect(tabs.getByRole('tab', { name: /^Stainless Steel/ })).toHaveAttribute('aria-selected', 'true')
  await expectNoOverflow(page, 'fabrication page')
  await tabs.scrollIntoViewIfNeeded()
  await screenshot(page, info, isMobile ? 'sub-tabs-fabrication-mobile' : 'sub-tabs-fabrication-desktop')
})

test('a sub-service image that fails to load shows the placeholder and keeps the grid', async ({ page, isMobile }, info) => {
  await page.route('**/sub-service-photos/04-doors-and-windows/doors/01-flush-door.webp', (route) => route.abort())
  await page.goto('/services/doors-and-windows')
  const panel = page.getByRole('tabpanel')
  const first = panel.locator('.sub-tile').first()
  await expect(first.locator('.sub-tile-placeholder')).toBeVisible()
  await expect(first.locator('.sub-tile-name')).toHaveText('Flush Door')
  const photo = await first.locator('.sub-tile-photo').boundingBox()
  const second = await panel.locator('.sub-tile').nth(1).locator('.sub-tile-photo').boundingBox()
  expect(Math.abs(photo.width - second.width), 'placeholder keeps the tile width').toBeLessThanOrEqual(1)
  expect(Math.abs(photo.height - photo.width), 'placeholder stays square').toBeLessThanOrEqual(1)
  await expectNoOverflow(page, 'placeholder fallback')
  await first.scrollIntoViewIfNeeded()
  await screenshot(page, info, isMobile ? 'sub-placeholder-mobile' : 'sub-placeholder-desktop')
})

test('owner adds categories, flags a sub-service without an image, and the public tab follows the save', async ({ page, isMobile }, info) => {
  const name = `Tabs service (${info.project.name})`
  const slug = `tabs-service-${info.project.name}`
  await signIn(page)
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Services', exact: true }).click()
  await page.getByRole('button', { name: 'Add Service', exact: true }).click()
  await page.getByLabel('Title', { exact: true }).fill(name)
  await page.getByLabel('Category').fill('Verification')
  await page.getByLabel('Page address').fill(slug)
  await page.getByLabel('Short description').fill('Verification summary.')
  await page.getByLabel('Detailed description').fill('Verification detail for the tabbed sub-services.')
  await page.getByRole('button', { name: 'Manage Sub-services' }).click()
  await expect(page.getByRole('heading', { name: 'Manage Sub-services' })).toBeVisible()

  await page.getByRole('button', { name: 'Add category' }).click()
  await page.getByLabel('Category 1 name', { exact: true }).fill('Doors')
  await page.getByRole('button', { name: 'Add category' }).click()
  await page.getByLabel('Category 2 name', { exact: true }).fill('Windows')

  // The first option has no image on purpose: it must be flagged, not hidden.
  await page.getByRole('button', { name: 'Add sub-service' }).click()
  let sheet = page.getByRole('dialog', { name: 'Add sub-service' })
  await sheet.getByLabel('Sub-service name').fill('Placeholder door')
  await sheet.getByLabel('Category').selectOption({ label: 'Doors' })
  await expect(sheet.getByText('No image yet.')).toBeVisible()
  await sheet.getByRole('button', { name: 'Add sub-service' }).click()
  await expect(sheet).toBeHidden()
  const row = page.getByRole('listitem').filter({ hasText: 'Placeholder door' })
  await expect(row.getByText('No image · placeholder shown')).toBeVisible()
  await expect(page.getByText('1 sub-service has no image.')).toBeVisible()

  await page.getByRole('button', { name: 'Add sub-service' }).click()
  sheet = page.getByRole('dialog', { name: 'Add sub-service' })
  await sheet.getByLabel('Sub-service name').fill('Verification window')
  await sheet.getByLabel('Category').selectOption({ label: 'Windows' })
  await sheet.getByLabel('Sub-service image').selectOption({ index: 1 })
  await sheet.getByLabel('Image description').fill('Synthetic window photograph.')
  await sheet.getByRole('button', { name: 'Add sub-service' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('list', { name: 'Sub-services in Windows' }).getByText('Verification window')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Sub-services in Doors' }).getByText('Placeholder door')).toBeVisible()
  await screenshot(page, info, isMobile ? 'admin-sub-categories-mobile' : 'admin-sub-categories-desktop')

  await page.getByRole('button', { name: 'Back to service', exact: true }).click()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('Service published.')).toBeVisible()

  const visitor = await page.context().newPage()
  await visitor.goto(`/services/${slug}`)
  const tabs = visitor.getByRole('tablist', { name: 'Sub-service categories' })
  await expect(tabs.getByRole('tab', { name: /^Doors/ })).toBeVisible()
  await expect(tabs.getByRole('tab', { name: /^Windows/ })).toBeVisible()
  await expect(visitor.getByRole('tabpanel').locator('.sub-tile-name')).toHaveText(['Placeholder door'])
  await expect(visitor.getByRole('tabpanel').locator('.sub-tile-placeholder')).toHaveCount(1)
  await tabs.getByRole('tab', { name: /^Windows/ }).click()
  await expect(visitor.getByRole('tabpanel').locator('.sub-tile-name')).toHaveText(['Verification window'])
  await expectNoOverflow(visitor, 'published tabs page')
  await screenshot(visitor, info, isMobile ? 'public-published-tabs-mobile' : 'public-published-tabs-desktop')
})

const newSubServices = {
  electrical: ['Electrical Wiring', 'Lighting Works', 'Switches and Sockets', 'Fan, AC, Washing Machine & Geyser Works', 'TV & CCTV Applications'],
  plumbing: ['Borewell', 'Fitting and Installation', 'Sanitary Works', 'Water Pressure Works', 'Water Tank Cleaning'],
  'plans-and-design': ['Land Survey', 'AutoCAD Plans (2D & 3D)', 'GVMC Approvals'],
}

test('visitor sees the new electrical, plumbing and plans sub-services with their images under their parent', async ({ page, isMobile }, info) => {
  for (const [slug, names] of Object.entries(newSubServices)) {
    await page.goto(`/services/${slug}`)
    const panel = page.locator('.sub-browser')
    await expect(page.getByRole('heading', { name: 'Service options' })).toBeVisible()
    await expect(panel.locator('.sub-tile')).toHaveCount(names.length)
    expect(await tileNames(panel)).toEqual(names)
    // No tabs: these parents have no categories. Every tile shows its supplied image, with no placeholder.
    await expect(page.getByRole('tablist', { name: 'Sub-service categories' })).toHaveCount(0)
    await expect(panel.locator('.sub-tile-placeholder')).toHaveCount(0)
    await expect(panel.locator('.sub-tile-photo img')).toHaveCount(names.length)
    await expect(panel.locator('.sub-tile-photo img').first()).toHaveJSProperty('complete', true)
    const loaded = await panel.locator('.sub-tile-photo img').evaluateAll((nodes) => nodes.every((node) => node.naturalWidth > 0))
    expect(loaded, `${slug} images loaded`).toBe(true)
    const sizes = await panel.locator('.sub-tile-photo').evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect()
      return Math.abs(box.width - box.height) <= 1
    }))
    expect(sizes.every(Boolean), `${slug} tiles are square`).toBe(true)
    await expectNoOverflow(page, `${slug} page`)
    await panel.scrollIntoViewIfNeeded()
    await screenshot(page, info, `new-subservices-${slug}-${isMobile ? 'mobile' : 'desktop'}`)
  }
})

test('owner sees the new electrical sub-services in the admin with their images', async ({ page, isMobile }, info) => {
  await signIn(page)
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Services', exact: true }).click()
  await page.getByRole('button', { name: 'Manage Electrical', exact: true }).click()
  await page.getByRole('button', { name: 'Manage Sub-services' }).click()
  await expect(page.getByRole('heading', { name: 'Manage Sub-services' })).toBeVisible()
  const list = page.getByRole('list', { name: 'Sub-services' })
  for (const name of newSubServices.electrical) {
    const row = list.getByRole('listitem').filter({ hasText: name })
    await expect(row).toBeVisible()
    await expect(row.getByText('No image · placeholder shown')).toHaveCount(0)
  }
  await expect(page.getByText(/sub-services? have no image/)).toHaveCount(0)
  await expectNoOverflow(page, 'admin electrical sub-services')
  await screenshot(page, info, isMobile ? 'admin-new-subservices-mobile' : 'admin-new-subservices-desktop')
})

const materialsTabs = {
  Services: ['Room Cleaning Service', 'Grouting for Basements & Bathrooms', 'Professional Supervisor & Worker Service', 'Load Transport Services'],
  Materials: ['Sand', 'Aggregate', 'Bricks', 'Silt & Fly Ash'],
}

test('services and materials: each tab shows only its own sub-services with loaded images', async ({ page, isMobile }, info) => {
  await page.goto('/services/services-and-material-supply')
  const tabs = page.getByRole('tablist', { name: 'Sub-service categories' })
  const panel = page.locator('.sub-browser')
  await expect(tabs.getByRole('tab')).toHaveCount(2)
  await expect(tabs.getByRole('tab', { name: /^Services/ })).toHaveAttribute('aria-selected', 'true')
  expect(await tileNames(panel)).toEqual(materialsTabs.Services)
  await expect(panel.locator('.sub-tile-photo img').first()).toHaveJSProperty('complete', true)
  await expectNoOverflow(page, 'services tab')
  await screenshot(page, info, `sub-tabs-services-${isMobile ? 'mobile' : 'desktop'}`)

  await tabs.getByRole('tab', { name: /^Materials/ }).click()
  await expect(tabs.getByRole('tab', { name: /^Materials/ })).toHaveAttribute('aria-selected', 'true')
  expect(await tileNames(panel)).toEqual(materialsTabs.Materials)
  await expect(panel.locator('.sub-tile-photo img').first()).toHaveJSProperty('complete', true)
  const sizes = await panel.locator('.sub-tile-photo').evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect()
    return Math.abs(box.width - box.height) <= 1
  }))
  expect(sizes.every(Boolean), 'material tiles are square').toBe(true)
  await expectNoOverflow(page, 'materials tab')
  await screenshot(page, info, `sub-tabs-materials-${isMobile ? 'mobile' : 'desktop'}`)
})

test('owner sees the services and materials tabs and their sub-services in admin', async ({ page, isMobile }, info) => {
  await signIn(page)
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Services', exact: true }).click()
  await page.getByRole('button', { name: 'Manage Services & Material Supply', exact: true }).click()
  await page.getByRole('button', { name: 'Manage Sub-services' }).click()
  await expect(page.getByRole('heading', { name: 'Manage Sub-services' })).toBeVisible()
  const list = page.getByRole('list', { name: 'Sub-services' })
  for (const name of [...materialsTabs.Services, ...materialsTabs.Materials]) {
    await expect(list.getByRole('listitem').filter({ hasText: name })).toHaveCount(1)
  }
  await expect(page.getByLabel('Category 1 name')).toHaveValue('Services')
  await expect(page.getByLabel('Category 2 name')).toHaveValue('Materials')
  await expectNoOverflow(page, 'admin services and materials')
  await screenshot(page, info, isMobile ? 'admin-services-materials-mobile' : 'admin-services-materials-desktop')
})

test('category filters are large with icons, olive when selected and outlined otherwise, and each tab shows only its own tiles', async ({ page, isMobile }, info) => {
  const parents = ['doors-and-windows', 'fabrication-works', 'tiles-and-granites', 'services-and-material-supply']
  const olive = 'rgb(86, 99, 46)'
  for (const slug of parents) {
    await page.goto(`/services/${slug}`)
    const tabs = page.getByRole('tablist', { name: 'Sub-service categories' })
    const panel = page.getByRole('tabpanel')
    await expect(tabs).toBeVisible()
    const total = await tabs.getByRole('tab').count()
    expect(total, `${slug} has category tabs`).toBeGreaterThanOrEqual(2)
    const viewport = page.viewportSize()
    for (let index = 0; index < total; index += 1) {
      const box = await tabs.getByRole('tab').nth(index).boundingBox()
      expect(box.x >= 0 && box.x + box.width <= viewport.width, `${slug} tab ${index} is fully visible without scrolling`).toBe(true)
    }

    for (let index = 0; index < total; index += 1) {
      const tab = tabs.getByRole('tab').nth(index)
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      const box = await tab.boundingBox()
      expect(box.height, `${slug} tab ${index} is large`).toBeGreaterThanOrEqual(52)
      expect(await tab.locator('svg').count(), `${slug} tab ${index} has an icon`).toBe(1)
      await expect(tab, `${slug} selected tab is olive`).toHaveCSS('background-color', olive)
      for (let other = 0; other < total; other += 1) {
        if (other === index) continue
        const sibling = tabs.getByRole('tab').nth(other)
        await expect(sibling, `${slug} inactive tab is outlined, not filled`).not.toHaveCSS('background-color', olive)
      }
      const count = Number(await tab.locator('.sub-tab-count').textContent())
      await expect(panel.locator('.sub-tile'), `${slug} tab ${index} shows exactly its own tiles`).toHaveCount(count)
      const clipped = await panel.locator('.sub-tile-name').evaluateAll((nodes) => nodes.filter((node) => node.scrollHeight > node.clientHeight + 1).length)
      expect(clipped, `${slug} tab ${index} names are not truncated`).toBe(0)
    }

    const columns = await page.locator('.sub-tile-grid').evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length)
    const photoWidth = await panel.locator('.sub-tile-photo').first().evaluate((node) => node.getBoundingClientRect().width)
    if (isMobile) {
      expect(columns, `${slug} mobile uses two columns`).toBe(2)
      expect(photoWidth, `${slug} mobile cards are large`).toBeGreaterThanOrEqual(150)
    } else {
      expect(columns, `${slug} desktop grid is responsive`).toBeGreaterThanOrEqual(3)
      expect(photoWidth, `${slug} desktop cards are large`).toBeGreaterThanOrEqual(180)
    }
    if (slug === 'fabrication-works') {
      const iconOf = (name) => tabs.getByRole('tab', { name: new RegExp(`^${name}`) }).locator('svg').innerHTML()
      const steel = await iconOf('Stainless Steel')
      expect(await iconOf('Glass'), 'Glass has its own icon, not the steel icon').not.toBe(steel)
      expect(await iconOf('Aluminium'), 'Aluminium has its own icon, not the steel icon').not.toBe(steel)
    }
    await expectNoOverflow(page, `${slug} filters`)
    await tabs.scrollIntoViewIfNeeded()
    await screenshot(page, info, `sub-filters-${slug}-${isMobile ? 'mobile' : 'desktop'}`)
  }
})
