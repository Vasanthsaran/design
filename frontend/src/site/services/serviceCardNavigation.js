// Shows a spinner on the service card the visitor opened, until the next page replaces this one. Only one card can be
// opening at a time, so repeated clicks do not start further navigations. Modified clicks (new tab, new window) leave
// this page unchanged, so they get no spinner.
const OPENING = 'is-opening'
// If the navigation is stopped or fails without leaving this page, the spinner is cleared after this long.
const WATCHDOG_MS = 20_000
let opening = null
let watchdog = 0

function reset() {
  clearTimeout(watchdog)
  if (opening) {
    opening.classList.remove(OPENING)
    opening.removeAttribute('aria-busy')
  }
  opening = null
}

export function openServiceCard(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (opening) {
    event.preventDefault()
    return
  }
  opening = event.currentTarget
  opening.classList.add(OPENING)
  opening.setAttribute('aria-busy', 'true')
  watchdog = setTimeout(reset, WATCHDOG_MS)
}

// Returning from a cached page, using the back button, or coming back to a hidden tab clears any spinner left behind.
if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', reset)
  window.addEventListener('popstate', reset)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reset()
  })
}
