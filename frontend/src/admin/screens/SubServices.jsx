import { useState } from 'react'
import { subServicePrice } from '../../site/services/subServicePrice.js'
import { AdminIcon, BottomSheet } from '../admin-ui.jsx'
import { Feedback, Field, ImageSelect, ImageUpload } from '../workspace-ui.jsx'
import { CoverPreview, MoveButtons, moved } from './service-shared.jsx'

export const blankSubService = () => ({
  id: crypto.randomUUID(), title: '', description: '', assetId: '', alt: '', priceType: 'REQUEST', pricePaise: null, priceUnit: null,
})

export function SubServiceList({ options, imageUrl, change, openSheet, disabled, locked }) {
  if (!options.length) return <p className="empty">No sub-services yet. Add one to offer more detailed options.</p>
  return <ul className="sub-list" aria-label="Sub-services">
    {options.map((option, index) => {
      const name = option.title || 'Untitled sub-service'
      const url = option.assetId ? imageUrl(option) : null
      return <li className="sub-row" key={option.id}>
        {url ? <img className="sub-thumb" src={url} alt="" loading="lazy" decoding="async" /> : <span className="sub-thumb" aria-hidden="true" />}
        <div className="sub-row-copy">
          <h3>{name}</h3>
          {option.description && <p>{option.description}</p>}
          <span className="price">{subServicePrice(option)}</span>
        </div>
        {!locked && <div className="sub-row-actions">
          <MoveButtons label={name} index={index} count={options.length} disabled={disabled}
            move={(row, offset) => change(moved(options, row, offset))} />
          <span className="spacer" />
          <button className="button small" type="button" disabled={disabled} aria-label={`Edit ${name}`} onClick={() => openSheet({ ...option }, false)}>
            <AdminIcon name="edit" />Edit
          </button>
          <button className="button small danger icon-only" type="button" disabled={disabled} aria-label={`Remove ${name}`}
            title="Remove sub-service" onClick={() => {
              if (window.confirm('Remove this sub-service?')) change(options.filter(({ id }) => id !== option.id))
            }}><AdminIcon name="trash" /></button>
        </div>}
      </li>
    })}
  </ul>
}

export function SubServiceSheet({ initial, isNew, assets, imageUrl, uploadsEnabled, uploadImage, uploadState, onSave, onRemove, onClose }) {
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
      <ImageSelect label="Sub-service image" placeholder="Choose an image" assets={assets}
        required value={draft.assetId} onChange={(event) => set({ assetId: event.target.value })} />
      {draft.assetId && <CoverPreview key={draft.assetId} url={imageUrl(draft)} alt={draft.alt} />}
      {uploadsEnabled && <ImageUpload label="Upload sub-service image" onChange={(event) => uploadImage(event, (assetId) => set({ assetId }))} />}
      <Feedback state={uploadState} busyLabel="Uploading image…" />
      <Field label="Image description"><input required maxLength={250} value={draft.alt}
        onChange={(event) => set({ alt: event.target.value })} /></Field>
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
