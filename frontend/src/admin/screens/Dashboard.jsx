import { AdminIcon, Badge, IconTile, StatStrip } from '../admin-ui.jsx'
import { projectCoverUrl, projectStates, projectStatus } from '../adminFormat.js'
import { Resource } from '../workspace-ui.jsx'
import { EnquiryCard } from './Enquiries.jsx'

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

function RecentEnquiries({ enquiries }) {
  return <section className="stack" aria-labelledby="recent-heading">
    <div className="section-heading"><h2 id="recent-heading">Recent enquiries</h2><a href="#enquiries">View all<AdminIcon name="arrow" /></a></div>
    {enquiries.length === 0 ? <div className="empty">
      <strong>Currently empty</strong>
      <p>New customer enquiries will appear here.</p>
    </div> : <ul className="enquiry-list">
      {enquiries.slice(0, 3).map((entry) => <EnquiryCard key={entry.id} entry={entry} />)}
    </ul>}
  </section>
}

function RecentProjects({ projects, assets }) {
  if (!projects.length) return null
  return <section className="stack" aria-labelledby="recent-projects-heading">
    <div className="section-heading"><h2 id="recent-projects-heading">Recent projects</h2><a href="#projects">View all<AdminIcon name="arrow" /></a></div>
    <ul className="recent-grid">{projects.slice(0, 3).map((item) => {
      const cover = projectCoverUrl(item, assets)
      return <li key={item.id}>
        <a className="recent-card" href="#projects">
          <div className="project-card-photo">{cover ? <img src={cover} alt="" loading="lazy" decoding="async" /> : <AdminIcon name="projects" />}</div>
          <strong>{item.title}</strong>
          <span>{item.category} · <Badge tone={projectStatus(item)}>{projectStates[projectStatus(item)]}</Badge></span>
        </a>
      </li>
    })}</ul>
  </section>
}

export function Dashboard({ onExpired }) {
  return <>
    <Resource path="/services" onExpired={onExpired}>{(services) => (
      <Resource path="/projects" onExpired={onExpired}>{(projects) => (
        <Resource path="/enquiries" onExpired={onExpired}>{(enquiries) => {
          const live = services.filter((service) => service.published && !service.archivedAt).length
          const open = enquiries.filter((entry) => entry.status !== 'CLOSED').length
          const published = projects.filter((item) => projectStatus(item) === 'published').length
          return <>
            <StatStrip items={[
              { icon: 'services', value: String(live).padStart(2, '0'), label: 'Services', hint: 'Active & published' },
              { icon: 'enquiries', value: String(open).padStart(2, '0'), label: 'Enquiries', hint: 'New & in progress' },
              { icon: 'projects', value: String(published).padStart(2, '0'), label: 'Projects', hint: 'Live on website' },
            ]} />
            <section className="action-grid" aria-label="Quick actions">
              <a className="action-card" href="#projects/new">
                <IconTile name="upload" />
                <h2>Upload Project</h2>
                <p>Add a new project with photos, details and scope.</p>
                <span className="go"><AdminIcon name="arrow" /></span>
              </a>
              <a className="action-card dark" href="#services">
                <IconTile name="subServices" />
                <h2>Manage Services</h2>
                <p>Update offerings, sub-services and pricing.</p>
                <span className="go"><AdminIcon name="arrow" /></span>
              </a>
            </section>
            <RecentEnquiries enquiries={enquiries} />
            <ServiceDemand enquiries={enquiries} />
            <Resource path="/media" onExpired={onExpired}>{({ assets }) => <RecentProjects projects={projects} assets={assets} />}</Resource>
          </>
        }}</Resource>
      )}</Resource>
    )}</Resource>
  </>
}
