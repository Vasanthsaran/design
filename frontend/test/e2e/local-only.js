// Importing this file keeps a test process on this machine: any connection to another host is refused before its name is
// even looked up. Requests made by Playwright itself (route.fetch, request) leave from Node, so the browser flag in
// playwright.config.js does not cover them.
import net from 'node:net'

const local = /^(?:localhost|127(?:\.\d{1,3}){3}|::1)$/
const connect = net.Socket.prototype.connect

net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0]
  const options = first !== null && typeof first === 'object' ? first
    : /^\d+$/.test(first) ? { host: typeof args[1] === 'string' ? args[1] : undefined } : { path: first }
  if (!options.path && !local.test(options.host ?? 'localhost')) {
    throw new Error(`Tests may only connect to this machine, not ${options.host}.`)
  }
  return connect.apply(this, args)
}
