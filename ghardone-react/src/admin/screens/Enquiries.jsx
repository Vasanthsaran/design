import { useState } from 'react'
import { adminApi } from '../adminApi.js'
import { DateTime, Feedback, Field, Resource, useSave } from '../workspace-ui.jsx'

const enquiryLabels = { NEW: 'New', IN_PROGRESS: 'In progress', CLOSED: 'Closed' }

function Enquiry({ entry, onExpired }) {
  const [state, save] = useSave(onExpired)
  const [shownStatus, setShownStatus] = useState(entry.status)
  return <li className="enquiry">
    <div className="section-heading"><h2>{entry.name}</h2><DateTime value={entry.createdAt} /></div>
    <div className="enquiry-contact">{entry.email && <span>{entry.email}</span>}{entry.phone && <span>{entry.phone}</span>}</div>
    <p>{entry.message}</p>
    <form className="actions" onSubmit={async (event) => {
      event.preventDefault()
      const status = new FormData(event.currentTarget).get('status')
      if (await save(() => adminApi(`/enquiries/${entry.id}`, { method: 'PUT', data: { status } }), 'Enquiry updated.')) setShownStatus(status)
    }}>
      <Field label="Status"><select name="status" defaultValue={shownStatus}>
        {Object.entries(enquiryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <button className="button" disabled={state.busy}>{state.busy ? 'Saving…' : 'Update status'}</button>
    </form>
    <Feedback state={state} />
  </li>
}

export function Enquiries({ onExpired }) {
  return <Resource path="/enquiries" onExpired={onExpired}>{(data) => data.length === 0
    ? <p className="empty">No enquiries yet.</p>
    : <ul className="enquiry-list">{data.map((entry) => <Enquiry key={entry.id} entry={entry} onExpired={onExpired} />)}</ul>}
  </Resource>
}
