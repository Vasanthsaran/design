import { Resource } from '../workspace-ui.jsx'

const statusLabels = { NEW: 'New', IN_PROGRESS: 'In review', CLOSED: 'Closed' }
const day = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

function when(value) {
  const days = Math.round((new Date(value).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5)
  const text = days > -7 ? day.format(days, 'day') : new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
  return text[0].toUpperCase() + text.slice(1)
}

const Chevron = () => <svg className="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>

export function Dashboard({ onExpired }) {
  return (
    <Resource path="/dashboard" onExpired={onExpired}>
      {(data) => (
        <div className="overview">
          <section className="hero-count" aria-label="New estimate requests">
            <strong>{data.newEnquiries}</strong>
            <span>New estimate requests</span>
            <a className="button light" href="#enquiries">Review requests</a>
          </section>
          <section aria-labelledby="recent-heading">
            <div className="section-heading"><h2 id="recent-heading">Recent enquiries</h2><a href="#enquiries">View all</a></div>
            <Resource path="/enquiries" onExpired={onExpired}>
              {(enquiries) => enquiries.length === 0
                ? <p className="muted">No enquiries yet.</p>
                : <ul className="recent-list">{enquiries.slice(0, 3).map((entry) => (
                  <li key={entry.id}><a href="#enquiries">
                    <strong>{entry.service?.title ?? 'Service enquiry'}</strong>
                    <span className={'pill' + (entry.status === 'NEW' ? ' new' : '')}>{statusLabels[entry.status]}</span>
                    <time dateTime={entry.createdAt}>{when(entry.createdAt)}</time>
                    <Chevron />
                  </a></li>
                ))}</ul>}
            </Resource>
          </section>
          <section aria-labelledby="content-heading">
            <div className="section-heading"><h2 id="content-heading">Website content</h2></div>
            <div className="content-cards">
              <a href="#services">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" /></svg>
                <strong>Services</strong><span>Manage listings</span>
              </a>
              <a href="#projects">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="16.5" cy="9" r="1.2" /><path d="m3 17 5-5 4 4 3-3 6 5" /></svg>
                <strong>Projects</strong><span>{data.publishedProjects ? `${data.publishedProjects} published` : 'Not yet published'}</span>
              </a>
            </div>
          </section>
        </div>
      )}
    </Resource>
  )
}
