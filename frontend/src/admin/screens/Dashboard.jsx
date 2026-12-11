import { DateTime, Resource } from '../workspace-ui.jsx'

const groups = [
  {
    title: 'Projects', link: 'projects', metrics: [
      ['totalProjects', 'Total projects'], ['publishedProjects', 'Published projects'],
      ['draftProjects', 'Draft projects'], ['upcomingProjects', 'Upcoming projects'],
    ],
  },
  { title: 'Services', link: 'services', metrics: [['activeServices', 'Active services'], ['hiddenServices', 'Draft services'], ['archivedServices', 'Archived services']] },
  { title: 'Enquiries', link: 'enquiries', metrics: [['newEnquiries', 'New enquiries']] },
]

const number = new Intl.NumberFormat()

export function Dashboard({ onExpired }) {
  return (
    <Resource path="/dashboard" onExpired={onExpired}>
      {(data) => (
        <div className="overview">
          <div className="count-groups">
            {groups.map(({ title, link, metrics }) => (
              <section className="count-section" key={link} aria-labelledby={link + '-summary'}>
                <div className="section-heading">
                  <h2 id={link + '-summary'}>{title}</h2>
                  <a href={`#${link}`}>View {title.toLowerCase()}</a>
                </div>
                <dl className="metrics">
                  {metrics.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{number.format(data[key])}</dd></div>)}
                </dl>
              </section>
            ))}
          </div>
          <section className="activity" aria-labelledby="activity-heading">
            <div className="section-heading"><h2 id="activity-heading">Recent activity</h2></div>
            {data.recentActivity.length === 0
              ? <p className="muted">No activity yet. Workspace changes will appear here.</p>
              : <ul className="activity-list">{data.recentActivity.map((event) => (
                <li key={event.id}>
                  <strong>{event.action}</strong>
                  <span>{event.subject}</span>
                  <DateTime value={event.createdAt} />
                </li>
              ))}</ul>}
          </section>
        </div>
      )}
    </Resource>
  )
}
