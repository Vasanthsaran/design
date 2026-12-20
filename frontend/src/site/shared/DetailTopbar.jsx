import { ServiceBrand } from '../services/ServiceIcons.jsx'
import './site-theme.css'
import '../services/service-catalogue.css'
import '../services/directory-reset.css'
import '../services/service-detail.css'

export default function DetailTopbar({ businessName, href = '/', label = 'Back to home', children }) {
  return <header className="detail-topbar">
    <a className="detail-back" href={href} aria-label={label}>‹</a>
    <ServiceBrand businessName={businessName} />
    {children}
  </header>
}
