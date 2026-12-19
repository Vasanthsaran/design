import { useRef, useState } from 'react'
import notice from '../../../../backend/prisma/enquiry-notice.json'
import { notifyCacheChange } from '../../shared/resourceCache.js'

export default function ServiceEnquiry({ service, preview, services, catalogueMessage, estimate = false, businessName = 'Ghar One', selectedOption = '', onSelectOption }) {
  const homepage = services !== undefined
  const [state, setState] = useState({})
  const [replyMethod, setReplyMethod] = useState('email')
  const pending = useRef(false)
  const attempt = useRef(null)

  async function submit(event) {
    event.preventDefault()
    if (preview || pending.current || state.sent) return
    const { serviceSlug = service?.slug, ...fields } = Object.fromEntries(new FormData(event.currentTarget))
    const data = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]))
    if (!data.subServiceId) delete data.subServiceId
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

  return <section className={estimate ? 'estimate-enquiry' : homepage ? 'home-enquiry' : 'detail-enquiry'} id={homepage && !estimate ? 'discuss-project' : 'enquire'}
    tabIndex={homepage ? -1 : undefined} aria-labelledby="enquiry-heading">
    {estimate ? <h2 id="enquiry-heading">Request an estimate</h2> : homepage ? <div>
      <p className="home-enquiry-eyebrow">Start a conversation</p>
      <h2 id="enquiry-heading">Tell us what<br /> you're planning.</h2>
      <p>Share a few details about your home project.</p>
    </div> : <div>
      <h2 className="detail-heading" id="enquiry-heading">Enquire about this service</h2>
      <p>Selected service <strong>{service.title}</strong></p>
      {preview && <p>Submissions are disabled in preview.</p>}
    </div>}
    <div>
      {estimate && catalogueMessage && <p role="status">{catalogueMessage}</p>}
      {!state.sent && <form onSubmit={submit} aria-describedby="enquiry-privacy">
        <fieldset className="detail-enquiry-fields" disabled={preview || state.busy || (homepage && !services.length)}>
          {!homepage && service.subServices?.length > 0 && <label className="detail-enquiry-wide">
            Sub-service (optional)
            <select id="sub-service-choice" name="subServiceId"
              value={service.subServices.some(({ id }) => id === selectedOption) ? selectedOption : ''}
              onChange={(event) => onSelectOption(event.target.value)}>
              <option value="">General enquiry</option>
              {service.subServices.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
            </select>
          </label>}
          {homepage ? <>
            {!estimate && <label><span id="enquiry-service-label">Service</span>
              <select name="serviceSlug" defaultValue="" aria-labelledby="enquiry-service-label" required>
                <option value="" disabled>{catalogueMessage ?? 'Select a service'}</option>
                {services.map(({ slug, title }) => <option key={slug} value={slug}>{title}</option>)}
              </select>
            </label>}
            <label>Your name<input name="name" autoComplete="name" placeholder="Full name" maxLength={100} pattern=".*\S.*" required /></label>
          </> : <label>How should we reply?
            <select value={replyMethod} onChange={(event) => setReplyMethod(event.target.value)}>
              <option value="email">Email</option>
              <option value="phone">Phone</option>
            </select>
          </label>}
          {!homepage && replyMethod === 'email' ? (
            <label key="email">Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          ) : <label key="phone">Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={35}
            placeholder={homepage ? '+91' : undefined} required
            onInput={(event) => {
              const field = event.currentTarget
              const phone = field.value.trim()
              const valid = /^\+?[0-9(). -]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, ''))
              field.setCustomValidity(!field.value || valid ? '' : 'Enter a phone number with 7 to 15 digits.')
            }} /></label>}
          {estimate && <fieldset className="estimate-services">
            <legend>What do you need?</legend>
            <div>
              {services.map(({ slug, title }) => <label key={slug}>
                <input type="radio" name="serviceSlug" value={slug} required />
                <span>{title}</span>
              </label>)}
            </div>
          </fieldset>}
          <label className="detail-enquiry-wide">
            <span id="enquiry-message-label">{homepage ? 'Project details' : 'Short project description'}</span>
            <textarea name="message" rows={4}
              onInput={({ currentTarget }) => currentTarget.setCustomValidity(currentTarget.value && !currentTarget.value.trim() ? 'Enter your project details.' : '')} maxLength={1000} required aria-labelledby="enquiry-message-label" aria-describedby="enquiry-message-hint"
              placeholder={homepage ? 'Tell us about your requirements' : undefined} />
            <span id="enquiry-message-hint">{estimate ? 'Share the site locality and the work you have in mind.' : 'Share the work you have in mind.'} Leave out full addresses, identity numbers and payment details.</span>
          </label>
          <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div className="detail-enquiry-wide">
            <p id="enquiry-privacy">We use your {homepage && 'name, '}contact details and description to reply about this service. Read our <a href="/privacy.html">Privacy Policy</a>.</p>
            <label className="detail-enquiry-consent">
              <input type="checkbox" name="replyConsent" value={notice.version} required />
              <span>I agree that {businessName} may contact me about this enquiry.</span>
            </label>
            <button className="chip-btn" type="submit">
              {state.busy ? 'Sending…' : estimate ? 'Send my request' : homepage ? 'Discuss Your Project' : 'Send enquiry'}
              {homepage && !estimate && <span aria-hidden="true">↗</span>}
            </button>
          </div>
        </fieldset>
      </form>}
      <div role="status">{state.sent && <p>Thanks. Your enquiry has been received.</p>}</div>
      {state.error && <p className="detail-enquiry-error" role="alert">{state.error}</p>}
    </div>
  </section>
}
