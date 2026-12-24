import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const paths = {
  overview: 'M3 11 12 3l9 8M5 10v10h14V10',
  services: 'm12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  subServices: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  enquiries: 'M3 6h18v12H3zM3 7l9 6 9-6',
  projects: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  upload: 'M7 19H5a4 4 0 0 1-1-7.9 6 6 0 0 1 11.6-3A5.5 5.5 0 0 1 19 19h-2M12 21v-10m-4 4 4-4 4 4',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  check: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM7.5 12.5l3 3 6-6.5',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7v5l3 2',
  alert: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7v6M12 16.5v.5',
  offline: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8 8l8 8M16 8l-8 8',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  close: 'M6 6l12 12M18 6 6 18',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  calendar: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  chat: 'M4 5h16v11H9l-5 4z',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M9 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  demand: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  logout: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  house: 'M3 11 12 3l9 8v10H3zM9 21v-6h6v6',
}

export function AdminIcon({ name }) {
  return <svg className="admin-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg>
}

export function IconTile({ name }) {
  return <span className="admin-icon-tile"><AdminIcon name={name} /></span>
}

const websiteStatuses = {
  checking: { label: 'Checking', icon: 'clock', description: 'Checking the public website and API.' },
  live: { label: 'Live', icon: 'check', description: 'The public Ghar One homepage and API are reachable.' },
  degraded: { label: 'Degraded', icon: 'alert', description: 'The public homepage is reachable, but the API or database is unavailable.' },
  offline: { label: 'Offline', icon: 'offline', description: 'The public Ghar One homepage could not be reached from this device.' },
}

export function adminDisplayName(admin) {
  const name = admin.name?.trim() || admin.email.split('@')[0].split(/[. _+-]+/).filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join(' ')
  return name || 'Admin'
}

export function AdminHeader({ admin, busy, logout, websiteStatus }) {
  const [open, setOpen] = useState(false)
  const profile = useRef(null)
  const trigger = useRef(null)
  const menuId = useId()
  useEffect(() => {
    if (!open) return
    function outside(event) {
      if (!profile.current?.contains(event.target)) setOpen(false)
    }
    function escape(event) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  const status = websiteStatuses[websiteStatus] ?? websiteStatuses.checking
  const initials = adminDisplayName(admin).split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  return <header className="admin-header">
    <a className="admin-brand" href="#dashboard" aria-label="Ghar One overview">
      <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 19 20 6l15 13M9 17v17h22V17M16 34V24h8v10" /></svg>
      <b>Ghar One</b>
    </a>
    <div className="admin-header-actions">
      <span className={`admin-status status-${websiteStatus}`} role="status" title={status.description} aria-label={status.description}>
        <AdminIcon name={status.icon} />{status.label}
      </span>
      <button type="button" className="button small admin-signout" disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button>
      <div className="admin-menu-wrap" ref={profile}>
        <button type="button" className="admin-avatar" ref={trigger} aria-label="Admin profile" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>{initials}</button>
        {open && <div className="admin-menu" id={menuId}>
          <a href="#settings" onClick={() => setOpen(false)}><AdminIcon name="settings" />Settings</a>
          <a href="#media" onClick={() => setOpen(false)}><AdminIcon name="image" />Media Library</a>
          <a href="/" onClick={() => setOpen(false)}><AdminIcon name="overview" />View website</a>
          <button type="button" disabled={busy} onClick={() => { setOpen(false); logout() }}><AdminIcon name="logout" />{busy ? 'Signing out…' : 'Logout'}</button>
        </div>}
      </div>
    </div>
  </header>
}

export function AdminNav({ page, route }) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    setHidden(false)
    let lastPosition = Math.max(0, window.scrollY)
    function onScroll() {
      const position = Math.max(0, window.scrollY)
      if (position <= 12) setHidden(false)
      else if (Math.abs(position - lastPosition) < 8) return
      else setHidden(position > lastPosition)
      lastPosition = position
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [route])
  return <nav className={`admin-nav${hidden ? ' admin-nav-hidden' : ''}`} aria-label="Admin navigation">
    {[['dashboard', 'Overview', 'overview'], ['services', 'Services', 'services'], ['enquiries', 'Enquiries', 'enquiries'],
      ['projects', 'Projects', 'projects'], ['settings', 'Settings', 'settings']].map(([key, label, icon]) => (
      <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}><AdminIcon name={icon} /><span>{label}</span></a>
    ))}
  </nav>
}

export function StatStrip({ items }) {
  return <section className="stat-strip" aria-label="Summary">
    {items.map(({ icon, value, label, hint }) => (
      <div key={label}>
        <IconTile name={icon} />
        <strong>{value}</strong>
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
    ))}
  </section>
}

export function Badge({ tone = 'draft', icon, children }) {
  return <span className={`badge badge-${tone}`}>{icon && <AdminIcon name={icon} />}{children}</span>
}

// Rendered into document.body so its form can sit outside the page's own form.
export function BottomSheet({ title, open, onClose, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])
  return createPortal(<dialog className="sheet" ref={dialog} aria-labelledby={titleId} onClose={onClose}>
    <div className="sheet-grip" aria-hidden="true" />
    <div className="sheet-body">
      <div className="sheet-head">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="button icon-only" aria-label="Close" onClick={() => dialog.current.close()}><AdminIcon name="close" /></button>
      </div>
      {children}
    </div>
  </dialog>, document.body)
}
