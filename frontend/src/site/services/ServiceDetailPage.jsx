import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useScrollReveal } from '../shared/useScrollReveal.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import ServicePhoto from './ServicePhoto.jsx'
import ServiceEnquiry from './ServiceEnquiry.jsx'
import { subServicePrice } from './subServicePrice.js'
import { prefetchService, serviceUrl, useServiceDetail } from './useServiceCatalogue.js'
import '../shared/site-theme.css'
import './service-catalogue.css'
import './directory-reset.css'
import './service-detail.css'

const slug = location.pathname.match(/^\/services\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)?.[1]

function ServiceSection({ title, children }) {
  const headingId = useId()

  return (
    <section className="detail-section" aria-labelledby={headingId}>
      <h2 id={headingId} className="detail-heading reveal-up" data-reveal>{title}</h2>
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
      sizes={responsive ? '(max-width: 540px) calc(100vw - 32px), (max-width: 760px) 33vw, 22vw' : undefined}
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
    if (!loading && location.hash === '#enquire') {
      document.getElementById('enquire')?.scrollIntoView({ behavior: 'instant' })
    }
  }, [loading])

  return (
    <>
      <header className="detail-hero">
        <div className="detail-hero-copy">
          <h1 className="section-heading">{service.title}</h1>
          {service.summary && <p>{service.summary}</p>}
          {!loading && <a className="chip-btn" href="#enquire">Enquire about this service</a>}
        </div>
        {service.imageUrl && <ServicePhoto service={service} eager />}
      </header>

      {service.intro && (
        <ServiceSection title="Overview">
          <p className="detail-copy">{service.intro}</p>
        </ServiceSection>
      )}

      {service.items?.length > 0 && (
        <ServiceSection title="What’s included">
          <ul className="detail-includes">
            {service.items.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </ServiceSection>
      )}

      {subServices.length > 0 && (
        <ServiceSection title="Service options">
          <div className="detail-sub-services">
            {subServices.map((option) => <article key={option.id} className="detail-sub-service">
              {option.imageUrl && <ServicePhoto service={option} />}
              <h3 className="project-title">{option.title || 'Untitled sub-service'}</h3>
              {option.description && <p>{option.description}</p>}
              <strong className="sub-service-price">{subServicePrice(option)}</strong>
              <button type="button" className="chip-btn" onClick={() => {
                setSelectedOption(option.id)
                document.getElementById('enquire')?.scrollIntoView()
                document.getElementById('sub-service-choice')?.focus({ preventScroll: true })
              }}>Enquire now</button>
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

      {photos.length > 0 && (
        <ServiceSection title="Gallery">
          <div className="detail-media-grid">
            {photos.map((image) => <figure key={image.imageUrl}>
              <PhotoButton photo={image} open={setPhoto} unavailable={() => setMissing((urls) => [...urls, image.imageUrl])} />
              {image.caption && <figcaption>{image.caption}</figcaption>}
            </figure>)}
          </div>
        </ServiceSection>
      )}

      {faqs.length > 0 && (
        <ServiceSection title="Frequently asked questions">
          <div className="detail-faq">
            {faqs.map(([question, answer], index) => (
              <details key={index}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </ServiceSection>
      )}

      {relatedServices.length > 0 && (
        <ServiceSection title="Related services">
          <div className="detail-related">
            {relatedServices.map((item) => (
              <a key={item.serviceId} className="project-card" href={serviceUrl(item.slug)} onPointerEnter={preview ? undefined : prefetchService} onFocus={preview ? undefined : prefetchService}>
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

function DetailLayout({ service, status, preview = false, businessName = 'Ghar One' }) {
  const title = service?.title ?? {
    loading: 'Loading service…',
    missing: 'Service not found',
    error: 'Service temporarily unavailable',
  }[status]

  useScrollReveal(service)

  useEffect(() => {
    document.title = `${title} | ${businessName}`
  }, [title, businessName])

  return (
    <main className="recent service-page" onClick={preview ? (event) => {
      const link = event.target.closest('a')
      if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault()
    } : undefined}>
      <div className="frame">
        <nav className="detail-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            <li><a href="/">Home</a></li>
            <li><a href="/services.html">Services</a></li>
            <li aria-current="page">{title}</li>
          </ol>
        </nav>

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

function ServiceDetailPage() {
  const { service, status } = useServiceDetail(slug?.length <= 120 ? slug : null)
  const business = useBusinessSettings()
  return <>
    <DetailLayout service={service} status={status} businessName={business.businessName} />
    <SiteFooter business={business} />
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
