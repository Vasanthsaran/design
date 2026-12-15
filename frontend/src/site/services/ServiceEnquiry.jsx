import { useRef, useState } from 'react'
import notice from '../../../../backend/prisma/enquiry-notice.json'

export default function ServiceEnquiry({ service, preview }) {
  const [state, setState] = useState({})
  const [replyMethod, setReplyMethod] = useState('email')
  const pending = useRef(false)
  const attempt = useRef(null)

  async function submit(event) {
    event.preventDefault()
    if (preview || pending.current || state.sent) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const data = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, value.trim()]))
    const signature = JSON.stringify(data)
    pending.current = true
    setState({ busy: true })
    try {
      if (attempt.current?.signature !== signature) {
        attempt.current = { signature, id: crypto.randomUUID() }
      }
      const response = await fetch(`/api/services/${encodeURIComponent(service.slug)}/enquiries`, {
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
      setState({ sent: true })
    } catch {
      setState({ error: 'We could not confirm your enquiry was received. Please try again.' })
    } finally {
      pending.current = false
    }
  }

  return <section className="detail-enquiry" id="enquire" aria-labelledby="enquiry-heading">
    <div>
      <h2 className="detail-heading" id="enquiry-heading">Enquire about this service</h2>
      <p>Selected service <strong>{service.title}</strong></p>
      {preview && <p>Submissions are disabled in preview.</p>}
    </div>
    <div>
      {!state.sent && <form onSubmit={submit} aria-describedby="enquiry-privacy">
        <fieldset className="detail-enquiry-fields" disabled={preview || state.busy}>
          <label>How should we reply?
            <select value={replyMethod} onChange={(event) => setReplyMethod(event.target.value)}>
              <option value="email">Email</option>
              <option value="phone">Phone</option>
            </select>
          </label>
          {replyMethod === 'email' ? (
            <label key="email">Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          ) : <label key="phone">Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={35} required
            onInput={(event) => {
              const field = event.currentTarget
              const phone = field.value.trim()
              const valid = /^\+?[0-9(). -]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, ''))
              field.setCustomValidity(!phone || valid ? '' : 'Enter a phone number with 7 to 15 digits.')
            }} /></label>}
          <label className="detail-enquiry-wide">Short project description
            <textarea name="message" rows={4} maxLength={1000} required aria-describedby="enquiry-message-hint" />
            <span id="enquiry-message-hint">Share the work you have in mind. Leave out full addresses, identity numbers and payment details.</span>
          </label>
          <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div className="detail-enquiry-wide">
            <p id="enquiry-privacy">We use your contact details and description to reply about this service. Read our <a href="/privacy.html">Privacy Policy</a>.</p>
            <label className="detail-enquiry-consent">
              <input type="checkbox" name="replyConsent" value={notice.version} required />
              <span>I agree that Ghar One may contact me about this enquiry.</span>
            </label>
            <button className="chip-btn" type="submit">{state.busy ? 'Sending…' : 'Send enquiry'}</button>
          </div>
        </fieldset>
      </form>}
      <div role="status">{state.sent && <p>Thanks. Your enquiry has been received.</p>}</div>
      {state.error && <p className="detail-enquiry-error" role="alert">{state.error}</p>}
    </div>
  </section>
}
