import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { adminApi, adminCache, prefetchAdminWorkspace } from './adminApi.js'
import { watchCacheChanges } from '../shared/resourceCache.js'
import { Failed, Feedback, Field, Loading, Notice, useResource, useSave } from './workspace-ui.jsx'
import { adminDisplayName, AdminHeader, AdminNav } from './admin-ui.jsx'
import './admin-ui.css'
import { useWebsiteStatus } from './useWebsiteStatus.js'

const BusinessSettings = lazy(() => import('./screens/BusinessSettings.jsx').then((module) => ({ default: module.BusinessSettings })))
const Dashboard = lazy(() => import('./screens/Dashboard.jsx').then((module) => ({ default: module.Dashboard })))
const Enquiries = lazy(() => import('./screens/Enquiries.jsx').then((module) => ({ default: module.Enquiries })))
const MediaLibrary = lazy(() => import('./screens/MediaLibrary.jsx').then((module) => ({ default: module.MediaLibrary })))
const More = lazy(() => import('./screens/More.jsx').then((module) => ({ default: module.More })))
const ProjectEditor = lazy(() => import('./screens/ProjectEditor.jsx').then((module) => ({ default: module.ProjectEditor })))
const SearchDialog = lazy(() => import('./SearchDialog.jsx').then((module) => ({ default: module.SearchDialog })))
const Services = lazy(() => import('./screens/Services.jsx').then((module) => ({ default: module.Services })))
const SubServiceIndex = lazy(() => import('./screens/SubServiceIndex.jsx').then((module) => ({ default: module.SubServiceIndex })))

const pages = {
  dashboard: { title: 'Overview' },
  projects: { title: 'Projects', description: 'Completed work, drafts and upcoming projects.' },
  services: { title: 'Services', description: 'Everything in your service catalogue.' },
  'sub-services': { title: 'Sub-services & pricing', description: 'Options and prices under each service.' },
  media: { title: 'Media library', description: 'Photos for your projects and services.' },
  enquiries: { title: 'Enquiries', description: 'Customer requests and their status.' },
  settings: { title: 'Business settings', description: 'The business details shown on your website.' },
  more: { title: 'More', description: 'Everything else in your workspace.' },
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
      <section className="login-hero photo-blue" aria-hidden="true">
        <img src="/admin-hero.webp" alt="" width="1000" height="750" fetchPriority="high" />
        <div><strong>Ghar One</strong><p>Admin workspace</p></div>
      </section>
      <div className="login-body">
        <section className="panel login-panel">
          <h1>Admin sign in</h1>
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

// The counts come from the same cached lists as the sections below, and the banner keeps its size while they load.
function OverviewBanner({ admin, heading, onExpired }) {
  const services = useResource('/services', onExpired)
  const projects = useResource('/projects', onExpired)
  const total = (list) => list ? String(list.length).padStart(2, '0') : '–'
  return <section className="overview photo-blue" aria-labelledby="admin-title">
    <img src="/admin-hero.webp" alt="" width="1000" height="750" fetchPriority="high" />
    <div className="overview-copy">
      <p>Hai, {adminDisplayName(admin)}</p>
      <h1 id="admin-title" ref={heading} tabIndex={-1}>Overview</h1>
      <dl>
        <div><dt>Total services</dt><dd>{total(services.data?.filter((service) => !service.archivedAt))}</dd></div>
        <div><dt>Total projects</dt><dd>{total(projects.data)}</dd></div>
      </dl>
    </div>
  </section>
}

function Workspace({ admin, onExpired, onLogout }) {
  const [route, setRoute] = useState(currentPage)
  const [hero, setHero] = useState(null)
  const [searching, setSearching] = useState(false)
  const websiteStatus = useWebsiteStatus()
  const enquiries = useResource('/enquiries', onExpired)
  const newEnquiries = enquiries.data?.filter((entry) => entry.status === 'NEW').length ?? 0
  const [page, target, section] = route.split('/')
  const [status, save] = useSave(onExpired)
  const heading = useRef()
  const focusOnNavigation = useRef(false)
  const editorGuard = useRef(null)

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
    const guard = editorGuard.current
    return !guard?.busy && (!guard?.dirty || window.confirm('Discard your unsaved changes?'))
  }, [])

  useEffect(() => {
    function beforeUnload(event) {
      if (!editorGuard.current?.dirty && !editorGuard.current?.busy) return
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

  // Leaves an editor that has saved or already confirmed, so it does not ask about unsaved changes again.
  const leaveTo = useCallback((next) => {
    history.pushState(null, '', '#' + next)
    focusOnNavigation.current = true
    setRoute(next)
  }, [])

  useEffect(() => {
    if (!focusOnNavigation.current) return
    focusOnNavigation.current = false
    window.scrollTo(0, 0)
    heading.current?.focus()
  }, [route])

  const config = hero ?? (page === 'projects' && target
    ? { title: target === 'new' ? 'Add Project' : 'Edit Project', description: 'Project details, cover photo and visibility.' }
    : pages[page])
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
        <AdminNav page={page} newEnquiries={newEnquiries} websiteStatus={websiteStatus} busy={status.busy} logout={logout} />
        <div className="admin-body">
          <AdminHeader admin={admin} busy={status.busy} logout={logout} websiteStatus={websiteStatus} onSearch={() => setSearching(true)} />
          <main id="admin-content" className={`admin-main page-${page}`}>
            {page === 'dashboard' ? <OverviewBanner admin={admin} heading={heading} onExpired={onExpired} /> : <div className="page-head">
              <h1 id="admin-title" ref={heading} tabIndex={-1}>{config.title}</h1>
              {config.description && <p>{config.description}</p>}
            </div>}
            <Feedback state={status} />
            <ScreenBoundary key={page}>
              <Suspense fallback={<Loading />}>
                {page === 'dashboard' && <Dashboard onExpired={onExpired} />}
                {page === 'projects' && <ProjectEditor onExpired={onExpired} target={target} leaveTo={leaveTo} guard={editorGuard} confirmLeave={confirmLeave} />}
                {page === 'services' && <Services onExpired={onExpired} target={target} openSub={section === 'sub'} leaveTo={leaveTo}
                  guard={editorGuard} confirmLeave={confirmLeave} onHero={setHero} />}
                {page === 'sub-services' && <SubServiceIndex onExpired={onExpired} />}
                {page === 'media' && <MediaLibrary onExpired={onExpired} />}
                {page === 'enquiries' && <Enquiries onExpired={onExpired} selectedId={target} />}
                {page === 'settings' && <BusinessSettings onExpired={onExpired} />}
                {page === 'more' && <More newEnquiries={newEnquiries} websiteStatus={websiteStatus} busy={status.busy} logout={logout} />}
              </Suspense>
            </ScreenBoundary>
          </main>
        </div>
      </div>
      {searching && <Suspense fallback={null}><SearchDialog onExpired={onExpired} onClose={() => setSearching(false)} /></Suspense>}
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
