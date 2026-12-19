import { useRef, useState } from 'react'
import notice from '../../../../backend/prisma/enquiry-notice.json'
import { notifyCacheChange } from '../../shared/resourceCache.js'

export default function ServiceEnquiry({ services, catalogueMessage, businessName = 'Ghar One' }) {
  const query = new URLSearchParams(location.search)
  const requestedService = query.get('service')
  const [selectedService, setSelectedService] = useState(requestedService)
  const subServiceId = selectedService === requestedService ? query.get('subServiceId') : null
  const [state, setState] = useState({})
  const pending = useRef(false)
  const attempt = useRef(null)

  async function submit(event) {
    event.preventDefault()
    if (pending.current || state.sent) return
    const { serviceSlug, ...fields } = Object.fromEntries(new FormData(event.currentTarget))
    const data = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]))
    if (subServiceId) data.subServiceId = subServiceId
    const signature = JSON.stringify([serviceSlug, data])
    pending.current = true
    setState({ busy: true })
    try {
      if (attempt.current?.signature !== signature) {
        attempt.current = { signature, id: crypto.randomUUID() }
      }
      const response = await fetch(`/api/services/${encodeURIComponent(serviceSlug)}/enquiries`, {
        method: 'POST',
        credentials: 'omit',
        signal: AbortSignal.timeout?.(15_000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, submissionId: attempt.current.id }),
      })
      const result = await response.json()
      if (!response.ok || result?.success !== true) {
        if (response.status === 409) attempt.current = null
        setState({ error: result?.error?.message ?? 'Your enquiry could not be sent. Please try again.' })
        return
      }
      attempt.current = null
      notifyCacheChange(['admin'])
      setState({ sent: true })
    } catch {
      setState({ error: 'We could not confirm your enquiry was received. Please try again.' })
    } finally {
      pending.current = false
    }
  }

  return <section className="estimate-enquiry" id="enquire" aria-labelledby="enquiry-heading">
    <h2 id="enquiry-heading">Request an estimate</h2>
    <div>
      {catalogueMessage && <p role="status">{catalogueMessage}</p>}
      {!state.sent && <form onSubmit={submit} aria-describedby="enquiry-privacy">
        <fieldset className="detail-enquiry-fields" disabled={state.busy || !services.length}>
          <label>Your name<input name="name" autoComplete="name" placeholder="Full name" maxLength={100} pattern=".*\S.*" required /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={35}
            placeholder="+91" required
            onInput={(event) => {
              const field = event.currentTarget
              const phone = field.value.trim()
              const valid = /^\+?[0-9(). -]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, ''))
              field.setCustomValidity(!field.value || valid ? '' : 'Enter a phone number with 7 to 15 digits.')
            }} /></label>
          <fieldset className="estimate-services">
            <legend>What do you need?</legend>
            <div>
              {services.map(({ slug, title }) => <label key={slug}>
                <input type="radio" name="serviceSlug" value={slug} checked={slug === selectedService} onChange={() => setSelectedService(slug)} required />
                <span>{title}</span>
              </label>)}
            </div>
            {subServiceId && query.get('option') && <p>Selected option: {query.get('option')}</p>}
          </fieldset>
          <label>
            <span id="enquiry-message-label">Project details</span>
            <textarea name="message" rows={4}
              onInput={({ currentTarget }) => currentTarget.setCustomValidity(currentTarget.value && !currentTarget.value.trim() ? 'Enter your project details.' : '')} maxLength={1000} required aria-labelledby="enquiry-message-label" aria-describedby="enquiry-message-hint"
              placeholder="Tell us about your requirements" />
            <span id="enquiry-message-hint">Share the site locality and the work you have in mind. Leave out full addresses, identity numbers and payment details.</span>
          </label>
          <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div>
            <p id="enquiry-privacy">We use your name, contact details and description to reply about this service. Read our <a href="/privacy.html">Privacy Policy</a>.</p>
            <label className="detail-enquiry-consent">
              <input type="checkbox" name="replyConsent" value={notice.version} required />
              <span>I agree that {businessName} may contact me about this enquiry.</span>
            </label>
            <button className="chip-btn" type="submit">
              {state.busy ? 'Sending…' : 'Send my request'}
            </button>
          </div>
        </fieldset>
      </form>}
      <div role="status">{state.sent && <p>Thanks. Your enquiry has been received.</p>}</div>
      {state.error && <p className="detail-enquiry-error" role="alert">{state.error}</p>}
    </div>
  </section>
}
