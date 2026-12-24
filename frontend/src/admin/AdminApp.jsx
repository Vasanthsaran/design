import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { adminApi, adminCache, prefetchAdminWorkspace } from './adminApi.js'
import { watchCacheChanges } from '../shared/resourceCache.js'
import { Failed, Feedback, Field, Loading, Notice, useSave } from './workspace-ui.jsx'
import { adminDisplayName, AdminHeader, AdminIcon, AdminNav } from './admin-ui.jsx'
import './admin-ui.css'
import { useWebsiteStatus } from './useWebsiteStatus.js'

const BusinessSettings = lazy(() => import('./screens/BusinessSettings.jsx').then((module) => ({ default: module.BusinessSettings })))
const Dashboard = lazy(() => import('./screens/Dashboard.jsx').then((module) => ({ default: module.Dashboard })))
const Enquiries = lazy(() => import('./screens/Enquiries.jsx').then((module) => ({ default: module.Enquiries })))
const MediaLibrary = lazy(() => import('./screens/MediaLibrary.jsx').then((module) => ({ default: module.MediaLibrary })))
const ProjectEditor = lazy(() => import('./screens/ProjectEditor.jsx').then((module) => ({ default: module.ProjectEditor })))
const Services = lazy(() => import('./screens/Services.jsx').then((module) => ({ default: module.Services })))

const pages = {
  dashboard: {
    title: null,
    description: 'Manage your projects, services and customer enquiries in one place.',
  },
  projects: { title: 'Projects', description: 'Showcase your recent work, completed projects, and portfolio entries.' },
  services: { title: 'Manage Services', description: 'Organize your services, sub-services and visibility in one place.' },
  media: { title: 'Media Library', description: 'Store images for your projects and services.' },
  enquiries: { title: 'Enquiries', description: 'View and respond to customer requests for your services.' },
  settings: { title: 'Settings', description: 'Update the business details shown on your website.' },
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
      <section className="login-hero" aria-hidden="true">
        <span className="admin-brand"><b>Ghar One</b></span>
        <h1>Ghar One</h1>
        <p>Admin workspace</p>
      </section>
      <div className="login-body">
        <section className="panel login-panel">
          <h2>Admin sign in</h2>
          <p className="muted">Sign in to manage the Ghar One website.</p>
          {flash && <Notice>{flash}</Notice>}
          <form className="form" onSubmit={(event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget)
            login(async () => onLogin(await adminApi('/login', { method: 'POST', data: Object.fromEntries(fields) })), '')
          }}>
            <Field label="Email address"><input type="email" name="email" autoComplete="username" maxLength={254} required /></Field>
            <Field label="Password"><input type="password" name="password" autoComplete="current-password" maxLength={256} required /></Field>
            <Feedback state={status} />
            <button className="button primary block" disabled={status.busy}>{status.busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
        </section>
        <a className="login-back" href="/">Back to Ghar One</a>
      </div>
    </main>
  )
}

function Workspace({ admin, onExpired, onLogout }) {
  const [route, setRoute] = useState(currentPage)
  const [hero, setHero] = useState(null)
  const websiteStatus = useWebsiteStatus()
  const [page] = route.split('/')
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

  const config = hero ?? pages[page]
  const title = page === 'dashboard' && !hero ? `Hai, ${adminDisplayName(admin)}` : config.title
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
      <div className="admin">
        <section className="admin-hero" aria-label="Page header">
          <div className="admin-hero-inner">
            <AdminHeader admin={admin} busy={status.busy} logout={logout} websiteStatus={websiteStatus} />
            <div className="admin-hero-copy">
              <h1 ref={heading} tabIndex={-1}>{title}</h1>
              {config.description && <p>{config.description}</p>}
              {config.actions && <div className="admin-hero-actions">
                {config.actions.map(([href, label, icon]) => <a key={href} href={href}><AdminIcon name={icon} />{label}</a>)}
              </div>}
            </div>
          </div>
        </section>
        <main id="admin-content" className="admin-main">
          <Feedback state={status} />
          <ScreenBoundary key={page}>
            <Suspense fallback={<Loading />}>
              {page === 'dashboard' && <Dashboard onExpired={onExpired} />}
              {page === 'projects' && <ProjectEditor onExpired={onExpired} createNew={route === 'projects/new'} />}
              {page === 'services' && <Services onExpired={onExpired} guard={serviceGuard} confirmLeave={confirmLeave} onHero={setHero} />}
              {page === 'media' && <MediaLibrary onExpired={onExpired} />}
              {page === 'enquiries' && <Enquiries onExpired={onExpired} selectedId={route.split('/')[1]} />}
              {page === 'settings' && <BusinessSettings onExpired={onExpired} />}
            </Suspense>
          </ScreenBoundary>
        </main>
        <AdminNav page={page} route={route} />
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
