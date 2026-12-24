import { createRoot } from 'react-dom/client'
import ServiceEnquiry from '../services/ServiceEnquiry.jsx'
import { catalogueStatus, useServiceCatalogue } from '../services/useServiceCatalogue.js'
import { telHref, whatsappHref } from '../../shared/phoneLinks.js'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import '../shared/site-theme.css'
import './contact-page.css'

const icon = (path) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
const icons = {
  phone: icon('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z'),
  chat: icon('M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Z'),
  pin: icon('M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'),
  mail: icon('M3 6h18v12H3V6Zm0 0 9 7 9-7'),
}

function ContactPage() {
  const business = useBusinessSettings()
  const { address, contactEmail, contactPhone } = business
  const phoneUrl = contactPhone && telHref(contactPhone)
  const { services, status } = useServiceCatalogue()

  return <>
    <main className="contact-page" id="top">
      <header>
        <h1>Let’s talk about your space</h1>
        <p>{phoneUrl ? 'Call or WhatsApp for the quickest answer, or send the form and we’ll get back to you.' : 'Tell us what you’re planning and where the work will take place. We’ll get in touch to discuss your project.'}</p>
        {phoneUrl && <div className="contact-actions">
          <a className="contact-pill" href={phoneUrl}>{icons.phone}Call us</a>
          <a className="contact-pill contact-pill--outline" href={whatsappHref(contactPhone)}>{icons.chat}WhatsApp</a>
        </div>}
      </header>

      <ServiceEnquiry businessName={business.businessName} services={services} catalogueMessage={catalogueStatus(services, status)} />

      {(address || phoneUrl || contactEmail) && <section className="contact-details" aria-label="Contact details">
        {address && <div>{icons.pin}<div><h2>Studio &amp; showroom</h2><address>{address}</address></div></div>}
        {phoneUrl && <div>{icons.phone}<div><h2>Phone</h2><a href={phoneUrl}>{contactPhone}</a></div></div>}
        {contactEmail && <div>{icons.mail}<div><h2>Email</h2><a href={`mailto:${contactEmail}`}>{contactEmail}</a></div></div>}
        {address && <a className="contact-location" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}>
          {icons.pin}<span>View location on map</span>
        </a>}
      </section>}
    </main>
    <SiteFooter business={business} estimate />
  </>
}

createRoot(document.getElementById('root')).render(<ContactPage />)
