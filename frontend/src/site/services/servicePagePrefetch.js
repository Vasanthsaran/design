import { watchCacheChanges } from '../../shared/resourceCache.js'

// Opening a service card loads a new document, so the page itself is prefetched, not its data. Speculation Rules are
// used because the browser hands that response to the navigation, even one still on its way. Chromium does not reuse
// a <link rel="prefetch"> document here: the click fetches the page a second time. The site's Content-Security-Policy
// allows these rules with 'inline-speculation-rules'. Browsers without them prefetch nothing: a background fetch would
// only be repeated by the click.
const INTENT_MS = 65
// Removing the rule makes the browser drop the copy, so a page opened later is not an old one.
const KEEP_MS = 30_000
// Moving slowly along the cards, or tabbing through them, must not fetch every page.
const MAX_COPIES = 3
const requested = new Map()

function drop(url) {
  requested.get(url)?.rules.remove()
  requested.delete(url)
}

function dropAll() {
  for (const url of [...requested.keys()]) drop(url)
}

function request(url) {
  if (requested.has(url) || requested.size >= MAX_COPIES) return
  const rules = document.createElement('script')
  rules.type = 'speculationrules'
  rules.textContent = JSON.stringify({ prefetch: [{ urls: [url], eagerness: 'immediate' }] })
  document.head.append(rules)
  requested.set(url, { rules, at: Date.now() })
  setTimeout(() => { if (requested.get(url)?.rules === rules) drop(url) }, KEEP_MS)
}

function dropOld() {
  for (const [url, { at }] of [...requested]) {
    const age = Date.now() - at
    if (age < 0 || age >= KEEP_MS) drop(url)
  }
}

if (typeof window !== 'undefined') {
  // Timers stop while a page waits in the back/forward cache or the computer sleeps, so the age is checked again there.
  window.addEventListener('pageshow', (event) => { if (event.persisted) dropAll() })
  for (const type of ['pointerdown', 'keydown', 'click']) window.addEventListener(type, dropOld, true)
  // An owner who has just saved a change in this browser must not be shown the page from before it.
  watchCacheChanges((scopes) => { if (scopes?.includes('public')) dropAll() })
}

// For pointer enter and focus. Passing over a card on the way elsewhere sends nothing. Touch sends nothing either: a
// finger that starts a scroll cannot be told from a tap in time, and browsers hold timers back while it is down.
export function prefetchService(event) {
  if (event.pointerType && event.pointerType !== 'mouse') return
  // Focus returned to a card after a touch is not a visitor choosing it.
  if (event.type === 'focus' && !event.currentTarget.matches(':focus-visible')) return
  if (!HTMLScriptElement.supports?.('speculationrules')) return
  const { connection } = navigator
  if (connection?.saveData || /2g$/.test(connection?.effectiveType ?? '')) return
  const card = event.currentTarget
  if (card.pathname === location.pathname || document.querySelector('.is-opening')) return

  const stop = new AbortController()
  const timer = setTimeout(() => {
    stop.abort()
    request(card.href)
  }, INTENT_MS)
  // A click starts the navigation itself, so a prefetch then would only repeat it.
  for (const type of ['pointerleave', 'blur', 'click']) {
    card.addEventListener(type, () => {
      stop.abort()
      clearTimeout(timer)
    }, { signal: stop.signal })
  }
}
