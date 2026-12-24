type Level = 'info' | 'error'
type LogSink = (time: Date, level: Level, event: string, fields: Record<string, unknown>) => void

let sink: LogSink | undefined

export function setLogSink(next?: LogSink) {
  sink = next
}

export function log(level: Level, event: string, fields: Record<string, unknown> = {}) {
  const time = new Date()
  const output = level === 'error' ? console.error : console.info
  output(JSON.stringify({ time: time.toISOString(), level, event, ...fields }))
  sink?.(time, level, event, fields)
}
