import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import SiteFooter from '../shared/SiteFooter.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import RelatedServiceCard from './RelatedServiceCard.jsx'
import ServicePhoto from './ServicePhoto.jsx'
import { ServiceIcon, serviceIcon, itemIcon } from './ServiceIcons.jsx'
import SubServiceBrowser from './SubServiceBrowser.jsx'
import { confirmService, refreshCatalogue, serviceUrl, useServiceCatalogue, useServiceDetail } from './useServiceCatalogue.js'
import { prefetchService } from './servicePagePrefetch.js'
import { prefetchProject, projectUrl } from '../projects/projectData.js'
import DetailTopbar from '../shared/DetailTopbar.jsx'
import { serviceTitle } from '../../../../shared/seo-text.js'
import { additionalOfferings } from './offeringCoverage.js'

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

function ServiceDetail({ service, preview, loading, confirming, fromCard, tabs }) {
  const { process = [], faqs = [], relatedServices = [], gallery = [], projects = [], subServices = [], subCategories = [] } = service
  const [photo, setPhoto] = useState(null)
  const [missing, setMissing] = useState([])
  const photos = gallery.filter(({ imageUrl }) => !missing.includes(imageUrl))
  // Which offerings are additional depends on the options, which a list entry does not carry.
  const additional = confirming ? [] : additionalOfferings(service)

  useEffect(() => {
    // On direct fragment URLs the target may render after the browser looks for it.
    if (!loading && location.hash === '#faq') {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }
  }, [loading])

  return (
    <>
      <header className={`detail-hero${service.imageUrl ? '' : ' detail-hero--text'}`}>
        {service.imageUrl && <ServicePhoto service={service} eager fromCard={fromCard} />}
        <div className="detail-hero-copy">
          <h1 className="section-heading" tabIndex={-1}>{service.title}</h1>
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
          <SubServiceBrowser service={service} subServices={subServices} subCategories={subCategories} />
        </ServiceSection>
      )}

      {additional.length > 0 && (
        <ServiceSection title="Additional Services">
          <ul className="detail-additional">
            {additional.map((item) => <li key={item}><ServiceIcon name={itemIcon(item, service.slug)} />{item}</li>)}
          </ul>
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
            {relatedServices.map((item) => <RelatedServiceCard key={item.serviceId} service={item} preview={preview} />)}
          </div>
        </ServiceSection>
      )}

      {loading && <p role="status" className={confirming ? 'detail-confirming' : undefined}>Loading service details…</p>}
      {photo && <PhotoPreview photo={photo} close={() => setPhoto(null)} />}
    </>
  )
}

export function DetailLayout({ service, status, retry, confirming = false, fromCard = false, preview = false, businessName = 'Ghar One', services = [] }) {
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
    // Same title formula as the server-rendered page, so crawlers see one title whether or not they run scripts.
    document.title = service ? serviceTitle(service.title, businessName) : `${title} | ${businessName}`
  }, [service?.title, title, businessName])

  return (
    <main className="recent service-page" id="top" onClick={preview ? (event) => {
      const link = event.target.closest('a')
      if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault()
    } : undefined}>
      <div className="frame">
        <DetailTopbar businessName={businessName} href="/services.html" label="All services">
          {service?.faqs?.length > 0 && <a className="detail-faq-link" href="#faq"><span aria-hidden="true">ⓘ</span> FAQ</a>}
        </DetailTopbar>
        {service ? <ServiceDetail key={service.serviceId ?? service.slug} service={service} preview={preview} loading={status === 'loading'} confirming={confirming} fromCard={fromCard} tabs={<nav className="detail-tabs" aria-label="Browse services">
          {[...uniqueServices.values()].map((item) =>
            <a key={item.slug} href={serviceUrl(item.slug)} aria-current={item.slug === service.slug ? 'page' : undefined} onPointerEnter={preview ? undefined : prefetchService} onFocus={preview ? undefined : prefetchService}><ServiceIcon name={serviceIcon(item.slug)} />{item.title}</a>)}
          <a href="/services.html">All services ›</a>
        </nav>} /> : (
          <div className="detail-empty" role="status">
            <h1 className="section-heading" tabIndex={-1}>{title}</h1>
            {status === 'error' && <p>This service could not be loaded. Check your connection, then try again.</p>}
            {status === 'error' && !preview && <button type="button" className="chip-btn" onClick={retry}>Try again</button>}
            {!preview && status !== 'loading' && <a className="chip-btn" href="/services.html">Browse services</a>}
          </div>
        )}
      </div>
    </main>
  )
}

// Following a link leaves this page running until the next one arrives, so a reload then would cancel the visitor's choice.
const LEAVING_MS = 20_000

// A service opened from a list entry is confirmed with the server before its options, prices or estimate link appear.
function useConfirmation(slug, needed) {
  const [state, setState] = useState(needed ? 'checking' : 'published')
  useEffect(() => {
    if (!needed) return
    let left = false
    let followedAt = -Infinity
    let timer
    function onClick(event) {
      const link = event.target.closest?.('a[href]')
      if (link && !event.defaultPrevented && !link.target && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        /^https?:$/.test(link.protocol) && link.href.split('#')[0] !== location.href.split('#')[0]) followedAt = performance.now()
    }
    function loadNormalPage() {
      if (left) return
      const wait = followedAt + LEAVING_MS - performance.now()
      if (wait > 0) timer = setTimeout(loadNormalPage, wait)
      else location.reload()
    }
    function confirm() {
      confirmService(slug).then(() => { if (!left) setState('published') }, (error) => {
        if (left) return
        // The stored data was dropped while this was in flight, for example by an owner's change in another tab.
        if (error.name === 'AbortError') return confirm()
        if (error.status !== 404) return loadNormalPage()
        setState('missing')
        refreshCatalogue()
      })
    }
    window.addEventListener('click', onClick)
    confirm()
    return () => {
      left = true
      clearTimeout(timer)
      window.removeEventListener('click', onClick)
    }
  }, [slug, needed])
  return state
}

// `summary` is the list entry of a service opened without loading its page. It is shown until the detail arrives.
export default function ServiceDetailPage({ slug, summary }) {
  const confirmation = useConfirmation(slug, Boolean(summary))
  const detail = useServiceDetail(confirmation === 'published' ? slug : null)
  const business = useBusinessSettings()
  const { services } = useServiceCatalogue()
  const confirming = Boolean(summary) && (confirmation === 'checking' || detail.status === 'loading')
  const service = confirming ? summary : detail.service
  const status = confirming ? 'loading' : detail.status

  useEffect(() => {
    if (summary) document.querySelector('.service-page h1')?.focus({ preventScroll: true })
  }, [summary, confirmation === 'missing'])

  return <>
    <DetailLayout service={service} status={status} retry={detail.retry} confirming={confirming} fromCard={Boolean(summary)} businessName={business.businessName} services={services} />
    <SiteFooter business={business} responsive />
    <StickyEstimateBar business={business} serviceSlug={confirming ? undefined : service?.slug ?? (status === 'loading' ? slug : undefined)} />
  </>
}

export function ServicePagePreview({ service, services = [] }) {
  const business = useBusinessSettings()
  return <>
    <DetailLayout service={service} services={services} businessName={business.businessName} preview />
    <StickyEstimateBar business={business} serviceSlug={service.slug} preview />
  </>
}
