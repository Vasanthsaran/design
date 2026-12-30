import { readFileSync } from 'node:fs'
import { ignoreEmbeddedData } from './embedded-data.js'

// Mocks the API for the instant-service specs, so a test decides when the detail arrives and what it says.
export const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/public-cache/${name}.json`, import.meta.url), 'utf8'))
export const count = (seen, path) => seen.filter((item) => item === path).length

// Opens a page that lists the services, and returns the list of requests made after it has loaded.
export async function openList(page, path, card, state = {}) {
  const seen = []
  state.version ??= 'v-one'
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (request.isNavigationRequest()) seen.push('page ' + pathname)
    else if (pathname.startsWith('/api/')) seen.push(pathname)
    else if (pathname.startsWith('/services/')) seen.push('prefetch ' + pathname)
  })
  await ignoreEmbeddedData(page)
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    const reply = (status, body) => route.fulfill({
      status, contentType: 'application/json', headers: { 'X-Cache-Version': state.version, 'Cache-Control': 'private, no-cache' }, body: JSON.stringify(body),
    }).catch(() => {})
    if (pathname === '/api/cache-version') return reply(200, { success: true, data: state.version })
    if (pathname === '/api/settings') return reply(200, fixture('settings'))
    if (pathname === '/api/catalogue') {
      const body = fixture('catalogue')
      if (state.photo) body.data.services.find(({ slug }) => slug === 'plumbing').imageUrl = state.photo
      if (state.gone) body.data.services = body.data.services.filter(({ slug }) => slug !== 'plumbing')
      return reply(200, body)
    }
    if (pathname === '/api/services/plumbing') {
      if (state.hold) await state.hold
      if (state.gone) return reply(404, { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } })
      if (state.fail) return reply(503, { success: false, error: { code: 'UNAVAILABLE', message: 'Unavailable' } })
      return reply(200, fixture('detail'))
    }
    return reply(404, { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } })
  })
  await page.goto(path)
  await card.waitFor()
  await page.waitForLoadState('networkidle')
  seen.length = 0
  return seen
}

// Holds the detail response until the returned function is called.
export function hold(state) {
  let release
  state.hold = new Promise((resolve) => { release = resolve })
  return release
}
