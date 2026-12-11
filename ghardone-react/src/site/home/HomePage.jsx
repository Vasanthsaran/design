import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { useServiceCatalogue } from '../services/useServiceCatalogue.js'
import { ServicePhoto, SiteFooter, SiteHeader, useBusiness } from '../shared/SiteChrome.jsx'
import '../shared/site.css'

const statement = 'Ghar One is an online company that brings all your home services together at affordable prices.'
const benefits = [
  ['quality', 'Quality craftsmanship'],
  ['solutions', 'End-to-end solutions'],
  ['materials', 'Premium materials'],
]

// Each word darkens as it scrolls past the lower third of the screen.
function Statement() {
  const ref = useRef(null)

  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      document.documentElement.classList.remove('js-motion')
      return
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return
        entry.target.classList.add('is-read')
        observer.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -30% 0px' })
    ref.current.querySelectorAll('span').forEach((word) => observer.observe(word))
    return () => observer.disconnect()
  }, [])

  return (
    <p className="statement" ref={ref}>
      {statement.split(' ').map((word, i) => (
        <span key={i} style={{ transitionDelay: `${(i % 6) * 60}ms` }}>{word} </span>
      ))}
    </p>
  )
}

function HomePage() {
  const services = useServiceCatalogue()
  const business = useBusiness()

  useEffect(() => {
    // the target did not exist when the browser first looked for the #hash
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])

  return (
    <>
      <SiteHeader business={business} />

      <main id="main">
        <header className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1>Beautiful spaces. Exceptional craftsmanship.</h1>
              <p>All your home works in one place.</p>
              <a className="button button--accent button--large" href="#contact">Discuss your project</a>
            </div>
            <img className="hero-photo" src="/home-hero.webp" alt="Living room with a cream sofa opening onto an olive green kitchen"
              width="1536" height="1024" fetchPriority="high" />
          </div>
          <ul className="wrap hero-index" aria-label="Our services">
            {services.map((s) => <li key={s.id}><a href={`/services.html#${s.id}`}>{s.title}</a></li>)}
          </ul>
        </header>

        <section className="wrap section" id="services" aria-labelledby="services-heading">
          <div className="section-head">
            <h2 id="services-heading">Our services</h2>
            <a href="/services.html" className="button button--quiet">See what each includes</a>
          </div>
          <ul className="service-grid">
            {services.map((s) => (
              <li key={s.id}>
                <a href={`/services.html#${s.id}`} className="service-card">
                  <ServicePhoto service={s} />
                  <h3>{s.title}</h3>
                  <p>{s.summary}</p>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="about" id="about" aria-labelledby="about-heading">
          <div className="wrap">
            <h2 id="about-heading" className="visually-hidden">About {business.name}</h2>
            <Statement />
            <p className="about-body">
              We provide end-to-end solutions for residential and commercial projects, from planning and design through construction, interiors, renovation, and maintenance.
            </p>
            <ul className="benefits">
              {benefits.map(([icon, label]) => (
                <li key={icon}>
                  <svg aria-hidden="true" viewBox="0 0 32 32"><use href={`/home-hero-icons.svg#${icon}`} /></svg>
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <SiteFooter business={business} />
    </>
  )
}

createRoot(document.getElementById('root')).render(<HomePage />)
