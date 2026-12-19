import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import ServicePhoto from './ServicePhoto.jsx'
import ServiceEnquiry from './ServiceEnquiry.jsx'
import { subServicePrice } from './subServicePrice.js'
import { prefetchService, serviceUrl, useServiceCatalogue, useServiceDetail } from './useServiceCatalogue.js'
import '../shared/site-theme.css'
import './service-catalogue.css'
import './directory-reset.css'
import './service-detail.css'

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
    <h3 className="project-title">{project.title}</h3>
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

function ServiceDetail({ service, preview, loading, businessName }) {
  const { process = [], faqs = [], relatedServices = [], gallery = [], projects = [], subServices = [] } = service
  const [selectedOption, setSelectedOption] = useState('')
  const [photo, setPhoto] = useState(null)
  const [missing, setMissing] = useState([])
  const photos = gallery.filter(({ imageUrl }) => !missing.includes(imageUrl))

  useEffect(() => {
    // On direct fragment URLs the target may render after the browser looks for it.
    if (!loading && ['#enquire', '#faq'].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    }
  }, [loading])

  return (
    <>
      <header className="detail-hero">
        {service.imageUrl && <ServicePhoto service={service} eager />}
        <div className="detail-hero-copy">
          <p className="detail-eyebrow">What is this service</p>
          <h1 className="section-heading">{service.title}</h1>
          {service.summary && <p className="detail-summary">{service.summary}</p>}
          {service.intro && <p className="detail-intro">{service.intro}</p>}
        </div>
      </header>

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
                <button type="button" className="chip-btn" onClick={() => {
                  setSelectedOption(option.id)
                  document.getElementById('enquire')?.scrollIntoView()
                  document.getElementById('sub-service-choice')?.focus({ preventScroll: true })
                }}>Enquire now <span aria-hidden="true">›</span></button>
              </div>
            </article>)}
          </div>
        </ServiceSection>
      )}

      {service.items?.length > 0 && (
        <ServiceSection title="What’s included" eyebrow="What we provide">
          <ul className="detail-includes">
            {service.items.map((item, index) => <li key={index}><span aria-hidden="true">✓</span>{item}</li>)}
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

      {loading ? <p role="status">Loading service details…</p> : <ServiceEnquiry service={service} preview={preview} businessName={businessName} selectedOption={selectedOption} onSelectOption={setSelectedOption} />}
      {photo && <PhotoPreview photo={photo} close={() => setPhoto(null)} />}
    </>
  )
}

function DetailLayout({ service, status, preview = false, businessName = 'Ghar One', services = [] }) {
  const title = service?.title ?? {
    loading: 'Loading service…',
    missing: 'Service not found',
    error: 'Service temporarily unavailable',
  }[status]

  useEffect(() => {
    document.title = `${title} | ${businessName}`
  }, [title, businessName])

  return (
    <main className="recent service-page" onClick={preview ? (event) => {
      const link = event.target.closest('a')
      if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault()
    } : undefined}>
      <div className="frame">
        <header className="detail-topbar">
          <a className="detail-back" href="/services.html" aria-label="All services">‹</a>
          <div><span>{businessName} Services</span><p>{title}</p></div>
          {service?.faqs?.length > 0 && <a className="detail-faq-link" href="#faq"><span aria-hidden="true">ⓘ</span> FAQ</a>}
        </header>
        {service && <nav className="detail-tabs" aria-label="Browse services">
          {[service, ...services, ...(service.relatedServices ?? [])].filter((item, index, all) => all.findIndex(({ slug }) => slug === item.slug) === index).map((item) =>
            <a key={item.slug} href={serviceUrl(item.slug)} aria-current={item.slug === service.slug ? 'page' : undefined} onPointerEnter={preview ? undefined : prefetchService} onFocus={preview ? undefined : prefetchService}>{item.title}</a>)}
          <a href="/services.html">All services</a>
        </nav>}

        {service ? <ServiceDetail businessName={businessName} key={service.serviceId ?? service.slug} service={service} preview={preview} loading={status === 'loading'} /> : (
          <div className="detail-empty" role="status">
            <h1 className="section-heading">{title}</h1>
            {!preview && status !== 'loading' && <a className="chip-btn" href="/services.html">Browse services</a>}
          </div>
        )}
      </div>
    </main>
  )
}

function ActionIcon({ name }) {
  const paths = {
    call: 'M5 3h4l2 5-3 2a13 13 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2Z',
    chat: 'M4 17 2 22l6-2a10 10 0 1 0-4-3Z M8 7l2 4-1 1a7 7 0 0 0 3 3l1-1 4 2',
    home: 'm3 10 9-7 9 7v11h-6v-7H9v7H3Z',
    services: 'M3 3h7v7H3Z M14 3h7v7h-7Z M3 14h7v7H3Z M14 14h7v7h-7Z',
    enquire: 'M13 5H4v15h15v-9 M10 14l2-5 7-7 3 3-7 7-5 2Z',
    more: 'M4 6h16 M4 12h16 M4 18h16',
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[name]} /></svg>
}

function ServiceActions({ service, business }) {
  const phone = business.contactPhone?.replace(/[^+0-9]/g, '')
  const message = encodeURIComponent(`Hi ${business.businessName}, I'd like to enquire about ${service.title}.`)
  return <aside className="detail-dock" aria-label="Service actions">
    <div className="detail-contact-actions">
      {phone && <>
        <a href={`tel:${phone}`}><ActionIcon name="call" /> Call</a>
        <a className="detail-whatsapp" href={`https://wa.me/${phone.replace(/[^0-9]/g, '')}?text=${message}`}><ActionIcon name="chat" /> WhatsApp</a>
      </>}
      <a className="detail-primary-action" href="#enquire">Enquire now <span aria-hidden="true">→</span></a>
    </div>
    <nav className="detail-bottom-nav" aria-label="Main navigation">
      <a href="/"><ActionIcon name="home" />Home</a>
      <a href="/services.html" aria-current="location"><ActionIcon name="services" />Services</a>
      <a className="detail-bottom-enquire" href="#enquire"><ActionIcon name="enquire" />Enquire</a>
      <a href="#contact"><ActionIcon name="more" />More</a>
    </nav>
  </aside>
}

function ServiceDetailPage() {
  const { service, status } = useServiceDetail(slug?.length <= 120 ? slug : null)
  const business = useBusinessSettings()
  const { services } = useServiceCatalogue()
  return <>
    <DetailLayout service={service} status={status} businessName={business.businessName} services={services} />
    <SiteFooter business={business} />
    {service && status !== 'loading' && <ServiceActions service={service} business={business} />}
  </>
}

const root = createRoot(document.getElementById('root'))
if (window.parent !== window && /^\/service-detail(?:\.html)?\/?$/.test(location.pathname) && new URLSearchParams(location.search).has('preview')) {
  root.render(<DetailLayout status="loading" preview />)
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== window.parent ||
      event.data?.type !== 'service-preview') return
    root.render(<DetailLayout service={event.data.service} preview />)
  })
} else {
  root.render(<ServiceDetailPage />)
}
