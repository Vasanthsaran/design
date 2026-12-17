import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { adminApi, adminCache } from './adminApi.js'
import { Failed, Feedback, Field, Loading, Notice, useSave } from './workspace-ui.jsx'
import './admin-workspace.css'

const BusinessSettings = lazy(() => import('./screens/BusinessSettings.jsx').then(({ BusinessSettings }) => ({ default: BusinessSettings })))
const Dashboard = lazy(() => import('./screens/Dashboard.jsx').then(({ Dashboard }) => ({ default: Dashboard })))
const Enquiries = lazy(() => import('./screens/Enquiries.jsx').then(({ Enquiries }) => ({ default: Enquiries })))
const MediaLibrary = lazy(() => import('./screens/MediaLibrary.jsx').then(({ MediaLibrary }) => ({ default: MediaLibrary })))
const ProjectEditor = lazy(() => import('./screens/ProjectEditor.jsx').then(({ ProjectEditor }) => ({ default: ProjectEditor })))
const Services = lazy(() => import('./screens/Services.jsx').then(({ Services }) => ({ default: Services })))

const pages = {
  dashboard: ['Dashboard', 'Manage your website and enquiries.'],
  projects: ['Projects', 'Manage project details, cover images and publication status.'],
  services: ['Services', 'Manage the services visitors see on the Ghar One website.'],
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
  const page = location.hash.slice(1)
  return Object.hasOwn(pages, page) ? page : 'dashboard'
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
  const [page, setPage] = useState(currentPage)
  const [status, save] = useSave(onExpired)
  const heading = useRef()
  const focusOnNavigation = useRef(false)
  const serviceGuard = useRef(null)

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
      if (nextPage === page) return
      if (!confirmLeave()) {
        history.replaceState(null, '', '#' + page)
        return
      }
      focusOnNavigation.current = true
      setPage(nextPage)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [page, confirmLeave])

  useEffect(() => {
    if (!focusOnNavigation.current) return
    focusOnNavigation.current = false
    window.scrollTo(0, 0)
    heading.current?.focus()
  }, [page])

  const [title, description] = pages[page]
  return (
    <>
      <a className="skip-link" href="#admin-content" onClick={(event) => {
        event.preventDefault()
        heading.current?.focus()
      }}>Skip to content</a>
      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-brand">
            <a href="#dashboard" className="wordmark">Ghar One</a>
            <span>Admin workspace</span>
          </div>
          <nav aria-label="Admin navigation">
            {Object.entries(pages).map(([key, [label]]) => (
              <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}>{label}</a>
            ))}
          </nav>
          <a href="/" className="website-link">View website</a>
        </aside>
        <main id="admin-content" className="workspace-main">
          <div className="mobile-bar">
            <div className="sidebar-brand"><a href="#dashboard" className="wordmark">Ghar One</a><span>Admin workspace</span></div>
            <span className="avatar" aria-hidden="true">GO</span>
          </div>
          <header className="account">
            <span>{admin.email}</span>
            <button className="button" disabled={status.busy} onClick={() => confirmLeave() && save(async () => {
              await adminApi('/logout', { method: 'POST' })
              onLogout()
            }, '')}>{status.busy ? 'Signing out…' : 'Sign out'}</button>
          </header>
          <Feedback state={status} />
          <div className="page-heading">
            <h1 ref={heading} tabIndex={-1}>{title}</h1>
            <p>{description}</p>
          </div>
          <ScreenBoundary key={page}><Suspense fallback={<Loading />}>
            {page === 'dashboard' && <Dashboard onExpired={onExpired} />}
            {page === 'projects' && <ProjectEditor onExpired={onExpired} />}
            {page === 'services' && <Services onExpired={onExpired} guard={serviceGuard} confirmLeave={confirmLeave} />}
            {page === 'media' && <MediaLibrary onExpired={onExpired} />}
            {page === 'enquiries' && <Enquiries onExpired={onExpired} />}
            {page === 'settings' && <BusinessSettings onExpired={onExpired} />}
          </Suspense></ScreenBoundary>
        </main>
        <nav className="tabbar" aria-label="Quick navigation">
          {[['dashboard', 'Home', 'M4 11 12 4l8 7v9H4z'], ['enquiries', 'Enquiries', 'M4 5h16v11H9l-5 4z'], ['services', 'Services', 'm12 3 9 5-9 5-9-5zM3 14l9 5 9-5']].map(([key, label, d]) => (
            <a key={key} href={`#${key}`} aria-label={label} aria-current={page === key ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
            </a>
          ))}
          <details className="more" onClick={(event) => event.target.closest('a, button') && (event.currentTarget.open = false)}>
            <summary aria-label="More"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg></summary>
            <div className="more-menu">
              <a href="#projects">Projects</a><a href="#media">Media Library</a><a href="#settings">Settings</a><a href="/">View website</a>
              <button className="button" disabled={status.busy} onClick={() => confirmLeave() && save(async () => {
                await adminApi('/logout', { method: 'POST' })
                onLogout()
              }, '')}>Sign out</button>
            </div>
          </details>
        </nav>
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
    function restore(event) {
      if (!event.persisted) return
      adminCache.clear()
      setState({ loading: true })
      setAttempt((current) => current + 1)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    adminApi('/session', { signal: controller.signal }).then((admin) => setState({ admin })).catch((error) => {
      if (error.name !== 'AbortError') setState(error.status === 401 ? {} : { error: error.message })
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
