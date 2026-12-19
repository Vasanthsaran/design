import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SiteFooter from '../shared/SiteFooter.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import ServicePhoto from './ServicePhoto.jsx'
import { ServiceBrand, ServiceIcon, serviceIcon, itemIcon } from './ServiceIcons.jsx'
import { subServicePrice } from './subServicePrice.js'
import { prefetchService, serviceUrl, useServiceCatalogue, useServiceDetail } from './useServiceCatalogue.js'
import { prefetchProject, projectUrl } from '../projects/projectData.js'
import '../shared/site-theme.css'
import './service-catalogue.css'
import './directory-reset.css'
import './service-detail.css'

const offeringHeadings = { 'construction-works': 'Our Construction Services', 'interior-designs': 'Our Interior Services', 'doors-and-windows': 'What We Install', electrical: 'What We Install', plumbing: 'What We Handle', 'fabrication-works': 'What We Fabricate', 'plans-and-design': 'Our Planning Services', 'services-and-material-supply': 'What We Supply' }
const offeringHeading = (slug) => offeringHeadings[slug] ?? 'What’s Included'
const benefits = {
  'construction-works': ['Quality Work', 'Durable Materials', 'Timely Delivery'],
  'interior-designs': ['Custom Design', 'Quality Materials', 'End-to-End Support'],
  'doors-and-windows': ['Durable & Secure', 'Premium Finish', 'Careful Installation'],
  'paint-works': ['Clean Work', 'Quality Paints', 'Lasting Finish'],
  'fabrication-works': ['Strong & Durable', 'Safe & Reliable', 'Custom Fit'],
  electrical: ['Safe & Compliant', 'Quality Materials', 'Reliable Work'],
  plumbing: ['Expert Service', 'Quality Fittings', 'Durable & Reliable'],
  'tiles-and-granites': ['Quality Materials', 'Premium Finish', 'Careful Selection'],
  'plans-and-design': ['Right Planning', 'Clear Layouts', 'Smooth Execution'],
  'services-and-material-supply': ['Quality Materials', 'Reliable Support', 'Timely Delivery'],
}

const serviceIllustrations = new Set([
  'construction-works', 'interior-designs', 'doors-and-windows', 'paint-works',
  'fabrication-works', 'electrical', 'plumbing', 'plans-and-design', 'services-and-material-supply',
])

const slug = location.pathname.match(/^\/services\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)?.[1]

function ServiceSection({ title, children, id, eyebrow }) {
  const headingId = useId()

  return (
    <section className="detail-section" id={id} aria-labelledby={headingId}>
      {eyebrow && <p className="detail-eyebrow">{eyebrow}</p>}
      <h2 id={headingId} className="detail-heading">{title}</h2>
      <div>{children}</div>
    </section>
  )
}

function PhotoButton({ photo, open, unavailable }) {
  const { imageUrl: src, alt } = photo
  const responsive = src.startsWith('/api/media/')
  return <button type="button" className="photo-box detail-photo-button" aria-label={`Enlarge image: ${alt}`} onClick={() => open({ ...photo, src })}>
    <img src={responsive ? src + '?width=480' : src} alt={alt} loading="lazy" decoding="async"
      srcSet={responsive ? `${src}?width=480 480w, ${src}?width=960 960w` : undefined}
      sizes={responsive ? '(max-width: 760px) 48vw, 540px' : undefined}
      onError={unavailable} />
  </button>
}

function ProjectCard({ project, open }) {
  const [failedUrl, setFailedUrl] = useState(null)
  return <article>
    {project.photo && project.photo.imageUrl !== failedUrl && <PhotoButton photo={project.photo} open={open} unavailable={() => setFailedUrl(project.photo.imageUrl)} />}
    <h3 className="project-title">{project.slug ? <a href={projectUrl(project.slug)} onFocus={prefetchProject} onPointerEnter={prefetchProject}>{project.title}</a> : project.title}</h3>
    <p className="project-loc">{project.category}</p>
    {project.description && <p className="detail-copy">{project.description}</p>}
  </article>
}

function PhotoPreview({ photo, close }) {
  const dialog = useRef(null)
  const [missing, setMissing] = useState(false)
  useLayoutEffect(() => { dialog.current.showModal() }, [])

  return <dialog ref={dialog} className="detail-photo-preview" aria-label="Image preview" onClose={close}>
    <div className="detail-photo-viewer">
      <button className="chip-btn" type="button" onClick={() => dialog.current.close()}>Close image</button>
      {missing ? <p role="status">This image is unavailable.</p> : (
        <figure>
          <img src={photo.src} alt={photo.alt} onError={() => setMissing(true)} />
          {photo.caption && <figcaption>{photo.caption}</figcaption>}
        </figure>
      )}
    </div>
  </dialog>
}

function ServiceDetail({ service, preview, loading, tabs }) {
  const { process = [], faqs = [], relatedServices = [], gallery = [], projects = [], subServices = [] } = service
  const [photo, setPhoto] = useState(null)
  const [missing, setMissing] = useState([])
  const photos = gallery.filter(({ imageUrl }) => !missing.includes(imageUrl))

  useEffect(() => {
    // On direct fragment URLs the target may render after the browser looks for it.
    if (!loading && location.hash === '#faq') {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }
  }, [loading])

  return (
    <>
      <header className={`detail-hero${service.imageUrl ? '' : ' detail-hero--text'}`}>
        {service.imageUrl && <ServicePhoto service={service} eager />}
        <div className="detail-hero-copy">
          <h1 className="section-heading">{service.title}</h1>
        </div>
      </header>
      {tabs}
      {(service.intro || service.summary) && <section className="detail-about">
        <h2 className="detail-heading">About this Service</h2>
        <p>{service.intro || service.summary}</p>
        <div className="detail-about-art" aria-hidden="true">
          {serviceIllustrations.has(service.slug) ? (
            <img src={`/service-illustrations/${service.slug}.webp`} alt="" loading="lazy" decoding="async" />
          ) : (
            <><ServiceIcon name="home" /><ServiceIcon name={serviceIcon(service.slug)} /></>
          )}
        </div>
      </section>}
      {service.items?.length > 0 && (
        <ServiceSection title={offeringHeading(service.slug)}>
          <ul className="detail-includes">
            {service.items.map((item, index) => <li key={index}><ServiceIcon name={itemIcon(item, service.slug)} />{item}</li>)}
          </ul>
        </ServiceSection>
      )}
      <div className="detail-benefits"><ServiceIcon name="shield" />{(benefits[service.slug] ?? ['Quality Work', 'Reliable Support', 'Careful Planning']).map((label) => <span key={label}>{label}</span>)}</div>

      {photos.length > 0 && (
        <div className="detail-media-grid detail-gallery" aria-label="Service gallery">
          {photos.map((image) => <figure key={image.imageUrl}>
            <PhotoButton photo={image} open={setPhoto} unavailable={() => setMissing((urls) => [...urls, image.imageUrl])} />
            {image.caption && <figcaption>{image.caption}</figcaption>}
          </figure>)}
        </div>
      )}

      {subServices.length > 0 && (
        <ServiceSection title="Service options" eyebrow="Sub-services">
          <div className="detail-sub-services">
            {subServices.map((option) => <article key={option.id} className="detail-sub-service">
              {option.imageUrl && <ServicePhoto service={option} />}
              <div className="detail-option-copy">
                <h3 className="project-title">{option.title || 'Untitled sub-service'}</h3>
                {option.description && <p>{option.description}</p>}
                <strong className="sub-service-price">{subServicePrice(option)}</strong>
                <a className="chip-btn" href={`/contact.html?${new URLSearchParams({ service: service.slug, subServiceId: option.id, option: option.title })}#enquire`}>Enquire now <span aria-hidden="true">›</span></a>
              </div>
            </article>)}
          </div>
        </ServiceSection>
      )}

      {process.length > 0 && (
        <ServiceSection title="Design & execution process">
          <ol className="detail-process">
            {process.map(([title, description], index) => (
              <li key={index}>
                <h3 className="project-title">{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </ServiceSection>
      )}

      {projects.length > 0 && (
        <ServiceSection title="Completed projects">
          <div className="detail-media-grid">
            {projects.map((project) => <ProjectCard key={project.id} project={project} open={setPhoto} />)}
          </div>
        </ServiceSection>
      )}

      {faqs.length > 0 && (
        <ServiceSection id="faq" title="Frequently asked questions">
          <div className="detail-faq">
            {faqs.map(([question, answer], index) => (
              <details key={index} open={index === 0}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </ServiceSection>
      )}

      {relatedServices.length > 0 && (
        <ServiceSection title="Often paired with">
          <div className="detail-related">
            {relatedServices.map((item) => (
              <a key={item.serviceId} className={`project-card${item.imageUrl ? '' : ' detail-related-text'}`} href={serviceUrl(item.slug)} onPointerEnter={preview ? undefined : prefetchService} onFocus={preview ? undefined : prefetchService}>
                {item.imageUrl && <ServicePhoto service={item} />}
                <h3 className="project-title">{item.title}</h3>
                {item.summary && <p className="project-loc">{item.summary}</p>}
              </a>
            ))}
          </div>
        </ServiceSection>
      )}

      {loading && <p role="status">Loading service details…</p>}
      {photo && <PhotoPreview photo={photo} close={() => setPhoto(null)} />}
    </>
  )
}

function DetailLayout({ service, status, preview = false, businessName = 'Ghar One', services = [] }) {
  const uniqueServices = service ? new Map() : null
  if (uniqueServices) {
    for (const item of [service, ...services, ...(service.relatedServices ?? [])]) {
      if (!uniqueServices.has(item.slug)) uniqueServices.set(item.slug, item)
    }
  }
  const title = service?.title ?? {
    loading: 'Loading service…',
    missing: 'Service not found',
    error: 'Service temporarily unavailable',
  }[status]

  useEffect(() => {
    document.title = `${title} | ${businessName}`
  }, [title, businessName])

  return (
    <main className="recent service-page" id="top" onClick={preview ? (event) => {
      const link = event.target.closest('a')
      if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault()
    } : undefined}>
      <div className="frame">
        <header className="detail-topbar">
          <a className="detail-back" href="/services.html" aria-label="All services">‹</a>
          <ServiceBrand businessName={businessName} />
          {service?.faqs?.length > 0 && <a className="detail-faq-link" href="#faq"><span aria-hidden="true">ⓘ</span> FAQ</a>}
        </header>
        {service ? <ServiceDetail key={service.serviceId ?? service.slug} service={service} preview={preview} loading={status === 'loading'} tabs={<nav className="detail-tabs" aria-label="Browse services">
          {[...uniqueServices.values()].map((item) =>
            <a key={item.slug} href={serviceUrl(item.slug)} aria-current={item.slug === service.slug ? 'page' : undefined} onPointerEnter={preview ? undefined : prefetchService} onFocus={preview ? undefined : prefetchService}><ServiceIcon name={serviceIcon(item.slug)} />{item.title}</a>)}
          <a href="/services.html">All services ›</a>
        </nav>} /> : (
          <div className="detail-empty" role="status">
            <h1 className="section-heading">{title}</h1>
            {!preview && status !== 'loading' && <a className="chip-btn" href="/services.html">Browse services</a>}
          </div>
        )}
      </div>
    </main>
  )
}

function ServiceDetailPage() {
  const requestedSlug = slug?.length <= 120 ? slug : null
  const { service, status } = useServiceDetail(requestedSlug)
  const business = useBusinessSettings()
  const { services } = useServiceCatalogue()
  return <>
    <DetailLayout service={service} status={status} businessName={business.businessName} services={services} />
    <SiteFooter business={business} responsive />
    <StickyEstimateBar business={business} serviceSlug={service?.slug ?? (status === 'loading' ? requestedSlug : undefined)} />
  </>
}

function ServicePagePreview({ service, services = [] }) {
  const business = useBusinessSettings()
  return <>
    <DetailLayout service={service} services={services} businessName={business.businessName} preview />
    <StickyEstimateBar business={business} serviceSlug={service.slug} preview />
  </>
}

const root = createRoot(document.getElementById('root'))
if (window.parent !== window && /^\/service-detail(?:\.html)?\/?$/.test(location.pathname) && new URLSearchParams(location.search).has('preview')) {
  root.render(<DetailLayout status="loading" preview />)
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== window.parent ||
      event.data?.type !== 'service-preview') return
    root.render(<ServicePagePreview service={event.data.service} services={event.data.services} />)
  })
} else {
  root.render(<ServiceDetailPage />)
}
