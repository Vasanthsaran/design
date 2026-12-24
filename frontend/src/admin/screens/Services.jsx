import { useEffect, useRef, useState } from 'react'
import { adminApi } from '../adminApi.js'
import { AdminIcon, Badge, StatStrip } from '../admin-ui.jsx'
import { Feedback, Resource, useSave } from '../workspace-ui.jsx'
import { ServiceEditor } from './ServiceEditor.jsx'
import { categoryNames, categoryOf, MoveButtons, moved, statusOf, subServicesOf } from './service-shared.jsx'

export function Services({ onExpired, guard, confirmLeave, onHero }) {
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [reordering, setReordering] = useState(false)
  const [order, saveOrder] = useSave(onExpired)
  const focusAfterMove = useRef(null)

  useEffect(() => {
    if (!selected) onHero(null)
  }, [selected, onHero])

  function select(item) {
    setMessage('')
    setSelected(item)
  }

  return (
    <>
      <Feedback state={{ success: message }} />
      <Resource path="/services" onExpired={onExpired}>{(services, reload) => {
        if (selected) return <Resource path="/media" onExpired={onExpired}>{(library) => (
          <ServiceEditor item={selected} services={services} library={library} guard={guard} confirmLeave={confirmLeave}
            onExpired={onExpired} onHero={onHero} close={() => setSelected(null)} onSaved={(success) => {
              setSelected(null)
              setMessage(success)
              reload()
            }} />
        )}</Resource>
        const current = services.filter((service) => !service.archivedAt)
        const archived = services.filter((service) => service.archivedAt)
        const categories = categoryNames(current)
        const effectiveCategory = categories.includes(category) ? category : ''
        const query = search.trim().toLowerCase()
        const matches = (service) => {
          const content = service.draft ?? service
          return (!effectiveCategory || categoryOf(service) === effectiveCategory) &&
            (!query || [content.title, content.summary, categoryOf(service)].some((value) => value?.toLowerCase().includes(query)))
        }
        const visible = current.filter(matches)
        const visibleArchived = archived.filter(matches)
        const previousIds = current.map(({ id }) => id)
        const liveCount = current.filter((service) => service.published).length
        const subServiceCount = current.reduce((total, service) => total + subServicesOf(service).length, 0)
        async function move(index, offset) {
          setMessage('')
          if (await saveOrder(() => adminApi('/services/order', {
            method: 'PUT', data: { previousIds, ids: moved(previousIds, index, offset) },
          }), '')) {
            focusAfterMove.current = previousIds[index]
            setMessage('Service order saved.')
            reload()
          }
        }
        return <section className="stack" aria-label="Service catalogue">
          <StatStrip items={[
            { icon: 'services', value: String(current.length).padStart(2, '0'), label: 'Total services', hint: 'All categories' },
            { icon: 'eye', value: String(liveCount).padStart(2, '0'), label: 'Visible services', hint: 'Showing on app' },
            { icon: 'subServices', value: String(subServiceCount).padStart(2, '0'), label: 'Sub-services', hint: 'Across all services' },
          ]} />
          <div className="stack">
            <label className="search-field">
              <AdminIcon name="search" />
              <span className="visually-hidden">Search services</span>
              <input type="search" aria-label="Search services" placeholder="Search services…" value={search}
                onChange={(event) => { setReordering(false); setSearch(event.target.value) }} />
            </label>
            <div className="chip-row" role="group" aria-label="Filter by category">
              {['', ...categories].map((name) => <button type="button" className="chip" key={name}
                aria-pressed={effectiveCategory === name}
                onClick={() => { setReordering(false); setCategory(name) }}>{name || 'All'}</button>)}
              {current.length > 1 && !query && !effectiveCategory &&
                <button className="chip" type="button" aria-pressed={reordering} disabled={order.busy}
                  onClick={() => setReordering(!reordering)}>{reordering ? 'Done reordering' : 'Reorder'}</button>}
            </div>
          </div>
          <Feedback state={order} />
          {order.error && <button className="button" onClick={() => saveOrder(reload, '')}>Reload list</button>}
          {visible.length ? (
            <ul className="service-grid">{visible.map((item) => (
              <ServiceCard key={item.id} item={item} select={select} disabled={order.busy} editRef={(element) => {
                if (element && focusAfterMove.current === item.id) {
                  focusAfterMove.current = null
                  element.focus()
                }
              }}>
                {reordering && <MoveButtons label={item.draft?.title ?? item.title} index={previousIds.indexOf(item.id)} count={current.length} move={move} disabled={order.busy} />}
              </ServiceCard>
            ))}</ul>
          ) : <p className="empty">{current.length ? 'No services match your search.' : 'No services yet. Add a service to get started.'}</p>}
          <button className="button primary block" disabled={order.busy} onClick={() => select({})}>
            <AdminIcon name="plus" />Add Service
          </button>
          {visibleArchived.length > 0 && <section className="stack" aria-label="Archived services">
            <h2>Archived services</h2>
            <ul className="service-grid">
              {visibleArchived.map((item) => <ServiceCard key={item.id} item={item} select={select} disabled={order.busy} />)}
            </ul>
          </section>}
        </section>
      }}</Resource>
    </>
  )
}

function ServiceCard({ item, select, disabled, editRef, children }) {
  const content = item.draft ?? item
  const title = content.title
  const subCount = subServicesOf(item).length
  const [failedImage, setFailedImage] = useState(null)
  const action = item.archivedAt ? 'View' : subCount ? 'Manage' : 'Edit'
  const tone = item.archivedAt ? 'muted' : item.published ? 'visible' : 'draft'
  return (
    <li className="service-card">
      <div className="service-card-photo">
        {item.coverImageUrl && failedImage !== item.coverImageUrl
          ? <img src={item.coverImageUrl} alt="" loading="lazy" decoding="async" onError={() => setFailedImage(item.coverImageUrl)} />
          : <AdminIcon name="services" />}
        <Badge tone={tone}>{statusOf(item)}</Badge>
      </div>
      <div className="service-card-copy">
        <h2>{title}</h2>
        {content.summary && <p>{content.summary}</p>}
        <div className="meta-row">
          <span><AdminIcon name="services" />{categoryOf(item)}</span>
          <span><AdminIcon name="subServices" />{subCount} {subCount === 1 ? 'sub-service' : 'sub-services'}</span>
        </div>
      </div>
      <div className="service-card-actions">
        {children && <div className="reorder">{children}</div>}
        <button className="button primary block" disabled={disabled} ref={editRef} aria-label={`${action} ${title}`}
          onClick={() => select(item)}><AdminIcon name="edit" />{action}</button>
      </div>
    </li>
  )
}
