import { useState } from 'react'
import { adminApi } from '../adminApi.js'
import { Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'
import { imageName } from './MediaLibrary.jsx'

const states = { published: 'Published', draft: 'Draft', upcoming: 'Upcoming', active: 'Published', hidden: 'Unpublished' }
const blank = { title: '', slug: '', position: 0, category: '', description: '', summary: '', intro: '', published: false }
const statusOf = (item, service) => service ? item.published ? 'active' : 'hidden' : item.upcoming ? 'upcoming' : item.published ? 'published' : 'draft'

export function ProjectServiceEditor({ section, onExpired }) {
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
            {(library) => <ProjectServiceForm key={selected.id ?? 'new'} item={selected} assets={library.assets} service={service}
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

function ProjectServiceForm({ item, service, assets, onExpired, close, submit, onSaved }) {
  const [state, save] = useSave(onExpired)
  const [assetId, setAssetId] = useState(item.media?.[0]?.assetId ?? '')
  const [slug, setSlug] = useState(item.slug)

  async function handleSubmit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const read = (key) => String(fields.get(key) ?? '').trim()
    const lines = (key) => read(key).split('\n').map((line) => line.trim()).filter(Boolean)
    const pairs = (key) => Array.from(fields.getAll(key + '-title'), (title, index) => [
      title.trim(), fields.getAll(key + '-body')[index].trim(),
    ])
    const cover = assetId ? { assetId, alt: read('alt') } : null
    const shared = { title: read('title'), slug: read('slug'), position: Number(read('position')) }
    const values = service ? {
      ...shared, summary: read('summary'), intro: read('intro'),
      items: lines('items'), process: pairs('process'), faqs: pairs('faq'), relatedSlugs: lines('relatedSlugs'),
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
        <Field label="Service offerings" hint="Enter one item per line."><textarea name="items" defaultValue={item.items?.join('\n') ?? ''} rows={5} /></Field>
        <DetailPairs name="process" title="Execution process" labels={['Step title', 'Step description']} entries={item.process} addLabel="Add step" />
        <DetailPairs name="faq" title="Frequently asked questions" labels={['Question', 'Answer']} entries={item.faqs} addLabel="Add question" />
        <Field label="Related service slugs" hint="Enter one service slug per line in display order.">
          <textarea name="relatedSlugs" defaultValue={item.relatedSlugs?.join('\n') ?? ''} rows={3} />
        </Field>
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

function DetailPairs({ name, title, labels, entries = [], addLabel }) {
  const [rows, setRows] = useState(() => entries.map((pair, id) => ({ id, pair })))
  const [nextId, setNextId] = useState(entries.length)

  return (
    <fieldset className="detail-editor">
      <legend>{title}</legend>
      {rows.map(({ id, pair }, index) => (
        <div key={id}>
          <Field label={`${labels[0]} ${index + 1}`}>
            <input name={name + '-title'} defaultValue={pair[0]} required maxLength={200} />
          </Field>
          <Field label={`${labels[1]} ${index + 1}`}>
            <textarea name={name + '-body'} defaultValue={pair[1]} required maxLength={1000} rows={3} />
          </Field>
          <button className="button" type="button" aria-label={`Remove ${labels[0].toLowerCase()} ${index + 1}`}
            onClick={() => setRows(rows.filter((row) => row.id !== id))}>Remove</button>
        </div>
      ))}
      <button className="button" type="button" disabled={rows.length >= 12} onClick={() => {
        setRows([...rows, { id: nextId, pair: ['', ''] }])
        setNextId(nextId + 1)
      }}>{addLabel}</button>
    </fieldset>
  )
}
