import { useEffect, useState } from 'react'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { api } from '@/utils/api'
import type { CivicIssue } from '@/types/issue'

export interface Reaction {
  user_id: string
  created_at: string
}
export type Report = Pick<
  CivicIssue,
  | 'id'
  | 'ticketCode'
  | 'title'
  | 'status'
  | 'locality'
  | 'affectedCount'
  | 'createdAtMs'
  | 'imageUrl'
  | 'thumbnailUrl'
> & { recent?: Reaction[] }

export function useProfileRead<T>(path: string) {
  const { profileCache } = useCivicFeed()
  const [result, setResult] = useState<{
    path: string
    data?: T
    error?: boolean
  }>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    if (!path) return
    let live = true
    let request = profileCache.get(path)
    if (!request) {
      request = api<T>(path)
      profileCache.set(path, request)
      if (profileCache.size > 60)
        profileCache.delete(profileCache.keys().next().value!)
      request.catch(() => profileCache.delete(path))
    }
    request.then(
      (data) => {
        if (live) setResult({ path, data: data as T })
      },
      () => {
        if (live) setResult({ path, error: true })
      },
    )
    return () => {
      live = false
    }
  }, [path, profileCache, attempt])
  return {
    data: result?.path === path ? result.data : undefined,
    error: result?.path === path && result.error,
    retry: () => {
      setResult(undefined)
      retry((n) => n + 1)
    },
  }
}

export const dateLabel = (value: string | number, time = true) =>
  new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
    ...(time ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
export function useLimit(key: string, size: number) {
  const [page, update] = useState({ key, count: size })
  const limit = page.key === key ? page.count : size
  return { limit, more: () => update({ key, count: limit + size }) }
}
