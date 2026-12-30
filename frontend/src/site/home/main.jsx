import { createRoot } from 'react-dom/client'
import HomePage from './HomePage.jsx'

// Refreshing Home should open the hero even after visiting a section.
history.scrollRestoration = 'manual'
// Going back here from a reloaded service page also counts as a refresh, but keeps the section (serviceDetailMain.jsx).
const returning = history.state?.returning
if (performance.getEntriesByType('navigation')[0]?.type === 'reload' && location.hash) {
  history.replaceState(null, '', location.pathname + location.search + (returning ? location.hash : ''))
}

createRoot(document.getElementById('root')).render(<HomePage />)
