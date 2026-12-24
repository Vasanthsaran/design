import { app } from './app.ts'
import { env } from './config/env.ts'
import { log } from './config/logger.ts'
import { db } from './database/prisma-client.ts'
import { startServerLogs } from './database/server-logs.ts'

const stopServerLogs = startServerLogs()
const server = app.listen(env.PORT, env.HOST, () => {
  log('info', 'server_listening', { host: env.HOST, port: env.PORT })
})
server.on('error', (error: NodeJS.ErrnoException) => {
  log('error', 'server_error', { code: error.code })
  shutdown(1)
})

let shuttingDown = false

function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  process.exitCode = exitCode
  const deadline = setTimeout(() => process.exit(1), 10_000)
  server.close(async () => {
    try {
      await stopServerLogs()
      await db.$disconnect()
    } catch {
      log('error', 'database_disconnect_failed')
      process.exitCode = 1
    } finally {
      clearTimeout(deadline)
    }
  })
}

process.once('SIGTERM', () => shutdown())
process.once('SIGINT', () => shutdown())
