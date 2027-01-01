const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const apiBase = base.endsWith('/api') ? base : base + '/api'

export function apiUrl(path: string) {
  return apiBase + '/' + path.replace(/^\/?api\//, '')
}

// Only coalesce simultaneous reads. A write starts a new generation so a
// pending response from an earlier session cannot overwrite a newer mutation.
const reads = new Map<string, Promise<unknown>>()
export function api<T = void>(path: string, body?: unknown): Promise<T> {
  if (body !== undefined) {
    reads.clear()
    return request<T>(path, body).finally(() => reads.clear())
  }
  const inflight = reads.get(path)
  if (inflight) return inflight as Promise<T>
  const read = request<T>(path).finally(() => {
    if (reads.get(path) === read) reads.delete(path)
  })
  reads.set(path, read)
  return read
}
async function request<T = void>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    apiUrl(path),
    body === undefined
      ? { credentials: 'include', signal: AbortSignal.timeout(20000) }
      : {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-Civic': '1' },
          body: JSON.stringify(body),
        },
  )
  const data = await response.json().catch(() => {
    if (response.ok) throw Error('Invalid response. Please retry.')
    return null
  })
  if (!response.ok) {
    if (response.status === 401 && path !== 'login')
      window.location.assign('/login')
    throw Error(
      data?.detail || 'Could not reach Civic Connect. Please try again.',
    )
  }
  if (data === null && body === undefined && !path.startsWith('state'))
    throw Error('Invalid response. Please retry.')
  return data
}
export function readPhoto(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(Error('Cannot read image.'))
    reader.readAsDataURL(file)
  })
}
