import { createRoot } from 'react-dom/client'
import ServiceEnquiry from '../services/ServiceEnquiry.jsx'
import { catalogueStatus, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import '../shared/site-theme.css'
import './contact-page.css'

function ContactPage() {
  const business = useBusinessSettings()
  const { address, contactEmail, contactPhone } = business
  const phoneUrl = contactPhone && `tel:${contactPhone.replace(/[^+0-9]/g, '')}`
  const { services, status } = useServiceCatalogue()

  return <>
    <main className="contact-page" id="top">
      <header>
        <h1>Let’s talk about your space</h1>
        <p>Tell us what you’re planning and where the work will take place. We’ll get in touch to discuss your project.</p>
        {phoneUrl && <a className="contact-pill" href={phoneUrl}>Call us</a>}
      </header>

      <ServiceEnquiry services={services} catalogueMessage={catalogueStatus(services, status)} estimate />

      {(address || phoneUrl || contactEmail) && <section className="contact-details" aria-label="Contact details">
        {address && <div><h2>Business address</h2><address>{address}</address></div>}
        {phoneUrl && <div><h2>Phone</h2><a href={phoneUrl}>{contactPhone}</a></div>}
        {contactEmail && <div><h2>Email</h2><a href={`mailto:${contactEmail}`}>{contactEmail}</a></div>}
        {address && <a className="contact-location" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}>View location on map <span aria-hidden="true">↗</span></a>}
      </section>}
    </main>
    <SiteFooter business={business} estimate />
  </>
}

createRoot(document.getElementById('root')).render(<ContactPage />)
