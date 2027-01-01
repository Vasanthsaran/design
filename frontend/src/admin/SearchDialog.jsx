import { useEffect, useRef, useState } from 'react'
import { AdminIcon, morePages, Photo } from './admin-ui.jsx'
import { projectCover, projectStates, projectStatus } from './adminFormat.js'
import { enquiryStatuses, useResource } from './workspace-ui.jsx'
import { statusOf, subServicesOf } from './screens/service-shared.jsx'

const limit = 6
const screens = [['dashboard', 'Home', 'overview'], ['services', 'Services', 'services'], ['projects', 'Projects', 'projects'], ...morePages]

// Searches the records the workspace has already loaded, so typing makes no requests.
export function SearchDialog({ onExpired, onClose }) {
  const dialog = useRef(null)
  const [search, setSearch] = useState('')
  const services = useResource('/services', onExpired)
  const projects = useResource('/projects', onExpired)
  const enquiries = useResource('/enquiries', onExpired)
  const media = useResource('/media', onExpired)
  useEffect(() => { if (!dialog.current.open) dialog.current.showModal() }, [])

  const query = search.trim().toLowerCase()
  const has = (...values) => values.some((value) => value?.toLowerCase().includes(query))
  const groups = query ? [
    ['Services', (services.data ?? []).filter((item) => has((item.draft ?? item).title, item.category)).map((item) => ({
      key: item.id, href: `#services/${item.id}`, title: (item.draft ?? item).title, note: statusOf(item), photo: { src: item.coverImageUrl }, icon: 'services',
    }))],
    ['Sub-services', (services.data ?? []).filter((item) => !item.archivedAt).flatMap((item) => subServicesOf(item).filter((option) => has(option.title)).map((option) => ({
      key: option.id, href: `#services/${item.id}/sub`, title: option.title, note: (item.draft ?? item).title, icon: 'subServices',
    })))],
    ['Projects', (projects.data ?? []).filter((item) => has(item.title, item.category)).map((item) => ({
      key: item.id, href: `#projects/${item.id}`, title: item.title, note: projectStates[projectStatus(item)], photo: media.loading ? {} : projectCover(item, media.data?.assets), icon: 'projects',
    }))],
    ['Enquiries', (enquiries.data ?? []).filter((item) => has(item.name, item.phone, item.email)).map((item) => ({
      key: item.id, href: `#enquiries/${item.id}`, title: item.name ?? 'Service enquiry', note: enquiryStatuses[item.status] ?? item.status, icon: 'enquiries',
    }))],
    ['Screens', screens.filter(([, label]) => has(label)).map(([key, label, icon]) => ({ key, href: `#${key}`, title: label, icon }))],
  ].filter(([, results]) => results.length) : []
  const sources = [services, projects, enquiries]
  const loading = sources.some((source) => source.loading)
  const failed = sources.filter((source) => source.error)

  return <dialog className="search-dialog" ref={dialog} aria-label="Search the workspace" onClose={onClose}
    onClick={(event) => { if (event.target === dialog.current) dialog.current.close() }}>
    <div className="search-panel">
      <div className="search-bar">
        <label className="search-field">
          <AdminIcon name="search" />
          <input type="search" aria-label="Search the workspace" placeholder="Search services, projects…" autoComplete="off" autoFocus
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <button type="button" className="header-button" aria-label="Close search" onClick={() => dialog.current.close()}><AdminIcon name="close" /></button>
      </div>
      <div className="search-results" aria-live="polite">
        {failed.length > 0 && <div className="load-error"><p className="notice notice-error">Some records could not be loaded, so results may be incomplete.</p>
          <button type="button" className="button" onClick={() => failed.forEach((source) => source.reload())}>Try again</button></div>}
        {!query && <p className="search-hint">Find a service, sub-service, project or enquiry by name.</p>}
        {query && !groups.length && !failed.length && <p className="search-hint">{loading ? 'Loading records…' : `Nothing matches “${search.trim()}”.`}</p>}
        {groups.map(([name, results]) => <section key={name} aria-label={name}>
          <h2>{name}</h2>
          <ul>{results.slice(0, limit).map(({ key, href, title, note, photo, icon }) => <li key={key}>
            <a className="list-row" href={href} onClick={() => dialog.current.close()}>
              <span className="row-thumb">{photo ? <Photo {...photo} icon={icon} /> : <AdminIcon name={icon} />}</span>
              <span className="row-copy"><strong>{title}</strong>{note && <span>{note}</span>}</span>
            </a>
          </li>)}</ul>
          {results.length > limit && <p className="search-hint">{results.length - limit} more. Keep typing to narrow the list.</p>}
        </section>)}
      </div>
    </div>
  </dialog>
}
