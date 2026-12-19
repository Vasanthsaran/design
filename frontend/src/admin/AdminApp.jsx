import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { adminApi, adminCache, prefetchAdminWorkspace } from './adminApi.js'
import { watchCacheChanges } from '../shared/resourceCache.js'
import { Failed, Feedback, Field, Loading, Notice, useSave } from './workspace-ui.jsx'
import './admin-workspace.css'
import './overview.css'
import './services-admin.css'
import { adminDisplayName, OverviewHeader, OverviewNav } from './overview-ui.jsx'
import { useWebsiteStatus } from './useWebsiteStatus.js'

const BusinessSettings = lazy(() => import('./screens/BusinessSettings.jsx').then((module) => ({ default: module.BusinessSettings })))
const Dashboard = lazy(() => import('./screens/Dashboard.jsx').then((module) => ({ default: module.Dashboard })))
const Enquiries = lazy(() => import('./screens/Enquiries.jsx').then((module) => ({ default: module.Enquiries })))
const MediaLibrary = lazy(() => import('./screens/MediaLibrary.jsx').then((module) => ({ default: module.MediaLibrary })))
const ProjectEditor = lazy(() => import('./screens/ProjectEditor.jsx').then((module) => ({ default: module.ProjectEditor })))
const Services = lazy(() => import('./screens/Services.jsx').then((module) => ({ default: module.Services })))

const pages = {
  dashboard: ['Studio overview', 'Manage your projects, services and customer enquiries in one place.'],
  projects: ['Projects', 'Manage project details, cover images and publication status.'],
  services: ['Manage Services', 'Manage your construction, interiors, and home service offerings in one place.'],
  media: ['Media Library', 'Store images for your projects and services.'],
  enquiries: ['Enquiries', 'Review messages and track their status.'],
  settings: ['Settings', 'Update the business details shown on your website.'],
}

class ScreenBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed
      ? <Failed error="This workspace page could not be loaded." retry={() => location.reload()} />
      : this.props.children
  }
}

function currentPage() {
  const route = location.hash.slice(1)
  const [page] = route.split('/')
  return Object.hasOwn(pages, page) ? route : 'dashboard'
}

function Login({ flash, onLogin }) {
  const [status, login] = useSave()
  return (
    <main className="login">
      <div className="login-main">
        <span className="wordmark">Ghar One</span>
        <section className="login-panel">
          <h1>Admin sign in</h1>
          <p className="muted">Sign in to manage the Ghar One website.</p>
          {flash && <Notice>{flash}</Notice>}
          <form onSubmit={(event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget)
            login(async () => onLogin(await adminApi('/login', { method: 'POST', data: Object.fromEntries(fields) })), '')
          }}>
            <Field label="Email address"><input type="email" name="email" autoComplete="username" maxLength={254} required /></Field>
            <Field label="Password"><input type="password" name="password" autoComplete="current-password" maxLength={256} required /></Field>
            <Feedback state={status} />
            <button className="button primary" disabled={status.busy}>{status.busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </section>
        <a className="website-link" href="/">Back to Ghar One</a>
      </div>
      <img className="login-photo" src="/service-photos/interior-designs.webp" alt="" />
    </main>
  )
}

function Workspace({ admin, onExpired, onLogout }) {
  const [route, setRoute] = useState(currentPage)
  const websiteStatus = useWebsiteStatus()
  const [page, detail] = route.split('/')
  const [status, save] = useSave(onExpired)
  const heading = useRef()
  const focusOnNavigation = useRef(false)
  const serviceGuard = useRef(null)

  useEffect(() => {
    let active = true
    const prefetch = () => {
      prefetchAdminWorkspace().catch((error) => {
        if (active && error.status === 401) onExpired()
      })
    }
    const timer = window.setTimeout(prefetch, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [onExpired])

  const confirmLeave = useCallback(() => {
    const guard = serviceGuard.current
    return !guard?.busy && (!guard?.dirty || window.confirm('Discard your unsaved changes?'))
  }, [])

  useEffect(() => {
    function beforeUnload(event) {
      if (!serviceGuard.current?.dirty && !serviceGuard.current?.busy) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])
  useEffect(() => {
    function navigate() {
      const nextPage = currentPage()
      if (nextPage === route) return
      if (!confirmLeave()) {
        history.replaceState(null, '', '#' + route)
        return
      }
      focusOnNavigation.current = true
      setRoute(nextPage)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [route, confirmLeave])

  useEffect(() => {
    if (!focusOnNavigation.current) return
    focusOnNavigation.current = false
    window.scrollTo(0, 0)
    heading.current?.focus()
  }, [route])

  const [title, description] = pages[page]
  const overviewLayout = page === 'dashboard' || page === 'services'
  const logout = () => confirmLeave() && save(async () => {
    await adminApi('/logout', { method: 'POST' })
    onLogout()
  }, '')
  return (
    <>
      <a className="skip-link" href="#admin-content" onClick={(event) => {
        event.preventDefault()
        heading.current?.focus()
      }}>Skip to content</a>
      <div className={'workspace' + (overviewLayout ? ' overview-workspace' : '') + (page === 'services' ? ' services-workspace' : '')}>
        {overviewLayout && <OverviewHeader websiteStatus={websiteStatus} admin={admin} busy={status.busy} logout={logout} utilities={page === 'services'} showAdminLabel={false} />}
        <aside className="sidebar">
          <div className="sidebar-brand">
            <a href="#dashboard" className="wordmark">Ghar One</a>
            <span>Admin workspace</span>
          </div>
          <nav aria-label="Admin navigation">
            {Object.entries(pages).map(([key, [label]]) => (
              <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}>{key === 'dashboard' ? 'Overview' : key === 'services' ? 'Services' : label}</a>
            ))}
          </nav>
          <a href="/" className="website-link">View website</a>
        </aside>
        <main id="admin-content" className="workspace-main">
          {!overviewLayout && <>
            <div className="mobile-bar"><OverviewHeader websiteStatus={websiteStatus} admin={admin} busy={status.busy} logout={logout} utilities /></div>
            <header className="account">
              <span>{admin.email}</span>
              <button className="button" disabled={status.busy} onClick={logout}>{status.busy ? 'Signing out…' : 'Sign out'}</button>
            </header>
          </>}
          <Feedback state={status} />
          <div className={page === 'dashboard' ? 'page-heading overview-hero' : page === 'services' ? 'page-heading services-hero overview-hero' : 'page-heading'}>
            {page === 'dashboard' && <span className="overview-hero-label">Admin dashboard</span>}
            {page === 'services' && <span className="overview-hero-label">Admin · Services</span>}
            <h1 ref={heading} tabIndex={-1}>{page === 'dashboard' ? `Hai, ${adminDisplayName(admin)}` : title}</h1>
            <p>{description}</p>
          </div>
          <ScreenBoundary key={page}>
            <Suspense fallback={<Loading />}>
              {page === 'dashboard' && <Dashboard onExpired={onExpired} />}
              {page === 'projects' && <ProjectEditor onExpired={onExpired} createNew={detail === 'new'} />}
              {page === 'services' && <Services onExpired={onExpired} guard={serviceGuard} confirmLeave={confirmLeave} />}
              {page === 'media' && <MediaLibrary onExpired={onExpired} />}
              {page === 'enquiries' && <Enquiries onExpired={onExpired} selectedId={detail} />}
              {page === 'settings' && <BusinessSettings onExpired={onExpired} />}
            </Suspense>
          </ScreenBoundary>
        </main>
        <OverviewNav page={page} route={route} />
      </div>
    </>
  )
}

function App() {
  const [state, setState] = useState({ loading: true })
  const [attempt, setAttempt] = useState(0)
  const expire = useCallback(() => {
    adminCache.clear()
    setState({ flash: 'Your session ended. Sign in again to continue.' })
  }, [])

  useEffect(() => {
    function recheckSession() {
      adminCache.clear()
      setState({ loading: true })
      setAttempt((current) => current + 1)
    }
    function restore(event) {
      if (event.persisted) recheckSession()
    }
    const unwatch = watchCacheChanges((scopes) => {
      if (scopes?.includes('admin-session')) recheckSession()
    })
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('pageshow', restore)
      unwatch()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    adminApi('/session', { signal: controller.signal }).then((admin) => {
      if (!controller.signal.aborted) setState({ admin })
    }).catch((error) => {
      if (!controller.signal.aborted && error.name !== 'AbortError') setState(error.status === 401 ? {} : { error: error.message })
    })
    return () => controller.abort()
  }, [attempt])

  if (state.loading) return <main className="auth-status"><Loading label="Checking your session…" /></main>
  if (state.error) return <main className="auth-status"><Failed error={state.error} retry={() => {
    setState({ loading: true })
    setAttempt(attempt + 1)
  }} /></main>
  if (!state.admin) return <Login flash={state.flash} onLogin={(admin) => setState({ admin })} />
  return <Workspace admin={state.admin} onExpired={expire} onLogout={() => {
    adminCache.clear()
    history.replaceState(null, '', location.pathname + location.search)
    setState({ flash: 'You are signed out.' })
  }} />
}

createRoot(document.getElementById('admin')).render(<App />)
