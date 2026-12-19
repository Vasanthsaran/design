import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { catalogueStatus, prefetchService, serviceUrl, useServiceCatalogue } from './useServiceCatalogue.js'
import ServicePhoto from './ServicePhoto.jsx'
import { ServiceBrand, ServiceIcon, serviceIcon } from './ServiceIcons.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import '../shared/site-theme.css'
import './service-catalogue.css'
import './directory-reset.css'
import './service-detail.css'
import './premium-directory.css'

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
    <main className="recent services-directory" id="top">
      <div className="frame">
        <header className="detail-topbar">
          <a className="detail-back" href="/#services" aria-label="Back to home">‹</a>
          <ServiceBrand businessName={business.businessName} />
        </header>
        <div className="directory-heading"><h1>Our Services</h1><p>Construction, design and interiors for your space.</p></div>
        {message && <p role="status">{message}</p>}
        <nav className="detail-tabs" aria-label="Services">
          {services.map((s) => <a key={s.serviceId} href={`#${s.slug}`}><ServiceIcon name={serviceIcon(s.slug)} />{s.title}</a>)}
        </nav>
        <div className="premium-directory-grid">
          {services.map((s) => <a key={s.serviceId} id={s.slug} className="premium-directory-card" href={serviceUrl(s.slug)} onPointerEnter={prefetchService} onFocus={prefetchService}>
            <ServicePhoto service={s} />
            <div className="directory-card-copy"><ServiceIcon name={serviceIcon(s.slug)} /><h2>{s.title}</h2><p>{s.summary}</p><span>Explore service <span aria-hidden="true">→</span></span></div>
          </a>)}
        </div>
      </div>
    </main>
    <SiteFooter business={business} responsive />
    <StickyEstimateBar business={business} />
  </>)
}

createRoot(document.getElementById('root')).render(<ServiceDirectory />)
