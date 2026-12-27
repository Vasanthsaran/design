import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { additionalOfferings, offeringCoverage } from '../src/site/services/offeringCoverage.js'

const services = JSON.parse(readFileSync(new URL('../../backend/prisma/services.json', import.meta.url), 'utf8'))
const catalogue = JSON.parse(readFileSync(new URL('../../backend/prisma/sub-service-catalogue.json', import.meta.url), 'utf8')).services

// Live sub-service titles for a parent, as the public API returns them: flat sub-services plus categorised ones.
function liveSubServices(slug) {
  const entry = catalogue[slug] ?? {}
  return [...(entry.subServices ?? []), ...(entry.categories ?? []).flatMap((category) => category.subServices)].map((option) => ({ title: option.name }))
}

test('every mapped offering is a real legacy item of its parent service', () => {
  for (const [slug, map] of Object.entries(offeringCoverage)) {
    const service = services.find(({ id }) => id === slug)
    assert.ok(service, `${slug} exists in services.json`)
    for (const item of Object.keys(map)) assert.ok(service.items.includes(item), `${slug}: "${item}" is a legacy item`)
  }
})

test('every mapped sub-service title exists in the catalogue for its parent', () => {
  for (const [slug, map] of Object.entries(offeringCoverage)) {
    const titles = new Set(liveSubServices(slug).map(({ title }) => title))
    for (const [item, targets] of Object.entries(map)) {
      for (const target of targets) assert.ok(titles.has(target), `${slug}: "${item}" maps to "${target}", which is not in the catalogue`)
    }
  }
})

test('with the catalogue live, only offerings without a sub-service card remain as additional', () => {
  for (const service of services) {
    const live = { ...service, slug: service.id, subServices: liveSubServices(service.id) }
    const remaining = additionalOfferings(live)
    const map = offeringCoverage[service.id] ?? {}
    for (const item of service.items) {
      const covered = (map[item] ?? []).length > 0
      assert.equal(remaining.includes(item), !covered, `${service.id}: "${item}" ${covered ? 'should be hidden' : 'should stay visible'}`)
    }
  }
})

test('without published sub-services every legacy offering stays visible as a fallback', () => {
  for (const service of services) {
    assert.deepEqual(additionalOfferings({ ...service, slug: service.id, subServices: [] }), service.items, `${service.id} keeps all offerings`)
    assert.deepEqual(additionalOfferings({ ...service, slug: service.id, subServices: undefined }), service.items, `${service.id} keeps all offerings when subServices is absent`)
  }
})

test('a mapped offering stays visible while its covering sub-service is not live', () => {
  const service = services.find(({ id }) => id === 'electrical')
  const remaining = additionalOfferings({ ...service, slug: service.id, subServices: [{ title: 'Lighting Works' }] })
  assert.ok(!remaining.includes('Lighting installation'), 'covered by a live sub-service, so hidden')
  const withoutCover = additionalOfferings({ ...service, slug: service.id, subServices: [] })
  assert.ok(withoutCover.includes('Lighting installation'), 'no live sub-service, so visible')
})
