import { telHref, whatsappHref } from '../../shared/phoneLinks.js'
import './site-footer.css'

function FooterCopyright({ businessName, credit }) {
  return <div className="footer-copyright">
    <span>&copy; {businessName}</span>
    <nav className="footer-policies" aria-label="Legal">
      <a className="footer-link" href="/privacy.html">Privacy Policy</a>
      <a className="footer-link" href="/terms.html">Terms</a>
    </nav>
    {credit && <span>Website by <a href="#top" className="footer-credit-link">Designn_code</a></span>}
  </div>
}

function ContactLinks({ business, emailLabel = business.contactEmail }) {
  const { contactEmail, contactPhone, privacyEmail, grievanceName, grievanceEmail } = business
  return <>
    {contactPhone && <a className="footer-link" href={telHref(contactPhone)}>Call {contactPhone}</a>}
    {contactPhone && <a className="footer-link" href={whatsappHref(contactPhone)}>WhatsApp</a>}
    {contactEmail && <a className="footer-link" href={`mailto:${contactEmail}`}>{emailLabel}</a>}
    {!contactEmail && !contactPhone && <a className="footer-link" href="/services.html">Choose a service to send an enquiry</a>}
    {privacyEmail && <a className="footer-link" href={`mailto:${privacyEmail}?subject=Privacy%20request`}>Privacy requests</a>}
    {grievanceEmail && <a className="footer-link" href={`mailto:${grievanceEmail}`}>Grievances: {grievanceName}</a>}
  </>
}

function DarkFooter({ business, hasRecentWork }) {
  const { businessName, legalName, address } = business

  return <div className="dark-footer">
    <div className="dark-footer-groups">
      <div>
        <p className="dark-footer-wordmark">{businessName}</p>
        <p>Construction and interiors under one roof.</p>
      </div>

      {address && <div>
        <h2>Visit us</h2>
        {legalName && <p>{legalName}</p>}
        <address>{address}</address>
      </div>}

      <nav aria-label="Explore">
        <h2>Explore</h2>
        <a className="footer-link" href="/services.html">Services</a>
        <a className="footer-link" href="/projects.html">{hasRecentWork ? 'Our Work' : 'Projects'}</a>
        <a className="footer-link" href="/contact.html">Request an estimate</a>
      </nav>

      <nav aria-label="Contact us">
        <h2>Contact us</h2>
        <ContactLinks business={business} />
      </nav>
    </div>
    <FooterCopyright businessName={businessName} credit />
  </div>
}

export default function SiteFooter({ business, responsive = false, estimate = false, hasRecentWork = false }) {
  const { businessName, legalName, address } = business

  if (estimate) return <footer className="site-footer site-footer--estimate">
    <DarkFooter business={business} />
  </footer>

  return <footer className={responsive ? 'site-footer site-footer--responsive' : 'site-footer'} id="contact" tabIndex={-1}>
    {responsive && <DarkFooter business={business} hasRecentWork={hasRecentWork} />}

    <div className="footer-grid">
      <div>
        <h2 className="footer-heading">Contact Us</h2>
        <div className="footer-lines">
          <ContactLinks business={business} emailLabel={`Email ${businessName}`} />
        </div>
      </div>

      {address && <div>
        <h2 className="footer-heading">Location</h2>
        <address className="footer-lines">
          {legalName && <strong>{legalName}</strong>}
          <span>{address}</span>
        </address>
      </div>}
    </div>

    <FooterCopyright businessName={businessName} credit={responsive} />
  </footer>
}
