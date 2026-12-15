import { useEffect, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import ServicePhoto from '../services/ServicePhoto.jsx'
import { catalogueStatus, serviceUrl, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import { useScrollReveal } from '../shared/useScrollReveal.js'
import '../shared/site-theme.css'
import '../services/service-catalogue.css'
import './home-page.css'

const navLinks = ['Services', 'About', 'Contact']
const heroBenefits = [
  ['quality', 'Quality Craftsmanship'],
  ['solutions', 'End-to-End Solutions'],
  ['materials', 'Premium Materials'],
]

function HomePage() {
  const { services, status } = useServiceCatalogue()
  const message = catalogueStatus(services, status)
  const business = useBusinessSettings()
  const previousContactTop = useRef(null)

  useLayoutEffect(() => {
    const contact = document.getElementById('contact')
    const top = contact.getBoundingClientRect().top
    const previousTop = previousContactTop.current
    previousContactTop.current = top + window.scrollY

    // Keep the jump in view when the catalogue pushes a previously visible footer down.
    const wasVisible = previousTop !== null && previousTop - window.scrollY < window.innerHeight
      && previousTop >= window.scrollY
    if (location.hash === '#contact' && wasVisible && (top < 0 || top >= window.innerHeight)) {
      contact.scrollIntoView()
    }
  }, [status, business])

  useEffect(() => {
    // double frame so the start state is painted before the hero transition
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.hero').classList.add('is-loaded')))

    // the target did not exist when the browser first looked for the #hash
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])

  useScrollReveal()

  return (
    <>
      <header className="band hero" id="top">
        <nav className="site-nav" aria-label="Primary">
          <a href="#top" className="brand">{business.businessName}</a>
          <ul className="nav-links">
            {navLinks.map((label) => (
              <li key={label}><a href={`#${label.toLowerCase()}`} className="nav-link">{label}</a></li>
            ))}
          </ul>
          <button className="mobile-menu-button" type="button" popoverTarget="mobile-menu">Menu</button>
          <ul className="mobile-menu" id="mobile-menu" popover="auto">
            {navLinks.map((label) => (
              <li key={label}>
                <a href={`#${label.toLowerCase()}`} onClick={(event) => event.currentTarget.closest('[popover]').hidePopover()}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div className="site-nav-rule" aria-hidden="true" />
        </nav>

        <div className="hero-content">
          <div className="hero-stage">
            <div className="hero-copy">
              <h1 className="hero-headline">
                <span className="desktop-copy">Beautiful Spaces.<br /> Exceptional Craftsmanship.</span>
                <span className="mobile-copy">Construction<br /> &amp; Interiors</span>
              </h1>
              <p className="desktop-copy">
                All your <span className="hero-tagline-home">home&nbsp;</span>
                <svg className="hero-tagline-icon" aria-hidden="true" viewBox="0 0 24 24">
                  <use href="/home-hero-icons.svg#home" />
                </svg>{' '}
                works in one place.
              </p>
              <p className="mobile-copy">Planning, building and finishing, all in one place.</p>
              <div className="hero-actions">
                <a className="hero-button hero-button--primary" href="#contact">Discuss Your Project</a>
              </div>
            </div>
            <div className="hero-media">
              <img src="/home-hero.webp" alt="" width="1536" height="1024" fetchPriority="high" />
            </div>
          </div>
          <ul className="hero-benefits">
            {heroBenefits.map(([icon, label]) => (
              <li key={icon}>
                <svg aria-hidden="true" viewBox="0 0 32 32"><use href={`/home-hero-icons.svg#${icon}`} /></svg>
                <span>{label}</span>
              </li>
            ))}
          </ul>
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

        <section className="band studio-band" id="about" aria-labelledby="about-heading" data-reveal>
          <h2 className="section-label-row" id="about-heading">About</h2>
          <p className="studio-statement">
            Ghar One brings home services together for residential and commercial projects, from planning and design through construction, interiors, renovation, and maintenance.
          </p>
        </section>
      </main>

      <SiteFooter business={business} reveal />
    </>
  )
}

createRoot(document.getElementById('root')).render(<HomePage />)
