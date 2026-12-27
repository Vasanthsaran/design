// Circular scroll-down cue at the bottom centre of the hero. Native anchor, so it works without JS
// and keeps the normal link semantics; smooth scrolling follows the page's reduced-motion rules.
export function ScrollCue({ hidden }) {
  return (
    <a className="home-scroll-cue" href="#services" aria-label="Scroll to services" hidden={hidden}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </a>
  )
}
