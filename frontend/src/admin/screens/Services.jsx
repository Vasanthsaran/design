import { useLayoutEffect, useRef, useState } from 'react'
import { OverviewIcon } from '../overview-ui.jsx'
import { adminApi } from '../adminApi.js'
import { Feedback, Field, imageName, Resource, useSave } from '../workspace-ui.jsx'

const actions = {
  unpublish: ['Unpublish', 'Unpublish this service and remove its page from the website?', 'Service unpublished.'],
  archive: ['Archive', 'Archive this service and remove it from the website? You can restore it as a draft.', 'Service archived.'],
  restore: ['Restore as draft', '', 'Service restored as a draft.'],
}
const defaultCategories = ['Construction', 'Interiors', 'Maintenance', 'Design', 'Supply']
const categoryOf = (service) => service.draft?.category ?? service.category ?? 'Uncategorized'
function categoryNames(services) {
  const names = [...new Set(services.map(categoryOf))]
  return [...defaultCategories.filter((name) => names.includes(name)),
    ...names.filter((name) => !defaultCategories.includes(name)).sort((a, b) => a.localeCompare(b))]
}
const servicePath = (slug) => '/services/' + slug
const statusOf = (service) => {
  if (service.archivedAt) return 'Archived'
  if (service.published) return service.draft ? 'Published · Draft changes' : 'Published'
  return 'Draft'
}

function moved(items, index, offset) {
  const next = [...items]
  const target = index + offset
  next[index] = items[target]
  next[target] = items[index]
  return next
}

export function Services({ onExpired, guard, confirmLeave }) {
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [reordering, setReordering] = useState(false)
  const [order, saveOrder] = useSave(onExpired)
  const focusAfterMove = useRef(null)

  function select(item) {
    setMessage('')
    setSelected(item)
  }

  return (
    <>
      <Feedback state={{ success: message }} />
      <Resource path="/services" onExpired={onExpired}>{(services, reload) => {
        if (selected) return <Resource path="/media" onExpired={onExpired}>{(library) => (
          <ServiceForm item={selected} services={services} library={library} guard={guard} confirmLeave={confirmLeave}
            onExpired={onExpired} close={() => setSelected(null)} onSaved={(success) => {
              setSelected(null)
              setMessage(success)
              reload()
            }} />
        )}</Resource>
        const current = services.filter((service) => !service.archivedAt)
        const archived = services.filter((service) => service.archivedAt)
        const categories = categoryNames(current)
        const effectiveCategory = categories.includes(category) ? category : ''
        const query = search.trim().toLowerCase()
        const matches = (service) => {
          const content = service.draft ?? service
          return (!effectiveCategory || categoryOf(service) === effectiveCategory) &&
            (!query || [content.title, content.summary, categoryOf(service)].some((value) => value?.toLowerCase().includes(query)))
        }
        const visible = current.filter(matches)
        const visibleArchived = archived.filter(matches)
        const previousIds = current.map(({ id }) => id)
        async function move(index, offset) {
          setMessage('')
          if (await saveOrder(() => adminApi('/services/order', {
            method: 'PUT', data: { previousIds, ids: moved(previousIds, index, offset) },
          }), '')) {
            focusAfterMove.current = previousIds[index]
            setMessage('Service order saved.')
            reload()
          }
        }
        return <section className="services-catalogue" aria-label="Service catalogue">
          <div className="services-counts">
            <div><OverviewIcon name="services" /><div><strong>{current.length} {current.length === 1 ? 'Service' : 'Services'}</strong><span>Total services listed</span></div></div>
            <div><OverviewIcon name="dashboard" /><div><strong>{categories.length} {categories.length === 1 ? 'Category' : 'Categories'}</strong><span>Active service categories</span></div></div>
          </div>
          <div className="services-toolbar">
            <button className="button primary services-add" disabled={order.busy} onClick={() => select({})}>
              <OverviewIcon name="plus" />Add Service
            </button>
            <label className="services-search">
              <OverviewIcon name="search" />
              <input type="search" aria-label="Search services" placeholder="Search services..." value={search}
                onChange={(event) => { setReordering(false); setSearch(event.target.value) }} />
            </label>
          </div>
          <div className="services-filters">
            <div className="services-category-list" role="group" aria-label="Filter by category">
              {['', ...categories].map((name) => <button type="button" key={name}
                aria-pressed={effectiveCategory === name}
                onClick={() => { setReordering(false); setCategory(name) }}>{name || 'All'}</button>)}
              {current.length > 1 && !query && !effectiveCategory &&
                <button className="services-reorder" type="button" aria-pressed={reordering} disabled={order.busy}
                  onClick={() => setReordering(!reordering)}>{reordering ? 'Done' : 'Reorder'}</button>}
            </div>
          </div>
          <Feedback state={order} />
          {order.error && <button className="button" onClick={() => saveOrder(reload, '')}>Reload list</button>}
          {visible.length ? (
            <ul className="services-cards">{visible.map((item) => (
              <ServiceRow key={item.id} item={item} select={select} disabled={order.busy} editRef={(element) => {
                if (element && focusAfterMove.current === item.id) {
                  focusAfterMove.current = null
                  element.focus()
                }
              }}>
                {reordering && <MoveButtons label={item.draft?.title ?? item.title} index={previousIds.indexOf(item.id)} count={current.length} move={move} disabled={order.busy} />}
              </ServiceRow>
            ))}</ul>
          ) : <p className="empty">{current.length ? 'No services match your search.' : 'No services yet. Add a service to get started.'}</p>}
          {visibleArchived.length > 0 && <section className="archived-services">
            <div className="section-heading"><h2>Archived services</h2></div>
            <ul className="services-cards">
              {visibleArchived.map((item) => <ServiceRow key={item.id} item={item} select={select} disabled={order.busy} />)}
            </ul>
          </section>}
        </section>
      }}</Resource>
    </>
  )
}

function ServiceRow({ item, select, disabled, editRef, children }) {
  const content = item.draft ?? item
  const title = content.title
  const [failedImage, setFailedImage] = useState(null)
  const action = item.archivedAt ? 'View' : (content.subServices ?? item.subServices)?.length ? 'Manage' : 'Edit'
  return (
    <li className="services-card">
      <div className="services-card-photo">
        {item.coverImageUrl && failedImage !== item.coverImageUrl
          ? <img src={item.coverImageUrl} alt="" loading="lazy" decoding="async" onError={() => setFailedImage(item.coverImageUrl)} />
          : <OverviewIcon name="services" />}
      </div>
      <div className="services-card-copy">
        <h2>{title}</h2>
        {content.summary && <p>{content.summary}</p>}
        <div className="services-card-tags">
          <span className="services-category-tag">{categoryOf(item)}</span>
          {(!item.published || item.draft || item.archivedAt) && <span className="services-card-status">{statusOf(item)}</span>}
        </div>
      </div>
      <div className="services-card-actions">
        {children && <div className="services-move-buttons">{children}</div>}
        <button className="button services-edit" disabled={disabled} ref={editRef} aria-label={`${action} ${title}`}
          onClick={() => select(item)}><OverviewIcon name="edit" />{action}</button>
      </div>
    </li>
  )
}

function MoveButtons({ label, index, count, move, disabled }) {
  return (
    <>
      <button className="button" type="button" aria-label={`Move ${label} up`} disabled={disabled || index === 0}
        onClick={() => move(index, -1)}>↑</button>
      <button className="button" type="button" aria-label={`Move ${label} down`} disabled={disabled || index === count - 1}
        onClick={() => move(index, 1)}>↓</button>
    </>
  )
}

function initialValues(item) {
  const content = item.draft ?? item
  return {
    title: content.title ?? '',
    category: content.category ?? item.category ?? 'Uncategorized',
    slug: item.slug ?? '',
    summary: content.summary ?? '',
    intro: content.intro ?? '',
    items: content.items ?? [],
    process: content.process ?? [],
    faqs: content.faqs ?? [],
    relatedSlugs: (content.relatedSlugs ?? item.relatedSlugs ?? []).join('\n'),
    cover: item.draft ? item.draft.cover : item.media?.[0] ?? null,
    gallery: content.gallery ?? item.gallery ?? [],
    subServices: content.subServices ?? item.subServices ?? [],
  }
}

function ServiceForm({ item, services, library, onExpired, guard, confirmLeave, close, onSaved }) {
  const [values, setValues] = useState(() => initialValues(item))
  const [assets, setAssets] = useState(library.assets)
  const [preview, setPreview] = useState(null)
  const heading = useRef(null)
  const [state, save] = useSave(onExpired)
  const [upload, saveImage] = useSave(onExpired)
  const archived = Boolean(item.archivedAt)
  const busy = state.busy || upload.busy
  const dirty = JSON.stringify(values) !== JSON.stringify(initialValues(item))
  const set = (key, value) => setValues((current) => ({ ...current, [key]: value }))

  useLayoutEffect(() => {
    guard.current = { dirty, busy }
    return () => { guard.current = null }
  }, [guard, dirty, busy])

  useLayoutEffect(() => { heading.current.focus() }, [])

  const update = (key) => (event) => set(key, event.target.value)
  const imageUrl = (cover) => {
    if (!cover) return null
    return assets.find(({ id }) => id === cover.assetId)?.publicPath ?? location.origin + '/api/admin/media/' + cover.assetId
  }
  const relatedSlugs = () => values.relatedSlugs.split('\n').map((line) => line.trim()).filter(Boolean)

  function showPreview() {
    const related = [...new Set(relatedSlugs())].filter((slug) => slug !== item.slug && slug !== values.slug)
      .map((slug) => services.find((service) => service.slug === slug && service.published)).filter(Boolean)
    setPreview({
      ...values,
      title: values.title.trim() || 'Untitled service',
      ...values.cover, imageUrl: imageUrl(values.cover),
      subServices: values.subServices.map((option) => ({ ...option, imageUrl: imageUrl(option) })),
      gallery: values.gallery.map((image) => ({ ...image, imageUrl: imageUrl(image) })),
      relatedServices: related.map((service) => ({
        ...service, ...service.media[0], imageUrl: imageUrl(service.media[0]), serviceId: service.id,
      })),
    })
  }

  async function submit(event) {
    event.preventDefault()
    const published = event.nativeEvent.submitter?.value === 'publish'
    const path = item.id ? `/services/${item.id}` : '/services'
    const data = { ...values, subServices: values.subServices.map((option) => ({ ...option, priceUnit: option.priceUnit?.trim() || null })), relatedSlugs: relatedSlugs(), revision: item.revision, published, saveDraft: published ? undefined : true }
    const message = published ? 'Service published.' : item.published
      ? 'Draft saved. Your published page is still live.' : 'Service saved as a draft.'
    if (await save(() => adminApi(path, { method: item.id ? 'PUT' : 'POST', data }), '')) onSaved(message)
  }

  async function changeStatus(action) {
    const [, confirmation, success] = actions[action]
    const prompt = dirty ? `${confirmation} Unsaved edits will be discarded.` : confirmation
    if (prompt && !window.confirm(prompt)) return
    if (await save(() => adminApi(`/services/${item.id}/status`, {
      method: 'PATCH', data: { action, revision: item.revision },
    }), '')) onSaved(success)
  }

  async function uploadImage(event, target) {
    const input = event.currentTarget
    const file = input.files[0]
    input.value = ''
    if (!file) return
    await saveImage(async () => {
      if (file.size > 8 * 1024 * 1024) throw new Error('Choose an image up to 8 MB.')
      const uploaded = await adminApi('/media', { method: 'POST', file })
      setAssets((current) => [uploaded, ...current])
      if (target === 'cover') set('cover', { assetId: uploaded.id, alt: '', uncropped: false })
      else if (target === 'gallery') addGalleryImage(uploaded.id)
      else setValues((current) => ({
        ...current, subServices: current.subServices.map((option) =>
          option.id === target ? { ...option, assetId: uploaded.id } : option),
      }))
    }, target === 'cover' ? 'Image uploaded and selected as the cover.' : 'Image uploaded and selected.')
  }

  function addGalleryImage(assetId) {
    if (assetId) set('gallery', [...values.gallery, { assetId, alt: '', caption: '' }])
  }

  return (
    <form className="editor service-editor" onSubmit={submit}>
      <div className="service-editor-heading">
        <div>
          <h2 ref={heading} tabIndex={-1}>{archived ? 'Archived service' : item.id ? 'Edit service' : 'Add service'}</h2>
          {item.id && <p className="muted">{statusOf(item)}</p>}
        </div>
        <button type="button" className="button" onClick={showPreview}>Preview page</button>
      </div>
      <fieldset className="service-fields" disabled={archived || busy}>
        <Field label="Title">
          <input value={values.title} onChange={update('title')} required maxLength={150} onBlur={() => {
            if (!item.id && !values.slug) {
              set('slug', values.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120).replace(/-$/, ''))
            }
          }} />
        </Field>
        <Field label="Category" hint="Choose an existing category or enter a new one.">
          <input list="service-category-options" value={values.category} onChange={update('category')} required maxLength={60} />
          <datalist id="service-category-options">
            {[...new Set([...defaultCategories, ...categoryNames(services)])].map((name) => <option key={name} value={name} />)}
          </datalist>
        </Field>
        <Field label="Page address" hint={item.id ? 'The address stays fixed when the title changes.' : 'Use lowercase letters, numbers and hyphens.'}>
          <input value={values.slug} onChange={update('slug')} readOnly={Boolean(item.id)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} />
        </Field>
        <Field label="Short description"><textarea value={values.summary} onChange={update('summary')} maxLength={300} rows={2} /></Field>
        <Field label="Detailed description"><textarea value={values.intro} onChange={update('intro')} maxLength={5000} rows={5} /></Field>
        <Field label="Cover image">
          <select value={values.cover?.assetId ?? ''} onChange={(event) => set('cover', event.target.value
            ? { assetId: event.target.value, alt: '', uncropped: false } : null)}>
            <option value="">No cover image</option>
            {assets.map((entry) => <option key={entry.id} value={entry.id}>{imageName(entry)}</option>)}
          </select>
        </Field>
        {values.cover && <CoverPreview key={values.cover.assetId} url={imageUrl(values.cover)} alt={values.cover.alt} />}
        {!archived && (library.uploadsEnabled
          ? <Field label="Upload a cover image" hint="JPEG, PNG or WebP, up to 8 MB.">
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadImage(event, 'cover')} />
          </Field>
          : <p className="muted">Image uploads are available after storage is configured.</p>)}
        {upload.busy && <p role="status">Uploading image…</p>}
        <Feedback state={upload} />
        {values.cover && <>
          <Field label="Image description" hint="Describe the image for people using screen readers.">
            <input value={values.cover.alt} onChange={(event) => set('cover', { ...values.cover, alt: event.target.value })}
              required maxLength={250} />
          </Field>
          <label className="check"><input type="checkbox" checked={values.cover.uncropped}
            onChange={(event) => set('cover', { ...values.cover, uncropped: event.target.checked })} /> Show the whole image</label>
        </>}
        <fieldset className="detail-editor service-rows">
          <legend>Service gallery</legend>
          {values.gallery.map((image, index) => {
            const name = imageName(assets.find(({ id }) => id === image.assetId) ?? { id: image.assetId })
            const edit = (key) => (event) => set('gallery', values.gallery.map((entry, row) =>
              row === index ? { ...entry, [key]: event.target.value } : entry))
            return <div key={image.assetId}>
              <p>{name}</p>
              <CoverPreview url={imageUrl(image)} alt={image.alt} />
              <Field label="Alternative text"><input value={image.alt} onChange={edit('alt')} maxLength={250} required /></Field>
              <Field label="Caption (optional)"><input value={image.caption} onChange={edit('caption')} maxLength={500} /></Field>
              <div className="actions">
                <MoveButtons label={name} index={index} count={values.gallery.length}
                  move={(row, offset) => set('gallery', moved(values.gallery, row, offset))} />
                <button type="button" className="button" aria-label={`Remove ${name} from gallery`}
                  onClick={() => set('gallery', values.gallery.filter((entry) => entry.assetId !== image.assetId))}>Remove</button>
              </div>
            </div>
          })}
          {values.gallery.length < 30 && <>
            <Field label="Add a photograph from the media library">
              <select value="" onChange={(event) => addGalleryImage(event.target.value)}>
                <option value="">Choose an uploaded photograph</option>
                {assets.filter((asset) => !asset.publicPath && !values.gallery.some(({ assetId }) => assetId === asset.id))
                  .map((asset) => <option key={asset.id} value={asset.id}>{imageName(asset)}</option>)}
              </select>
            </Field>
            {library.uploadsEnabled && <Field label="Upload a gallery photograph" hint="JPEG, PNG or WebP, up to 8 MB.">
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadImage(event, 'gallery')} />
            </Field>}
          </>}
        </fieldset>
        <fieldset className="detail-editor service-rows">
          <legend>Sub-services</legend>
          {values.subServices.map((option, index) => {
            const edit = (changes) => set('subServices', values.subServices.map((entry) =>
              entry.id === option.id ? { ...entry, ...changes } : entry))
            return <div key={option.id}>
              <Field label="Sub-service name"><input required maxLength={150} value={option.title}
                onChange={(event) => edit({ title: event.target.value })} /></Field>
              <Field label="Description (optional)"><textarea rows={3} maxLength={500} value={option.description}
                onChange={(event) => edit({ description: event.target.value })} /></Field>
              <Field label="Sub-service image">
                <select required value={option.assetId} onChange={(event) => edit({ assetId: event.target.value })}>
                  <option value="">Choose an image</option>
                  {assets.map((asset) => <option key={asset.id} value={asset.id}>{imageName(asset)}</option>)}
                </select>
              </Field>
              {option.assetId && <CoverPreview key={option.assetId} url={imageUrl(option)} alt={option.alt} />}
              {library.uploadsEnabled && <Field label="Upload sub-service image" hint="JPEG, PNG or WebP, up to 8 MB.">
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => uploadImage(event, option.id)} />
              </Field>}
              <Field label="Image description"><input required maxLength={250} value={option.alt}
                onChange={(event) => edit({ alt: event.target.value })} /></Field>
              <Field label="Pricing"><select value={option.priceType} onChange={(event) => edit({
                priceType: event.target.value,
                ...(event.target.value === 'REQUEST' && { pricePaise: null, priceUnit: null }),
              })}>
                <option value="REQUEST">Price on request</option>
                <option value="FIXED">Fixed price</option>
                <option value="FROM">Starting price</option>
              </select></Field>
              {option.priceType !== 'REQUEST' && <>
                <Field label="Price (₹)"><input type="number" min="0" max="21474836.47" step="0.01" required
                  defaultValue={option.pricePaise == null ? '' : option.pricePaise / 100}
                  onChange={(event) => edit({ pricePaise: event.target.value === '' ? null : Math.round(event.target.valueAsNumber * 100) })} /></Field>
                <Field label="Pricing unit (optional)" hint="For example, sq. ft., room or day.">
                  <input maxLength={60} value={option.priceUnit ?? ''} onChange={(event) => edit({ priceUnit: event.target.value || null })} />
                </Field>
              </>}
              <div className="actions">
                <MoveButtons label={option.title || 'sub-service'} index={index} count={values.subServices.length}
                  move={(row, offset) => set('subServices', moved(values.subServices, row, offset))} />
                <button type="button" className="button" onClick={() => {
                  if (window.confirm('Remove this sub-service?')) set('subServices', values.subServices.filter(({ id }) => id !== option.id))
                }}>Remove sub-service</button>
              </div>
            </div>
          })}
          <button type="button" className="button" disabled={values.subServices.length >= 40} onClick={() => set('subServices', [
            ...values.subServices, { id: crypto.randomUUID(), title: '', description: '', assetId: '', alt: '', priceType: 'REQUEST', pricePaise: null, priceUnit: null },
          ])}>Add sub-service</button>
        </fieldset>
        <ContentRows title="Service offerings" label="Offering" entries={values.items} change={(entries) => set('items', entries)} />
        <ContentRows title="Execution process" label="Step" detailLabel="Step description" entries={values.process} change={(entries) => set('process', entries)} />
        <ContentRows title="Frequently asked questions" label="Question" detailLabel="Answer" entries={values.faqs} change={(entries) => set('faqs', entries)} />
        <Field label="Related service slugs" hint="Enter one slug per line in display order.">
          <textarea value={values.relatedSlugs} onChange={update('relatedSlugs')} rows={3} />
        </Field>
      </fieldset>
      <Feedback state={state} />
      {dirty && <p className="muted" role="status">You have unsaved changes.</p>}
      <div className="actions">
        {!archived && <>
          <button className="button primary" type="submit" value="draft" disabled={busy}>{state.busy ? 'Saving…' : 'Save draft'}</button>
          <button className="button" type="submit" value="publish" disabled={busy}>{item.published ? 'Publish changes' : 'Publish'}</button>
        </>}
        <button className="button" type="button" disabled={busy} onClick={() => confirmLeave() && close()}>Back to services</button>
      </div>
      {item.id && <div className="actions service-status-actions">
        {(archived ? ['restore'] : item.published ? ['unpublish', 'archive'] : ['archive']).map((action) => (
          <button className="button" type="button" disabled={busy} key={action} onClick={() => changeStatus(action)}>{actions[action][0]}</button>
        ))}
        {item.published && <a href={servicePath(item.slug)} target="_blank" rel="noreferrer">View live page</a>}
      </div>}
      {preview && <Preview service={preview} close={() => setPreview(null)} />}
    </form>
  )
}

function CoverPreview({ url, alt }) {
  const [failed, setFailed] = useState(false)
  return failed ? <p role="status">The selected image could not be loaded.</p>
    : <img className="service-cover" src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}

function ContentRows({ title, label, detailLabel, entries, change }) {
  const key = label.toLowerCase()
  function edit(index, value) {
    change(entries.map((entry, row) => row === index ? value : entry))
  }
  function remove(index) {
    const hasContent = [entries[index]].flat().some((value) => value.trim())
    if (hasContent && !window.confirm(`Remove ${key} ${index + 1} from this service?`)) return
    change(entries.filter((_, row) => row !== index))
  }

  return (
    <fieldset className="detail-editor service-rows">
      <legend>{title}</legend>
      {entries.map((entry, index) => (
        <div key={index}>
          <Field label={`${label} ${index + 1}`}>
            <input value={detailLabel ? entry[0] : entry} required maxLength={200}
              onChange={(event) => edit(index, detailLabel ? [event.target.value, entry[1]] : event.target.value)} />
          </Field>
          {detailLabel && <Field label={`${detailLabel} ${index + 1}`}>
            <textarea required maxLength={1000} rows={3} value={entry[1]}
              onChange={(event) => edit(index, [entry[0], event.target.value])} />
          </Field>}
          <div className="actions">
            <MoveButtons label={`${key} ${index + 1}`} index={index} count={entries.length}
              move={(row, offset) => change(moved(entries, row, offset))} />
            <button className="button" type="button" aria-label={`Remove ${key} ${index + 1}`}
              onClick={() => remove(index)}>Remove</button>
          </div>
        </div>
      ))}
      <button className="button" type="button" disabled={entries.length >= (detailLabel ? 12 : 40)}
        onClick={() => change([...entries, detailLabel ? ['', ''] : ''])}>Add {key}</button>
    </fieldset>
  )
}

function Preview({ service, close }) {
  const modal = useRef(null)
  useLayoutEffect(() => {
    modal.current.showModal()
  }, [])

  return (
    <dialog className="service-preview" ref={modal} aria-labelledby="service-preview-title" onClose={close}>
      <div className="section-heading">
        <h2 id="service-preview-title">Service page preview</h2>
        <button className="button" type="button" onClick={() => modal.current.close()}>Close preview</button>
      </div>
      <iframe title="Service page preview" src="/service-detail.html?preview"
        onLoad={(event) => event.currentTarget.contentWindow.postMessage({ type: 'service-preview', service }, location.origin)} />
    </dialog>
  )
}
