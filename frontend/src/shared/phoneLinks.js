// Builds tel: and wa.me links for phone numbers entered by the owner or enquirers.
// An Indian mobile number (ten digits starting 6-9, optionally with a leading trunk zero or
// with 91 in front) gets the +91 country code. A number entered with a leading + keeps its own.
// Input with no digits returns undefined so callers can omit the link.
const indianMobile = /^[6-9]\d{9}$/

const digitsOf = (phone) => String(phone ?? '').replace(/\D/g, '')

// Returns the digits and whether they include a country code.
function parsePhone(phone) {
  const raw = String(phone ?? '').trim()
  const digits = digitsOf(raw)
  if (!digits) return undefined
  if (raw.startsWith('+')) return { digits, coded: true }
  const national = digits.replace(/^0(?=\d{10}$)/, '')
  if (indianMobile.test(national)) return { digits: `91${national}`, coded: true }
  if (/^91\d{10}$/.test(digits) && indianMobile.test(digits.slice(2))) return { digits, coded: true }
  return { digits, coded: false }
}

export function telHref(phone) {
  const parsed = parsePhone(phone)
  if (!parsed) return undefined
  return `tel:${parsed.coded ? '+' : ''}${parsed.digits}`
}

export function whatsappHref(phone, encodedText) {
  const parsed = parsePhone(phone)
  if (!parsed) return undefined
  return `https://wa.me/${parsed.digits}${encodedText ? `?text=${encodedText}` : ''}`
}
