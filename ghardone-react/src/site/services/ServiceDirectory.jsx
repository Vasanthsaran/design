import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { useServiceCatalogue } from './useServiceCatalogue.js'
import ServicePhoto from './ServicePhoto.jsx'
import '../shared/site-theme.css'
import './service-catalogue.css'
import './directory-reset.css'

function ServiceDirectory() {
  const services = useServiceCatalogue()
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
    <main className="recent services-directory">
      <div className="frame">
        <div className="section-row">
          <h1 className="section-heading">Our <em>Services</em></h1>
          <a href="/#services" className="chip-btn">Back to Nice Home Place</a>
        </div>
        <div className="section-rule" aria-hidden="true" />

        <nav aria-label="Services">
          {services.map((s) => <a key={s.id} className="project-title" href={`#${s.id}`}>{s.title}</a>)}
        </nav>

        {services.map((s) => (
          <section key={s.id} className="service-details" id={s.id}>
            <ServicePhoto service={s} />
            <div>
              <h2>{s.title}</h2>
              <p>{s.intro}</p>
              <ul>{s.items.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')).render(<ServiceDirectory />)
