import { createRoot } from 'react-dom/client'
import HomePage from './HomePage.jsx'

// The public API only lists projects within individual services.
createRoot(document.getElementById('root')).render(<HomePage />)
