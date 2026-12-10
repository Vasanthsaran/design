import { app } from './app.ts'
import { env } from './config/env.ts'
import { log } from './config/logger.ts'
import { db } from './database/prisma-client.ts'

const server = app.listen(env.PORT, env.HOST, () => {
  log('info', 'server_listening', { host: env.HOST, port: env.PORT })
})
server.on('error', (error: NodeJS.ErrnoException) => {
  log('error', 'server_error', { code: error.code })
  process.exitCode = 1
})

function shutdown() {
  const deadline = setTimeout(() => process.exit(1), 10_000)
  deadline.unref()
  server.close(() => {
    db.$disconnect().catch(() => {
      log('error', 'database_disconnect_failed')
      process.exitCode = 1
    })
  })
}

process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
