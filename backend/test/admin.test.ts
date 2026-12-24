import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import notice from '../prisma/enquiry-notice.json' with { type: 'json' }
import { once } from 'node:events'
import { test } from 'node:test'
import sharp from 'sharp'
import { app } from '../src/app.ts'
import { adminOrigin } from '../src/config/env.ts'
import { db } from '../src/database/prisma-client.ts'
import { mediaStorage } from '../src/services/media-storage.ts'
import { loginBucket, sessionHash } from '../src/services/admin-sessions.ts'

test('admin endpoints require a live session and writes require the workspace origin', async (t) => {
  const { ADMIN_TEST_EMAIL: email, ADMIN_TEST_PASSWORD: password } = process.env
  assert.ok(email && password, 'Provision a test admin and set ADMIN_TEST_EMAIL and ADMIN_TEST_PASSWORD')
  const origin = adminOrigin ?? 'http://localhost:5173'
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await db.$disconnect()
  })

  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const base = `http://127.0.0.1:${address.port}/api/admin`
  const signIn = (clientOrigin: string, suppliedPassword: string, endpoint = base) => fetch(`${endpoint}/login`, {
    method: 'POST',
    headers: { Origin: clientOrigin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: suppliedPassword }),
  })

  for (const endpoint of ['session', 'dashboard', 'projects', 'services', 'media', 'enquiries', 'settings']) {
    const response = await fetch(`${base}/${endpoint}`)
    assert.equal(response.status, 401, endpoint)
    assert.equal(response.headers.get('cache-control'), 'no-store')
  }
  const id = randomUUID()
  for (const [path, method] of [
    ['logout', 'POST'], ['projects', 'POST'], [`projects/${id}`, 'PUT'], [`projects/${id}`, 'DELETE'],
    ['services', 'POST'], ['services/order', 'PUT'], [`services/${id}`, 'PUT'],
    ['media', 'POST'], [`media/${id}`, 'GET'],
    [`enquiries/${id}`, 'PUT'], ['settings', 'PUT'],
  ]) {
    assert.equal((await fetch(`${base}/${path}`, { method, headers: { Origin: origin } })).status, 401)
  }
  assert.equal((await signIn('https://untrusted.invalid', password)).status, 403)
  assert.equal((await signIn(origin, password + 'wrong')).status, 401)

  const response = await signIn(origin, password)
  assert.equal(response.status, 200)
  const { data: owner } = await response.json()
  assert.equal(owner.role, 'SUPER_ADMIN')
  const setCookie = response.headers.get('set-cookie')
  assert.ok(setCookie)
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=Strict/i)
  if (origin.startsWith('https:')) assert.match(setCookie, /(?:^__Host-.*; Secure;|; Secure$)/i)
  const cookie = setCookie.split(';')[0]
  const tokenHash = sessionHash(cookie.slice(cookie.indexOf('=') + 1))
  const activeSession = await db.adminSession.findUniqueOrThrow({ where: { tokenHash } })
  const checkSession = () => fetch(`${base}/session`, { headers: { Cookie: cookie } })
  assert.equal((await checkSession()).status, 200)
  await db.adminSession.update({ where: { tokenHash }, data: { expiresAt: new Date(0) } })
  try {
    assert.equal((await checkSession()).status, 401)
  } finally {
    await db.adminSession.update({ where: { tokenHash }, data: { expiresAt: activeSession.expiresAt } })
  }
  await db.admin.update({ where: { id: owner.id }, data: { active: false } })
  try {
    assert.equal((await checkSession()).status, 401)
    assert.equal((await signIn(origin, password)).status, 401)
  } finally {
    await db.admin.update({ where: { id: owner.id }, data: { active: true } })
  }
  const dashboard = await fetch(`${base}/dashboard`, { headers: { Cookie: cookie } })
  const { data } = await dashboard.json()
  assert.equal(dashboard.status, 200)
  const adminVersion = async () => {
    const response = await fetch(`${base}/session`, { headers: { Cookie: cookie } })
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return response.headers.get('x-cache-version')
  }
  const publicVersion = async () => (await (await fetch(`${base.replace(/\/admin$/, '')}/cache-version`)).json()).data
  const version = await adminVersion()
  assert.ok(version)
  assert.equal(dashboard.headers.get('x-cache-version'), version)
  assert.equal(data.totalProjects, await db.project.count())
  assert.equal(data.activeServices, await db.service.count({ where: { published: true } }))
  assert.equal(data.totalProjects, data.publishedProjects + data.draftProjects + data.upcomingProjects)
  assert.ok(data.recentActivity.some((event: { action: string }) => event.action === 'Signed in'))

  const slug = `service-test-${randomUUID()}`
  const hiddenSlug = `${slug}-hidden`
  const related = await db.service.findFirstOrThrow({ where: { published: true } })
  const payload = {
    slug, title: 'Test service', category: 'Construction', summary: 'Short description', intro: 'Detailed description',
    items: ['Offering'], position: 3, published: false,
    process: [['Review', 'Review the brief']], faqs: [['When?', 'After review']],
    relatedSlugs: [hiddenSlug, related.slug, slug],
    cover: null,
  }
  const saveService = (values: object, id?: string, clientOrigin = origin) => fetch(
    `${base}/services${id ? '/' + id : ''}`,
    { method: id ? 'PUT' : 'POST', headers: { Cookie: cookie, Origin: clientOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(values) },
  )
  const write = (path: string, method: string, values: object, clientOrigin = origin) => fetch(base + path, {
    method, headers: { Cookie: cookie, Origin: clientOrigin, 'Content-Type': 'application/json' }, body: JSON.stringify(values),
  })
  const list = async () => (await (await fetch(`${base}/services`, { headers: { Cookie: cookie } })).json()).data as
    (Awaited<ReturnType<typeof db.service.findMany>>[number] & { coverImageUrl: string | null })[]
  const original = await list()
  const publicCatalogue = base.replace(/\/admin$/, '') + '/services'
  const bySlug = `${publicCatalogue}/${slug}`
  const asset = await db.mediaAsset.findFirstOrThrow({ where: { publicPath: { not: null } } })
  const cover = { assetId: asset.id, alt: 'Example cover', uncropped: true }
  try {
    const beforeInvalid = [await publicVersion(), await adminVersion()]
    assert.equal((await saveService({ ...payload, title: 'Invalid\0 title' })).status, 400)
    assert.equal((await saveService(payload, undefined, 'https://untrusted.invalid')).status, 403)
    assert.equal((await saveService({ ...payload, process: [['Missing description']] })).status, 400)
    assert.equal((await saveService({ ...payload, faqs: [['Question', '   ']] })).status, 400)
    assert.equal((await saveService({ ...payload, position: -1 })).status, 400)
    assert.equal((await saveService({ ...payload, category: '  ' })).status, 400)
    const badCover = await saveService({ ...payload, cover: { ...cover, assetId: randomUUID() } })
    assert.equal(badCover.status, 400)
    assert.equal((await badCover.json()).error.code, 'INVALID_REFERENCE')
    assert.deepEqual([await publicVersion(), await adminVersion()], beforeInvalid)

    const created = await saveService({ ...payload, cover })
    assert.equal(created.status, 200)
    const { data: service } = await created.json()
    assert.equal((await saveService({ ...payload, slug: hiddenSlug })).status, 200)
    assert.equal((await saveService(payload)).status, 409)
    assert.equal((await fetch(bySlug)).status, 404)
    const draftRecord = (await list()).find(({ id }) => id === service.id)
    assert.equal(draftRecord?.published, false)
    assert.equal(draftRecord?.coverImageUrl, asset.publicPath)
    assert.equal(draftRecord?.category, 'Construction')

    const { process, faqs, category: _category, ...legacyPayload } = payload
    const beforePublish = [await publicVersion(), await adminVersion()]
    assert.equal((await fetch(bySlug)).status, 404)
    assert.equal((await saveService({ ...legacyPayload, published: true, cover }, service.id)).status, 200)
    const detail = await fetch(bySlug)
    assert.equal(detail.status, 200)
    assert.notEqual(detail.headers.get('x-cache-version'), beforePublish[0])
    assert.notEqual(await adminVersion(), beforePublish[1])
    const published = (await detail.json()).data
    assert.equal(published.serviceId, service.id)
    assert.equal(published.imageUrl, asset.publicPath)
    assert.deepEqual(published.process, process)
    assert.deepEqual(published.faqs, faqs)
    assert.deepEqual(published.relatedServices.map((entry: { slug: string }) => entry.slug), [related.slug])

    const publishedRecord = (await list()).find(({ id }) => id === service.id)!
    assert.equal(publishedRecord.category, 'Construction')
    assert.equal(publishedRecord.coverImageUrl, asset.publicPath)
    const revision = publishedRecord.revision
    assert.equal((await saveService({ ...payload, slug: slug + '-new' }, service.id)).status, 400)
    assert.equal((await saveService({ ...payload, published: true, intro: '' }, service.id)).status, 400)

    const edits = { ...payload, title: 'Renamed service', category: 'Custom design', items: ['Second offering', 'Offering'], cover: null }
    assert.equal((await saveService({ ...edits, saveDraft: true, revision }, service.id)).status, 200)
    const pending = (await list()).find(({ id }) => id === service.id)!
    assert.equal(pending.published, true)
    assert.equal((pending.draft as { title: string }).title, edits.title)
    assert.equal(pending.category, 'Construction')
    assert.equal((pending.draft as { category: string }).category, 'Custom design')
    assert.equal(pending.coverImageUrl, null)
    assert.deepEqual((await (await fetch(bySlug)).json()).data, published)
    const conditional = await fetch(bySlug, {
      headers: { 'If-None-Match': detail.headers.get('etag')!, 'Cache-Control': 'max-age=0' },
    })
    assert.equal(conditional.status, 304)
    assert.equal(conditional.headers.get('x-cache-version'), await publicVersion())
    assert.equal((await saveService({ ...edits, published: true, revision }, service.id)).status, 409)
    assert.equal((await saveService({ ...edits, published: true, revision: pending.revision }, service.id)).status, 200)
    const renamed = (await (await fetch(bySlug)).json()).data
    assert.equal(renamed.title, edits.title)
    assert.equal(renamed.slug, slug)
    assert.equal(renamed.imageUrl, null)
    assert.equal((await list()).find(({ id }) => id === service.id)?.category, 'Custom design')
    assert.deepEqual(renamed.items, edits.items)

    const previousIds = (await list()).filter((entry) => !entry.archivedAt).map(({ id }) => id)
    const ids = [service.id, ...previousIds.filter((id) => id !== service.id)]
    assert.equal((await write('/services/order', 'PUT', { ids: [...ids, service.id], previousIds })).status, 400)
    assert.equal((await write('/services/order', 'PUT', { ids, previousIds })).status, 200)
    assert.equal((await write('/services/order', 'PUT', { ids, previousIds })).status, 409)
    const catalogue = (await (await fetch(publicCatalogue)).json()).data
    assert.equal(catalogue[0].serviceId, service.id)

    const statusPath = `/services/${service.id}`
    const current = () => db.service.findUniqueOrThrow({ where: { id: service.id } })
    const status = async (action: string, clientOrigin = origin) => write(
      statusPath, 'PUT', { action, revision: (await current()).revision }, clientOrigin,
    )
    assert.equal((await status('archive', 'https://untrusted.invalid')).status, 403)
    assert.equal((await status('unpublish')).status, 200)
    assert.equal((await fetch(bySlug)).status, 404)
    assert.equal((await saveService({ ...payload, published: true, cover }, service.id)).status, 200)
    assert.equal((await status('archive')).status, 200)
    assert.equal((await fetch(bySlug)).status, 404)
    assert.equal((await current()).slug, slug)
    assert.equal(await db.serviceMedia.count({ where: { serviceId: service.id } }), 1)
    assert.equal((await saveService({ ...edits, published: true }, service.id)).status, 409)
    assert.equal((await saveService(payload)).status, 409)
    assert.equal((await status('restore')).status, 200)
    assert.equal((await current()).archivedAt, null)
    assert.equal((await fetch(bySlug)).status, 404)
  } finally {
    await db.service.deleteMany({ where: { slug: { in: [slug, hiddenSlug] } } })
    await db.$transaction(original.map(({ id, position, revision, updatedAt }) =>
      db.service.update({ where: { id }, data: { position, revision, updatedAt } })))
  }

  await t.test('sub-services are ordered, published with their parent, and snapshotted on enquiry', async () => {
    const optionSlug = `${slug}-options`
    const option = {
      id: randomUUID(), title: 'Interior painting', description: 'Walls and ceilings',
      assetId: asset.id, alt: 'Painted room', priceType: 'FROM', pricePaise: 1550, priceUnit: 'sq. ft.',
    }
    const second = { ...option, id: randomUUID(), title: 'Exterior painting', priceType: 'REQUEST', pricePaise: null, priceUnit: null }
    const values = { ...payload, slug: optionSlug, published: true }
    const detail = async () => (await (await fetch(`${publicCatalogue}/${optionSlug}`)).json()).data
    const submissionId = randomUUID()
    const enquiryBody = { submissionId, subServiceId: option.id, phone: '+91 90000 00000', message: 'Paint two rooms', replyConsent: notice.version }
    const enquire = (body: object) => fetch(`${publicCatalogue}/${optionSlug}/enquiries`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    try {
      assert.equal((await saveService({ ...values, subServices: [{ ...option, pricePaise: -1 }] })).status, 400)
      const created = await saveService({ ...values, subServices: [option, second] })
      assert.equal(created.status, 200)
      const { data: record } = await created.json()
      const live = (await detail()).subServices
      assert.deepEqual(live.map(({ id }: { id: string }) => id), [option.id, second.id])
      assert.equal(live[0].imageUrl, asset.publicPath)
      assert.equal((await enquire({ ...enquiryBody, subServiceId: randomUUID() })).status, 400)
      assert.equal((await enquire(enquiryBody)).status, 201)
      const updated = [{ ...second }, { ...option, pricePaise: 2500 }]
      assert.equal((await saveService({ ...values, published: false, saveDraft: true, revision: record.revision, subServices: updated }, record.id)).status, 200)
      assert.deepEqual((await detail()).subServices, live)
      const pending = await db.service.findUniqueOrThrow({ where: { id: record.id } })
      assert.equal((await saveService({ ...values, revision: pending.revision, subServices: updated }, record.id)).status, 200)
      assert.deepEqual((await detail()).subServices.map(({ id }: { id: string }) => id), [second.id, option.id])
      assert.equal((await detail()).subServices[1].pricePaise, 2500)
      assert.equal((await saveService(values, record.id)).status, 200)
      assert.equal((await detail()).subServices.length, 2)
      assert.equal((await saveService({ ...values, subServices: [] }, record.id)).status, 200)
      assert.deepEqual((await detail()).subServices, [])
      assert.equal((await enquire(enquiryBody)).status, 200)
      assert.equal((await enquire({ ...enquiryBody, subServiceId: second.id })).status, 409)
      const saved = await db.enquiry.findUniqueOrThrow({ where: { submissionId } })
      assert.deepEqual(saved.subService, { id: option.id, title: option.title, priceType: 'FROM', pricePaise: 1550, priceUnit: 'sq. ft.' })
    } finally {
      await db.enquiry.deleteMany({ where: { submissionId } })
      await db.enquiryRateLimit.deleteMany()
      await db.service.deleteMany({ where: { slug: optionSlug } })
    }
  })

  await t.test('sub-service categories group options, images are optional, and drafts keep the live groups', async () => {
    const groupSlug = `${slug}-groups`
    const doors = { id: randomUUID(), name: 'Doors', assetId: null }
    const windows = { id: randomUUID(), name: 'Windows', assetId: asset.id }
    const option = (title: string, categoryId: string | null, assetId: string | null) => ({
      id: randomUUID(), title, description: '', assetId, alt: assetId ? `${title} image` : '',
      categoryId, priceType: 'REQUEST', pricePaise: null, priceUnit: null,
    })
    const flush = option('Flush door', doors.id, asset.id)
    const sash = option('Sash window', windows.id, asset.id)
    const survey = option('Survey visit', null, null)
    const values = { ...payload, slug: groupSlug, published: true }
    const publicDetail = async () => (await (await fetch(`${publicCatalogue}/${groupSlug}`)).json()).data
    try {
      // A sub-service needs a category from its own service, unique category names, and a description when it has an image.
      assert.equal((await saveService({ ...values, subCategories: [doors], subServices: [{ ...flush, categoryId: randomUUID() }] })).status, 400)
      assert.equal((await saveService({ ...values, subCategories: [doors, { ...windows, name: 'doors' }], subServices: [] })).status, 400)
      assert.equal((await saveService({ ...values, subCategories: [doors], subServices: [{ ...flush, alt: '' }] })).status, 400)
      const otherCategory = await db.subServiceCategory.findFirstOrThrow({ where: { service: { slug: 'doors-and-windows' } } })
      assert.equal((await saveService({ ...values, subCategories: [{ id: otherCategory.id, name: 'Elsewhere', assetId: null }], subServices: [] })).status, 400)

      const created = await saveService({ ...values, subCategories: [doors, windows], subServices: [flush, sash, survey] })
      assert.equal(created.status, 200)
      const { data: record } = await created.json()
      const page = await publicDetail()
      assert.deepEqual(page.subCategories.map(({ id }: { id: string }) => id), [doors.id, windows.id])
      assert.deepEqual(page.subCategories.map(({ name }: { name: string }) => name), ['Doors', 'Windows'])
      assert.equal(page.subCategories[0].imageUrl, null)
      assert.equal(page.subCategories[1].imageUrl, asset.publicPath)
      assert.deepEqual(page.subServices.map(({ categoryId }: { categoryId: string | null }) => categoryId), [doors.id, windows.id, null])
      assert.equal(page.subServices[2].imageUrl, null)
      assert.equal(page.subServices[0].imageUrl, asset.publicPath)
      // Sub-services are part of their parent page and never get a page of their own.
      assert.equal((await fetch(`${publicCatalogue}/${sash.id}`)).status, 404)

      const admin = (await list()).find(({ id }) => id === record.id) as unknown as { subCategories: { id: string }[]; subServices: { assetId: string | null }[] }
      assert.deepEqual(admin.subCategories.map(({ id }) => id), [doors.id, windows.id])
      assert.equal(admin.subServices[2].assetId, null)

      // A draft is kept apart from the live groups until it is published.
      const draft = await saveService({ ...values, published: false, saveDraft: true, revision: record.revision, subCategories: [windows], subServices: [sash] }, record.id)
      assert.equal(draft.status, 200)
      assert.deepEqual((await publicDetail()).subCategories.map(({ name }: { name: string }) => name), ['Doors', 'Windows'])
      const pending = await db.service.findUniqueOrThrow({ where: { id: record.id } })
      assert.deepEqual((pending.draft as { subCategories: { name: string }[] }).subCategories.map(({ name }) => name), ['Windows'])
      const published = await saveService({ ...values, revision: pending.revision, subCategories: [windows], subServices: [sash] }, record.id)
      assert.equal(published.status, 200)
      const after = await publicDetail()
      assert.deepEqual(after.subCategories.map(({ name }: { name: string }) => name), ['Windows'])
      assert.deepEqual(after.subServices.map(({ id }: { id: string }) => id), [sash.id])
    } finally {
      await db.service.deleteMany({ where: { slug: groupSlug } })
    }
  })

  await t.test('service pages show only published linked projects and the live ordered gallery', async () => {
    const serviceSlug = `${slug}-gallery`
    const otherSlug = `${slug}-second`
    const projectSlug = `${slug}-project`
    const keys = [randomUUID(), randomUUID()]
    const photos = await Promise.all(keys.map((objectKey) => db.mediaAsset.create({
      data: { objectKey, contentType: 'image/webp' },
    })))
    const gallery = photos.map(({ id: assetId }, index) => ({ assetId, alt: `Room ${index + 1}`, caption: `View ${index + 1}` }))
    const detailAt = async (slug: string) => {
      const response = await fetch(`${publicCatalogue}/${slug}`)
      assert.equal(response.status, 200)
      return (await response.json()).data
    }
    const recentProjects = async () => {
      const response = await fetch(base.replace(/\/admin$/, '') + '/projects')
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'private, no-cache')
      return (await response.json()).data
    }
    const project = {
      slug: projectSlug, title: 'Test project', position: 0, category: 'Interiors', description: '',
      cover: { assetId: photos[0].id, alt: 'Project cover' },
    }
    try {
      const values = { ...payload, slug: serviceSlug, published: true }
      assert.equal((await saveService({ ...values, gallery: [gallery[0], gallery[0]] })).status, 400)
      assert.equal((await saveService({ ...values, gallery: [{ ...gallery[0], assetId: asset.id }] })).status, 400)
      const created = await saveService({ ...values, gallery })
      assert.equal(created.status, 200)
      const { data: first } = await created.json()
      const second = await saveService({ ...values, slug: otherSlug })
      assert.equal(second.status, 200)
      const { data: other } = await second.json()
      const live = await detailAt(serviceSlug)
      assert.deepEqual(live.gallery, gallery.map(({ assetId, ...image }) => ({ ...image, imageUrl: `/api/media/${assetId}` })))
      assert.deepEqual(live.projects, [])

      const draft = await write('/projects', 'POST', { ...project, status: 'draft', serviceIds: [first.id, other.id] })
      assert.equal(draft.status, 200)
      const { data: saved } = await draft.json()
      const projectPath = `/projects/${saved.id}`
      assert.deepEqual((await detailAt(serviceSlug)).projects, [])
      assert.ok(!(await recentProjects()).some(({ id }: { id: string }) => id === saved.id))
      const publicProjectUrl = base.replace(/\/admin$/, '') + '/projects/' + projectSlug
      assert.equal((await fetch(publicProjectUrl)).status, 404)
      assert.equal((await write(projectPath, 'PUT', { ...project, status: 'upcoming' })).status, 200)
      assert.deepEqual((await detailAt(otherSlug)).projects, [])
      assert.ok(!(await recentProjects()).some(({ id }: { id: string }) => id === saved.id))
      assert.equal((await write(projectPath, 'PUT', { ...project, status: 'published', serviceIds: [randomUUID()] })).status, 400)
      assert.equal((await write(projectPath, 'PUT', { ...project, status: 'published', serviceIds: [first.id, first.id] })).status, 400)
      assert.equal((await write(projectPath, 'PUT', { ...project, status: 'published' })).status, 200)
      assert.deepEqual((await recentProjects()).find(({ id }: { id: string }) => id === saved.id), {
        id: saved.id, slug: projectSlug, title: project.title, category: project.category, published: true, upcoming: false,
        photo: { imageUrl: `/api/media/${photos[0].id}?width=960`, alt: project.cover.alt },
      })
      const detailResponse = await fetch(publicProjectUrl)
      assert.equal(detailResponse.status, 200)
      const { data: projectDetail } = await detailResponse.json()
      assert.equal(projectDetail.description, project.description)
      assert.deepEqual(new Set(projectDetail.relatedServices.map(({ serviceId }: { serviceId: string }) => serviceId)), new Set([first.id, other.id]))
      for (const slug of [serviceSlug, otherSlug]) {
        const { projects } = await detailAt(slug)
        assert.deepEqual(projects.map(({ id }: { id: string }) => id), [saved.id])
        assert.equal(projects[0].photo.imageUrl, `/api/media/${photos[0].id}`)
      }
      assert.deepEqual((await detailAt(related.slug)).projects, [])
      assert.equal((await write(projectPath, 'PUT', { ...project, status: 'published', serviceIds: [other.id] })).status, 200)
      assert.deepEqual((await detailAt(serviceSlug)).projects, [])
      assert.equal((await detailAt(otherSlug)).projects.length, 1)

      const bundledCover = { assetId: asset.id, alt: 'Bundled cover' }
      assert.equal((await write(projectPath, 'PUT', { ...project, cover: bundledCover, status: 'published' })).status, 200)
      assert.deepEqual((await detailAt(otherSlug)).projects[0].photo, { imageUrl: asset.publicPath, alt: bundledCover.alt })
      assert.deepEqual((await recentProjects()).find(({ id }: { id: string }) => id === saved.id).photo, { imageUrl: asset.publicPath, alt: bundledCover.alt })

      const reordered = [...gallery].reverse()
      assert.equal((await saveService({ ...values, published: false, saveDraft: true, gallery: reordered }, first.id)).status, 200)
      assert.deepEqual((await detailAt(serviceSlug)).gallery, live.gallery)
      const pending = await db.service.findUniqueOrThrow({ where: { id: first.id } })
      assert.deepEqual((pending.draft as { gallery: unknown }).gallery, reordered)
      assert.equal((await saveService({ ...values, gallery: reordered, revision: pending.revision }, first.id)).status, 200)
      assert.deepEqual((await detailAt(serviceSlug)).gallery, [...live.gallery].reverse())
      assert.equal((await saveService({ ...values, gallery: [] }, first.id)).status, 200)
      assert.deepEqual((await detailAt(serviceSlug)).gallery, [])
      const media = base.replace(/\/admin$/, '') + '/media'
      assert.equal((await fetch(`${media}/${photos[1].id}?width=480`)).status, 404)
      assert.equal((await fetch(`${media}/${photos[0].id}?width=12000`)).status, 400)
      assert.equal(await db.mediaAsset.count({ where: { objectKey: { in: keys } } }), 2)
      assert.equal((await write(projectPath, 'PUT', { ...project, status: 'published', serviceIds: [] })).status, 200)
      assert.ok((await recentProjects()).some(({ id }: { id: string }) => id === saved.id))
      assert.deepEqual((await detailAt(otherSlug)).projects, [])
      assert.equal((await write(projectPath, 'PUT', { status: 'draft' })).status, 200)
      assert.ok(!(await recentProjects()).some(({ id }: { id: string }) => id === saved.id))
      assert.equal((await fetch(publicProjectUrl)).status, 404)
      assert.equal((await db.project.findUniqueOrThrow({ where: { id: saved.id } })).published, false)
      assert.equal(await db.projectMedia.count({ where: { projectId: saved.id } }), 1)
      assert.equal((await write(projectPath, 'DELETE', {})).status, 200)
      assert.equal((await fetch(publicProjectUrl)).status, 404)
      assert.equal(await db.project.count({ where: { id: saved.id } }), 0)
      assert.equal(await db.projectMedia.count({ where: { projectId: saved.id } }), 0)
      assert.equal(await db.mediaAsset.count({ where: { objectKey: { in: keys } } }), 2)
    } finally {
      await db.project.deleteMany({ where: { slug: projectSlug } })
      await db.service.deleteMany({ where: { slug: { in: [serviceSlug, otherSlug] } } })
      await db.mediaAsset.deleteMany({ where: { objectKey: { in: keys } } })
    }
  })

  await t.test('upload and public media caching recheck authorization', { skip: !mediaStorage }, async () => {
    assert.ok(mediaStorage)
    const slug = `upload-test-${randomUUID()}`
    const upload = (body: Uint8Array<ArrayBuffer>, type = 'image/png', name = 'Fixture.png') => fetch(`${base}/media`, {
      method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': type, 'X-File-Name': name }, body,
    })
    const image = new Uint8Array(await sharp({ create: { width: 800, height: 600, channels: 3, background: 'white' } }).png().toBuffer())
    assert.equal((await upload(image, 'image/svg+xml')).status, 415)
    assert.equal((await upload(image, 'image/jpeg')).status, 415)
    assert.equal((await upload(image, 'image/png', '%00')).status, 400)
    assert.equal((await upload(image.subarray(0, 16))).status, 415)
    assert.equal((await upload(new Uint8Array(8 * 1024 * 1024 + 1))).status, 413)
    const response = await upload(image)
    assert.equal(response.status, 200)
    const { data: { id } } = await response.json()
    const row = await db.mediaAsset.findUniqueOrThrow({ where: { id } })
    assert.ok(row.objectKey)
    assert.equal(row.name, 'Fixture.webp')
    assert.equal(row.contentType, 'image/webp')
    assert.ok(row.objectKey.endsWith('.webp'))
    const url = `${base.replace(/\/admin$/, '')}/media/${id}?width=480`
    const detailUrl = `${publicCatalogue}/${slug}`
    const conditional = (url: string, tag: string) => fetch(url, { headers: { 'If-None-Match': tag, 'Cache-Control': 'max-age=0' } })
    try {
      assert.equal((await fetch(`${base}/media/${id}`)).status, 401)
      assert.equal((await fetch(url)).status, 404)
      const adminImage = await fetch(`${base}/media/${id}`, { headers: { Cookie: cookie } })
      assert.equal(adminImage.headers.get('cache-control'), 'no-store')
      assert.equal((await sharp(Buffer.from(await adminImage.arrayBuffer())).metadata()).format, 'webp')
      const subService = { id: randomUUID(), title: 'Room painting', description: '', assetId: id,
        alt: 'Room', priceType: 'FIXED', pricePaise: 10000, priceUnit: 'room' }
      const values = { ...payload, slug, published: false, subServices: [subService] }
      const created = await saveService(values)
      assert.equal(created.status, 200)
      const { data: service } = await created.json()
      assert.equal((await fetch(url)).status, 404)
      assert.equal((await saveService({ ...values, published: true, revision: service.revision }, service.id)).status, 200)
      const thumbnail = await fetch(url)
      assert.equal(thumbnail.status, 200)
      assert.equal(thumbnail.headers.get('cache-control'), 'private, no-cache')
      const tag = thumbnail.headers.get('etag')
      assert.ok(tag)
      const photo = await sharp(Buffer.from(await thumbnail.arrayBuffer())).metadata()
      assert.deepEqual([photo.format, photo.width, photo.height], ['webp', 480, 360])
      await Promise.all(Array.from({ length: 6 }, async () => {
        const image = await fetch(url)
        assert.equal(image.status, 200)
        await image.arrayBuffer()
      }))
      assert.equal((await conditional(url, tag)).status, 304)
      assert.equal((await conditional(url.replace('?width=480', '?width=960'), tag)).status, 200)
      const detail = await fetch(detailUrl)
      const detailTag = detail.headers.get('etag')
      assert.ok(detailTag)
      await detail.body?.cancel()
      assert.equal((await conditional(detailUrl, detailTag)).status, 304)
      assert.equal((await write(`/services/${service.id}`, 'PUT', { action: 'archive', revision: service.revision + 1 })).status, 200)
      assert.equal((await conditional(detailUrl, detailTag)).status, 404)
      assert.equal((await conditional(url, tag)).status, 404)
      const project = { slug, title: 'Standalone project', category: 'Interiors', description: '', position: 0, status: 'published', cover: { assetId: id, alt: 'Room' }, serviceIds: [] }
      const saved = await write('/projects', 'POST', project)
      assert.equal(saved.status, 200)
      const { data: published } = await saved.json()
      assert.equal((await fetch(url)).status, 200)
      const projectsUrl = base.replace(/\/admin$/, '') + '/projects'
      const { data: projects } = await (await fetch(projectsUrl)).json()
      const listed = projects.find((entry: { id: string }) => entry.id === published.id)
      assert.equal(listed?.title, project.title)
      const homepageCover = await fetch(new URL(listed.photo.imageUrl, projectsUrl))
      assert.equal(homepageCover.status, 200)
      assert.equal((await sharp(Buffer.from(await homepageCover.arrayBuffer())).metadata()).format, 'webp')
      assert.equal((await write(`/projects/${published.id}`, 'PUT', { ...project, status: 'draft' })).status, 200)
      assert.equal((await fetch(url)).status, 404)
      const { data: drafts } = await (await fetch(projectsUrl)).json()
      assert.ok(!drafts.some((entry: { id: string }) => entry.id === published.id))
    } finally {
      await db.project.deleteMany({ where: { slug } })
      await db.service.deleteMany({ where: { slug } })
      await db.mediaAsset.delete({ where: { id } })
      await mediaStorage.remove(row.objectKey)
    }
  })

  await t.test('the admin queue includes service details and keeps its status workflow', async () => {
    const beforeEnquiry = [await publicVersion(), await adminVersion()]
    const entry = await db.enquiry.create({
      data: {
        name: 'Test customer', phone: '+91 90000 00000', location: 'Kochi',
        message: 'Interior design for one room.', serviceId: related.id, submissionId: randomUUID(),
      },
    })
    try {
      assert.equal(await publicVersion(), beforeEnquiry[0])
      assert.notEqual(await adminVersion(), beforeEnquiry[1])
      const listing = await fetch(`${base}/enquiries`, { headers: { Cookie: cookie } })
      assert.equal(listing.headers.get('cache-control'), 'no-store')
      const record = (await listing.json()).data.find(({ id }: { id: string }) => id === entry.id)
      assert.deepEqual(record.service, { id: related.id, title: related.title })
      assert.equal(record.location, entry.location)
      assert.equal(record.consentAt, null)
      assert.equal(record.submissionId, undefined)
      assert.equal((await write(`/enquiries/${entry.id}`, 'PUT', { status: 'IN_PROGRESS' })).status, 200)
      assert.equal((await db.enquiry.findUniqueOrThrow({ where: { id: entry.id } })).status, 'IN_PROGRESS')
    } finally {
      await db.enquiry.delete({ where: { id: entry.id } })
    }
  })

  await t.test('project status and service references control public visibility', async () => {
    const slug = `verification-${randomUUID()}`
    const detail = `${base.replace(/\/admin$/, '')}/projects/${slug}`
    const project = {
      slug, title: 'Verification project', category: 'Test', description: '',
      position: 0, status: 'draft', cover: null,
    }

    assert.equal((await write('/projects', 'POST', { ...project, position: -1 })).status, 400)
    const rejected = await write('/projects', 'POST', { ...project, serviceIds: [randomUUID()] })
    assert.equal(rejected.status, 400)
    assert.equal((await rejected.json()).error.code, 'INVALID_REFERENCE')
    assert.equal(await db.project.count({ where: { slug } }), 0)

    const draft = await write('/projects', 'POST', project)
    assert.equal(draft.status, 200)
    const { data: { id } } = await draft.json()
    try {
      assert.equal((await fetch(detail)).status, 404)
      assert.equal((await write(`/projects/${id}`, 'PUT', { ...project, status: 'upcoming' })).status, 200)
      assert.equal((await fetch(detail)).status, 404)
      assert.equal((await write(`/projects/${id}`, 'PUT', { ...project, status: 'published' })).status, 200)
      const publicProject = await fetch(detail)
      assert.equal(publicProject.status, 200)
      assert.equal((await publicProject.json()).data.title, project.title)
      assert.equal((await write(`/projects/${id}`, 'PUT', { status: 'draft' })).status, 200)
      assert.equal((await fetch(detail)).status, 404)
    } finally {
      await db.project.delete({ where: { id } })
    }
  })

  await t.test('owner settings publish reviewed business details and leave legacy defaults private', async () => {
    const previous = await db.businessSettings.findUnique({ where: { id: 1 } })
    const publicUrl = base.replace(/\/admin$/, '') + '/settings'
    const publicSettings = async () => (await (await fetch(publicUrl)).json()).data
    const details = {
      businessName: 'Fixture Studio', legalName: null, address: 'Unreviewed address', contactPhone: '+91 90000 00000',
      contactEmail: 'public@example.test', privacyEmail: null, grievanceName: null, grievanceEmail: null,
      instagramUrl: null, linkedinUrl: null,
    }
    try {
      assert.equal((await write('/settings', 'PUT', { ...details, contactPhone: '-----' })).status, 400)
      assert.equal((await write('/settings', 'PUT', details)).status, 200)
      assert.equal((await publicSettings()).address, null)
      assert.equal((await publicSettings()).contactEmail, null)
      assert.equal((await write('/settings', 'PUT', { ...details, legalName: 'Fixture Company', contactEmail: null })).status, 400)
      const approved = { ...details, legalName: 'Fixture Company', address: 'Approved fixture address', privacyEmail: 'privacy@example.test', grievanceName: 'Fixture Officer', grievanceEmail: 'grievance@example.test' }
      assert.equal((await write('/settings', 'PUT', approved)).status, 200)
      const exposed = await publicSettings()
      assert.equal(exposed.legalName, approved.legalName)
      // Ghar One is a service-area business: even an approved address is never published.
      assert.equal(exposed.address, null)
      assert.equal(exposed.privacyEmail, approved.privacyEmail)
      assert.equal(exposed.grievanceName, approved.grievanceName)
      assert.equal(exposed.grievanceEmail, approved.grievanceEmail)
    } finally {
      if (previous) {
        const { id, ...data } = previous
        await db.businessSettings.update({ where: { id }, data })
      } else {
        await db.businessSettings.deleteMany({ where: { id: 1 } })
      }
    }
  })

  const logout = (clientOrigin: string) => fetch(`${base}/logout`, {
    method: 'POST', headers: { Origin: clientOrigin, Cookie: cookie },
  })
  assert.equal((await logout('https://untrusted.invalid')).status, 403)
  const signedOut = await logout(origin)
  assert.equal(signedOut.status, 200)
  assert.match(signedOut.headers.get('set-cookie') ?? '', /Expires=Thu, 01 Jan 1970/i)
  assert.equal((await fetch(`${base}/session`, { headers: { Cookie: cookie } })).status, 401)

  await t.test('independent backend processes share one client\'s login delay, not the owner\'s sign-in', async () => {
    const appModule = new URL('../src/app.ts', import.meta.url)
    const worker = spawn(process.execPath, ['--input-type=module', '--eval', `
      import { app } from ${JSON.stringify(appModule.href)}
      const server = app.listen(0, '127.0.0.1', () => process.send(server.address().port))
    `], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
    const exited = once(worker, 'exit')
    const clientBucket = loginBucket('127.0.0.1')
    await db.adminLoginLimit.deleteMany({ where: { id: clientBucket } })
    try {
      const [port] = await Promise.race([
        once(worker, 'message', { signal: AbortSignal.timeout(10000) }),
        exited.then(() => { throw new Error('Second backend exited before listening') }),
      ])
      const second = `http://127.0.0.1:${port}/api/admin`
      for (const endpoint of [base, second, base]) {
        assert.equal((await signIn(origin, password + 'wrong', endpoint)).status, 401)
      }
      // The third failure starts a short delay. Keep it active long enough for the next checks.
      await db.adminLoginLimit.update({ where: { id: clientBucket }, data: { windowEndsAt: new Date(Date.now() + 60_000) } })
      for (const endpoint of [base, second]) {
        const delayed = await signIn(origin, password, endpoint)
        assert.equal(delayed.status, 429)
        assert.ok(Number(delayed.headers.get('retry-after')) > 0)
      }
      await db.adminLoginLimit.deleteMany({ where: { id: clientBucket } })
      assert.equal((await signIn(origin, password, second)).status, 200)
    } finally {
      worker.kill()
      await exited
      await db.adminLoginLimit.deleteMany({ where: { id: clientBucket } })
    }
  })
})
