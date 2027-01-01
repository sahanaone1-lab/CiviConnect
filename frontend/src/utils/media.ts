import { api } from './api'

export type MediaKind = 'complaint' | 'resolution' | 'profile' | 'chat'

export interface MediaConfig {
  provider: 's3'
  s3Configured: boolean
  cloudfrontDomain: string | null
  region: string | null
  maxBytes: number
  allowedTypes: string[]
}

export interface UploadedMediaKey {
  objectKey: string
  thumbnailKey?: string | null
  contentType: string
  fileSize: number
  etag?: string
  url: string
  thumbnailUrl?: string | null
  alt?: string
}

let cachedConfig: Promise<MediaConfig> | null = null

export function getMediaConfig(): Promise<MediaConfig> {
  if (!cachedConfig) {
    cachedConfig = api<MediaConfig>('media/config').catch((err) => {
      cachedConfig = null
      throw err
    })
  }
  return cachedConfig
}

/**
 * Strip query string (?v=...) to derive a canonical URL key for deduplication.
 */
export function canonicalImageKey(url: string): string {
  const clean = (url || '').trim()
  if (!clean) return ''
  try {
    const parsed = new URL(clean, window.location.origin)
    return `${parsed.origin}${parsed.pathname}`.replace(/\/thumbnails\//, '/')
  } catch {
    return clean.split('?', 1)[0].replace(/\/thumbnails\//, '/')
  }
}

/**
 * Unified CloudFront image URL resolver.
 * Feed & card views prefer the WebP thumbnail URL; original views use full-res.
 */
export function resolveImageUrl(
  src: string,
  options: {
    variant?: 'card' | 'feed' | 'original'
    thumbnailSrc?: string
  } = {},
): string {
  const { variant = 'original', thumbnailSrc } = options
  if (!src) return ''
  if (variant !== 'original' && thumbnailSrc) return thumbnailSrc
  return src
}

/**
 * Compress an image client-side before upload to cut upload time and storage cost.
 */
export async function compressImageFile(
  file: Blob,
  maxDimension = 1920,
  quality = 0.84,
): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return file
  }
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    if (scale === 1 && file.size <= 350 * 1024) {
      bitmap.close?.()
      return file
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close?.()
      return file
    }
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const targetMime = file.type === 'image/png' ? 'image/webp' : file.type || 'image/jpeg'
    const encoded = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), targetMime, quality),
    )
    if (encoded && encoded.size > 0 && encoded.size < file.size) {
      return encoded
    }
    return file
  } catch {
    return file
  }
}

/**
 * Upload an image exclusively to Amazon S3 via a server-issued presigned PUT URL.
 * Throws a clear error if S3 is unavailable or the upload fails (no fallback).
 */
export async function uploadMediaToS3(
  file: Blob,
  kind: MediaKind,
  complaintId?: string,
  alt?: string,
): Promise<UploadedMediaKey> {
  const cfg = await getMediaConfig()
  if (!cfg.s3Configured) {
    throw new Error('Amazon S3 image storage is currently unavailable. Please try again later.')
  }

  const compressed = await compressImageFile(file)
  const contentType =
    compressed.type && cfg.allowedTypes.includes(compressed.type)
      ? compressed.type
      : 'image/jpeg'

  const putOnce = async () => {
    // Always request a fresh presigned URL for every upload attempt
    const presign = await api<{
      url: string
      method: string
      headers: Record<string, string>
      objectKey: string
      thumbnailKey: string | null
      expiresIn?: number
    }>('media/presign', {
      kind,
      contentType,
      fileSize: compressed.size,
      complaintId,
    })

    // Send the exact signed Content-Type and Cache-Control headers
    const uploadHeaders: Record<string, string> = {}
    if (presign.headers['Content-Type']) {
      uploadHeaders['Content-Type'] = presign.headers['Content-Type']
    }
    if (presign.headers['Cache-Control']) {
      uploadHeaders['Cache-Control'] = presign.headers['Cache-Control']
    }

    const putResp = await fetch(presign.url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      method: presign.method || 'PUT',
      headers: uploadHeaders,
      body: compressed,
    })
    return { presign, putResp }
  }

  let { presign, putResp } = await putOnce()
  // Retry once with a fresh presigned URL if the first URL expired in transit
  if (putResp.status === 403) {
    ;({ presign, putResp } = await putOnce())
  }
  if (!putResp.ok) {
    throw new Error(
      `Could not upload photograph to Amazon S3 (HTTP ${putResp.status}). Please retry.`,
    )
  }

  const completed = await api<UploadedMediaKey>('media/complete', {
    kind,
    objectKey: presign.objectKey,
    complaintId,
  })
  return { ...completed, alt }
}
