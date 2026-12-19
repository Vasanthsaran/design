import { ResourceResult, useResource } from '../workspace-ui.jsx'
import { OverviewIcon } from '../overview-ui.jsx'

const statusLabels = { NEW: 'New', IN_PROGRESS: 'In progress', CLOSED: 'Closed' }
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })

function RecentEnquiries({ enquiries }) {
  return <section className="overview-section" aria-labelledby="recent-heading">
    <div className="overview-section-heading"><h2 id="recent-heading">Recent enquiries</h2><a href="#enquiries">View all</a></div>
    {enquiries.length === 0 ? <div className="overview-card overview-empty">
      <OverviewIcon name="enquiries" />
      <strong>Currently empty</strong>
      <p>New customer enquiries will appear here.</p>
    </div> : <ul className="overview-card overview-recent">
      {enquiries.slice(0, 3).map((entry) => <li key={entry.id}>
        <a href={`#enquiries/${entry.id}`}>
          <div className="overview-enquiry-main">
            <strong>{entry.name || 'Customer enquiry'}</strong>
            <span>{entry.service?.title ?? 'Unspecified service'}</span>
            {entry.location && <span>{entry.location}</span>}
            {entry.budget != null && entry.budget !== '' && <span>Budget {entry.budget}</span>}
            <time dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
          </div>
          <span className={`overview-status status-${entry.status.toLowerCase()}`}>{statusLabels[entry.status] ?? entry.status}</span>
          <OverviewIcon name="chevron" />
        </a>
      </li>)}
    </ul>}
  </section>
}

function ServiceDemand({ enquiries }) {
  const counts = new Map()
  for (const { service } of enquiries) {
    if (!service) continue
    const previous = counts.get(service.id)
    counts.set(service.id, { id: service.id, title: service.title, count: (previous?.count ?? 0) + 1 })
  }
  const demand = [...counts.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
  return <section className="overview-section" aria-labelledby="demand-heading">
    <div className="overview-demand-heading"><h2 id="demand-heading">Service in demand</h2><p>The services customers enquire about the most.</p></div>
    <div className={`overview-card ${demand.length ? 'overview-demand' : 'overview-empty overview-demand-empty'}`}>
      {demand.length ? demand.map(({ id, title, count }) => <div className="overview-demand-item" key={id}>
        <div><span>{title}</span><strong>{count}</strong></div>
        <div className="overview-track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={enquiries.length} aria-valuenow={count}>
          <span style={{ width: `${count / enquiries.length * 100}%` }} />
        </div>
      </div>) : <>
        <OverviewIcon name="demand" />
        <strong>No service demand data yet.</strong>
        <p>Once you receive enquiries, the most requested services will be shown here.</p>
      </>}
    </div>
  </section>
}

export function Dashboard({ onExpired }) {
  const enquiriesResult = useResource('/enquiries', onExpired)
  return <div className="overview">
    <div className="overview-actions">
      <a href="#projects/new"><OverviewIcon name="upload" />Upload Project</a>
      <a href="#services"><OverviewIcon name="services" />Manage Services</a>
    </div>
    <ResourceResult result={enquiriesResult}>{(enquiries) => <>
      <RecentEnquiries enquiries={enquiries} />
      <ServiceDemand enquiries={enquiries} />
    </>}</ResourceResult>
  </div>
}
