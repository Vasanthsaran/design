import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ScrollCue } from './ScrollCue.jsx'
import ServicePhoto from '../services/ServicePhoto.jsx'
import { ServiceIcon } from '../services/ServiceIcons.jsx'
import RetryNotice from '../shared/RetryNotice.jsx'
import { catalogueStatus, serviceUrl, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import { prefetchService } from '../services/servicePagePrefetch.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import StickyEstimateBar from '../shared/StickyEstimateBar.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import { useProjectList } from '../projects/projectData.js'
import { useScrollReveal } from '../shared/useScrollReveal.js'
import { ProjectProcess, RecentWork, useRecentProjects } from './HomeProjectSections.jsx'
import '../shared/site-theme.css'
import '../services/service-catalogue.css'
import '../services/service-card-loading.css'
import { openServiceCard } from '../services/serviceCardNavigation.js'
import { useInstantService } from '../services/instantService.js'
import './home-page.css'
import './home-editorial.css'
import './home-project-sections.css'

const navLinks = { Services: '#services', Projects: '/projects.html', About: '#about', Contact: '#contact' }
export default function HomePage() {
  const { services, status, retry } = useServiceCatalogue()
  const message = catalogueStatus(services, status)
  const business = useBusinessSettings()
  const previousContactTop = useRef()
  const mainContent = useRef(null)
  const { projects: publishedProjects } = useProjectList()
  const recentProjects = useRecentProjects(publishedProjects)
  const [menuOpen, setMenuOpen] = useState(false)
  const [heroImageLoaded, setHeroImageLoaded] = useState(false)
  const heroRef = useRef(null)
  const [heroInView, setHeroInView] = useState(true)
  const { service: opened, DetailPage, open } = useInstantService(services, { keepsListLinks: false })

  useLayoutEffect(() => {
    // The opened service has a footer of its own in this one's place.
    if (opened) return
    // Keep the jump in view when content above the target changes height.
    const anchor = document.getElementById('contact')
    const top = anchor.getBoundingClientRect().top
    const previousTop = previousContactTop.current
    previousContactTop.current = top + window.scrollY
    if (location.hash === '#contact' && previousTop >= window.scrollY && previousTop - window.scrollY < window.innerHeight &&
      (top < 0 || top >= window.innerHeight)) anchor.scrollIntoView()
  }, [status, business, recentProjects])

  useLayoutEffect(() => {
    // Direct section links may need to wait until React renders their target.
    if (location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [])

  useLayoutEffect(() => {
    // Showing the hero again after a service would otherwise replay its entrance.
    if (opened) heroRef.current.dataset.entered = ''
  }, [opened])

  useEffect(() => {
    // Hide the scroll cue once the hero has fully left the viewport.
    const hero = heroRef.current
    if (!hero || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setHeroInView(entry.isIntersecting))
    observer.observe(hero)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (window.location.hash || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const interactions = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange']
    const timer = window.setTimeout(() => {
      cancelAutoScroll()
      if (!document.hidden && !window.location.hash && window.scrollY === 0) {
        mainContent.current?.scrollIntoView({ behavior: 'smooth' })
      }
    }, 2000)

    function cancelAutoScroll() {
      window.clearTimeout(timer)
      for (const event of interactions) window.removeEventListener(event, cancelAutoScroll)
    }

    for (const event of interactions) {
      window.addEventListener(event, cancelAutoScroll, { passive: true })
    }
    return cancelAutoScroll
  }, [])

  useScrollReveal(services)

  return (
    <>
      {/* Kept in place while a service is open, so going back shows the same page at once. */}
      <header className="editorial-hero" id={opened ? undefined : 'top'} ref={heroRef} hidden={Boolean(opened)}>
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
            {Object.entries(navLinks).map(([label, href]) => (
              <li key={label}><a href={href} onClick={() => setMenuOpen(false)}>{label}</a></li>
            ))}
          </ul>
        </nav>
        <div className="editorial-hero-inner editorial-frame">
          <div className="editorial-hero-copy">
            <p className="editorial-kicker">One solution for your 🏠 needs at one place.</p>
            <h1>Beautiful Spaces. Exceptional Craftsmanship.</h1>
            <p className="editorial-hero-description">Construction ,Interiors &amp; Home solutions</p>
            <div className="editorial-actions">
              <a className="editorial-button editorial-button--primary" href="#services">
                Explore services <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </div>
        <ScrollCue hidden={!heroInView} />
      </header>

      <main ref={mainContent} hidden={Boolean(opened)}>
        <RecentWork projects={recentProjects} />
        <section className="band recent home-services" id="services" aria-labelledby="services-heading">
          <div className="frame">
            <h2 className="section-heading" id="services-heading">Our <em>Services</em></h2>
            {status === 'error' ? <RetryNotice message="Services are temporarily unavailable. Check your connection, then try again." onRetry={retry} /> : message && <p role="status">{message}</p>}
            <div className="recent-grid" aria-busy={status === 'loading'}>
              {services.map((service) => (
                <a key={service.serviceId} href={serviceUrl(service.slug)} onClick={(event) => { if (!open(event, service)) openServiceCard(event) }} onPointerEnter={prefetchService} onFocus={prefetchService} className="project-card reveal-card" data-reveal>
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

        <ProjectProcess />
        <section className="editorial-about" id="about" aria-labelledby="about-heading">
          <div className="editorial-frame editorial-about-inner">
            <div>
              <p className="editorial-kicker">About Ghar One</p>
              <h2 id="about-heading">Construction, Interiors &amp; Renovation</h2>
              <p className="editorial-about-tagline">
                <ServiceIcon name="home" />
                <span>All your home projects, under one roof.</span>
              </p>
              <p className="editorial-about-description">From planning and design to construction, interiors and maintenance, we deliver quality work at affordable prices.</p>
              <p className="editorial-about-statement">Our skilled and experienced workforce delivers quality work you can trust.</p>
            </div>
            <img src="/about-ghar-one.webp" alt="Modern home exterior with warm lighting and a landscaped patio" width="1052" height="445" loading="lazy" decoding="async" />
          </div>
        </section>

        <section className="home-planning" aria-labelledby="home-planning-heading">
          <h2 id="home-planning-heading">Planning to build or renovate?</h2>
          <p>Tell us about your plot, floor plan, or the space you want to change.</p>
          <a className="editorial-button editorial-button--primary" href="/contact.html">Get an estimate</a>
        </section>
      </main>

      {opened ? <DetailPage key={opened.slug} slug={opened.slug} summary={opened} /> : <>
        <SiteFooter business={business} responsive hasRecentWork={recentProjects.length > 0} />
        <StickyEstimateBar business={business} />
      </>}
    </>
  )
}
