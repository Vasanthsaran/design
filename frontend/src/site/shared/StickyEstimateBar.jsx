import './sticky-estimate-bar.css'

const digits = (phone) => phone.replace(/[^+0-9]/g, '')

// Mobile-only bar. Call and chat appear only when the owner has saved a phone number.
export default function StickyEstimateBar({ phone, businessName }) {
  const message = encodeURIComponent(`Hi ${businessName}, I'd like a free estimate for my project.`)
  return <div className="sticky-bar">
    {phone && <>
      <a className="sticky-bar-icon" href={`tel:${digits(phone)}`} aria-label="Call us">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" /></svg>
      </a>
      <a className="sticky-bar-icon" href={`https://wa.me/${digits(phone).replace('+', '')}?text=${message}`} aria-label="Chat on WhatsApp">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-4A8 8 0 1 1 8 18.8L4 20Z" /></svg>
      </a>
    </>}
    <a className="sticky-bar-estimate" href="/contact.html">Get an estimate</a>
  </div>
}
