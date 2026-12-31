import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { serviceUrl } from './useServiceCatalogue.js'

// A tap opens the service inside this page from the list entry already loaded, while the rest is fetched. Mouse and
// keyboard visitors keep the normal navigation, which uses the page prefetched for them (servicePagePrefetch.js).
// Whenever something needed is missing, the link is simply followed.
let DetailPage
let lastPointer
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => { lastPointer = event.pointerType }, true)
}

function loadDetailPage() {
  import('./ServiceDetailPage.jsx').then((module) => { DetailPage = module.default }, () => {})
}

// The press before a click says what caused it. The click itself may not say, or may call a tap a mouse click, as WebKit
// can. Keyboards have no detail.
const isTap = ({ detail }) => detail !== 0 && lastPointer === 'touch'
const isPlain = (event) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
// The second tap of a double tap would land on whatever the opened service shows in the card's place.
const DOUBLE_TAP_MS = 350
const DOUBLE_TAP_PX = 40
const slugOf = (path) => path.match(/^\/services\/([a-z0-9-]+)\/?$/)?.[1]
const scrollInstantly = (top) => window.scrollTo({ top, behavior: 'instant' })

// Phones share the canonical address, so the page describes the service while it is open. Search engines are not
// affected: they read the server-rendered page. The title is set by the detail page itself.
function describe(service, listTitle) {
  const url = new URL(serviceUrl(service.slug), document.querySelector('link[rel="canonical"]')?.href ?? location.href).href
  const values = [
    ['link[rel="canonical"]', 'href', url],
    ['meta[property="og:url"]', 'content', url],
    ['meta[property="og:title"]', 'content', service.title],
    ['meta[property="og:description"]', 'content', service.seo?.description || service.summary],
    ['meta[name="description"]', 'content', service.seo?.description || service.summary],
  ]
  const restore = values.flatMap(([selector, name, value]) => {
    const element = document.querySelector(selector)
    if (!element || !value) return []
    const before = element.getAttribute(name)
    element.setAttribute(name, value)
    return () => element.setAttribute(name, before)
  })
  return () => {
    for (const undo of restore) undo()
    document.title = listTitle
  }
}

// `keepsListLinks`: links back to the list show the list already here. Without it they load the page, as the homepage
// does, because a visitor who follows a link to it expects its top.
export function useInstantService(services, { keepsListLinks = true } = {}) {
  const [service, setService] = useState(null)
  const list = useRef({ path: location.pathname, title: document.title, scroll: 0, tap: null })

  useEffect(() => {
    if (!matchMedia('(any-pointer: coarse)').matches) return
    if (!window.requestIdleCallback) return void setTimeout(loadDetailPage, 1000)
    requestIdleCallback(loadDetailPage, { timeout: 3000 })
  }, [])

  function show(next) {
    list.current.scroll = window.scrollY
    flushSync(() => setService(next))
  }

  function open(event, next) {
    const { nativeEvent } = event
    if (!DetailPage || event.defaultPrevented || !isPlain(nativeEvent) || !isTap(nativeEvent) || document.querySelector('.is-opening')) return false
    event.preventDefault()
    if (location.pathname !== list.current.path) return true
    list.current.tap = { x: nativeEvent.clientX, y: nativeEvent.clientY, at: performance.now() }
    // The browser records the list's scroll position here, so this comes before the content changes.
    history.pushState(null, '', serviceUrl(next.slug))
    // The homepage turns this off for its own entry, and a new entry would inherit that.
    history.scrollRestoration = 'auto'
    show(next)
    scrollInstantly(0)
    return true
  }

  useEffect(() => {
    function close() {
      flushSync(() => setService(null))
      scrollInstantly(list.current.scroll)
      document.querySelector(`main a[href="${serviceUrl(service.slug)}"]`)?.focus({ preventScroll: true })
    }
    function onPopState() {
      const slug = slugOf(location.pathname)
      if (service && slug === service.slug) return
      if (location.pathname === list.current.path) return service ? close() : undefined
      const next = !service && DetailPage && services.find((item) => item.slug === slug)
      if (next) show(next)
      else location.reload()
    }
    // Links back to the directory show the list that is already here. A new history entry is added, as the link would.
    function onClick(event) {
      const link = event.target.closest?.('a')
      if (!keepsListLinks || !service || !link || link.target || event.defaultPrevented || !isPlain(event)) return
      if (link.origin !== location.origin || link.pathname !== list.current.path || link.hash) return
      event.preventDefault()
      history.pushState(null, '', list.current.path)
      close()
    }
    function onRepeatedTap(event) {
      const { tap } = list.current
      if (!tap || performance.now() - tap.at >= DOUBLE_TAP_MS || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > DOUBLE_TAP_PX) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('popstate', onPopState)
    if (service) window.addEventListener('click', onRepeatedTap, true)
    document.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener('click', onRepeatedTap, true)
      document.removeEventListener('click', onClick)
    }
  }, [service, services, keepsListLinks])

  // Forward to a service can arrive before this page listens for it, as after a reload and Back. The list would then stay
  // under the service's address. A page that was loaded for that address is left alone, so this cannot repeat.
  useEffect(() => {
    const slug = slugOf(location.pathname)
    const [loaded] = performance.getEntriesByType('navigation')
    if (slug && loaded && slugOf(new URL(loaded.name).pathname) !== slug) location.reload()
  }, [])

  // Turns off the list page's own page-wide styles (home-page.css) before the service is painted.
  useLayoutEffect(() => {
    if (!service) return
    document.documentElement.dataset.serviceOpen = ''
    return () => { delete document.documentElement.dataset.serviceOpen }
  }, [service])

  useEffect(() => (service ? describe(service, list.current.title) : undefined), [service])

  return { service, DetailPage, open }
}
