import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { adminApi } from '../adminApi.js'
import { AdminIcon, IconTile } from '../admin-ui.jsx'
import { Feedback, Field, ImageSelect, ImageUpload, imageName, slugFromTitle, useImageUpload, useSave } from '../workspace-ui.jsx'
import { blankSubService, CategoryManager, SubServiceChecks, SubServiceList, SubServiceSheet } from './SubServices.jsx'
import { actionsFor, categoryNames, CoverPreview, defaultCategories, MoveButtons, moved, serviceActions, servicePath } from './service-shared.jsx'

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
    subCategories: content.subCategories ?? item.subCategories ?? [],
    subServices: content.subServices ?? item.subServices ?? [],
  }
}

// Only what the server accepts is sent: a sub-service without an image has no alternative text, and an unset category is null.
const subServiceData = (option) => ({
  ...option,
  assetId: option.assetId || null,
  categoryId: option.categoryId || null,
  alt: option.assetId ? option.alt : '',
  priceUnit: option.priceUnit?.trim() || null,
})

export function ServiceEditor({ item, services, library, onExpired, guard, confirmLeave, close, onSaved, onHero, initialView = 'details' }) {
  const [values, setValues] = useState(() => initialValues(item))
  const [initialSnapshot] = useState(() => JSON.stringify(values))
  const [assets, setAssets] = useState(library.assets)
  const [preview, setPreview] = useState(null)
  const [view, setView] = useState(initialView)
  const [sheet, setSheet] = useState(null)
  // Ids of sub-services whose image failed to load in this session; they are flagged, not removed.
  const [failedImages, setFailedImages] = useState([])
  const [state, save] = useSave(onExpired)
  const [upload, uploadFile] = useImageUpload(onExpired)
  const archived = Boolean(item.archivedAt)
  const busy = state.busy || upload.busy
  const dirty = JSON.stringify(values) !== initialSnapshot
  const savedTitle = (item.draft ?? item).title || 'this service'
  const set = (key, value) => setValues((current) => ({ ...current, [key]: value }))

  useLayoutEffect(() => {
    guard.current = { dirty, busy }
    return () => { guard.current = null }
  }, [guard, dirty, busy])

  // The page header belongs to the editor while it is open; the shell restores the list header on close.
  useEffect(() => {
    const subView = view === 'sub'
    onHero({
      title: subView ? 'Manage Sub-services' : item.id ? 'Edit Service' : 'Add Service',
      description: subView ? `Add, edit or reorder the sub-services under ${savedTitle}.` : 'Update service details, offerings and visibility on the platform.',
    })
    return () => onHero(null)
  }, [view, item.id, savedTitle, onHero])

  useEffect(() => {
    document.getElementById('admin-title')?.focus()
  }, [view])

  const update = (key) => (event) => set(key, event.target.value)
  const imageUrl = (cover) => {
    if (!cover?.assetId) return null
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
      subCategories: values.subCategories.map((category) => ({ ...category, imageUrl: imageUrl(category) })),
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
    const subCategories = values.subCategories.map((category) => ({ id: category.id, name: category.name.trim(), assetId: category.assetId || null }))
    const data = { ...values, subCategories, subServices: values.subServices.map(subServiceData), relatedSlugs: relatedSlugs(), revision: item.revision, published, saveDraft: published ? undefined : true }
    const message = published ? 'Service published.' : item.published
      ? 'Draft saved. Your published page is still live.' : 'Service saved as a draft.'
    if (await save(() => adminApi(path, { method: item.id ? 'PUT' : 'POST', data }), '')) onSaved(message)
  }

  async function changeStatus(action) {
    const [, confirmation, success] = serviceActions[action]
    const prompt = dirty ? `${confirmation} Unsaved edits will be discarded.` : confirmation
    if (prompt && !window.confirm(prompt)) return
    if (await save(() => adminApi(`/services/${item.id}`, {
      method: 'PUT', data: { action, revision: item.revision },
    }), '')) onSaved(success)
  }

  function uploadImage(event, target) {
    return uploadFile(event, (uploaded) => {
      setAssets((current) => [uploaded, ...current])
      if (typeof target === 'function') target(uploaded.id)
      else if (target === 'cover') set('cover', { assetId: uploaded.id, alt: '', uncropped: false })
      else addGalleryImage(uploaded.id)
    }, target === 'cover' ? 'Image uploaded and selected as the cover.' : 'Image uploaded and selected.')
  }

  function addGalleryImage(assetId) {
    if (assetId) set('gallery', [...values.gallery, { assetId, alt: '', caption: '' }])
  }

  function saveSubService(draft) {
    setValues((current) => ({
      ...current,
      subServices: current.subServices.some(({ id }) => id === draft.id)
        ? current.subServices.map((option) => (option.id === draft.id ? draft : option))
        : [...current.subServices, draft],
    }))
    setSheet(null)
  }

  // A removed category leaves its sub-services in place, outside every category, so no reference is left dangling.
  function changeCategories(entries) {
    setValues((current) => ({
      ...current,
      subCategories: entries,
      subServices: current.subServices.map((option) => (entries.some(({ id }) => id === option.categoryId) ? option : { ...option, categoryId: null })),
    }))
  }

  function removeSubService(id) {
    setValues((current) => ({ ...current, subServices: current.subServices.filter((option) => option.id !== id) }))
    setSheet(null)
  }

  const subCount = values.subServices.length

  return (
    <form className="form service-editor" onSubmit={submit}>
      {view === 'details'
        ? <button type="button" className="back-button" disabled={busy} onClick={() => confirmLeave() && close()}><AdminIcon name="back" />Back to services</button>
        : <button type="button" className="back-button" onClick={() => setView('details')}><AdminIcon name="back" />Back to service</button>}
      {archived && <p className="notice notice-warn">This service is archived. Restore it as a draft to edit it.</p>}
      <fieldset className={`fieldset editor-${view}`} disabled={archived || busy}>
        {view === 'details' ? <>
          <section className="panel editor-side">
            <div className="section-heading">
              <h2>Cover image</h2>
              <button type="button" className="button small" onClick={showPreview}>Preview page</button>
            </div>
            <div className="cover-frame">
              {values.cover ? <CoverPreview key={values.cover.assetId} url={imageUrl(values.cover)} alt={values.cover.alt} />
                : <div className="image-unavailable">No cover image yet</div>}
            </div>
            <ImageSelect label="Cover image" assets={assets} value={values.cover?.assetId ?? ''} onChange={(event) => set('cover', event.target.value
              ? { assetId: event.target.value, alt: '', uncropped: false } : null)} />
            {!archived && (library.uploadsEnabled
              ? <ImageUpload label="Upload a cover image" onChange={(event) => uploadImage(event, 'cover')} />
              : <p className="muted">Image uploads are available after storage is configured.</p>)}
            <Feedback state={upload} busyLabel="Uploading image…" />
            {values.cover && <>
              <Field label="Image description" hint="Describe the image for people using screen readers.">
                <input value={values.cover.alt} onChange={(event) => set('cover', { ...values.cover, alt: event.target.value })}
                  required maxLength={250} />
              </Field>
              <label className="check"><input type="checkbox" checked={values.cover.uncropped}
                onChange={(event) => set('cover', { ...values.cover, uncropped: event.target.checked })} /> Show the whole image</label>
            </>}
          </section>

          <div className="editor-main">
          <section className="panel">
            <div className="section-heading"><h2>Details</h2></div>
            <Field label="Title">
              <input value={values.title} onChange={update('title')} required maxLength={150} onBlur={() => {
                if (!item.id && !values.slug) {
                  set('slug', slugFromTitle(values.title))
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
          </section>

          <button type="button" className="panel sub-entry" onClick={() => setView('sub')}>
            <IconTile name="subServices" />
            <span className="sub-entry-copy">
              <strong>Manage Sub-services</strong>
              <small>{subCount} {subCount === 1 ? 'sub-service' : 'sub-services'}. Add, edit or reorder them under {savedTitle}.</small>
            </span>
            <span className="go"><AdminIcon name="arrow" /></span>
          </button>

          <section className="panel">
            <div className="section-heading"><h2>Service gallery</h2></div>
            {values.gallery.map((image, index) => {
              const name = imageName(assets.find(({ id }) => id === image.assetId) ?? { id: image.assetId })
              const edit = (key) => (event) => set('gallery', values.gallery.map((entry, row) =>
                row === index ? { ...entry, [key]: event.target.value } : entry))
              return <div className="row-card" key={image.assetId}>
                <p><strong>{name}</strong></p>
                <CoverPreview url={imageUrl(image)} alt={image.alt} />
                <Field label="Alternative text"><input value={image.alt} onChange={edit('alt')} maxLength={250} required /></Field>
                <Field label="Caption (optional)"><input value={image.caption} onChange={edit('caption')} maxLength={500} /></Field>
                <div className="button-row">
                  <MoveButtons label={name} index={index} count={values.gallery.length}
                    move={(row, offset) => set('gallery', moved(values.gallery, row, offset))} />
                  <button type="button" className="button" aria-label={`Remove ${name} from gallery`}
                    onClick={() => set('gallery', values.gallery.filter((entry) => entry.assetId !== image.assetId))}>Remove</button>
                </div>
              </div>
            })}
            {values.gallery.length < 30 && <>
              <ImageSelect label="Add a photograph from the media library" placeholder="Choose an uploaded photograph"
                value="" onChange={(event) => addGalleryImage(event.target.value)}
                assets={assets.filter((asset) => !asset.publicPath && !values.gallery.some(({ assetId }) => assetId === asset.id))} />
              {library.uploadsEnabled && <ImageUpload label="Upload a gallery photograph" onChange={(event) => uploadImage(event, 'gallery')} />}
            </>}
          </section>

          <ContentRows title="Service offerings" label="Offering" entries={values.items} change={(entries) => set('items', entries)} />
          <ContentRows title="Execution process" label="Step" detailLabel="Step description" entries={values.process} change={(entries) => set('process', entries)} />
          <ContentRows title="Frequently asked questions" label="Question" detailLabel="Answer" entries={values.faqs} change={(entries) => set('faqs', entries)} />
          <section className="panel">
            <Field label="Related service slugs" hint="Enter one slug per line in display order.">
              <textarea value={values.relatedSlugs} onChange={update('relatedSlugs')} rows={3} />
            </Field>
          </section>
          </div>
        </> : <>
          <section className="panel panel-tight parent-card">
            <div className="parent-thumb">{values.cover ? <img src={imageUrl(values.cover)} alt="" loading="lazy" decoding="async" /> : <AdminIcon name="services" />}</div>
            <div>
              <span className="eyebrow">Parent service</span>
              <h3>{values.title || savedTitle}</h3>
              <span className="muted">{subCount} {subCount === 1 ? 'sub-service' : 'sub-services'}</span>
            </div>
          </section>
          <SubServiceChecks options={values.subServices} subCategories={values.subCategories} />
          <CategoryManager categories={values.subCategories} assets={assets} imageUrl={imageUrl} disabled={busy} locked={archived}
            count={(categoryId) => values.subServices.filter((option) => option.categoryId === categoryId).length}
            change={changeCategories} />
          <div className="section-heading"><h2>Sub-services ({subCount})</h2></div>
          <SubServiceList options={values.subServices} subCategories={values.subCategories} imageUrl={imageUrl}
            change={(entries) => set('subServices', entries)} failedImages={failedImages}
            markImageFailed={(id) => setFailedImages((ids) => (ids.includes(id) ? ids : [...ids, id]))}
            openSheet={(draft, isNew) => setSheet({ draft, isNew })} disabled={busy} locked={archived} />
          {!archived && <button type="button" className="button primary block" disabled={busy || subCount >= 40}
            onClick={() => setSheet({ draft: blankSubService(), isNew: true })}><AdminIcon name="plus" />Add sub-service</button>}
        </>}
      </fieldset>

      {!archived && <div className="form-footer">
        <Feedback state={state} />
        {dirty && !state.error && <p className="muted" role="status">You have unsaved changes.</p>}
        <button className="button" type="submit" value="draft" disabled={busy}>{state.busy ? 'Saving…' : 'Save draft'}</button>
        <button className="button primary" type="submit" value="publish" disabled={busy}>{item.published ? 'Publish changes' : 'Publish'}</button>
      </div>}
      {archived && <Feedback state={state} />}
      {item.id && <section className="panel status-actions" aria-label="Visibility">
        {item.published && !archived && <a className="button" href={servicePath(item.slug)} target="_blank" rel="noreferrer"><AdminIcon name="external" />View live page</a>}
        {actionsFor(item).map((action) => (
          <button className={action === 'archive' ? 'button danger' : 'button'} type="button" disabled={busy} key={action} onClick={() => changeStatus(action)}>
            <AdminIcon name={serviceActions[action][3]} />{serviceActions[action][0]}</button>
        ))}
      </section>}
      {sheet && <SubServiceSheet key={sheet.draft.id} initial={sheet.draft} isNew={sheet.isNew} assets={assets} imageUrl={imageUrl}
        uploadsEnabled={library.uploadsEnabled} uploadImage={uploadImage} uploadState={upload} subCategories={values.subCategories}
        onSave={saveSubService} onRemove={removeSubService} onClose={() => setSheet(null)} />}
      {preview && <Preview service={preview} services={services.filter((service) => service.published && !service.archivedAt)} close={() => setPreview(null)} />}
    </form>
  )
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
    <section className="panel">
      <div className="section-heading"><h2>{title}</h2></div>
      {entries.map((entry, index) => (
        <div className="row-card" key={index}>
          <Field label={`${label} ${index + 1}`}>
            <input value={detailLabel ? entry[0] : entry} required maxLength={200}
              onChange={(event) => edit(index, detailLabel ? [event.target.value, entry[1]] : event.target.value)} />
          </Field>
          {detailLabel && <Field label={`${detailLabel} ${index + 1}`}>
            <textarea required maxLength={1000} rows={3} value={entry[1]}
              onChange={(event) => edit(index, [entry[0], event.target.value])} />
          </Field>}
          <div className="button-row">
            <MoveButtons label={`${key} ${index + 1}`} index={index} count={entries.length}
              move={(row, offset) => change(moved(entries, row, offset))} />
            <button className="button" type="button" aria-label={`Remove ${key} ${index + 1}`}
              onClick={() => remove(index)}>Remove</button>
          </div>
        </div>
      ))}
      <button className="button block" type="button" disabled={entries.length >= (detailLabel ? 12 : 40)}
        onClick={() => change([...entries, detailLabel ? ['', ''] : ''])}>Add {key}</button>
    </section>
  )
}

function Preview({ service, services, close }) {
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
        onLoad={(event) => event.currentTarget.contentWindow.postMessage({ type: 'service-preview', service, services: services.map(({ slug, title }) => ({ slug, title })) }, location.origin)} />
    </dialog>
  )
}
