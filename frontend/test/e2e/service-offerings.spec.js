import { expect, test } from '@playwright/test'

// Legacy offerings that have no image-based sub-service card, shown under "Additional Services".
// Written out by hand from the reviewed mapping, so the page is checked against an independent list.
const additional = {
  'construction-works': ['Masonry & plaster', 'Flooring & finishes', 'Site supervision', 'New construction'],
  'interior-designs': ['Wardrobes & storage', 'False ceilings & lighting', 'Space planning', 'Dining interiors'],
  'doors-and-windows': ['Main doors', 'Internal doors', 'Frames & hardware', 'Repair & replacement'],
  'paint-works': ['Putty & surface prep', 'Colour consultation', 'Texture & accent walls', 'Wood polish & touch-ups'],
  'fabrication-works': ['Window safety frames', 'Structural steel work', 'Custom fabrication'],
  electrical: ['Switchboards & fittings', 'Fault finding & repair'],
  plumbing: ['Water supply lines', 'Drainage systems', 'Kitchen fixtures', 'Leak repair support'],
  'tiles-and-granites': ['Wall tiles', 'Material selection'],
  'plans-and-design': ['Interior layout planning', 'Design consultation'],
  'services-and-material-supply': ['Building materials', 'Interior finishing materials', 'Cement & aggregates', 'Steel & blocks', 'Material selection', 'Supply coordination'],
}

async function screenshot(page, info, name) {
  const path = info.outputPath(name + '.png')
  await page.screenshot({ path, fullPage: true })
  await info.attach(name, { path, contentType: 'image/png' })
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue()
    return route.abort()
  })
})

test('each parent page shows its image sub-services first, then only the offerings without a card, in a compact list', async ({ page, isMobile }, info) => {
  for (const [slug, expected] of Object.entries(additional)) {
    await page.goto(`/services/${slug}`)
    await expect(page.getByRole('heading', { name: 'Service options' })).toBeVisible()

    // The old icon grid and its per-service headings are gone.
    await expect(page.locator('.detail-includes')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /^(Our .+ Services|What We (Install|Handle|Fabricate|Supply))$/ })).toHaveCount(0)

    const section = page.getByRole('heading', { name: 'Additional Services' })
    await expect(section).toBeVisible()
    const items = page.locator('.detail-additional li')
    expect(await items.evaluateAll((nodes) => nodes.map((node) => node.textContent.trim())), `${slug} additional offerings`).toEqual(expected)

    // Additional Services comes after the image cards, and its chips are compact.
    const grid = await page.locator('.sub-tile-grid').boundingBox()
    const heading = await section.boundingBox()
    expect(heading.y, `${slug}: additional section sits below the sub-service cards`).toBeGreaterThan(grid.y + grid.height - 1)
    const chipHeight = await items.first().evaluate((node) => node.getBoundingClientRect().height)
    expect(chipHeight, `${slug}: additional chips are compact`).toBeLessThanOrEqual(40)

    await expectNoOverflow(page, slug)
    await screenshot(page, info, `offerings-${slug}-${isMobile ? 'mobile' : 'desktop'}`)
  }
})

async function expectNoOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow, `${label} overflows horizontally`).toBeLessThanOrEqual(0)
}

test('Additional Services is hidden when every offering has an image card', async ({ page, isMobile }, info) => {
  // Every electrical offering that has a live card; the rest of the response is unchanged.
  await page.route('**/api/services/electrical', async (route) => {
    const response = await route.fetch()
    const body = await response.json()
    body.data.items = ['Wiring & rewiring', 'Switches & sockets', 'Lighting installation', 'Fan & appliance points']
    await route.fulfill({ response, json: body })
  })
  // A server-rendered page carries its data and does not ask the API. Without that copy it does, on every server.
  await page.route((url) => url.pathname === '/services/electrical', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(/<script[^>]*id="gharone-service-data"[^>]*>[\s\S]*?<\/script>/, '')
    await route.fulfill({ response, body })
  })
  await page.goto('/services/electrical')
  await expect(page.getByRole('heading', { name: 'Service options' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Additional Services' })).toHaveCount(0)
  await expect(page.locator('.detail-additional')).toHaveCount(0)
  await expect(page.locator('.detail-includes')).toHaveCount(0)
  await expectNoOverflow(page, 'electrical with no additional offerings')
  await screenshot(page, info, `offerings-electrical-none-${isMobile ? 'mobile' : 'desktop'}`)
})
