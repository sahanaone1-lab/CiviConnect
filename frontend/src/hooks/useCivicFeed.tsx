import {
  createContext,
  useState,
  useContext,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import type {
  Authority,
  CitizenAccount,
  DemoCase,
  ActivityNotification,
  AffectedUserEntry,
  CivicIssue,
  NewIssueDraft,
} from '@/types/issue'
import { api, readPhoto } from '@/utils/api'
interface State {
  me: CitizenAccount
  authority?: Authority
  staff: boolean
  issues: CivicIssue[]
  accounts: CitizenAccount[]
  notifications: ActivityNotification[]
  affectedByUsers: AffectedUserEntry[]
  followingHandles: string[]
}

function useSession() {
  const [state, set] = useState<State | null>()
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [selected, setSelected] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const version = ++sequence.current
    const next = await api<State | null>('state')
    if (version === sequence.current) set(next)
  }, [])
  useEffect(() => {
    const update = () =>
      refresh().catch(() =>
        setError('Could not load community data. Please retry.'),
      )
    update()
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel('civic-feed')
      channel.current.onmessage = update
    }
    window.addEventListener('focus', update)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') update()
    }, 30000)
    return () => {
      channel.current?.close()
      channel.current = null
      clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [refresh])
  async function mutate(path: string, body: unknown = {}) {
    try {
      await api(path, body)
      channel.current?.postMessage('refresh')
      await refresh()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  const act = (id: string, kind: string, text?: string) =>
    mutate('reports/' + id, { kind, text })
  const issues = state?.issues ?? []
  const notifications = state?.notifications ?? []
  return {
    ready: state !== undefined,
    authenticated: !!state,
    me: state?.me!,
    authority: state?.authority,
    staff: state?.staff,
    error,
    setError,
    refresh,
    mutate,
    issues,
    notifications,
    accounts: state?.accounts ?? [],
    followingHandles: state?.followingHandles ?? [],
    affectedByUsers: state?.affectedByUsers ?? [],
    unreadCount: notifications.filter((n) => n.unread).length,
    bookmarkedCount: issues.filter((i) => i.isBookmarked).length,
    searchQuery,
    setSearchQuery,
    selectedIssue: issues.find((i) => i.id === selected) ?? null,
    openIssueDetails: (i: CivicIssue) => setSelected(i.id),
    closeIssueDetails: () => setSelected(''),
    toggleAffected: (id: string) => act(id, 'affected'),
    toggleFollow: (id: string) => act(id, 'follow'),
    toggleBookmark: (id: string) => act(id, 'bookmark'),
    incrementShare: (id: string) => act(id, 'share'),
    addComment: (id: string, text: string) => act(id, 'comment', text),
    toggleFollowUser: (handle: string) => mutate('follow/' + handle),
    markAllNotificationsRead: () => mutate('read'),
    async addIssue(draft: NewIssueDraft) {
      const images = await Promise.all(
        (draft.images ?? []).map(async (i) =>
          readPhoto(await (await fetch(i.url)).blob()),
        ),
      )
      const ticket = await api<{ ticketCode: string; demo?: DemoCase }>(
        'reports',
        {
          ...draft,
          images,
        },
      )
      channel.current?.postMessage('refresh')
      await refresh().catch(() => setError('Saved. Refresh to see the report.'))
      return ticket
    },
  }
}
const Context = createContext<ReturnType<typeof useSession> | null>(null)
export function CivicFeedProvider({ children }: { children: ReactNode }) {
  const value = useSession()
  return (
    <Context.Provider value={value}>
      {value.error && (
        <div
          role="alert"
          className="fixed bottom-20 inset-x-4 z-[100] mx-auto w-fit rounded-xl bg-secondary text-white p-4"
        >
          {value.error}{' '}
          <button
            className="underline"
            onClick={() => {
              value.setError('')
              value.refresh().catch(() => value.setError('Server unavailable.'))
            }}
          >
            Retry
          </button>{' '}
          <button onClick={() => value.setError('')}>Dismiss</button>
        </div>
      )}
      {children}
    </Context.Provider>
  )
}
export function useCivicFeed() {
  const ctx = useContext(Context)
  if (!ctx) throw Error('Missing feed provider')
  return ctx
}
