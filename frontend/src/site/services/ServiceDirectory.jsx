import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { catalogueStatus, prefetchService, serviceUrl, useServiceCatalogue } from './useServiceCatalogue.js'
import ServicePhoto from './ServicePhoto.jsx'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import '../shared/site-theme.css'
import './service-catalogue.css'
import './directory-reset.css'

function ServiceDirectory() {
  const { services, status } = useServiceCatalogue()
  const business = useBusinessSettings()
  const message = catalogueStatus(services, status)
  const initialHash = useRef(location.hash.slice(1))

  useEffect(() => {
    // The target may appear after the API response renders.
    if (!initialHash.current || location.hash.slice(1) !== initialHash.current) return
    const target = document.getElementById(initialHash.current)
    if (!target) return
    initialHash.current = ''
    target.scrollIntoView()
  }, [services])

  return (<>
    <main className="recent services-directory">
      <div className="frame">
        <div className="section-row">
          <h1 className="section-heading">Our <em>Services</em></h1>
          <a href="/#services" className="chip-btn">Back to {business.businessName}</a>
        </div>
        <div className="section-rule" aria-hidden="true" />

        {message && <p role="status">{message}</p>}
        <nav aria-label="Services">
          {services.map((s) => <a key={s.serviceId} className="project-title" href={serviceUrl(s.slug)} onPointerEnter={prefetchService} onFocus={prefetchService}>{s.title}</a>)}
        </nav>

        {services.map((s) => (
          <section key={s.serviceId} className="service-details" id={s.slug}>
            <ServicePhoto service={s} />
            <div>
              <h2><a href={serviceUrl(s.slug)} onPointerEnter={prefetchService} onFocus={prefetchService}>{s.title}</a></h2>
              <p>{s.intro}</p>
              <ul>{s.items.map((item, index) => <li key={index}>{item}</li>)}</ul>
            </div>
          </section>
        ))}
      </div>
    </main>
    <SiteFooter business={business} />
  </>)
}

createRoot(document.getElementById('root')).render(<ServiceDirectory />)
