import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { useServiceCatalogue } from './useServiceCatalogue.js'
import { ServicePhoto, SiteFooter, SiteHeader, useBusiness } from '../shared/SiteChrome.jsx'
import '../shared/site.css'

function ServiceDirectory() {
  const services = useServiceCatalogue()
  const business = useBusiness()
  const initialHash = useRef(location.hash.slice(1))

  useEffect(() => {
    // The target may appear when either the bundled catalogue or the API renders.
    if (!initialHash.current || location.hash.slice(1) !== initialHash.current) return
    const target = document.getElementById(initialHash.current)
    if (!target) return
    initialHash.current = ''
    target.scrollIntoView()
  }, [services])

  return (
    <>
      <SiteHeader business={business} current="services" />

      <main id="main">
        <header className="page-head">
          <div className="wrap">
            <h1>Our services</h1>
            <nav aria-label="Services">
              <ul className="hero-index">
                {services.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}
              </ul>
            </nav>
          </div>
        </header>

        <div className="wrap">
          {services.map((s) => (
            <section key={s.id} className="service-detail" id={s.id}>
              <ServicePhoto service={s} />
              <div>
                <h2>{s.title}</h2>
                <p>{s.intro}</p>
                <ul>{s.items.map((item) => <li key={item}>{item}</li>)}</ul>
                <a className="button button--primary" href="#contact">Discuss your project</a>
              </div>
            </section>
          ))}
        </div>
      </main>

      <SiteFooter business={business} />
    </>
  )
}

createRoot(document.getElementById('root')).render(<ServiceDirectory />)
