import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { prefetchProject, projectUrl, useProjectDetail, validProjectList } from './projectData.js'
import ServicePhoto from '../services/ServicePhoto.jsx'
import { ServiceBrand } from '../services/ServiceIcons.jsx'
import { prefetchService, serviceUrl } from '../services/useServiceCatalogue.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import { usePublicData } from '../shared/publicCache.js'
import '../shared/site-theme.css'
import '../services/service-catalogue.css'
import '../services/directory-reset.css'
import '../services/service-detail.css'
import '../services/premium-directory.css'
import './project-pages.css'

function ProjectLayout({ business, detail = false, children }) {
  return <>
    <main className={`recent ${detail ? 'service-page' : 'services-directory'} project-page`} id="top">
      <div className="frame">
        <header className="detail-topbar">
          <a className="detail-back" href={detail ? '/projects.html' : '/'} aria-label={detail ? 'All projects' : 'Back to home'}>‹</a>
          <ServiceBrand businessName={business.businessName} />
        </header>
        {children}
      </div>
    </main>
    <SiteFooter business={business} responsive />
    <StickyEstimateBar business={business} />
  </>
}

function ProjectDirectory() {
  const business = useBusinessSettings()
  const { data: projects = [], status } = usePublicData('/projects', validProjectList)
  const message = status === 'loading' ? 'Loading projects…' : status === 'error' ? 'Projects are temporarily unavailable.' : !projects.length ? 'No projects are currently published.' : ''

  return <ProjectLayout business={business}>
    <div className="directory-heading"><h1>Our Projects</h1><p>Explore our construction and interior design work.</p></div>
    {message && <p role="status">{message}</p>}
    <div className="premium-directory-grid">
      {projects.map((project) => <a key={project.id} className="premium-directory-card" href={projectUrl(project.slug)} onPointerEnter={prefetchProject} onFocus={prefetchProject}>
        {project.photo && <ServicePhoto service={project.photo} />}
        <div className="directory-card-copy"><p>{project.category}</p><h2>{project.title}</h2><span>View project <span aria-hidden="true">→</span></span></div>
      </a>)}
    </div>
  </ProjectLayout>
}

function ProjectDetailPage() {
  const slug = location.pathname.match(/^\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)?.[1]
  const { data: project, status } = useProjectDetail(slug?.length <= 120 ? slug : null)
  const business = useBusinessSettings()
  const title = project?.title ?? (status === 'loading' ? 'Loading project…' : status === 'error' ? 'Project temporarily unavailable' : 'Project not found')

  useEffect(() => { document.title = `${title} | ${business.businessName}` }, [title, business.businessName])

  return <ProjectLayout business={business} detail>
    {project ? <>
      <header className={`detail-hero${project.photo ? '' : ' detail-hero--text'}`}>
        {project.photo && <ServicePhoto service={project.photo} eager />}
        <div className="detail-hero-copy"><h1 className="section-heading">{project.title}</h1></div>
      </header>
      <section className="detail-section project-overview">
        <h2 className="detail-heading">Project overview</h2>
        <p className="project-category">{project.category}</p>
        {project.description && <p className="detail-copy">{project.description}</p>}
      </section>
      {project.relatedServices?.length > 0 && <section className="detail-section">
        <h2 className="detail-heading">Related services</h2>
        <div className="detail-related">
          {project.relatedServices.map((service) => <a key={service.serviceId} className={`project-card${service.imageUrl ? '' : ' detail-related-text'}`} href={serviceUrl(service.slug)} onFocus={prefetchService} onPointerEnter={prefetchService}>
            {service.imageUrl && <ServicePhoto service={service} />}
            <h3 className="project-title">{service.title}</h3>
            {service.summary && <p className="project-loc">{service.summary}</p>}
          </a>)}
        </div>
      </section>}
      <div className="project-actions"><a className="chip-btn" href="/contact.html">Discuss your project</a><a href="/projects.html">Browse all projects →</a></div>
    </> : <div className="detail-empty" role="status">
      <h1 className="section-heading">{title}</h1>
      {status !== 'loading' && <a className="chip-btn" href="/projects.html">Browse projects</a>}
    </div>}
  </ProjectLayout>
}

const directory = /^\/projects(?:\.html|\/)?$/.test(location.pathname)
createRoot(document.getElementById('root')).render(directory ? <ProjectDirectory /> : <ProjectDetailPage />)
