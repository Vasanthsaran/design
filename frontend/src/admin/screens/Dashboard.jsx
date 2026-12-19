import { ResourceResult, useResource } from '../workspace-ui.jsx'
import { OverviewIcon } from '../overview-ui.jsx'

const statusLabels = { NEW: 'New', IN_PROGRESS: 'In progress', CLOSED: 'Closed' }
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })

function Metrics({ data, enquiries }) {
  const metrics = [
    ['Open enquiries', enquiries.filter((entry) => entry.status !== 'CLOSED').length, 'assignment'],
    ['Estimates sent', data.estimatesSent ?? 0, 'quote', data.estimatesSent == null ? 'Not tracked' : null],
    ['Active sites', data.activeSites ?? 0, 'construction', data.activeSites == null ? 'Not tracked' : null],
    ['Services', data.activeServices + data.hiddenServices, 'services'],
  ]
  return <section className="overview-metrics" aria-label="Key metrics">
    {metrics.map(([label, count, icon, note]) => <article className="overview-card overview-metric" key={label}>
      <div><h2>{label}</h2><OverviewIcon name={icon} /></div>
      <div><strong>{count}</strong>{note && <small>{note}</small>}</div>
    </article>)}
  </section>
}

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
    <h2 id="demand-heading">Service demand</h2>
    <div className="overview-card overview-demand">
      {demand.length ? demand.map(({ id, title, count }) => <div className="overview-demand-item" key={id}>
        <div><span>{title}</span><strong>{count}</strong></div>
        <div className="overview-track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={enquiries.length} aria-valuenow={count}>
          <span style={{ width: `${count / enquiries.length * 100}%` }} />
        </div>
      </div>) : <p>No service demand data yet.</p>}
    </div>
  </section>
}

export function Dashboard({ onExpired }) {
  const dashboard = useResource('/dashboard', onExpired)
  const enquiriesResult = useResource('/enquiries', onExpired)
  return <div className="overview">
    <div className="overview-actions">
      <a href="#projects/new">Upload Project</a>
      <a href="#services">Manage Services</a>
    </div>
    <ResourceResult result={dashboard}>{(data) =>
      <ResourceResult result={enquiriesResult}>{(enquiries) => <>
        <Metrics data={data} enquiries={enquiries} />
        <RecentEnquiries enquiries={enquiries} />
        <ServiceDemand enquiries={enquiries} />
      </>}</ResourceResult>
    }</ResourceResult>
  </div>
}
