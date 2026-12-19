import { createRoot } from 'react-dom/client'
import HomePage from './HomePage.jsx'

// Refreshing Home should open the hero even after visiting a section.
history.scrollRestoration = 'manual'
if (performance.getEntriesByType('navigation')[0]?.type === 'reload' && location.hash) {
  history.replaceState(history.state, '', location.pathname + location.search)
}

createRoot(document.getElementById('root')).render(<HomePage />)
