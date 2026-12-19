import { useEffect, useRef, useState } from 'react'

const paths = {
  dashboard: 'M3 3h8v8H3zM13 3h8v5h-8zM3 13h8v8H3zM13 10h8v11h-8z',
  enquiries: 'M4 4h16l2 11v5H2v-5zM2 15h6l2 3h4l2-3h6',
  services: 'm12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  projects: 'M3 20h18M5 17V9l7-6 7 6v8M9 17v-5h6v5',
  assignment: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM8 11h8M8 15h8',
  quote: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 7h6M9 11h6M12 7v10',
  construction: 'm4 20 9-9m-3-5 4-4 7 7-4 4zM3 9l4-4 4 4-4 4z',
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

export function OverviewHeader({ admin, busy, logout, websiteStatus, utilities = false }) {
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
  const initials = admin.email.split('@')[0].split(/[. _-]+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'GO'
  return <header className="overview-header">
    <div className="overview-brand"><a href="#dashboard">Ghar One</a><span>Admin</span></div>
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

export function OverviewNav({ page }) {
  return <nav className="overview-nav" aria-label="Admin navigation">
    {[['dashboard', 'Overview'], ['enquiries', 'Enquiries'], ['services', 'Services'], ['projects', 'Projects']].map(([key, label]) => (
      <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}><OverviewIcon name={key} /><span>{label}</span></a>
    ))}
  </nav>
}
