import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import ServicePhoto from '../services/ServicePhoto.jsx'
import { catalogueStatus, serviceUrl, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import { useScrollReveal } from '../shared/useScrollReveal.js'
import { ProjectProcess, RecentWork, useRecentProjects } from './HomeProjectSections.jsx'
import '../shared/site-theme.css'
import '../services/service-catalogue.css'
import './home-page.css'
import './home-editorial.css'
import './home-project-sections.css'

const navLinks = ['Services', 'About', 'Contact']
const empty = []
const steps = [
  { title: 'Share your project', description: 'Tell us what you’d like to do and a little about the space.' },
  { title: 'Review the scope and estimate', description: 'Go over the proposed work and estimated costs.' },
  { title: 'Agree on the next steps', description: 'Decide how to proceed and what happens next.' },
]

export default function HomePage({ projects = empty, projectSteps = steps }) {
  const { services, status } = useServiceCatalogue()
  const message = catalogueStatus(services, status)
  const business = useBusinessSettings()
  const previousAnchorTops = useRef({})
  const recentProjects = useRecentProjects(projects)
  const [menuOpen, setMenuOpen] = useState(false)

  useLayoutEffect(() => {
    // Keep the jump in view when content above the target changes height.
    for (const id of ['contact']) {
      const anchor = document.getElementById(id)
      const top = anchor.getBoundingClientRect().top
      const previousTop = previousAnchorTops.current[id]
      previousAnchorTops.current[id] = top + window.scrollY
      const wasVisible = previousTop >= window.scrollY && previousTop - window.scrollY < window.innerHeight
      if (location.hash === `#${id}` && wasVisible && (top < 0 || top >= window.innerHeight)) {
        anchor.scrollIntoView()
      }
    }
  }, [status, business, recentProjects, projectSteps])

  useEffect(() => {
    // the target did not exist when the browser first looked for the #hash
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])

  useScrollReveal(services)

  return (
    <>
      <header className="editorial-hero" id="top">
        <picture className="editorial-hero-photo">
          <source media="(max-width: 650px)" srcSet="/editorial-hero-home-mobile.webp" />
          <img src="/editorial-hero.webp" alt="" width="1600" height="1066" fetchPriority="high" />
        </picture>
        <nav className="editorial-nav editorial-frame" aria-label="Primary">
          <a href="#top" className="editorial-wordmark"><span className="editorial-wordmark-g">{business.businessName.slice(0, 1)}</span>{business.businessName.slice(1)}</a>
          <button type="button" className="editorial-menu-button" aria-expanded={menuOpen} aria-controls="editorial-nav-links"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>
            <span aria-hidden="true" />
          </button>
          <ul className="editorial-nav-links" id="editorial-nav-links" data-open={menuOpen}>
            {navLinks.map((label) => (
              <li key={label}><a href={`#${label.toLowerCase()}`} onClick={() => setMenuOpen(false)}>{label}</a></li>
            ))}
          </ul>
        </nav>
        <div className="editorial-hero-inner editorial-frame">
          <div className="editorial-hero-copy">
            <p className="editorial-kicker">All your 🏠 works at one place.</p>
            <h1>Beautiful Spaces. Exceptional Craftsmanship.</h1>
            <p className="editorial-hero-description">Construction &amp; interiors</p>
            <div className="editorial-actions">
              <a className="editorial-button editorial-button--primary" href="#services">
                Explore services <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </div>
      </header>

      <main>
        <RecentWork projects={recentProjects} />
        <section className="band recent home-services" id="services" aria-labelledby="services-heading">
          <div className="frame">
            <h2 className="section-heading" id="services-heading">Our <em>Services</em></h2>
            {message && <p role="status">{message}</p>}
            <div className="recent-grid" aria-busy={status === 'loading'}>
              {services.map((service) => (
                <a key={service.serviceId} href={serviceUrl(service.slug)} className="project-card reveal-card" data-reveal>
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

        <ProjectProcess steps={projectSteps} />
        <section className="editorial-about" id="about" aria-labelledby="about-heading">
          <div className="editorial-frame editorial-about-inner">
            <div>
              <p className="editorial-kicker">About Ghar One</p>
              <h2 id="about-heading">One place for the work your space needs.</h2>
              <p>Ghar One is an online company that brings all your home services together at affordable prices. We provide end-to-end solutions for residential and commercial projects, from planning and design through construction, interiors, renovation, and maintenance.</p>
            </div>
            <img src="/service-photos/interior-designs.webp" alt="" width="768" height="512" loading="lazy" decoding="async" />
          </div>
        </section>

        <section className="home-planning" aria-labelledby="home-planning-heading">
          <h2 id="home-planning-heading">Planning to build or renovate?</h2>
          <p>Tell us about your plot, floor plan, or the space you want to change.</p>
          <a className="editorial-button editorial-button--primary" href="/contact.html">Book a site visit</a>
        </section>
      </main>

      <SiteFooter business={business} reveal homepage hasRecentWork={recentProjects.length > 0} />
      <StickyEstimateBar phone={business.contactPhone} businessName={business.businessName} loading={business.contactLoading} />
    </>
  )
}
