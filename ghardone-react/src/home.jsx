import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Ruler from './Ruler.jsx'
import { projects } from './data.js'
import { apiOrigin, useServices } from './useServices.js'
import businessDefaults from '../backend/prisma/business-defaults.json'
import './theme.css'
import './services.css'
import './home.css'

const publishedProjects = projects.filter((project) => (
  project.published === true && project.title?.trim() && project.imageUrl?.trim() &&
  project.location?.trim() && project.description?.trim()
))
const navLinks = [
  ...(publishedProjects.length ? ['Work'] : []),
  'About', 'Services', 'Contact',
]

function Home() {
  const services = useServices()
  const [business, setBusiness] = useState(businessDefaults)

  useEffect(() => {
    const controller = new AbortController()
    async function loadSettings() {
      const response = await fetch(`${apiOrigin}/api/settings`, { signal: controller.signal })
      if (!response.ok) return
      const body = await response.json()
      if (!controller.signal.aborted && body.success === true && body.data?.businessName) setBusiness(body.data)
    }
    loadSettings().catch(() => {})
    return () => controller.abort()
  }, [])

  useEffect(() => {
    // double frame so the start state is painted before the hero transition
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.hero').classList.add('is-loaded')))

    // the target did not exist when the browser first looked for the #hash
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])

  useEffect(() => {
    let observer
    try {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-inview')
          observer.unobserve(entry.target)
        })
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
      document.querySelectorAll('[data-reveal]:not(.is-inview)').forEach((el) => observer.observe(el))
    } catch {
      // never leave content stuck invisible
      document.documentElement.classList.remove('js-motion')
    }
    return () => observer?.disconnect()
  }, [services])

  return (
    <>
      <header className="band hero" id="top">
        <div className="hero-media">
          <img src="https://images.tryjuice.ai/assets/gen_U_G1Xl8A9g8ykIZ04iu77D8M/0.jpg" width="1440" height="763"
            alt="Modern single-storey house at dusk with warm amber light spilling from tall glazing, dark vertical timber screening, flat roofline and pale paved forecourt" />
        </div>

        <nav className="site-nav" aria-label="Primary">
          <a href="#top" className="brand">{business.businessName}</a>
          <ul className="nav-links">
            {navLinks.map((label) => (
              <li key={label}><a href={`#${label.toLowerCase()}`} className="nav-link">{label}</a></li>
            ))}
          </ul>
          <div className="site-nav-rule" aria-hidden="true" />
        </nav>

        <div className="hero-copy">
          <h1 className="hero-headline">Home Construction &amp; Interiors</h1>
          <p>From building plans to the final finishes.</p>
          <a className="chip-btn hero-cta" href="#contact">Discuss Your Project</a>
        </div>
      </header>

      <main>
        <section className="band studio-band" id="about" data-reveal>
          <Ruler />
          <p className="studio-statement">
            GharDone builds, extends and renovates homes. Our interiors work includes space planning, kitchens, wardrobes and lighting.
          </p>
        </section>

        {publishedProjects.length > 0 && <section className="band work-band" id="work" aria-labelledby="work-heading" data-reveal>
          <Ruler />
          <h2 className="section-label-row" id="work-heading">Recent Work</h2>
          <div className="hairline" aria-hidden="true" />

          <ul className="work-list">
            {publishedProjects.map((project, i) => (
              <li key={project.slug} className={i === 0 ? 'work-row work-row--first' : 'work-row'}
                style={{ '--row-delay': `${480 + i * 80}ms` }}>
                <div className="work-thumb">
                  <img src={project.imageUrl} alt={project.alt || project.title} width="100" height="68" loading="lazy" />
                </div>
                <div className="work-copy">
                  <div className="work-title-mask">
                    <h3 className="work-title">{project.title}</h3>
                  </div>
                  <p className="work-details">{project.location}<br />{project.description}</p>
                </div>
                <div className="work-row-rule" aria-hidden="true" />
              </li>
            ))}
          </ul>
        </section>}

        <section className="band recent" id="services" aria-labelledby="services-heading">
          <div className="frame">
            <div className="section-row">
              <h2 className="section-heading reveal-up" id="services-heading" data-reveal>Our <em>Services</em></h2>
              <a href="services.html" className="chip-btn">Explore all</a>
            </div>
            <div className="section-rule reveal-rule" aria-hidden="true" data-reveal />

            <div className="recent-grid">
              {services.map((s, i) => (
                <a key={s.id} href={`services.html#${s.id}`} className="project-card reveal-card" data-reveal
                  style={{ '--card-delay': `${(i % 4) * 80}ms` }}>
                  <div className="photo-box">
                    {s.imageUrl && (
                      <img className={s.uncropped ? 'photo-uncropped' : undefined} src={s.imageUrl.startsWith('/api/') ? apiOrigin + s.imageUrl : s.imageUrl}
                        alt={s.alt} loading="lazy" />
                    )}
                  </div>
                  <div className="project-title">{s.title}</div>
                  <div className="project-loc">{s.summary}</div>
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="band site-footer" id="contact" data-reveal>
        <Ruler />
        <div className="footer-grid">
          <div>
            <h2 className="footer-heading">Contact Us</h2>
            <div className="footer-rule" aria-hidden="true" />
            <div className="footer-lines">
              {business.contactPhone && <a href={`tel:${business.contactPhone.replace(/[^+0-9]/g, '')}`} className="footer-link">Call {business.contactPhone}</a>}
              {business.contactEmail && <a href={`mailto:${business.contactEmail}`} className="footer-link">Email {business.businessName}</a>}
            </div>
          </div>

          {business.address && <div>
            <h2 className="footer-heading">Location</h2>
            <div className="footer-rule" aria-hidden="true" />
            <address className="footer-lines">
              {business.address?.split('\n').map((line, index) => <span key={index}>{line}</span>)}
            </address>
          </div>}
        </div>

        <div className="footer-silence" aria-hidden="true" />

        <div className="footer-copyright">
          <span>&copy; 2025 {business.businessName}. All Rights Reserved.</span>
          <span>Website by <a href="#top" className="footer-credit-link">Designn_code</a></span>
        </div>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(<Home />)
