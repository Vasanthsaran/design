import { createRoot } from 'react-dom/client'
import HomePage from './HomePage.jsx'

// The public API only lists projects within individual services. The homepage
// process also stays hidden until the owner approves the steps.
createRoot(document.getElementById('root')).render(<HomePage />)
