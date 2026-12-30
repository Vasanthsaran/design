import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import RetryNotice from '../shared/RetryNotice.jsx'
import { catalogueStatus, serviceUrl, useServiceCatalogue } from './useServiceCatalogue.js'
import { prefetchService } from './servicePagePrefetch.js'
import ServicePhoto from './ServicePhoto.jsx'
import { ServiceIcon, serviceIcon } from './ServiceIcons.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import DetailTopbar from '../shared/DetailTopbar.jsx'
import './premium-directory.css'
import './service-card-loading.css'
import { openServiceCard } from './serviceCardNavigation.js'
import { useInstantService } from './instantService.js'

function ServiceDirectory() {
  const { services, status, retry } = useServiceCatalogue()
  const business = useBusinessSettings()
  const message = catalogueStatus(services, status)
  const initialHash = useRef(location.hash.slice(1))
  const { service: opened, DetailPage, open } = useInstantService(services)

  useEffect(() => {
    // The target may appear after the API response renders.
    if (!initialHash.current || location.hash.slice(1) !== initialHash.current) return
    const target = document.getElementById(initialHash.current)
    if (!target) return
    initialHash.current = ''
    target.scrollIntoView()
  }, [services])

  return (<>
    {/* Kept in place while a service is open, so going back shows the same list at once. */}
    <main className={opened ? undefined : 'recent services-directory'} id={opened ? undefined : 'top'} hidden={Boolean(opened)}>
      <div className="frame">
        <DetailTopbar businessName={business.businessName} />
        <div className="directory-heading"><h1>Our Services</h1><p>Construction, design and interiors for your space.</p></div>
        {status === 'error' ? <RetryNotice message="Services are temporarily unavailable. Check your connection, then try again." onRetry={retry} /> : message && <p role="status">{message}</p>}
        <nav className="detail-tabs" aria-label="Services">
          {services.map((s) => <a key={s.serviceId} href={`#${s.slug}`}><ServiceIcon name={serviceIcon(s.slug)} />{s.title}</a>)}
        </nav>
        <div className="premium-directory-grid">
          {services.map((s) => <a key={s.serviceId} id={s.slug} className="premium-directory-card" href={serviceUrl(s.slug)} onClick={(event) => { if (!open(event, s)) openServiceCard(event) }} onPointerEnter={prefetchService} onFocus={prefetchService}>
            <ServicePhoto service={s} />
            <div className="directory-card-copy"><ServiceIcon name={serviceIcon(s.slug)} /><h2>{s.title}</h2><p>{s.summary}</p><span>Explore service <span aria-hidden="true">→</span></span></div>
          </a>)}
        </div>
      </div>
    </main>
    {opened ? <DetailPage key={opened.slug} slug={opened.slug} summary={opened} /> : <>
      <SiteFooter business={business} responsive />
      <StickyEstimateBar business={business} />
    </>}
  </>)
}

createRoot(document.getElementById('root')).render(<ServiceDirectory />)
