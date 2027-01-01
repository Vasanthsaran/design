import { useEffect, useState } from 'react'
import { subServicePrice } from '../../site/services/subServicePrice.js'
import { adminApi } from '../adminApi.js'
import { telHref, whatsappHref } from '../../shared/phoneLinks.js'
import { AdminIcon, Badge, Photo, StatStrip } from '../admin-ui.jsx'
import { DateTime, enquiryStatuses, Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'

const statusTone = { NEW: 'new', IN_PROGRESS: 'progress', CLOSED: 'closed' }

function Contact({ entry }) {
  if (!entry.phone) return null
  return <div className="contact">
    <a className="button" href={telHref(entry.phone)}><AdminIcon name="phone" />Call</a>
    <a className="button" href={whatsappHref(entry.phone)} target="_blank" rel="noreferrer"><AdminIcon name="chat" />WhatsApp</a>
  </div>
}

function EnquiryCard({ entry, cover }) {
  return <li className="enquiry-card">
    <div className="enquiry-card-top">
      <div className="row-thumb"><Photo src={cover} icon="services" /></div>
      <div className="enquiry-card-copy">
        <div className="enquiry-card-meta"><Badge tone={statusTone[entry.status]}>{enquiryStatuses[entry.status] ?? entry.status}</Badge></div>
        <h2>{entry.name ?? 'Service enquiry'}</h2>
        <span className="meta-row"><span><AdminIcon name="services" />{entry.service?.title ?? 'Unspecified service'}</span></span>
        <span className="meta-row"><span><AdminIcon name="calendar" /><DateTime value={entry.createdAt} /></span></span>
      </div>
    </div>
    <p>{entry.message}</p>
    <div className="enquiry-card-actions">
      <a className="button primary block" href={`#enquiries/${entry.id}`}>View<AdminIcon name="arrow" /></a>
      <Contact entry={entry} />
    </div>
  </li>
}

function EnquiryDetail({ entry, onExpired }) {
  const [state, save] = useSave(onExpired)
  const [draftStatus, setDraftStatus] = useState(null)
  useEffect(() => {
    if (draftStatus === entry.status) setDraftStatus(null)
  }, [draftStatus, entry.status])
  return <li className="enquiry-card enquiry-detail">
    <div className="section-heading"><Badge tone={statusTone[entry.status]}>{enquiryStatuses[entry.status] ?? entry.status}</Badge><DateTime value={entry.createdAt} /></div>
    <h2>{entry.name ?? 'Service enquiry'}</h2>
    <Contact entry={entry} />
    <dl className="enquiry-details">
      {entry.email && <div><dt>Email</dt><dd>{entry.email}</dd></div>}
      {entry.phone && <div><dt>Phone</dt><dd>{entry.phone}</dd></div>}
      <div><dt>Service</dt><dd>{entry.service?.title ?? 'Unspecified'}</dd></div>
      {entry.subService && <>
        <div><dt>Sub-service</dt><dd>{entry.subService.title}</dd></div>
        <div><dt>Listed price at enquiry</dt><dd>{subServicePrice(entry.subService)}</dd></div>
      </>}
      {entry.budget != null && entry.budget !== '' && <div><dt>Budget</dt><dd>{entry.budget}</dd></div>}
      {entry.location && <div><dt>Project location</dt><dd>{entry.location}</dd></div>}
      {entry.consentPurpose === 'enquiry_reply' && entry.consentAt && <div>
        <dt>Permission to reply</dt><dd><DateTime value={entry.consentAt} /> (notice {entry.consentNoticeVersion})</dd>
      </div>}
    </dl>
    <p className="enquiry-message">{entry.message}</p>
    <form className="enquiry-status-form" onSubmit={async (event) => {
      event.preventDefault()
      const status = new FormData(event.currentTarget).get('status')
      await save(() => adminApi(`/enquiries/${entry.id}`, { method: 'PUT', data: { status } }), 'Enquiry updated.')
    }}>
      <Field label="Status"><select name="status" value={draftStatus ?? entry.status} onChange={(event) => setDraftStatus(event.target.value)}>
        {Object.entries(enquiryStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <button className="button primary block" disabled={state.busy}>{state.busy ? 'Saving…' : 'Update status'}</button>
    </form>
    <Feedback state={state} />
  </li>
}

function ServiceDemand({ enquiries }) {
  const counts = new Map()
  for (const { service } of enquiries) {
    if (!service) continue
    const previous = counts.get(service.id)
    counts.set(service.id, { id: service.id, title: service.title, count: (previous?.count ?? 0) + 1 })
  }
  const demand = [...counts.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
  return <section className="panel" aria-labelledby="demand-heading">
    <div className="section-heading"><h2 id="demand-heading">Service in demand</h2></div>
    {demand.length ? <div className="demand-list">{demand.map(({ id, title, count }) => (
      <div className="demand-item" key={id}>
        <div><span>{title}</span><span>{count}</span></div>
        <div className="track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={enquiries.length} aria-valuenow={count}>
          <span style={{ width: `${count / enquiries.length * 100}%` }} />
        </div>
      </div>
    ))}</div> : <div className="empty">
      <strong>No service demand data yet.</strong>
      <p>Once you receive enquiries, the most requested services will be shown here.</p>
    </div>}
  </section>
}

export function Enquiries({ onExpired, selectedId }) {
  const [filter, setFilter] = useState('')
  const matches = (entry) => !filter || filter === (entry.service?.id ?? 'unspecified')
  return <Resource path="/enquiries" onExpired={onExpired}>{(data) => {
    if (selectedId) {
      const entry = data.find((item) => item.id === selectedId)
      return <section className="stack">
        <a href="#enquiries" className="back-button"><AdminIcon name="back" />All enquiries</a>
        {entry ? <ul className="enquiry-list"><EnquiryDetail entry={entry} onExpired={onExpired} /></ul>
          : <p className="empty">This enquiry could not be found.</p>}
      </section>
    }
    if (!data.length) return <p className="empty">No enquiries yet.</p>
    const services = new Map(data.flatMap(({ service }) => service ? [[service.id, service.title]] : []))
    const counts = Object.fromEntries(Object.keys(enquiryStatuses).map((status) => [status, data.filter((entry) => entry.status === status).length]))
    return <>
      <StatStrip items={[
        { icon: 'enquiries', value: String(counts.NEW).padStart(2, '0'), label: 'New' },
        { icon: 'clock', value: String(counts.IN_PROGRESS).padStart(2, '0'), label: 'In progress' },
        { icon: 'check', value: String(counts.CLOSED).padStart(2, '0'), label: 'Closed' },
      ]} />
      <Field label="Filter by service">
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All services</option>
          {[...services].sort((a, b) => a[1].localeCompare(b[1])).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          {data.some(({ service }) => !service) && <option value="unspecified">Unspecified service</option>}
        </select>
      </Field>
      {!data.some(matches) && <p className="empty">No enquiries match this service.</p>}
      <ServiceCovers onExpired={onExpired}>{(covers) => (
        <ul className="enquiry-list">{data.filter(matches).map((entry) => (
          <EnquiryCard key={entry.id} entry={entry} cover={covers.get(entry.service?.id)} />
        ))}</ul>
      )}</ServiceCovers>
      <ServiceDemand enquiries={data} />
    </>
  }}</Resource>
}

// Service thumbnails come from the cached service list.
function ServiceCovers({ onExpired, children }) {
  return <Resource path="/services" onExpired={onExpired}>{(services) => children(new Map(
    services.map((service) => [service.id, service.coverImageUrl]).filter(([, url]) => url),
  ))}</Resource>
}
