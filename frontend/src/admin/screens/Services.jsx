import { useCallback, useEffect, useRef, useState } from 'react'
import { adminApi } from '../adminApi.js'
import { AdminIcon, StatStrip } from '../admin-ui.jsx'
import { Feedback, Resource, useOpened, useSave } from '../workspace-ui.jsx'
import { ServiceEditor } from './ServiceEditor.jsx'
import { categoryNames, categoryOf, MoveButtons, moved, ServiceTile, subServicesOf, useServiceActions } from './service-shared.jsx'

const newService = {}

function OpenService({ id, services, ...props }) {
  const item = useOpened(id, services)
  if (id !== 'new' && !item) return <div className="empty"><p>This service could not be found.</p><a href="#services">All services</a></div>
  return <ServiceEditor item={item ?? newService} services={services} {...props} />
}

export function Services({ onExpired, target, openSub, leaveTo, guard, confirmLeave, onHero }) {
  const [message, setMessage] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [reordering, setReordering] = useState(false)
  const [order, saveOrder] = useSave(onExpired)
  const [change, runAction, resetAction] = useServiceActions(onExpired)
  const focusAfterMove = useRef(null)
  const close = useCallback(() => leaveTo('services'), [leaveTo])

  useEffect(() => {
    if (target) {
      setMessage('')
      resetAction()
    } else onHero(null)
  }, [target, onHero, resetAction])

  function run(item, action) {
    setMessage('')
    return runAction(item, action)
  }

  return (
    <>
      <Feedback state={{ success: message }} />
      <Resource path="/services" onExpired={onExpired}>{(services, reload) => {
        if (target) return <Resource path="/media" onExpired={onExpired}>{(library) => (
          <OpenService key={`${target}/${openSub}`} id={target} services={services} library={library} guard={guard} confirmLeave={confirmLeave}
            initialView={openSub ? 'sub' : 'details'} onExpired={onExpired} onHero={onHero} close={close} onSaved={(success) => {
              close()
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
          resetAction()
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
            { icon: 'services', value: String(current.length).padStart(2, '0'), label: 'Total services' },
            { icon: 'eye', value: String(liveCount).padStart(2, '0'), label: 'Published' },
            { icon: 'subServices', value: String(subServiceCount).padStart(2, '0'), label: 'Sub-services' },
          ]} />
          <div className="toolbar">
            <button type="button" className="button primary add-button" disabled={order.busy} onClick={() => { location.hash = '#services/new' }}>
              <AdminIcon name="plus" />Add Service
            </button>
            <label className="search-field">
              <AdminIcon name="search" />
              <input type="search" aria-label="Search services" placeholder="Search services…" value={search}
                onChange={(event) => { setReordering(false); setSearch(event.target.value) }} />
            </label>
          </div>
          <div className="chip-row" role="group" aria-label="Filter by category">
            {['', ...categories].map((name) => <button type="button" className="chip" key={name}
              aria-pressed={effectiveCategory === name}
              onClick={() => { setReordering(false); setCategory(name) }}>{name || 'All'}</button>)}
            {current.length > 1 && !query && !effectiveCategory &&
              <button className="chip" type="button" aria-pressed={reordering} disabled={order.busy}
                onClick={() => setReordering(!reordering)}>{reordering ? 'Done reordering' : 'Reorder'}</button>}
          </div>
          <Feedback state={order} />
          {order.error && <button type="button" className="button" onClick={() => saveOrder(reload, '')}>Reload list</button>}
          <Feedback state={change} />
          {visible.length ? (
            <ul className="tile-grid">{visible.map((item) => (
              <ServiceTile key={item.id} item={item} run={run} disabled={order.busy || change.busy} editRef={(element) => {
                if (element && focusAfterMove.current === item.id) {
                  focusAfterMove.current = null
                  element.focus()
                }
              }}>
                {reordering && <MoveButtons label={item.draft?.title ?? item.title} index={previousIds.indexOf(item.id)} count={current.length} move={move} disabled={order.busy} />}
              </ServiceTile>
            ))}</ul>
          ) : <p className="empty">{current.length ? 'No services match your search.' : 'No services yet. Add a service to get started.'}</p>}
          {visibleArchived.length > 0 && <section className="stack" aria-label="Archived services">
            <h2>Archived services</h2>
            <ul className="tile-grid tile-grid-archived">
              {visibleArchived.map((item) => <ServiceTile key={item.id} item={item} run={run} disabled={order.busy || change.busy} />)}
            </ul>
          </section>}
        </section>
      }}</Resource>
    </>
  )
}
