import assert from 'node:assert/strict'
import test from 'node:test'
import { SERVICE_ORDER, sortServices } from '../../shared/service-order.js'

const sequence = [
  'construction-works', 'interior-designs', 'fabrication-works', 'doors-and-windows', 'tiles-and-granites',
  'paint-works', 'electrical', 'plumbing', 'plans-and-design', 'services-and-material-supply',
]

test('the order list matches the agreed sequence exactly', () => {
  assert.deepEqual([...SERVICE_ORDER], sequence)
  assert.equal(new Set(SERVICE_ORDER).size, SERVICE_ORDER.length)
})

test('services are sorted into the agreed order whatever order the API returns them in', () => {
  const api = [...sequence].reverse().map((slug) => ({ slug, title: slug }))
  assert.deepEqual(sortServices(api).map((s) => s.slug), sequence)
})

test('services not in the list follow the listed ones, in the order the API gave them', () => {
  const api = [{ slug: 'new-service-b' }, { slug: 'plumbing' }, { slug: 'new-service-a' }, { slug: 'construction-works' }]
  assert.deepEqual(sortServices(api).map((s) => s.slug), ['construction-works', 'plumbing', 'new-service-b', 'new-service-a'])
})

test('sorting does not mutate its input and is stable when run again', () => {
  const api = [{ slug: 'plumbing' }, { slug: 'construction-works' }]
  const copy = [...api]
  const once = sortServices(api)
  assert.deepEqual(api, copy)
  assert.deepEqual(sortServices(once), once)
})
