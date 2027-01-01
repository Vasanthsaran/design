import { AdminIcon, IconTile, morePages, WebsiteStatus } from '../admin-ui.jsx'

export function More({ newEnquiries, websiteStatus, busy, logout }) {
  return <>
    <ul className="row-list">{morePages.map(([key, label, icon, description]) => <li key={key}>
      <a className="list-row" href={`#${key}`}>
        <IconTile name={icon} />
        <span className="row-copy"><strong>{label}</strong><span>{description}</span></span>
        {key === 'enquiries' && newEnquiries > 0 && <span className="badge badge-new">{newEnquiries} new</span>}
        <AdminIcon name="chevron" />
      </a>
    </li>)}</ul>
    <ul className="row-list">
      <li><a className="list-row" href="/">
        <IconTile name="external" />
        <span className="row-copy"><strong>View website</strong><WebsiteStatus status={websiteStatus} /></span>
        <AdminIcon name="chevron" />
      </a></li>
      <li><button type="button" className="list-row" disabled={busy} onClick={logout}>
        <IconTile name="logout" />
        <span className="row-copy"><strong>{busy ? 'Signing out…' : 'Sign out'}</strong></span>
      </button></li>
    </ul>
  </>
}
