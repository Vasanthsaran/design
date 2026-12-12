import { useRef, useState } from 'react'
import { apiOrigin } from './useServiceCatalogue.js'

export default function ServiceEnquiry({ service, preview }) {
  const [state, setState] = useState({})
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
      const response = await fetch(`${apiOrigin}/api/services/${encodeURIComponent(service.slug)}/enquiries`, {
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
      {!state.sent && <form onSubmit={submit}>
        <fieldset className="detail-enquiry-fields" disabled={preview || state.busy}>
          <label>Name<input name="name" autoComplete="name" maxLength={100} required /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={35} required
            onInput={(event) => {
              const field = event.currentTarget
              const phone = field.value.trim()
              const valid = /^\+?[0-9(). -]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, ''))
              field.setCustomValidity(!phone || valid ? '' : 'Enter a phone number with 7 to 15 digits.')
            }} /></label>
          <label>Email address (optional)<input name="email" type="email" autoComplete="email" maxLength={254} /></label>
          <label>Project location<input name="location" maxLength={160} required /></label>
          <label className="detail-enquiry-wide">Project requirements<textarea name="message" rows={4} maxLength={3000} required /></label>
          <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
          <div className="detail-enquiry-wide">
            <button className="chip-btn" type="submit">{state.busy ? 'Sending…' : 'Send enquiry'}</button>
          </div>
        </fieldset>
      </form>}
      <div role="status">{state.sent && <p>Thanks. Your enquiry has been received.</p>}</div>
      {state.error && <p className="detail-enquiry-error" role="alert">{state.error}</p>}
    </div>
  </section>
}
