import { createRoot } from 'react-dom/client'
import SiteFooter from '../shared/SiteFooter.jsx'
import { useBusinessSettings } from '../shared/useBusinessSettings.js'
import '../shared/site-theme.css'
import './policy-page.css'

function PrivacyPolicy({ business }) {
  return <>
    <section>
      <h2>What we collect</h2>
      <p>When you send an enquiry, we collect the service you select, one email address or phone number for replies, and your short project description. The estimate request form also collects your name. We record when you agreed to be contacted about that enquiry and which notice you saw. Earlier enquiries may also include the location supplied at the time.</p>
    </section>
    <section>
      <h2>How we use it</h2>
      <p>We use the information to respond to your enquiry. It goes to our website database, where authorised members of our team can review and follow up. If you email or call directly, the providers that carry the message or call handle it as part of that service.</p>
      <p>The website records technical request information, such as response status and timing. It uses a short-lived rate-limit window to help prevent repeated or automated submissions.</p>
    </section>
    <section>
      <h2>Cookies and browser storage</h2>
      <p>Our admin workspace uses a session cookie to keep signed-in administrators authenticated. The cookie expires after eight hours and is cleared on sign-out. Public pages serve their fonts locally and use no analytics or marketing cookies.</p>
    </section>
    <section>
      <h2>Retention and privacy requests</h2>
      <p>Enquiries are kept in our website database and are available to the team after the enquiry is closed. You can ask about information we hold about you, request a correction or deletion, or ask us to stop contacting you about an enquiry.</p>
      {business.privacyEmail && <p>Email <a href={`mailto:${business.privacyEmail}?subject=Privacy%20request`}>{business.privacyEmail}</a> and tell us how to identify your enquiry. Include only the details we need to find it.</p>}
    </section>
  </>
}

function Terms() {
  return <>
    <section>
      <h2>Using this website</h2>
      <p>Use this website to explore our services and request a reply about your project. A service enquiry starts a conversation. Any agreement for work is made separately.</p>
    </section>
    <section>
      <h2>Before agreeing to work</h2>
      <p>Review the scope, total price, applicable taxes and any other charges for your project before you agree to proceed. The terms of any work should be recorded in the agreement for that project.</p>
    </section>
    <section>
      <h2>Project details and images</h2>
      <p>Service pages explain the types of work available. Where a service page lists a specific completed project, the project is identified in its own section. In an enquiry, share a brief description and a way to contact you.</p>
    </section>
    <section>
      <h2>Questions</h2>
      <p>Use the contact links below to reach us. See our <a href="/privacy.html">Privacy Policy</a> for information about the details you share with us.</p>
    </section>
  </>
}

function PolicyPage() {
  const business = useBusinessSettings()
  const privacy = /^\/privacy(?:\.html)?\/?$/.test(location.pathname)
  return <>
    <main className="policy-page">
      <a href="/">{business.businessName} home</a>
      <h1>{privacy ? 'Privacy Policy' : 'Terms'}</h1>
      {business.legalName && <p>{business.legalName}</p>}
      {privacy ? <PrivacyPolicy business={business} /> : <Terms />}
    </main>
    <SiteFooter business={business} />
  </>
}

createRoot(document.getElementById('root')).render(<PolicyPage />)
