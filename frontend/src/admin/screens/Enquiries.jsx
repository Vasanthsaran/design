import { useEffect, useState } from 'react'
import { subServicePrice } from '../../site/services/subServicePrice.js'
import { adminApi } from '../adminApi.js'
import { DateTime, Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'

const enquiryLabels = { NEW: 'New', IN_PROGRESS: 'In progress', CLOSED: 'Closed' }

function Enquiry({ entry, onExpired, hidden }) {
  const [state, save] = useSave(onExpired)
  const [draftStatus, setDraftStatus] = useState(null)
  useEffect(() => {
    if (draftStatus === entry.status) setDraftStatus(null)
  }, [draftStatus, entry.status])
  return <li className="enquiry" hidden={hidden}>
    <div className="section-heading"><h2>{entry.name ?? 'Service enquiry'}</h2><DateTime value={entry.createdAt} /></div>
    <div className="enquiry-contact">{entry.email && <span>{entry.email}</span>}{entry.phone && <span>{entry.phone}</span>}</div>
    <dl className="enquiry-details">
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
    <p>{entry.message}</p>
    <form className="actions" onSubmit={async (event) => {
      event.preventDefault()
      const status = new FormData(event.currentTarget).get('status')
      await save(() => adminApi(`/enquiries/${entry.id}`, { method: 'PUT', data: { status } }), 'Enquiry updated.')
    }}>
      <Field label="Status"><select name="status" value={draftStatus ?? entry.status} onChange={(event) => setDraftStatus(event.target.value)}>
        {Object.entries(enquiryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <button className="button" disabled={state.busy}>{state.busy ? 'Saving…' : 'Update status'}</button>
    </form>
    <Feedback state={state} />
  </li>
}

export function Enquiries({ onExpired, selectedId }) {
  const [filter, setFilter] = useState('')
  const matches = (entry) => !filter || filter === (entry.service?.id ?? 'unspecified')
  return <Resource path="/enquiries" onExpired={onExpired}>{(data) => {
    if (selectedId) {
      const entry = data.find((item) => item.id === selectedId)
      return <>
        <a href="#enquiries">View all enquiries</a>
        {entry ? <ul className="enquiry-list"><Enquiry entry={entry} onExpired={onExpired} /></ul>
          : <p className="empty">This enquiry could not be found.</p>}
      </>
    }
    if (!data.length) return <p className="empty">No enquiries yet.</p>
    const services = new Map(data.flatMap(({ service }) => service ? [[service.id, service.title]] : []))
    return <>
      <Field label="Filter by service">
        <select value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">All services</option>
          {[...services].sort((a, b) => a[1].localeCompare(b[1])).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
          {data.some(({ service }) => !service) && <option value="unspecified">Unspecified service</option>}
        </select>
      </Field>
      {!data.some(matches) && <p className="empty">No enquiries match this service.</p>}
      <ul className="enquiry-list">{data.map((entry) => (
        <Enquiry key={entry.id} entry={entry} hidden={!matches(entry)} onExpired={onExpired} />
      ))}</ul>
    </>
  }}</Resource>
}
