import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { env } from '../config/env.ts'

const bucket = env.S3_BUCKET
const client = bucket && env.S3_REGION ? new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
}) : undefined

export const mediaStorage = bucket && client ? {
  put(key: string, body: Uint8Array, contentType: string, variantFor?: string) {
    return client.send(new PutObjectCommand({
      Bucket: bucket, Key: key, Body: body, ContentType: contentType,
      ...(variantFor && { IfNoneMatch: '*', Metadata: { 'ghardone-asset-id': variantFor } }),
    }), { abortSignal: AbortSignal.timeout(15_000) })
  },
  get(key: string, abortSignal = AbortSignal.timeout(15_000)) {
    return client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal })
  },
  remove(key: string) {
    return client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(15_000) })
  },
} : undefined
