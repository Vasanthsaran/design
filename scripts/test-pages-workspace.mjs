import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { onRequest } from '../functions/workspace/[[path]].js'
import { onRequest as middleware } from '../functions/_middleware.js'

const original = randomBytes(16).toString('hex')
const rotated = randomBytes(16).toString('hex')
const origin = 'https://example.test'
const path = (value) => `/workspace/${value}/`
const manifest = {
  'src/admin/AdminApp.jsx': {
    isEntry: true, file: 'assets/AdminApp-build.js', imports: ['shared'], css: ['assets/AdminApp-build.css'],
  },
  shared: { file: 'assets/shared-build.js', css: ['assets/shared-build.css'] },
}

test('Pages sends legacy URLs to middleware, which returns 404 before static routing', async () => {
  const routes = JSON.parse(readFileSync(new URL('../frontend/public/_routes.json', import.meta.url)))
  const matches = (route, url) => route.endsWith('/*') ? url.startsWith(route.slice(0, -1)) : url === route
  for (const url of ['/admin', '/admin/', '/admin/dashboard', '/admin.html', '/admin.html/', '/admin.html/index.html']) {
    assert.ok(routes.include.some((route) => matches(route, url)))
    assert.ok(!routes.exclude.some((route) => matches(route, url)))
    for (const method of ['GET', 'HEAD', 'POST']) {
      const response = await middleware({
        request: new Request(origin + url + '?ref=legacy', { method }),
        next: () => assert.fail('Legacy admin requests must skip static routing'),
      })
      assert.equal(response.status, 404)
      assert.equal(response.headers.get('location'), null)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      assert.equal(await response.text() === '', method === 'HEAD')
    }
  }
  for (const url of ['/', '/services/interior-designs', '/api/admin/session', path(original)]) {
    const downstream = new Response(null, { status: 204 })
    assert.equal(await middleware({ request: new Request(origin + url), next: () => downstream }), downstream)
  }
})

function request(url, route, { method = 'GET', assets } = {}) {
  const env = {
    ADMIN_ROUTE: route,
    ASSETS: { fetch: assets ?? (() => assert.fail('Denied requests must skip the manifest')) },
  }
  return onRequest({ request: new Request(origin + url, { method }), env })
}

function assets(req) {
  assert.equal(req.url, origin + '/build-manifest.json')
  assert.equal(req.redirect, 'manual')
  assert.equal(req.headers.has('referer'), false)
  return Response.json(manifest)
}

test('workspace uses the runtime binding without exposing it in HTML or response headers', async () => {
  const response = await request(path(original) + '?preview=1', original, { assets })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin')
  const body = await response.text()
  for (const name of ['AdminApp-build.js', 'AdminApp-build.css', 'shared-build.css', 'id="admin"']) assert.ok(body.includes(name))
  assert.ok(!body.includes(original))
  assert.ok(!JSON.stringify([...response.headers]).includes(original))
  assert.equal(await (await request(path(original), original, { assets, method: 'HEAD' })).text(), '')
})

test('route rotation and invalid bindings reject access without a redirect', async () => {
  for (const [url, route] of [
    [path(original), rotated], [path(original), undefined], [path(original), 'workspace'], [path(original), 123],
    ['/admin', original], ['/admin.html', original], ['/workspace', original], [path(original) + 'index.html', original],
    [path(original).slice(0, -1), original], [path(original.toUpperCase()), original],
    [path('%' + original.charCodeAt(0).toString(16) + original.slice(1)), original],
  ]) {
    let reads = 0
    const response = await request(url, route, { assets: () => { reads++; return Response.json(manifest) } })
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('location'), null)
    assert.equal(reads, 0)
  }
  assert.equal((await request(path(rotated), rotated, { assets })).status, 200)
  assert.equal((await request(path(rotated), rotated, { method: 'POST' })).status, 404)
  assert.equal((await request(path(rotated), rotated, { assets: () => new Response(null, { status: 404 }) })).status, 404)
})
