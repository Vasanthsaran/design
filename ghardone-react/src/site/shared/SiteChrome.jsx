import { useEffect, useState } from 'react'
import { apiOrigin } from '../services/useServiceCatalogue.js'
import businessDefaults from '../../../backend/prisma/business-defaults.json'

export function useBusiness() {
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

  const name = business.businessName === businessDefaults.businessName ? 'Ghar One' : business.businessName
  const tel = business.contactPhone && `tel:${business.contactPhone.replace(/[^+0-9]/g, '')}`
  return { ...business, name, tel }
}

export function SiteHeader({ business, current }) {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <nav className="site-nav" aria-label="Primary">
        <a href="/" className="brand">
          <svg aria-hidden="true" viewBox="0 0 24 24"><use href="/home-hero-icons.svg#home" /></svg>
          {business.name}
        </a>
        <div className="nav-links">
          <a href="/services.html" aria-current={current === 'services' ? 'page' : undefined}>Services</a>
          <a href="/#about" className="nav-about">About</a>
          <a href="#contact">Contact</a>
        </div>
        {business.tel && <a className="button button--accent nav-call" href={business.tel}>Call us</a>}
      </nav>
    </>
  )
}

export function SiteFooter({ business }) {
  return (
    <footer className="site-footer" id="contact">
      <div className="wrap">
        <h2>Discuss your project</h2>
        {business.tel && <a className="footer-phone" href={business.tel}>{business.contactPhone}</a>}
        <div className="footer-details">
          {business.contactEmail && <a href={`mailto:${business.contactEmail}`}>{business.contactEmail}</a>}
          {business.address && <address>{business.address}</address>}
        </div>
        <div className="footer-legal">
          <span>© {new Date().getFullYear()} {business.name}</span>
          <span>Website by Designn_code</span>
        </div>
      </div>
    </footer>
  )
}

export function ServicePhoto({ service: s }) {
  return (
    <div className="photo">
      {s.imageUrl && (
        <img className={s.uncropped ? 'photo-uncropped' : undefined}
          src={s.imageUrl.startsWith('/api/') ? apiOrigin + s.imageUrl : s.imageUrl} alt={s.alt} loading="lazy" />
      )}
    </div>
  )
}
