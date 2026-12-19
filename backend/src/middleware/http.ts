import { randomUUID } from 'node:crypto'
import express from 'express'
import type { ErrorRequestHandler, RequestHandler, Response } from 'express'
import { log } from '../config/logger.ts'

export class HttpError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function ok(response: Response, data: unknown) {
  response.json({ success: true, data })
}

export function jsonBody(limit: string) {
  return express.json({ limit, inflate: false, reviver: (_key, value: unknown) => {
    if (typeof value === 'string' && value.includes('\0')) throw new SyntaxError('Null character in JSON string')
    return value
  } })
}

export const logRequest: RequestHandler = (request, response, next) => {
  const requestId = randomUUID()
  const started = performance.now()
  response.setHeader('X-Request-Id', requestId)
  response.once('finish', () => {
    log('info', 'http_request', {
      requestId,
      method: request.method,
      route: request.route?.path,
      status: response.statusCode,
      durationMs: Math.round(performance.now() - started),
    })
  })
  next()
}

const expectedErrors = new Map<string, HttpError>([
  ['P2002', new HttpError(409, 'CONFLICT', 'That page address is already in use.')],
  ['P2025', new HttpError(404, 'NOT_FOUND', 'This record no longer exists.')],
  ['P2034', new HttpError(409, 'CONFLICT', 'Another change was saved first. Reload the workspace before trying again.')],
  ['P2003', new HttpError(400, 'INVALID_REFERENCE', 'The selected image no longer exists.')],
  ['entity.parse.failed', new HttpError(400, 'INVALID_REQUEST', 'Invalid JSON request.')],
  ['entity.too.large', new HttpError(413, 'REQUEST_TOO_LARGE', 'The file or request is too large.')],
  ['charset.unsupported', new HttpError(415, 'INVALID_REQUEST', 'Unsupported character set. Use UTF-8.')],
  ['encoding.unsupported', new HttpError(415, 'INVALID_REQUEST', 'Unsupported request encoding.')],
])

export const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) return next(error)

  const failure = error instanceof HttpError
    ? error
    : error instanceof URIError
      ? new HttpError(400, 'INVALID_REQUEST', 'Invalid URL encoding')
      : expectedErrors.get(error?.code) ?? expectedErrors.get(error?.type)
        ?? new HttpError(500, 'INTERNAL_ERROR', 'An unexpected error occurred')

  const requestId = response.getHeader('X-Request-Id')
  if (failure.status >= 500) {
    log('error', 'http_error', {
      requestId,
      code: failure.code,
      errorName: error instanceof Error ? error.name : undefined,
    })
  }
  response.set('Cache-Control', 'no-store').status(failure.status).json({
    success: false,
    error: { code: failure.code, message: failure.message, requestId },
  })
}
