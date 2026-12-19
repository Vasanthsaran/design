import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import ServicePhoto from '../services/ServicePhoto.jsx'
import { catalogueStatus, prefetchService, serviceUrl, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import { usePublicData } from '../shared/publicCache.js'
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
  { title: 'Consultation', description: 'Share your requirements, budget and details about your space.' },
  { title: 'Planning and estimate', description: 'Review the proposed work, designs, materials and estimated costs.' },
  { title: 'Execution', description: 'Once we agree on the plan, our team carries out the work.' },
  { title: 'Completion and handover', description: 'Review the finished work together and complete the handover.' },
]

export default function HomePage({ projects, projectSteps = steps }) {
  const { services, status } = useServiceCatalogue()
  const message = catalogueStatus(services, status)
  const business = useBusinessSettings()
  const previousAnchorTops = useRef({})
  const { data: publishedProjects = empty } = usePublicData(projects == null ? '/projects' : null, Array.isArray)
  const recentProjects = useRecentProjects(projects ?? publishedProjects)
  const [menuOpen, setMenuOpen] = useState(false)
  const [heroImageLoaded, setHeroImageLoaded] = useState(false)

  useLayoutEffect(() => {
    // Keep the jump in view when content above the target changes height.
    for (const id of ['contact']) {
      const anchor = document.getElementById(id)
      const scroller = window.matchMedia('(max-width: 767px)').matches
        ? document.querySelector('.home-content') : document.scrollingElement
      const top = anchor.getBoundingClientRect().top
      const previousTop = previousAnchorTops.current[id]
      previousAnchorTops.current[id] = top + scroller.scrollTop
      const wasVisible = previousTop >= scroller.scrollTop && previousTop - scroller.scrollTop < scroller.clientHeight
      if (location.hash === `#${id}` && wasVisible && (top < 0 || top >= scroller.clientHeight)) {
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
      <div className="home-content">
      <header className="editorial-hero" id="top">
        <picture className="editorial-hero-photo">
          <source media="(max-width: 650px)" srcSet="/editorial-hero-home-mobile.webp" />
          <img src="/editorial-hero.webp" alt="" width="1600" height="1066" fetchPriority="high"
            data-loaded={heroImageLoaded} onLoad={() => setHeroImageLoaded(true)} />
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
                <a key={service.serviceId} href={serviceUrl(service.slug)} onPointerEnter={prefetchService} onFocus={prefetchService} className="project-card reveal-card" data-reveal>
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
              <p className="editorial-kicker">About {business.businessName}</p>
              <h2 id="about-heading">Your partner for construction, interiors and renovation.</h2>
              <p>{business.businessName} brings all your construction, renovation and home improvement services under one roof. From planning and design to construction, interiors and maintenance, we deliver reliable, quality solutions at affordable prices for residential and commercial spaces.</p>
            </div>
            <img src="/service-photos/interior-designs.webp" alt="" width="768" height="512" loading="lazy" decoding="async" />
          </div>
        </section>

        <section className="home-planning" aria-labelledby="home-planning-heading">
          <h2 id="home-planning-heading">Planning to build or renovate?</h2>
          <p>Tell us about your plot, floor plan, or the space you want to change.</p>
          <a className="editorial-button editorial-button--primary" href="/contact.html">Get an estimate</a>
        </section>
      </main>

      <SiteFooter business={business} reveal homepage hasRecentWork={recentProjects.length > 0} />
      </div>
      <StickyEstimateBar phone={business.contactPhone} businessName={business.businessName} loading={business.contactLoading} />
    </>
  )
}
