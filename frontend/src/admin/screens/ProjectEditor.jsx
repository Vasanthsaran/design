import { useEffect, useState } from 'react'
import { adminApi, uploadImage as uploadMediaImage } from '../adminApi.js'
import { Feedback, Field, ImageSelect, ImageUpload, Resource, slugFromTitle, useSave } from '../workspace-ui.jsx'

const states = { published: 'Published', draft: 'Draft', upcoming: 'Upcoming' }
const blank = { title: '', slug: '', position: 0, category: '', description: '', published: true }
const statusOf = (item) => item.upcoming ? 'upcoming' : item.published ? 'published' : 'draft'

export function ProjectEditor({ onExpired, createNew = false }) {
  const path = '/projects'
  const [selected, setSelected] = useState(createNew ? blank : null)
  const [changed, setChanged] = useState('')
  useEffect(() => {
    setSelected(createNew ? blank : null)
    if (createNew) setChanged('')
  }, [createNew])

  function closeForm() {
    setSelected(null)
    if (createNew) location.hash = '#projects'
  }

  return (
    <>
      {changed && <Feedback state={{ success: changed }} />}
      <Resource path={path} onExpired={onExpired}>
        {(data, reload) => selected ? (
          <Resource path="/media" onExpired={onExpired}>
            {(library) => <Resource path="/services" onExpired={onExpired}>{(services) => (
              <ProjectForm key={selected.id ?? 'new'} item={selected} library={library} services={services}
                onExpired={onExpired} close={closeForm}
                submit={(values) => adminApi(selected.id ? `${path}/${selected.id}` : path, {
                  method: selected.id ? 'PUT' : 'POST', data: values,
                })} onSaved={(message = 'Project saved.') => {
                  closeForm()
                  setChanged(message)
                  reload()
                }} />
            )}</Resource>}
          </Resource>
        ) : (
          <section>
            <div className="section-heading">
              <h2>Project list</h2>
              <button className="button primary" onClick={() => { setChanged(''); setSelected(blank) }}>Add project</button>
            </div>
            {data.length === 0 ? <p className="empty">No projects yet. Add a project to get started.</p> : (
              <ul className="record-list">{data.map((item) => (
                <li key={item.id}>
                  <div><strong>{item.title}</strong><span>{item.slug}</span></div>
                  <span className="record-status">{states[statusOf(item)]}{item.published && !item.media?.length && <small> · Needs cover photo</small>}</span>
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

function ProjectForm({ item, library, services, onExpired, close, submit, onSaved }) {
  const [state, save] = useSave(onExpired)
  const [upload, saveImage] = useSave(onExpired)
  const [uploadedAssets, setUploadedAssets] = useState([])
  const [assetId, setAssetId] = useState(item.media?.[0]?.assetId ?? '')
  const [slug, setSlug] = useState(item.slug)
  const assets = [...uploadedAssets, ...library.assets.filter((asset) => !uploadedAssets.some(({ id }) => id === asset.id))]
  const selectedAsset = assets.find(({ id }) => id === assetId)
  const busy = state.busy || upload.busy
  const linked = new Set(item.services?.map(({ serviceId }) => serviceId))

  async function uploadCover(event) {
    const input = event.currentTarget
    const file = input.files[0]
    input.value = ''
    if (!file) return
    await saveImage(async () => {
      const asset = await uploadMediaImage(file)
      setUploadedAssets((current) => [asset, ...current])
      setAssetId(asset.id)
    }, 'Image uploaded and selected as the cover.')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const read = (key) => String(fields.get(key) ?? '').trim()
    const cover = assetId ? { assetId, alt: read('alt') } : null
    const shared = { title: read('title'), slug: read('slug'), position: Number(read('position')) }
    const values = {
      ...shared, category: read('category'), description: read('description'), status: read('status'), cover,
      serviceIds: fields.getAll('services'),
    }
    if (await save(() => submit(values), '')) onSaved()
  }

  async function unpublish() {
    if (busy || !window.confirm('Move this project to draft and remove it from the website? Unsaved edits will be discarded.')) return
    if (await save(() => adminApi(`/projects/${item.id}/unpublish`, { method: 'PATCH' }), '')) onSaved('Project unpublished.')
  }

  async function remove() {
    if (busy || !window.confirm('Permanently delete this project? Its photos will remain in the media library.')) return
    if (await save(() => adminApi(`/projects/${item.id}`, { method: 'DELETE' }), '')) onSaved('Project deleted.')
  }

  return (
    <form className="editor" onSubmit={handleSubmit}>
      <h2>{item.id ? 'Edit' : 'Add'} project</h2>
      <Field label="Title"><input name="title" defaultValue={item.title} required maxLength={150} onBlur={(event) => {
        if (!slug) setSlug(slugFromTitle(event.target.value))
      }} /></Field>
      <Field label="Page address" hint="Use lowercase letters, numbers and hyphens.">
        <input name="slug" value={slug} onChange={(event) => setSlug(event.target.value)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} />
      </Field>
      <div className="field-pair">
        <Field label="Status"><select name="status" defaultValue={statusOf(item)}>
          {['draft', 'published', 'upcoming'].map((value) => <option key={value} value={value}>{states[value]}</option>)}
        </select></Field>
        <Field label="Display order" hint="Lower numbers appear first."><input name="position" type="number" min="0" max="10000" required defaultValue={item.position} /></Field>
      </div>
      <Field label="Category"><input name="category" defaultValue={item.category} required maxLength={100} /></Field>
      <Field label="Description"><textarea name="description" defaultValue={item.description ?? ''} maxLength={5000} rows={5} /></Field>
      <fieldset className="detail-editor">
        <legend>Related services</legend>
        <p className="muted">Published projects with a cover photo appear in Recent Work on the homepage, in display order. Select related services to show the project on those service pages too.</p>
        {services.filter((service) => !service.archivedAt || linked.has(service.id)).map((service) => (
          <label className="check" key={service.id}>
            <input type="checkbox" name="services" value={service.id} defaultChecked={linked.has(service.id)} />
            {service.title}{service.archivedAt ? ' (archived)' : ''}
          </label>
        ))}
      </fieldset>
      <ImageSelect label="Cover image from media library" assets={assets} value={assetId} disabled={busy} onChange={(event) => setAssetId(event.target.value)} />
      {!assetId && <p className="muted">Projects need a cover photo before they can appear on the homepage.</p>}
      {library.uploadsEnabled ? <ImageUpload label="Choose cover photo from device" hint="JPEG, PNG or WebP, up to 8 MB. Images are saved as WebP." disabled={busy} onChange={uploadCover} />
        : <p className="muted">Image uploads are available after storage is configured.</p>}
      {upload.busy && <p role="status">Uploading image…</p>}
      <Feedback state={upload} />
      {selectedAsset && <img className="service-cover" src={selectedAsset.publicPath || `/api/admin/media/${selectedAsset.id}`} alt="Selected cover preview" />}
      {assetId && <>
        <Field label="Image description" hint="Describe the image for people using screen readers."><input key={assetId} name="alt" defaultValue={assetId === item.media?.[0]?.assetId ? item.media[0].alt : ''} maxLength={250} required /></Field>
      </>}
      <Feedback state={state} />
      <div className="actions">
        <button className="button primary" disabled={busy}>{state.busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
      {item.id && <div className="actions service-status-actions">
        {item.published && <a className="button" href={`/projects/${encodeURIComponent(item.slug)}`} target="_blank" rel="noreferrer">View project page</a>}
        {statusOf(item) !== 'draft' && <button type="button" className="button" disabled={busy} onClick={unpublish}>{item.published ? 'Unpublish' : 'Move to draft'}</button>}
        <button type="button" className="button danger" disabled={busy} onClick={remove}>Delete project</button>
      </div>}
    </form>
  )
}
