import { useEffect, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import ServiceEnquiry from '../services/ServiceEnquiry.jsx'
import ServicePhoto from '../services/ServicePhoto.jsx'
import { catalogueStatus, serviceUrl, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import { useScrollReveal } from '../shared/useScrollReveal.js'
import '../shared/site-theme.css'
import '../services/service-catalogue.css'
import './home-page.css'
import './home-editorial.css'

const navLinks = ['Services', 'About', 'Contact']
function HomePage() {
  const { services, status } = useServiceCatalogue()
  const message = catalogueStatus(services, status)
  const business = useBusinessSettings()
  const previousAnchorTops = useRef({})

  useLayoutEffect(() => {
    // Keep the jump in view when the catalogue pushes the target down.
    for (const id of ['discuss-project', 'contact']) {
      const anchor = document.getElementById(id)
      const top = anchor.getBoundingClientRect().top
      const previousTop = previousAnchorTops.current[id]
      previousAnchorTops.current[id] = top + window.scrollY
      const wasVisible = previousTop >= window.scrollY && previousTop - window.scrollY < window.innerHeight
      if (location.hash === `#${id}` && wasVisible && (top < 0 || top >= window.innerHeight)) {
        anchor.scrollIntoView()
      }
    }
  }, [status, business])

  useEffect(() => {
    // the target did not exist when the browser first looked for the #hash
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])

  useScrollReveal()

  return (
    <>
      <header className="editorial-hero" id="top">
        <picture className="editorial-hero-photo">
          <source media="(max-width: 650px)" srcSet="/editorial-hero-mobile.webp" />
          <img src="/editorial-hero.webp" alt="" width="1600" height="1066" fetchPriority="high" />
        </picture>
        <nav className="editorial-nav editorial-frame" aria-label="Primary">
          <a href="#top" className="editorial-wordmark">{business.businessName}</a>
          <ul className="editorial-nav-links">
            {navLinks.map((label) => (
              <li key={label}><a href={`#${label.toLowerCase()}`}>{label}</a></li>
            ))}
          </ul>
        </nav>
        <div className="editorial-hero-inner editorial-frame">
          <div className="editorial-hero-copy">
            <p className="editorial-kicker">Residential &amp; commercial</p>
            <h1>Construction &amp; Interiors</h1>
            <p className="editorial-hero-description">Planning, building and finishing, all in one place.</p>
            <div className="editorial-actions">
              <a className="editorial-button editorial-button--primary" href="#discuss-project">
                Discuss Your Project <span aria-hidden="true">→</span>
              </a>
              <a className="editorial-button editorial-button--secondary" href="#services">Explore Services</a>
            </div>
          </div>
        </div>
      </header>

      <main>
        <section className="band recent home-services" id="services" aria-labelledby="services-heading">
          <div className="frame">
            <h2 className="section-heading" id="services-heading">Our <em>Services</em></h2>
            {message && <p role="status">{message}</p>}
            <div className="recent-grid" aria-busy={status === 'loading'}>
              {services.map((service) => (
                <a key={service.serviceId} href={serviceUrl(service.slug)} className="project-card">
                  <ServicePhoto service={service} />
                  <div className="home-service-caption">
                    <h3 className="home-service-title">
                      <span>{service.title}</span>
                      <span className="home-service-arrow" aria-hidden="true">↗</span>
                    </h3>
                    <p>{service.summary}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="editorial-about" id="about" aria-labelledby="about-heading">
          <div className="editorial-frame editorial-about-inner">
            <div>
              <p className="editorial-kicker">About Ghar One</p>
              <h2 id="about-heading">One place for the work your space needs.</h2>
              <p>Ghar One brings home services together for residential and commercial projects, from planning and design through construction, interiors, renovation, and maintenance.</p>
            </div>
            <img src="/service-photos/interior-designs.webp" alt="" width="768" height="512" loading="lazy" decoding="async" />
          </div>
        </section>

        <ServiceEnquiry services={services} catalogueMessage={message} />
      </main>

      <SiteFooter business={business} reveal />
    </>
  )
}

createRoot(document.getElementById('root')).render(<HomePage />)
