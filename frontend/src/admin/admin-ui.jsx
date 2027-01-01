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
  eyeOff: 'M3 3l18 18M10 5.300A10 10 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-3.200 3.900M6.500 6.600A16.500 16.500 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 5-1.400M10 10a3 3 0 0 0 4 4',
  calendar: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  chat: 'M4 5h16v11H9l-5 4z',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M9 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  demand: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  logout: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  menu: 'M12 5h.01M12 12h.01M12 19h.01',
  chevron: 'm9 6 6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  archive: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  restore: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.500M4 4v4.500h4.500',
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

export function WebsiteStatus({ status }) {
  const { label, icon, description } = websiteStatuses[status] ?? websiteStatuses.checking
  return <span className={`admin-status status-${status}`} role="status" title={description}>
    <AdminIcon name={icon} />Website {label.toLowerCase()}<span className="visually-hidden">. {description}</span>
  </span>
}

export function Brand() {
  return <a className="admin-brand" href="#dashboard" aria-label="Ghar One home">
    <span className="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M5 19 20 6l15 13M9 17v17h22V17M16 34V24h8v10" /></svg></span>
    <b>Ghar One</b>
  </a>
}

export function AdminHeader({ admin, busy, logout, websiteStatus, onSearch }) {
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
  const name = adminDisplayName(admin)
  const initials = name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  return <header className="admin-header">
    <div className="admin-header-inner">
      <Brand />
      <div className="admin-header-actions">
        <button type="button" className="header-button header-search" aria-label="Search" aria-haspopup="dialog" onClick={onSearch}>
          <AdminIcon name="search" /><span aria-hidden="true">Search services, projects…</span>
        </button>
        <div className="admin-menu-wrap" ref={profile}>
          <button type="button" className="admin-avatar" ref={trigger} aria-label="Admin profile" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>{initials}</button>
          {open && <div className="admin-menu" id={menuId}>
            <div className="admin-menu-account">
              <strong>{name}</strong>
              <span>{admin.email}</span>
              <WebsiteStatus status={websiteStatus} />
            </div>
            <a href="#settings" onClick={() => setOpen(false)}><AdminIcon name="settings" />Business settings</a>
            <a href="#media" onClick={() => setOpen(false)}><AdminIcon name="image" />Media library</a>
            <a href="/" onClick={() => setOpen(false)}><AdminIcon name="external" />View website</a>
            <button type="button" disabled={busy} onClick={() => { setOpen(false); logout() }}><AdminIcon name="logout" />{busy ? 'Signing out…' : 'Logout'}</button>
          </div>}
        </div>
      </div>
    </div>
  </header>
}

// Everything that is not a main tab. The More screen lists these on phones; the desktop sidebar shows them directly.
export const morePages = [
  ['sub-services', 'Sub-services & pricing', 'subServices', 'Options and prices under each service'],
  ['enquiries', 'Enquiries', 'enquiries', 'Customer requests and their status'],
  ['media', 'Media library', 'image', 'Photos for services and projects'],
  ['settings', 'Business settings', 'settings', 'Contact and legal details on the website'],
]

// One navigation: a fixed bar with four tabs on phones and tablets, and a sidebar with every screen on desktop.
export function AdminNav({ page, newEnquiries, websiteStatus, busy, logout }) {
  const noteId = useId()
  const link = (key, label, icon, className) => {
    const inMore = key === 'more' && morePages.some(([name]) => name === page)
    const counted = newEnquiries > 0 && (key === 'more' || key === 'enquiries')
    return <a key={key} href={`#${key}`} className={className} aria-describedby={counted ? noteId : undefined}
      aria-current={page === key ? 'page' : inMore ? 'true' : undefined}>
      <span className="nav-icon"><AdminIcon name={icon} /></span><span>{label}</span>
      {counted && <b className="nav-count" aria-hidden="true">{newEnquiries > 99 ? '99+' : newEnquiries}</b>}
    </a>
  }
  return <nav className="admin-nav" aria-label="Admin navigation">
    <div className="nav-brand"><Brand /></div>
    {link('dashboard', 'Home', 'overview')}
    {link('services', 'Services', 'services')}
    {link('projects', 'Projects', 'projects')}
    {link('more', 'More', 'more', 'nav-phone')}
    {morePages.map(([key, label, icon]) => link(key, label, icon, 'nav-desktop'))}
    <span id={noteId} hidden>{newEnquiries} new {newEnquiries === 1 ? 'enquiry' : 'enquiries'}</span>
    <div className="nav-foot">
      <WebsiteStatus status={websiteStatus} />
      <a href="/"><span className="nav-icon"><AdminIcon name="external" /></span>View website</a>
      <button type="button" disabled={busy} onClick={logout}><span className="nav-icon"><AdminIcon name="logout" /></span>{busy ? 'Signing out…' : 'Sign out'}</button>
    </div>
  </nav>
}

// A lazy image that falls back to a second source, then to an icon. The parent reserves the space.
export function Photo({ src, fallback, icon = 'image' }) {
  const [failed, setFailed] = useState([])
  const url = [src, fallback].find((candidate) => candidate && !failed.includes(candidate))
  return url
    ? <img key={url} src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed((urls) => [...urls, url])} />
    : <AdminIcon name={icon} />
}

// A three-dot button that opens its actions in a sheet. `items` are [label, icon, action or href, options].
export function ActionMenu({ title, items, disabled }) {
  const [open, setOpen] = useState(false)
  // Closing the dialog itself returns focus to the button before the action runs.
  const close = (event) => event.currentTarget.closest('dialog').close()
  return <>
    <button type="button" className="menu-button" disabled={disabled} aria-label={`More actions for ${title}`}
      aria-haspopup="dialog" onClick={() => setOpen(true)}><span><AdminIcon name="menu" /></span></button>
    {open && <BottomSheet title={title} open dismissable onClose={() => setOpen(false)}>
      <ul className="action-list">{items.filter(Boolean).map(([label, icon, target, { danger, external } = {}]) => <li key={label}>
        {typeof target === 'string'
          ? <a href={target} {...(external && { target: '_blank', rel: 'noreferrer' })} onClick={close}><AdminIcon name={icon} />{label}</a>
          : <button type="button" className={danger ? 'danger' : undefined} onClick={(event) => { close(event); target() }}><AdminIcon name={icon} />{label}</button>}
      </li>)}</ul>
    </BottomSheet>}
  </>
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
// Only a sheet without unsaved input may be dismissable by tapping outside it.
export function BottomSheet({ title, open, onClose, dismissable = false, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])
  return createPortal(<dialog className="sheet" ref={dialog} aria-labelledby={titleId} onClose={onClose}
    onClick={dismissable ? (event) => { if (event.target === dialog.current) dialog.current.close() } : undefined}>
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
