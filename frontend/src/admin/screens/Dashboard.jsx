import { AdminIcon, Badge, Photo } from '../admin-ui.jsx'
import { projectCover, projectStates, projectStatus } from '../adminFormat.js'
import { Feedback, Resource, Skeleton, useResource } from '../workspace-ui.jsx'
import { ServiceTile, useServiceActions } from './service-shared.jsx'

const shownServices = 4
const shownProjects = 4

function SectionHeading({ id, title, href, label }) {
  return <div className="section-heading">
    <h2 id={id}>{title}</h2>
    <a href={href} aria-label={label}>View All<AdminIcon name="chevron" /></a>
  </div>
}

function ServicesSection({ onExpired }) {
  const [state, run] = useServiceActions(onExpired)
  return <section className="stack" aria-labelledby="home-services">
    <SectionHeading id="home-services" title="Services" href="#services" label="View all services" />
    <Feedback state={state} />
    <Resource path="/services" onExpired={onExpired} fallback={<Skeleton className="tile-grid tile-grid-home skeleton-tiles" count={shownServices} label="Loading services…" />}>{(services) => {
      const current = services.filter((service) => !service.archivedAt).slice(0, shownServices)
      return current.length
        ? <ul className="tile-grid tile-grid-home">{current.map((item) => <ServiceTile key={item.id} item={item} run={run} disabled={state.busy} />)}</ul>
        : <p className="empty">No services yet. Add a service to get started.</p>
    }}</Resource>
  </section>
}

function ProjectsSection({ onExpired }) {
  const media = useResource('/media', onExpired)
  return <section className="stack" aria-labelledby="home-projects">
    <SectionHeading id="home-projects" title="Recent Projects" href="#projects" label="View all projects" />
    <Resource path="/projects" onExpired={onExpired} fallback={<Skeleton className="row-list skeleton-rows" count={3} label="Loading projects…" />}>{(projects) => {
      const recent = [...projects].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, shownProjects)
      return recent.length ? <ul className="row-list">{recent.map((item) => {
        const status = projectStatus(item)
        return <li key={item.id}><a className="list-row" href={`#projects/${item.id}`}>
          <span className="row-thumb">{media.loading ? null : <Photo {...projectCover(item, media.data?.assets)} icon="projects" />}</span>
          <span className="row-copy"><strong>{item.title}</strong><span>{item.category}</span></span>
          <Badge tone={status}>{projectStates[status]}</Badge>
        </a></li>
      })}</ul> : <p className="empty">No projects yet. Add a project to get started.</p>
    }}</Resource>
  </section>
}

export function Dashboard({ onExpired }) {
  return <>
    <section className="quick-actions" aria-label="Quick actions">
      <a className="button primary" href="#projects/new"><AdminIcon name="plus" />Add Project</a>
      <a className="button" href="#services/new"><AdminIcon name="plus" />Add Service</a>
    </section>
    <ServicesSection onExpired={onExpired} />
    <ProjectsSection onExpired={onExpired} />
  </>
}
