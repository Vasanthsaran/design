import './site-footer.css'

export default function SiteFooter({ business, reveal = false, homepage = false }) {
  const { businessName, legalName, contactEmail, contactPhone, address, openingHours, privacyEmail, grievanceName, grievanceEmail } = business

  return <footer className={homepage ? 'site-footer site-footer--homepage' : 'site-footer'} id="contact" tabIndex={-1} data-reveal={reveal ? '' : undefined}>
    {homepage && <div className="home-footer-groups">
      <div>
        <p className="home-footer-wordmark">{businessName}</p>
        <p>Construction and interiors under one roof.</p>
      </div>

      {(address || openingHours) && <div>
        <h2>Visit us</h2>
        {address && <address>{address}</address>}
        {openingHours && <p className="home-footer-hours">{openingHours}</p>}
      </div>}

      <nav aria-label="Explore">
        <h2>Explore</h2>
        <a className="footer-link" href="/services.html">Services</a>
        <a className="footer-link" href="#discuss-project">Contact</a>
        {contactEmail && <a className="footer-link" href={`mailto:${contactEmail}`}>{contactEmail}</a>}
      </nav>
    </div>}

    <div className="footer-grid">
      <div>
        <h2 className="footer-heading">Contact Us</h2>
        <div className="footer-rule" aria-hidden="true" />
        <div className="footer-lines">
          {contactPhone && <a href={`tel:${contactPhone.replace(/[^+0-9]/g, '')}`} className="footer-link">Call {contactPhone}</a>}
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

    <div className="footer-copyright">
      <span>&copy; {businessName}</span>
      <nav className="footer-policies" aria-label="Legal">
        <a className="footer-link" href="/privacy.html">Privacy Policy</a>
        <a className="footer-link" href="/terms.html">Terms</a>
      </nav>
      {reveal && <span>Website by <a href="#top" className="footer-credit-link">Designn_code</a></span>}
    </div>
  </footer>
}
