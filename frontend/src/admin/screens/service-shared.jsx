import { useState } from 'react'
import { adminApi } from '../adminApi.js'
import { ActionMenu, AdminIcon, Badge, Photo } from '../admin-ui.jsx'
import { plural } from '../adminFormat.js'
import { changeAndRefresh, useSave } from '../workspace-ui.jsx'

export const defaultCategories = ['Construction', 'Interiors', 'Maintenance', 'Design', 'Supply']
export const categoryOf = (service) => service.draft?.category ?? service.category ?? 'Uncategorized'
export const subServicesOf = (service) => (service.draft ?? service).subServices ?? service.subServices ?? []
export const servicePath = (slug) => '/services/' + slug

export function categoryNames(services) {
  const names = [...new Set(services.map(categoryOf))]
  return [...defaultCategories.filter((name) => names.includes(name)),
    ...names.filter((name) => !defaultCategories.includes(name)).sort((a, b) => a.localeCompare(b))]
}

export const statusOf = (service) => service.archivedAt ? 'Archived' : service.published ? 'Published' : 'Draft'
export const statusTone = (service) => service.archivedAt ? 'muted' : service.published ? 'published' : 'draft'
const hasDraftChanges = (service) => Boolean(service.published && !service.archivedAt && service.draft)

// Status changes the server accepts without the full service: [label, confirmation, success, icon].
export const serviceActions = {
  unpublish: ['Unpublish', 'Unpublish this service and remove its page from the website?', 'Service unpublished.', 'eyeOff'],
  archive: ['Archive', 'Archive this service and remove it from the website? You can restore it as a draft.', 'Service archived.', 'archive'],
  restore: ['Restore as draft', '', 'Service restored as a draft.', 'restore'],
}
export const actionsFor = (service) => service.archivedAt ? ['restore'] : service.published ? ['unpublish', 'archive'] : ['archive']

// Runs a status change from a catalogue menu.
export function useServiceActions(onExpired) {
  const [state, save, reset] = useSave(onExpired)
  function run(item, action) {
    const [, confirmation, success] = serviceActions[action]
    if (confirmation && !window.confirm(confirmation)) return
    return save(() => changeAndRefresh(() => adminApi(`/services/${item.id}`, {
      method: 'PUT', data: { action, revision: item.revision },
    }), '/services'), success)
  }
  return [state, run, reset]
}

export function ServiceTile({ item, run, disabled, editRef, children }) {
  const title = (item.draft ?? item).title
  const subCount = subServicesOf(item).length
  const action = item.archivedAt ? 'View' : subCount ? 'Manage' : 'Edit'
  const open = (section = '') => { location.hash = `#services/${item.id}${section}` }
  return <li className="tile">
    <div className="tile-photo"><Photo src={item.coverImageUrl} icon="services" /></div>
    <div className="tile-copy">
      <h3>{title}</h3>
      <p>{categoryOf(item)}{subCount > 0 && <> · <span>{plural(subCount, 'sub-service')}</span></>}</p>
      <div className="tile-status">
        <Badge tone={statusTone(item)}>{statusOf(item)}</Badge>
        {hasDraftChanges(item) && <Badge tone="draft">Draft changes</Badge>}
      </div>
      {children && <div className="reorder">{children}</div>}
    </div>
    <button type="button" className="tile-open" disabled={disabled} ref={editRef} aria-label={`${action} ${title}`} onClick={() => open()} />
    <ActionMenu title={title} disabled={disabled} items={[
      [item.archivedAt ? 'View service' : 'Edit service', item.archivedAt ? 'eye' : 'edit', () => open()],
      !item.archivedAt && ['Sub-services & pricing', 'subServices', () => open('/sub')],
      item.published && !item.archivedAt && ['View live page', 'external', servicePath(item.slug), { external: true }],
      ...actionsFor(item).map((name) => [serviceActions[name][0], serviceActions[name][3], () => run(item, name), { danger: name === 'archive' }]),
    ]} />
  </li>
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
