// Text helpers shared by the Pages Functions and the React pages, so server-rendered and client-side titles match.

export function clean(value, max = 500) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

// Shorten at a word boundary so titles and descriptions never end mid-word.
export function truncate(text, max) {
  const value = clean(text, max * 2)
  if (value.length <= max) return value
  const cut = value.slice(0, max - 1)
  const boundary = cut.lastIndexOf(' ')
  return (boundary > max * 0.6 ? cut.slice(0, boundary) : cut).replace(/[,;:\-–&\s]+$/, '') + '…'
}

export function serviceTitle(title, brand) {
  const name = clean(title, 120)
  const long = `${name} in Visakhapatnam | ${brand}`
  if (long.length <= 62) return long
  const short = `${name} | ${brand}`
  return short.length <= 70 ? short : truncate(short, 70)
}

export const projectTitle = (title, brand) => truncate(`${clean(title, 150)} | Projects | ${brand}`, 70)
