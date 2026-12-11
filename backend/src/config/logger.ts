export function log(level: 'info' | 'error', event: string, fields: Record<string, unknown> = {}) {
  const output = level === 'error' ? console.error : console.info
  output(JSON.stringify({ time: new Date().toISOString(), level, event, ...fields }))
}
