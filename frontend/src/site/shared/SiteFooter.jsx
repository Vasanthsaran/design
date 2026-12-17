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

function DarkFooter({ business, hasRecentWork }) {
  const { businessName, contactEmail, contactPhone, address, openingHours } = business

  return <div className="dark-footer">
    <div className="dark-footer-groups">
      <div>
        <p className="dark-footer-wordmark">{businessName}</p>
        <p>Construction and interiors under one roof.</p>
      </div>

      {(address || openingHours) && <div>
        <h2>Visit us</h2>
        {address && <address>{address}</address>}
        {openingHours && <p className="dark-footer-hours">{openingHours}</p>}
      </div>}

      <nav aria-label="Explore">
        <h2>Explore</h2>
        <a className="footer-link" href="/services.html">Services</a>
        {hasRecentWork && <a className="footer-link" href="#recent-work-heading">Our Work</a>}
        <a className="footer-link" href="/contact.html">Request an estimate</a>
      </nav>

      {(contactPhone || contactEmail) && <nav aria-label="Contact us">
        <h2>Contact us</h2>
        {contactPhone && <a className="footer-link" href={`tel:${contactPhone.replace(/[^+0-9]/g, '')}`}>Call {contactPhone}</a>}
        {contactPhone && <a className="footer-link" href={`https://wa.me/${contactPhone.replace(/[^0-9]/g, '')}`}>WhatsApp</a>}
        {contactEmail && <a className="footer-link" href={`mailto:${contactEmail}`}>{contactEmail}</a>}
      </nav>}
    </div>
    <FooterCopyright businessName={businessName} credit />
  </div>
}

export default function SiteFooter({ business, reveal = false, homepage = false, estimate = false, hasRecentWork = false }) {
  const { businessName, legalName, contactEmail, contactPhone, address, privacyEmail, grievanceName, grievanceEmail } = business

  if (estimate) return <footer className="site-footer site-footer--estimate">
    <DarkFooter business={business} />
  </footer>

  return <footer className={homepage ? 'site-footer site-footer--homepage' : 'site-footer'} id="contact" tabIndex={-1} data-reveal={reveal ? '' : undefined}>
    {homepage && <DarkFooter business={business} hasRecentWork={hasRecentWork} />}

    <div className="footer-grid">
      <div>
        <h2 className="footer-heading">Contact Us</h2>
        <div className="footer-rule" aria-hidden="true" />
        <div className="footer-lines">
          {contactPhone && <a href={`tel:${contactPhone.replace(/[^+0-9]/g, '')}`} className="footer-link">Call {contactPhone}</a>}
          {contactPhone && <a href={`https://wa.me/${contactPhone.replace(/[^0-9]/g, '')}`} className="footer-link">WhatsApp</a>}
          {contactEmail && <a href={`mailto:${contactEmail}`} className="footer-link">Email {businessName}</a>}
          {!contactEmail && !contactPhone && <a className="footer-link" href="/services.html">Choose a service to send an enquiry</a>}
          {privacyEmail && <a href={`mailto:${privacyEmail}?subject=Privacy%20request`} className="footer-link">Privacy requests</a>}
          {grievanceEmail && <a href={`mailto:${grievanceEmail}`} className="footer-link">Grievances: {grievanceName}</a>}
        </div>
      </div>

      {address && <div>
        <h2 className="footer-heading">Location</h2>
        <div className="footer-rule" aria-hidden="true" />
        <address className="footer-lines">
          <strong>{legalName}</strong>
          {address.split('\n').map((line, index) => <span key={index}>{line}</span>)}
        </address>
      </div>}
    </div>

    <div className="footer-silence" aria-hidden="true" />

    <FooterCopyright businessName={businessName} credit={reveal} />
  </footer>
}
