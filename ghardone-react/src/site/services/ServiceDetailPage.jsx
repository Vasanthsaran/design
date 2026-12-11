import { useEffect, useId } from 'react'
import { createRoot } from 'react-dom/client'
import { useScrollReveal } from '../shared/useScrollReveal.js'
import ServicePhoto from './ServicePhoto.jsx'
import { serviceUrl, useServiceDetail } from './useServiceCatalogue.js'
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

function ServiceDetail({ service }) {
  const { process = [], faqs = [], relatedServices = [] } = service

  useEffect(() => {
    // On direct fragment URLs the target may render after the browser looks for it.
    if (location.hash === '#enquire') {
      document.getElementById('enquire')?.scrollIntoView({ behavior: 'instant' })
    }
  }, [])

  return (
    <>
      <header className="detail-hero">
        <div className="detail-hero-copy">
          <h1 className="section-heading">{service.title}</h1>
          {service.summary && <p>{service.summary}</p>}
          <a className="chip-btn" href="#enquire">Enquire about this service</a>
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
            {service.items.map((item) => <li key={item}>{item}</li>)}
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
              <a key={item.serviceId} className="project-card" href={serviceUrl(item.slug)}>
                {item.imageUrl && <ServicePhoto service={item} />}
                <h3 className="project-title">{item.title}</h3>
                {item.summary && <p className="project-loc">{item.summary}</p>}
              </a>
            ))}
          </div>
        </ServiceSection>
      )}

      <section className="detail-enquiry" id="enquire" aria-labelledby="enquiry-heading">
        <div>
          <h2 className="detail-heading" id="enquiry-heading">Discuss your project</h2>
          <p>Share what you need and where the work will take place.</p>
        </div>
        <a className="chip-btn" href="/#contact">Contact us</a>
      </section>
    </>
  )
}

function ServiceDetailPage() {
  const { service, status } = useServiceDetail(slug?.length <= 120 ? slug : null)
  const title = service?.title ?? {
    loading: 'Loading service…',
    missing: 'Service not found',
    error: 'Service temporarily unavailable',
  }[status]

  useScrollReveal(service)

  useEffect(() => {
    document.title = `${title} | Ghar One`
  }, [title])

  return (
    <main className="recent service-page">
      <div className="frame">
        <nav className="detail-breadcrumbs" aria-label="Breadcrumb">
          <ol>
            <li><a href="/">Home</a></li>
            <li><a href="/services.html">Services</a></li>
            <li aria-current="page">{title}</li>
          </ol>
        </nav>

        {service ? <ServiceDetail service={service} /> : (
          <div className="detail-empty" role="status">
            <h1 className="section-heading">{title}</h1>
            {status !== 'loading' && <a className="chip-btn" href="/services.html">Browse services</a>}
          </div>
        )}
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<ServiceDetailPage />)
