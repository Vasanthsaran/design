import { useState } from 'react'
import { subServicePrice } from '../../site/services/subServicePrice.js'
import { AdminIcon, Badge, Photo } from '../admin-ui.jsx'
import { plural } from '../adminFormat.js'
import { Resource } from '../workspace-ui.jsx'
import { statusOf, statusTone, subServicesOf } from './service-shared.jsx'

// Every sub-service and its price, grouped by service. Editing stays in the service editor, which saves them together.
export function SubServiceIndex({ onExpired }) {
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  return <Resource path="/services" onExpired={onExpired}>{(services) => {
    const groups = services.filter((service) => !service.archivedAt).map((service) => {
      const title = (service.draft ?? service).title
      const all = subServicesOf(service)
      const named = title.toLowerCase().includes(query)
      return { service, title, all, shown: !query || named ? all : all.filter((option) => option.title.toLowerCase().includes(query)), named }
    }).filter(({ shown, named }) => !query || named || shown.length)
    return <section className="stack" aria-label="Sub-services by service">
      <label className="search-field">
        <AdminIcon name="search" />
        <input type="search" aria-label="Search sub-services" placeholder="Search sub-services…" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      {groups.length === 0 && <p className="empty">{query ? 'No sub-services match your search.' : 'No services yet. Add a service first.'}</p>}
      <ul className="stack">{groups.map(({ service, title, all, shown }) => {
        const priced = all.filter((option) => option.priceType !== 'REQUEST' && option.pricePaise != null).length
        return <li className="price-group" key={service.id}>
          <details open={Boolean(query)} key={String(Boolean(query))}>
            <summary className="list-row">
              <span className="row-thumb"><Photo src={service.coverImageUrl} icon="services" /></span>
              <span className="row-copy"><strong>{title}</strong>
                <span>{plural(all.length, 'sub-service')}{all.length > 0 && ` · ${priced ? `${priced} priced` : 'prices on request'}`}</span></span>
              {!service.published && <Badge tone={statusTone(service)}>{statusOf(service)}</Badge>}
              <AdminIcon name="down" />
            </summary>
            {shown.length > 0 && <ul className="price-list">{shown.map((option) => <li key={option.id}>
              <span>{option.title}</span><span>{subServicePrice(option)}</span>
            </li>)}</ul>}
            <a className="button block" href={`#services/${service.id}/sub`} aria-label={`Edit sub-services and prices for ${title}`}><AdminIcon name="edit" />Edit sub-services and prices</a>
          </details>
        </li>
      })}</ul>
    </section>
  }}</Resource>
}
