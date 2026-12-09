import { useState } from 'react'
import { adminApi } from './api.js'
import { DateTime, Feedback, Field, Resource, useSave } from './ui.jsx'

const states = { published: 'Published', draft: 'Draft', upcoming: 'Upcoming', active: 'Active', hidden: 'Hidden' }
const blank = { title: '', slug: '', position: 0, category: '', description: '', summary: '', intro: '', published: false }
const statusOf = (item, service) => service ? item.published ? 'active' : 'hidden' : item.upcoming ? 'upcoming' : item.published ? 'published' : 'draft'
const imageName = (asset) => asset.name || asset.publicPath?.split('/').at(-1) || `Image ${asset.id.slice(0, 8)}`

export function Content({ section, onExpired }) {
  const service = section === 'services'
  const noun = service ? 'service' : 'project'
  const path = `/${section}`
  const [selected, setSelected] = useState(null)
  const [changed, setChanged] = useState('')

  return (
    <>
      {changed && <Feedback state={{ success: changed }} />}
      <Resource path={path} onExpired={onExpired}>
        {(data, reload) => selected ? (
          <Resource path="/media" onExpired={onExpired}>
            {(library) => <ContentForm key={selected.id ?? 'new'} item={selected} assets={library.assets} service={service}
              onExpired={onExpired} close={() => setSelected(null)}
              submit={(values) => adminApi(selected.id ? `${path}/${selected.id}` : path, {
                method: selected.id ? 'PUT' : 'POST', data: values,
              })} onSaved={() => {
                setSelected(null)
                setChanged(service ? 'Service saved.' : 'Project saved.')
                reload()
              }} />}
          </Resource>
        ) : (
          <section>
            <div className="section-heading">
              <h2>{service ? 'Service catalogue' : 'Project list'}</h2>
              <button className="button primary" onClick={() => { setChanged(''); setSelected(blank) }}>Add {noun}</button>
            </div>
            {data.length === 0 ? <p className="empty">No {section} yet. Add a {noun} to get started.</p> : (
              <ul className="record-list">{data.map((item) => (
                <li key={item.id}>
                  <div><strong>{item.title}</strong><span>{item.slug}</span></div>
                  <span className="record-status">{states[statusOf(item, service)]}</span>
                  <button className="button" aria-label={`Edit ${item.title}`} onClick={() => {
                    setChanged('')
                    setSelected(item)
                  }}>Edit</button>
                </li>
              ))}</ul>
            )}
          </section>
        )}
      </Resource>
    </>
  )
}

function ContentForm({ item, service, assets, onExpired, close, submit, onSaved }) {
  const [state, save] = useSave(onExpired)
  const [assetId, setAssetId] = useState(item.media?.[0]?.assetId ?? '')
  const [slug, setSlug] = useState(item.slug)

  async function handleSubmit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const read = (key) => String(fields.get(key) ?? '').trim()
    const cover = assetId ? { assetId, alt: read('alt') } : null
    const shared = { title: read('title'), slug: read('slug'), position: Number(read('position')) }
    const values = service ? {
      ...shared, summary: read('summary'), intro: read('intro'),
      items: read('items').split('\n').map((line) => line.trim()).filter(Boolean),
      published: read('status') === 'active', cover: cover && { ...cover, uncropped: fields.has('uncropped') },
    } : { ...shared, category: read('category'), description: read('description'), status: read('status'), cover }
    if (await save(() => submit(values), '')) onSaved()
  }

  return (
    <form className="editor" onSubmit={handleSubmit}>
      <h2>{item.id ? 'Edit' : 'Add'} {service ? 'service' : 'project'}</h2>
      <Field label="Title"><input name="title" defaultValue={item.title} required maxLength={150} onBlur={(event) => {
        if (!slug) setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120).replace(/-$/, ''))
      }} /></Field>
      <Field label="Page address" hint="Use lowercase letters, numbers and hyphens.">
        <input name="slug" value={slug} onChange={(event) => setSlug(event.target.value)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} />
      </Field>
      <div className="field-pair">
        <Field label="Status"><select name="status" defaultValue={statusOf(item, service)}>
          {(service ? ['active', 'hidden'] : ['draft', 'published', 'upcoming']).map((value) => <option key={value} value={value}>{states[value]}</option>)}
        </select></Field>
        <Field label="Display order" hint="Lower numbers appear first."><input name="position" type="number" min="0" max="10000" required defaultValue={item.position} /></Field>
      </div>
      {service ? <>
        <Field label="Short description"><input name="summary" defaultValue={item.summary} required maxLength={300} /></Field>
        <Field label="Full description"><textarea name="intro" defaultValue={item.intro} required maxLength={5000} rows={5} /></Field>
        <Field label="Service details" hint="Enter one item per line."><textarea name="items" defaultValue={Array.isArray(item.items) ? item.items.join('\n') : ''} rows={5} /></Field>
      </> : <>
        <Field label="Category"><input name="category" defaultValue={item.category} required maxLength={100} /></Field>
        <Field label="Description"><textarea name="description" defaultValue={item.description ?? ''} maxLength={5000} rows={5} /></Field>
      </>}
      <Field label="Cover image"><select value={assetId} onChange={(event) => setAssetId(event.target.value)}>
        <option value="">No cover image</option>
        {assets.map((asset) => <option key={asset.id} value={asset.id}>{imageName(asset)}</option>)}
      </select></Field>
      {assetId && <>
        <Field label="Image description" hint="Describe the image for people using screen readers."><input name="alt" defaultValue={item.media?.[0]?.alt ?? ''} maxLength={250} required /></Field>
        {service && <label className="check"><input name="uncropped" type="checkbox" defaultChecked={item.media?.[0]?.uncropped} /> Show the whole image</label>}
      </>}
      <Feedback state={state} />
      <div className="actions">
        <button className="button primary" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="button" disabled={state.busy} onClick={close}>Cancel</button>
      </div>
    </form>
  )
}

function MediaThumbnail({ asset }) {
  const [missing, setMissing] = useState(false)
  return <li>
    {missing ? <span className="image-unavailable">Image unavailable</span> : (
      <img src={asset.publicPath || `/api/admin/media/${asset.id}`} alt="" loading="lazy" onError={() => setMissing(true)} />
    )}
    <span>{imageName(asset)}</span>
  </li>
}

export function Media({ onExpired }) {
  const [state, save] = useSave(onExpired)
  return <Resource path="/media" onExpired={onExpired}>{({ assets, uploadsEnabled }, reload) => (
    <section>
      {uploadsEnabled && <form className="upload" onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        const file = new FormData(form).get('image')
        if (!file?.size) return
        if (await save(() => adminApi('/media', { method: 'POST', file }), 'Image uploaded.')) {
          form.reset()
          reload()
        }
      }}>
        <Field label="Upload an image" hint="JPEG, PNG or WebP, up to 8 MB."><input type="file" name="image" required accept="image/jpeg,image/png,image/webp" /></Field>
        <button className="button primary" disabled={state.busy}>{state.busy ? 'Uploading…' : 'Upload image'}</button>
      </form>}
      {!uploadsEnabled && <p className="muted">Image uploads are available after storage is configured.</p>}
      <Feedback state={state} />
      {assets.length === 0 ? <p className="empty">No images in your library yet.</p> : (
        <ul className="image-grid">{assets.map((asset) => <MediaThumbnail key={asset.id} asset={asset} />)}</ul>
      )}
    </section>
  )}</Resource>
}

const enquiryLabels = { NEW: 'New', IN_PROGRESS: 'In progress', CLOSED: 'Closed' }

function Enquiry({ entry, onExpired }) {
  const [state, save] = useSave(onExpired)
  const [shownStatus, setShownStatus] = useState(entry.status)
  return <li className="enquiry">
    <div className="section-heading"><h2>{entry.name}</h2><DateTime value={entry.createdAt} /></div>
    <div className="enquiry-contact">{entry.email && <span>{entry.email}</span>}{entry.phone && <span>{entry.phone}</span>}</div>
    <p>{entry.message}</p>
    <form className="actions" onSubmit={async (event) => {
      event.preventDefault()
      const status = new FormData(event.currentTarget).get('status')
      if (await save(() => adminApi(`/enquiries/${entry.id}`, { method: 'PUT', data: { status } }), 'Enquiry updated.')) setShownStatus(status)
    }}>
      <Field label="Status"><select name="status" defaultValue={shownStatus}>
        {Object.entries(enquiryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <button className="button" disabled={state.busy}>{state.busy ? 'Saving…' : 'Update status'}</button>
    </form>
    <Feedback state={state} />
  </li>
}

export function Enquiries({ onExpired }) {
  return <Resource path="/enquiries" onExpired={onExpired}>{(data) => data.length === 0
    ? <p className="empty">No enquiries yet.</p>
    : <ul className="enquiry-list">{data.map((entry) => <Enquiry key={entry.id} entry={entry} onExpired={onExpired} />)}</ul>}
  </Resource>
}

const fields = [
  ['businessName', 'Business name', 'text', 100], ['contactEmail', 'Contact email', 'email', 254],
  ['contactPhone', 'Contact phone', 'tel', 35], ['address', 'Address', 'text', 500],
  ['instagramUrl', 'Instagram URL', 'url', 500], ['linkedinUrl', 'LinkedIn URL', 'url', 500],
]

export function Settings({ onExpired }) {
  const [state, save] = useSave(onExpired)
  return <Resource path="/settings" onExpired={onExpired}>{(data) => (
    <form className="editor" onSubmit={(event) => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      const values = Object.fromEntries(fields.map(([key]) => [key, form.get(key).trim() || null]))
      save(() => adminApi('/settings', { method: 'PUT', data: values }), 'Business settings saved.')
    }}>
      <h2>Business details</h2>
      {fields.map(([key, label, type, maxLength]) => (
        <Field label={label} key={key}>{key === 'address'
          ? <textarea name={key} defaultValue={data[key] ?? ''} rows={4} maxLength={maxLength} />
          : <input name={key} defaultValue={data[key] ?? ''} type={type} maxLength={maxLength} required={key === 'businessName'} />}</Field>
      ))}
      <Feedback state={state} />
      <button className="button primary" disabled={state.busy}>{state.busy ? 'Saving…' : 'Save business details'}</button>
    </form>
  )}</Resource>
}
