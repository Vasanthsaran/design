import { createRoot } from 'react-dom/client'
import ServiceDetailPage, { DetailLayout, ServicePagePreview } from './ServiceDetailPage.jsx'

const { pathname } = location
const slug = pathname.match(/^\/services\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)?.[1]
const root = createRoot(document.getElementById('root'))

if (window.parent !== window && /^\/service-detail(?:\.html)?\/?$/.test(pathname) && new URLSearchParams(location.search).has('preview')) {
  root.render(<DetailLayout status="loading" preview />)
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== window.parent ||
      event.data?.type !== 'service-preview') return
    root.render(<ServicePagePreview service={event.data.service} services={event.data.services} />)
  })
} else {
  root.render(<ServiceDetailPage slug={slug?.length <= 120 ? slug : null} />)
  // A service opened inside the directory and then reloaded shares its history with the directory: Back changes only
  // the address and leaves this page in place, so the page for that address is loaded.
  window.addEventListener('popstate', () => {
    if (location.pathname === pathname) return
    history.replaceState({ returning: true }, '')
    location.reload()
  })
}
