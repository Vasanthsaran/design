import { useState } from 'react'
import { subServicePrice } from '../../site/services/subServicePrice.js'
import { AdminIcon, BottomSheet } from '../admin-ui.jsx'
import { Feedback, Field, ImageSelect, ImageUpload } from '../workspace-ui.jsx'
import { CoverPreview, MoveButtons, moved } from './service-shared.jsx'

export const blankSubService = () => ({
  id: crypto.randomUUID(), title: '', description: '', assetId: null, categoryId: null, alt: '', priceType: 'REQUEST', pricePaise: null, priceUnit: null,
})
export const blankCategory = () => ({ id: crypto.randomUUID(), name: '', assetId: null })

// Rows without a live category are grouped together under "Not in a category" once categories exist.
export function groupOptions(options, subCategories) {
  const known = new Set(subCategories.map(({ id }) => id))
  const keyOf = (option) => (option.categoryId && known.has(option.categoryId) ? option.categoryId : null)
  const groups = subCategories.map((category) => ({ key: category.id, name: category.name, items: options.filter((option) => keyOf(option) === category.id) }))
  const loose = options.filter((option) => keyOf(option) === null)
  if (loose.length) groups.push({ key: null, name: subCategories.length ? 'Not in a category' : null, items: loose })
  return groups.filter((group) => group.items.length)
}

// Moves an option past its neighbour inside the same group, so ordering never changes a sub-service's category.
export function moveWithinGroup(options, subCategories, id, offset) {
  const known = new Set(subCategories.map((category) => category.id))
  const keyOf = (option) => (option.categoryId && known.has(option.categoryId) ? option.categoryId : null)
  const index = options.findIndex((option) => option.id === id)
  const peers = options.flatMap((option, position) => (keyOf(option) === keyOf(options[index]) ? [position] : []))
  const slot = peers.indexOf(index) + offset
  if (slot < 0 || slot >= peers.length) return options
  const next = [...options]
  const other = peers[slot]
  next[index] = options[other]
  next[other] = options[index]
  return next
}

// Flags shown to the owner. A missing image is flagged; the website shows a neutral placeholder in its place.
export function subServiceFlags(option, subCategories, imageFailed = false) {
  const flags = []
  if (!option.assetId) flags.push('No image · placeholder shown')
  else if (imageFailed) flags.push('Image could not load')
  if (subCategories.length && !subCategories.some(({ id }) => id === option.categoryId)) flags.push('Not in a category')
  return flags
}

export function SubServiceChecks({ options, subCategories }) {
  const missing = options.filter((option) => !option.assetId).length
  const loose = subCategories.length ? options.filter((option) => !subCategories.some(({ id }) => id === option.categoryId)).length : 0
  const emptyCategories = subCategories.filter((category) => !options.some((option) => option.categoryId === category.id))
  const checks = [
    missing && `${missing} ${missing === 1 ? 'sub-service has' : 'sub-services have'} no image. The website shows a placeholder until one is chosen.`,
    loose && `${loose} ${loose === 1 ? 'sub-service is' : 'sub-services are'} outside every category.`,
    emptyCategories.length > 0 && `${emptyCategories.map(({ name }) => name).join(', ')} ${emptyCategories.length === 1 ? 'has' : 'have'} no sub-services, so ${emptyCategories.length === 1 ? 'its tab is' : 'their tabs are'} hidden on the website.`,
  ].filter(Boolean)
  if (!checks.length) return null
  return <section className="panel panel-tight sub-checks" aria-label="Sub-service checks">
    <h2>Checks</h2>
    <ul>{checks.map((check) => <li key={check}><span className="badge badge-flag">Review</span> {check}</li>)}</ul>
  </section>
}

export function CategoryManager({ categories, assets, count, change, disabled, locked, imageUrl }) {
  const move = (index, offset) => change(moved(categories, index, offset))
  return <section className="panel sub-categories" aria-labelledby="sub-categories-heading">
    <div className="section-heading"><h2 id="sub-categories-heading">Categories</h2></div>
    <p className="muted">Categories become tabs on the service page, for example Doors and Windows. Leave them empty for a single list.</p>
    {categories.map((category, index) => {
      const label = category.name.trim() || `category ${index + 1}`
      const total = count(category.id)
      return <div className="category-row" key={category.id}>
        <Field label={`Category ${index + 1} name`}>
          <input required maxLength={60} value={category.name} disabled={disabled || locked}
            onChange={(event) => change(categories.map((entry) => (entry.id === category.id ? { ...entry, name: event.target.value } : entry)))} />
        </Field>
        <ImageSelect label={`Category ${index + 1} image (optional)`} placeholder="No image" assets={assets} value={category.assetId ?? ''}
          disabled={disabled || locked} onChange={(event) => change(categories.map((entry) => (entry.id === category.id ? { ...entry, assetId: event.target.value || null } : entry)))} />
        {category.assetId && <CoverPreview key={category.assetId} url={imageUrl(category)} alt="" className="category-thumb" />}
        <p className="muted">{total} {total === 1 ? 'sub-service' : 'sub-services'}{total === 0 ? ' · tab hidden on the website' : ''}</p>
        {!locked && <div className="button-row">
          <MoveButtons label={label} index={index} count={categories.length} disabled={disabled} move={move} />
          <span className="spacer" />
          <button className="button small danger icon-only" type="button" disabled={disabled} aria-label={`Remove ${label}`} title="Remove category"
            onClick={() => {
              const message = total
                ? `Remove ${label}? Its ${total} ${total === 1 ? 'sub-service' : 'sub-services'} will stay on the page outside every category.`
                : `Remove ${label}?`
              if (window.confirm(message)) change(categories.filter(({ id }) => id !== category.id))
            }}><AdminIcon name="trash" /></button>
        </div>}
      </div>
    })}
    {!locked && <button type="button" className="button block" disabled={disabled || categories.length >= 12}
      onClick={() => change([...categories, blankCategory()])}><AdminIcon name="plus" />Add category</button>}
  </section>
}

export function SubServiceList({ options, subCategories, imageUrl, change, openSheet, disabled, locked, failedImages, markImageFailed }) {
  if (!options.length) return <p className="empty">No sub-services yet. Add one to offer more detailed options.</p>
  return groupOptions(options, subCategories).map((group) => <section key={group.key ?? 'none'} className="sub-group">
    {group.name && <h3 className="sub-group-title">{group.name} <span className="muted">({group.items.length})</span></h3>}
    <ul className="sub-list" aria-label={group.name ? `Sub-services in ${group.name}` : 'Sub-services'}>
      {group.items.map((option, index) => <SubServiceRow key={option.id} option={option} index={index} count={group.items.length}
        imageUrl={imageUrl} flags={subServiceFlags(option, subCategories, failedImages.includes(option.id))}
        markImageFailed={() => markImageFailed(option.id)}
        move={(offset) => change(moveWithinGroup(options, subCategories, option.id, offset))}
        disabled={disabled} locked={locked} openSheet={openSheet}
        onRemove={() => {
          if (window.confirm('Remove this sub-service?')) change(options.filter(({ id }) => id !== option.id))
        }} />)}
    </ul>
  </section>)
}

function SubServiceRow({ option, index, count, imageUrl, flags, markImageFailed, move, disabled, locked, openSheet, onRemove }) {
  const name = option.title || 'Untitled sub-service'
  const url = option.assetId ? imageUrl(option) : null
  const [failed, setFailed] = useState(false)
  return <li className="sub-row">
    {url && !failed
      ? <img className="sub-thumb" src={url} alt="" loading="lazy" decoding="async" onError={() => { setFailed(true); markImageFailed() }} />
      : <span className="sub-thumb sub-thumb-empty" aria-hidden="true"><AdminIcon name="services" /></span>}
    <div className="sub-row-copy">
      <h3>{name}</h3>
      {option.description && <p>{option.description}</p>}
      <span className="price">{subServicePrice(option)}</span>
      {flags.length > 0 && <div className="sub-flags">{flags.map((flag) => <span className="badge badge-flag" key={flag}>{flag}</span>)}</div>}
    </div>
    {!locked && <div className="sub-row-actions">
      <MoveButtons label={name} index={index} count={count} disabled={disabled} move={(_row, offset) => move(offset)} />
      <span className="spacer" />
      <button className="button small" type="button" disabled={disabled} aria-label={`Edit ${name}`} onClick={() => openSheet({ ...option }, false)}>
        <AdminIcon name="edit" />Edit
      </button>
      <button className="button small danger icon-only" type="button" disabled={disabled} aria-label={`Remove ${name}`}
        title="Remove sub-service" onClick={onRemove}><AdminIcon name="trash" /></button>
    </div>}
  </li>
}

export function SubServiceSheet({ initial, isNew, assets, imageUrl, uploadsEnabled, uploadImage, uploadState, subCategories, onSave, onRemove, onClose }) {
  const [draft, setDraft] = useState(initial)
  const set = (changes) => setDraft((current) => ({ ...current, ...changes }))
  return <BottomSheet title={isNew ? 'Add sub-service' : 'Edit sub-service'} open onClose={onClose}>
    <form className="form" onSubmit={(event) => {
      // The sheet is portalled, so this submit would otherwise bubble to the service editor's form.
      event.preventDefault()
      event.stopPropagation()
      onSave(draft)
    }}>
      <Field label="Sub-service name"><input required maxLength={150} value={draft.title}
        onChange={(event) => set({ title: event.target.value })} /></Field>
      <Field label="Description (optional)"><textarea rows={3} maxLength={500} value={draft.description}
        onChange={(event) => set({ description: event.target.value })} /></Field>
      {subCategories.length > 0 && <Field label="Category" hint="The category decides which tab shows this sub-service.">
        <select value={draft.categoryId ?? ''} onChange={(event) => set({ categoryId: event.target.value || null })}>
          <option value="">Not in a category</option>
          {subCategories.map((category) => <option key={category.id} value={category.id}>{category.name || 'Untitled category'}</option>)}
        </select>
      </Field>}
      <ImageSelect label="Sub-service image" placeholder="No image yet" assets={assets}
        value={draft.assetId ?? ''} onChange={(event) => set({ assetId: event.target.value || null })} />
      {draft.assetId
        ? <CoverPreview key={draft.assetId} url={imageUrl(draft)} alt={draft.alt} />
        : <p className="flag-note muted">No image yet. The website shows a neutral placeholder until you choose one.</p>}
      {uploadsEnabled && <ImageUpload label="Upload sub-service image" onChange={(event) => uploadImage(event, (assetId) => set({ assetId }))} />}
      <Feedback state={uploadState} busyLabel="Uploading image…" />
      {draft.assetId && <Field label="Image description"><input required maxLength={250} value={draft.alt}
        onChange={(event) => set({ alt: event.target.value })} /></Field>}
      <Field label="Pricing"><select value={draft.priceType} onChange={(event) => set({
        priceType: event.target.value,
        ...(event.target.value === 'REQUEST' && { pricePaise: null, priceUnit: null }),
      })}>
        <option value="REQUEST">Price on request</option>
        <option value="FIXED">Fixed price</option>
        <option value="FROM">Starting price</option>
      </select></Field>
      {draft.priceType !== 'REQUEST' && <>
        <Field label="Price (₹)"><input key={draft.priceType} type="number" min="0" max="21474836.47" step="0.01" required
          defaultValue={draft.pricePaise == null ? '' : draft.pricePaise / 100}
          onChange={(event) => set({ pricePaise: event.target.value === '' ? null : Math.round(event.target.valueAsNumber * 100) })} /></Field>
        <Field label="Pricing unit (optional)" hint="For example, sq. ft., room or day.">
          <input maxLength={60} value={draft.priceUnit ?? ''} onChange={(event) => set({ priceUnit: event.target.value || null })} />
        </Field>
      </>}
      <div className="button-row">
        <button className="button primary block" type="submit" disabled={uploadState.busy}>{isNew ? 'Add sub-service' : 'Save sub-service'}</button>
        {!isNew && <button className="button danger block" type="button" onClick={() => {
          if (window.confirm('Remove this sub-service?')) onRemove(draft.id)
        }}>Remove sub-service</button>}
      </div>
    </form>
  </BottomSheet>
}
