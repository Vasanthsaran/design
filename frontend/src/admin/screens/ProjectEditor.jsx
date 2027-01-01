import { useEffect, useLayoutEffect, useState } from 'react'
import { adminApi } from '../adminApi.js'
import { ActionMenu, AdminIcon, Badge, Photo, StatStrip } from '../admin-ui.jsx'
import { projectCover, projectStates, projectStatus } from '../adminFormat.js'
import { changeAndRefresh, Feedback, Field, ImageSelect, ImageUpload, Resource, slugFromTitle, useImageUpload, useOpened, useSave } from '../workspace-ui.jsx'

const blank = { title: '', slug: '', position: 0, category: '', description: '', published: true }
const path = '/projects'
const projectPage = (item) => `/projects/${encodeURIComponent(item.slug)}`

// Changes that do not need the full project: [label, confirmation, success, request].
const projectActions = {
  unpublish: (item) => [item.published ? 'Unpublish' : 'Move to draft', 'Move this project to draft and remove it from the website?', 'Project unpublished.',
    () => adminApi(`${path}/${item.id}`, { method: 'PUT', data: { status: 'draft' } })],
  remove: (item) => ['Delete project', 'Permanently delete this project? Its photos will remain in the media library.', 'Project deleted.',
    () => adminApi(`${path}/${item.id}`, { method: 'DELETE' })],
}

function OpenProject({ id, projects, ...props }) {
  const item = useOpened(id, projects)
  if (id !== 'new' && !item) return <div className="empty"><p>This project could not be found.</p><a href="#projects">All projects</a></div>
  return <ProjectForm item={item ?? blank} {...props} />
}

export function ProjectEditor({ onExpired, target, leaveTo, guard, confirmLeave }) {
  const [changed, setChanged] = useState('')
  useEffect(() => { if (target) setChanged('') }, [target])

  return (
    <>
      {changed && <Feedback state={{ success: changed }} />}
      <Resource path={path} onExpired={onExpired}>
        {(data, reload) => (
          <Resource path="/media" onExpired={onExpired}>
            {(library) => target ? <Resource path="/services" onExpired={onExpired}>{(services) => (
              <OpenProject key={target} id={target} projects={data} library={library} services={services} guard={guard}
                onExpired={onExpired} close={() => confirmLeave() && leaveTo('projects')}
                submit={(values) => adminApi(target === 'new' ? path : `${path}/${target}`, {
                  method: target === 'new' ? 'POST' : 'PUT', data: values,
                })} onSaved={(message = 'Project saved.') => {
                  leaveTo('projects')
                  setChanged(message)
                  reload()
                }} />
            )}</Resource> : <ProjectList data={data} assets={library.assets} onExpired={onExpired} clearMessage={() => setChanged('')} />}
          </Resource>
        )}
      </Resource>
    </>
  )
}

function ProjectList({ data, assets, onExpired, clearMessage }) {
  const [state, save] = useSave(onExpired)
  const published = data.filter((item) => projectStatus(item) === 'published').length
  const drafts = data.filter((item) => projectStatus(item) === 'draft').length
  const open = (id) => { location.hash = `#projects/${id}` }
  function run(item, action) {
    const [, confirmation, success, request] = projectActions[action](item)
    clearMessage()
    if (window.confirm(confirmation)) save(() => changeAndRefresh(request, path), success)
  }
  return <section className="stack" aria-label="Project list">
    <StatStrip items={[
      { icon: 'projects', value: String(data.length).padStart(2, '0'), label: 'Total projects' },
      { icon: 'check', value: String(published).padStart(2, '0'), label: 'Published' },
      { icon: 'edit', value: String(drafts).padStart(2, '0'), label: 'Drafts' },
    ]} />
    <button type="button" className="button primary add-button" onClick={() => open('new')}><AdminIcon name="plus" />Add project</button>
    <Feedback state={state} />
    {data.length === 0 ? <p className="empty">No projects yet. Add a project to get started.</p> : (
      <ul className="project-grid">{data.map((item) => {
        const status = projectStatus(item)
        return <li className="tile project-tile" key={item.id}>
          <div className="tile-photo"><Photo {...projectCover(item, assets)} icon="projects" /></div>
          <div className="tile-copy">
            <h2>{item.title}</h2>
            <p>{item.category}</p>
            <p className="slug">{item.slug}</p>
            <div className="tile-status">
              <Badge tone={status}>{projectStates[status]}</Badge>
              {item.published && !item.media?.length && <Badge tone="draft">Needs cover photo</Badge>}
            </div>
          </div>
          <button type="button" className="tile-open" aria-label={`Edit ${item.title}`} disabled={state.busy} onClick={() => open(item.id)} />
          <ActionMenu title={item.title} disabled={state.busy} items={[
            ['Edit project', 'edit', () => open(item.id)],
            item.published && ['View project page', 'external', projectPage(item), { external: true }],
            status !== 'draft' && [projectActions.unpublish(item)[0], 'eyeOff', () => run(item, 'unpublish')],
            ['Delete project', 'trash', () => run(item, 'remove'), { danger: true }],
          ]} />
        </li>
      })}</ul>
    )}
  </section>
}

function ProjectForm({ item, library, services, onExpired, guard, close, submit, onSaved }) {
  const [dirty, setDirty] = useState(false)
  const [state, save] = useSave(onExpired)
  const [upload, uploadImage] = useImageUpload(onExpired)
  const [uploadedAssets, setUploadedAssets] = useState([])
  const [assetId, setAssetId] = useState(item.media?.[0]?.assetId ?? '')
  const [slug, setSlug] = useState(item.slug)
  const assets = [...uploadedAssets, ...library.assets.filter((asset) => !uploadedAssets.some(({ id }) => id === asset.id))]
  const selectedAsset = assets.find(({ id }) => id === assetId)
  const busy = state.busy || upload.busy
  useLayoutEffect(() => {
    guard.current = { dirty, busy }
    return () => { guard.current = null }
  }, [guard, dirty, busy])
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

  async function run(action) {
    const [, confirmation, success, request] = projectActions[action](item)
    if (busy || !window.confirm(action === 'unpublish' ? `${confirmation} Unsaved edits will be discarded.` : confirmation)) return
    if (await save(request, '')) onSaved(success)
  }

  return (
    <form className="form" onSubmit={handleSubmit} onChange={() => setDirty(true)}>
      <button type="button" className="back-button" disabled={busy} onClick={close}><AdminIcon name="back" />Back to projects</button>
      <div className="editor-details">
      <div className="editor-main">
      <section className="panel">
        <div className="section-heading"><h2>Details</h2></div>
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

      </div>
      <section className="panel editor-side">
        <div className="section-heading"><h2>Cover photo</h2></div>
        {!selectedAsset && <div className="cover-frame image-unavailable">No cover photo yet</div>}
        {selectedAsset && <img className="service-cover" src={selectedAsset.publicPath || `/api/admin/media/${selectedAsset.id}`} alt="Selected cover preview" loading="lazy" />}
        <ImageSelect label="Cover image from media library" assets={assets} value={assetId} disabled={busy} onChange={(event) => setAssetId(event.target.value)} />
        {!assetId && <p className="muted">Projects need a cover photo before they can appear on the homepage.</p>}
        {library.uploadsEnabled ? <ImageUpload label="Choose cover photo from device" hint="JPEG, PNG or WebP, up to 8 MB. Images are saved as WebP." disabled={busy} onChange={uploadCover} />
          : <p className="muted">Image uploads are available after storage is configured.</p>}
        <Feedback state={upload} busyLabel="Uploading image…" />
        {assetId && <Field label="Image description" hint="Describe the image for people using screen readers."><input key={assetId} name="alt" defaultValue={assetId === item.media?.[0]?.assetId ? item.media[0].alt : ''} maxLength={250} required /></Field>}
      </section>

      </div>

      <div className="form-footer">
        <Feedback state={state} />
        <button type="button" className="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="button primary" disabled={busy}>{state.busy ? 'Saving…' : 'Save changes'}</button>
      </div>
      {item.id && <section className="panel status-actions" aria-label="Visibility">
        {item.published && <a className="button" href={projectPage(item)} target="_blank" rel="noreferrer"><AdminIcon name="external" />View project page</a>}
        {projectStatus(item) !== 'draft' && <button type="button" className="button" disabled={busy} onClick={() => run('unpublish')}><AdminIcon name="eyeOff" />{projectActions.unpublish(item)[0]}</button>}
        <button type="button" className="button danger" disabled={busy} onClick={() => run('remove')}><AdminIcon name="trash" />Delete project</button>
      </section>}
    </form>
  )
}
