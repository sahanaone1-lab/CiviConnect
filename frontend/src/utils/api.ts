export async function api<T = void>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Civic': '1' },
          body: JSON.stringify(body),
        },
  )
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && path !== 'login')
      window.location.assign('/login')
    throw Error(
      data?.detail || 'Could not reach Civic Connect. Please try again.',
    )
  }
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
