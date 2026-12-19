import { useEffect, useRef, useState } from 'react'

const paths = {
  dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM3 13h8v8H3zM13 10h8v11h-8z',
  enquiries: 'M4 4h16l2 11v5H2v-5zM2 15h6l2 3h4l2-3h6',
  services: 'm12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  projects: 'M3 20h18M5 17V9l7-6 7 6v8M9 17v-5h6v5',
  plus: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 7v10M7 12h10',
  search: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15 15l6 6',
  edit: 'm4 16-1 5 5-1L21 7l-4-4zM14 6l4 4',
  upload: 'M7 19H5a4 4 0 0 1-1-7.9 6 6 0 0 1 11.6-3A5.5 5.5 0 0 1 19 19h-2M12 21V11m-4 4 4-4 4 4',
  demand: 'M3 13h4v8H3zM10 8h4v13h-4zM17 3h4v18h-4z',
  check: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM7 12l3 3 7-7',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  alert: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v7M12 17h.01',
  offline: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 8l8 8M16 8l-8 8',
  chevron: 'm9 6 6 6-6 6',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10 2h4l1 3 3 1 3 3-1 3 1 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 1-3-1-3 3-3 3-1z',
  logout: 'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
}

export function OverviewIcon({ name }) {
  return <svg className="overview-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>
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

export function OverviewHeader({ admin, busy, logout, websiteStatus, utilities = false, showAdminLabel = utilities }) {
  const [open, setOpen] = useState(false)
  const profile = useRef(null)
  const trigger = useRef(null)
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
  return <header className="overview-header">
    <div className="overview-brand"><a href="#dashboard">Ghar One</a>{showAdminLabel && <span>Admin</span>}</div>
    <div className="overview-header-actions">
      <span className={`overview-live status-${websiteStatus}`} role="status" title={status.description} aria-label={status.description}><OverviewIcon name={status.icon} />{status.label}</span>
      <div className="overview-profile" ref={profile}>
        <button type="button" className="overview-avatar" ref={trigger} aria-label="Admin profile" aria-expanded={open} aria-controls="overview-profile-menu" onClick={() => setOpen(!open)}>{initials}</button>
        {open && <div className="overview-profile-menu" id="overview-profile-menu">
          <a href="#settings" onClick={() => setOpen(false)}><OverviewIcon name="settings" />Settings</a>
          {utilities && <><a href="#media" onClick={() => setOpen(false)}>Media Library</a><a href="/">View website</a></>}
          <button type="button" disabled={busy} onClick={() => { setOpen(false); logout() }}><OverviewIcon name="logout" />{busy ? 'Signing out…' : 'Logout'}</button>
        </div>}
      </div>
    </div>
  </header>
}

export function OverviewNav({ page, route }) {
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
  return <nav className={`overview-nav${hidden ? ' overview-nav-hidden' : ''}`} aria-label="Admin navigation">
    {[['dashboard', 'Overview'], ['enquiries', 'Enquiries'], ['services', 'Services'], ['projects', 'Projects']].map(([key, label]) => (
      <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}><OverviewIcon name={key} /><span>{label}</span></a>
    ))}
  </nav>
}
