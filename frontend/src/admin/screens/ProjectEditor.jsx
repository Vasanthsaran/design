import { useEffect, useState } from 'react'
import { adminApi } from '../adminApi.js'
import { AdminIcon, Badge, StatStrip } from '../admin-ui.jsx'
import { projectCoverUrl, projectStates, projectStatus } from '../adminFormat.js'
import { Feedback, Field, ImageSelect, ImageUpload, Resource, slugFromTitle, useImageUpload, useSave } from '../workspace-ui.jsx'

const blank = { title: '', slug: '', position: 0, category: '', description: '', published: true }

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
          <Resource path="/media" onExpired={onExpired}>{({ assets }) => (
            <ProjectList data={data} assets={assets} onAdd={() => { setChanged(''); setSelected(blank) }} onEdit={(item) => { setChanged(''); setSelected(item) }} />
          )}</Resource>
        )}
      </Resource>
    </>
  )
}

function ProjectList({ data, assets, onAdd, onEdit }) {
  const published = data.filter((item) => projectStatus(item) === 'published').length
  const drafts = data.filter((item) => projectStatus(item) === 'draft').length
  return <>
    <StatStrip items={[
      { icon: 'projects', value: String(data.length).padStart(2, '0'), label: 'Total projects', hint: 'All portfolio entries' },
      { icon: 'check', value: String(published).padStart(2, '0'), label: 'Published', hint: 'Live on website' },
      { icon: 'edit', value: String(drafts).padStart(2, '0'), label: 'Drafts', hint: 'In progress' },
    ]} />
    <section className="stack" aria-label="Project list">
      <div className="section-heading">
        <h2>Your projects</h2>
        <button className="button primary small" onClick={onAdd}><AdminIcon name="plus" />Add project</button>
      </div>
      {data.length === 0 ? <p className="empty">No projects yet. Add a project to get started.</p> : (
        <ul className="project-grid">{data.map((item) => {
          const status = projectStatus(item)
          const cover = projectCoverUrl(item, assets)
          return <li className="project-card" key={item.id}>
            <div className="project-card-photo">
              {cover ? <img src={cover} alt="" loading="lazy" decoding="async" /> : <AdminIcon name="projects" />}
              <Badge tone={status}>{projectStates[status]}</Badge>
            </div>
            <div className="project-card-copy">
              <h2>{item.title}</h2>
              <span className="meta-row"><span>{item.category}</span></span>
              <span className="slug">{item.slug}</span>
              {item.published && !item.media?.length && <span className="meta-row"><span>Needs cover photo</span></span>}
            </div>
            <div className="project-card-actions">
              <button className="button block-mobile" aria-label={`Edit ${item.title}`} onClick={() => onEdit(item)}><AdminIcon name="edit" />Edit</button>
            </div>
          </li>
        })}</ul>
      )}
    </section>
  </>
}

function ProjectForm({ item, library, services, onExpired, close, submit, onSaved }) {
  const [state, save] = useSave(onExpired)
  const [upload, uploadImage] = useImageUpload(onExpired)
  const [uploadedAssets, setUploadedAssets] = useState([])
  const [assetId, setAssetId] = useState(item.media?.[0]?.assetId ?? '')
  const [slug, setSlug] = useState(item.slug)
  const assets = [...uploadedAssets, ...library.assets.filter((asset) => !uploadedAssets.some(({ id }) => id === asset.id))]
  const selectedAsset = assets.find(({ id }) => id === assetId)
  const busy = state.busy || upload.busy
  const linked = new Set(item.services?.map(({ serviceId }) => serviceId))

  function uploadCover(event) {
    return uploadImage(event, (asset) => {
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
    const values = {
      title: read('title'), slug: read('slug'), position: Number(read('position')),
      category: read('category'), description: read('description'), status: read('status'), cover,
      serviceIds: fields.getAll('services'),
    }
    if (await save(() => submit(values), '')) onSaved()
  }

  async function unpublish() {
    if (busy || !window.confirm('Move this project to draft and remove it from the website? Unsaved edits will be discarded.')) return
    if (await save(() => adminApi(`/projects/${item.id}`, { method: 'PUT', data: { status: 'draft' } }), '')) onSaved('Project unpublished.')
  }

  async function remove() {
    if (busy || !window.confirm('Permanently delete this project? Its photos will remain in the media library.')) return
    if (await save(() => adminApi(`/projects/${item.id}`, { method: 'DELETE' }), '')) onSaved('Project deleted.')
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <section className="panel">
        <div className="section-heading"><h2>{item.id ? 'Edit' : 'Add'} project</h2></div>
        <Field label="Title"><input name="title" defaultValue={item.title} required maxLength={150} onBlur={(event) => {
          if (!slug) setSlug(slugFromTitle(event.target.value))
        }} /></Field>
        <Field label="Page address" hint="Use lowercase letters, numbers and hyphens.">
          <input name="slug" value={slug} onChange={(event) => setSlug(event.target.value)} required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={120} />
        </Field>
        <div className="field-pair">
          <Field label="Status"><select name="status" defaultValue={projectStatus(item)}>
            {['draft', 'published', 'upcoming'].map((value) => <option key={value} value={value}>{projectStates[value]}</option>)}
          </select></Field>
          <Field label="Display order" hint="Lower numbers appear first."><input name="position" type="number" min="0" max="10000" required defaultValue={item.position} /></Field>
        </div>
        <Field label="Category"><input name="category" defaultValue={item.category} required maxLength={100} /></Field>
        <Field label="Description"><textarea name="description" defaultValue={item.description ?? ''} maxLength={5000} rows={5} /></Field>
      </section>

      <section className="panel">
        <fieldset className="fieldset">
          <legend className="section-heading"><h2>Related services</h2></legend>
          <p className="muted">Published projects with a cover photo appear in Recent Work on the homepage, in display order. Select related services to show the project on those service pages too.</p>
          {services.filter((service) => !service.archivedAt || linked.has(service.id)).map((service) => (
            <label className="check" key={service.id}>
              <input type="checkbox" name="services" value={service.id} defaultChecked={linked.has(service.id)} />
              {service.title}{service.archivedAt ? ' (archived)' : ''}
            </label>
          ))}
        </fieldset>
      </section>

      <section className="panel">
        <div className="section-heading"><h2>Cover photo</h2></div>
        {selectedAsset && <img className="service-cover" src={selectedAsset.publicPath || `/api/admin/media/${selectedAsset.id}`} alt="Selected cover preview" loading="lazy" />}
        <ImageSelect label="Cover image from media library" assets={assets} value={assetId} disabled={busy} onChange={(event) => setAssetId(event.target.value)} />
        {!assetId && <p className="muted">Projects need a cover photo before they can appear on the homepage.</p>}
        {library.uploadsEnabled ? <ImageUpload label="Choose cover photo from device" hint="JPEG, PNG or WebP, up to 8 MB. Images are saved as WebP." disabled={busy} onChange={uploadCover} />
          : <p className="muted">Image uploads are available after storage is configured.</p>}
        <Feedback state={upload} busyLabel="Uploading image…" />
        {assetId && <Field label="Image description" hint="Describe the image for people using screen readers."><input key={assetId} name="alt" defaultValue={assetId === item.media?.[0]?.assetId ? item.media[0].alt : ''} maxLength={250} required /></Field>}
      </section>

      <Feedback state={state} />
      <div className="form-footer">
        <button className="button primary block" disabled={busy}>{state.busy ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="button block" disabled={busy} onClick={close}>Cancel</button>
      </div>
      {item.id && <section className="panel panel-tight">
        {item.published && <a className="button block" href={`/projects/${encodeURIComponent(item.slug)}`} target="_blank" rel="noreferrer">View project page</a>}
        {projectStatus(item) !== 'draft' && <button type="button" className="button block" disabled={busy} onClick={unpublish}>{item.published ? 'Unpublish' : 'Move to draft'}</button>}
        <button type="button" className="button danger block" disabled={busy} onClick={remove}>Delete project</button>
      </section>}
    </form>
  )
}
