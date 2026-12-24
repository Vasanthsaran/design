import { useState } from 'react'
import { AdminIcon } from '../admin-ui.jsx'

export const defaultCategories = ['Construction', 'Interiors', 'Maintenance', 'Design', 'Supply']
export const categoryOf = (service) => service.draft?.category ?? service.category ?? 'Uncategorized'
export const subServicesOf = (service) => (service.draft ?? service).subServices ?? service.subServices ?? []
export const servicePath = (slug) => '/services/' + slug

export function categoryNames(services) {
  const names = [...new Set(services.map(categoryOf))]
  return [...defaultCategories.filter((name) => names.includes(name)),
    ...names.filter((name) => !defaultCategories.includes(name)).sort((a, b) => a.localeCompare(b))]
}

export function statusOf(service) {
  if (service.archivedAt) return 'Archived'
  if (service.published) return service.draft ? 'Published · Draft changes' : 'Published'
  return 'Draft'
}

export function moved(items, index, offset) {
  const next = [...items]
  const target = index + offset
  next[index] = items[target]
  next[target] = items[index]
  return next
}

export function MoveButtons({ label, index, count, move, disabled }) {
  return (
    <>
      <button className="button icon-only" type="button" aria-label={`Move ${label} up`} title="Move up" disabled={disabled || index === 0}
        onClick={() => move(index, -1)}><AdminIcon name="up" /></button>
      <button className="button icon-only" type="button" aria-label={`Move ${label} down`} title="Move down" disabled={disabled || index === count - 1}
        onClick={() => move(index, 1)}><AdminIcon name="down" /></button>
    </>
  )
}

export function CoverPreview({ url, alt, className = 'service-cover' }) {
  const [failed, setFailed] = useState(false)
  return failed ? <p role="status" className="muted">The selected image could not be loaded.</p>
    : <img className={className} src={url} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(true)} />
}
