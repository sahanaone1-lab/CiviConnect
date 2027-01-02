import {
  createContext,
  useState,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'
import type {
  Authority,
  CitizenAccount,
  DemoCase,
  ActivityNotification,
  CivicIssue,
  ComplaintHistory,
  NewIssueDraft,
} from '@/types/issue'
import { api } from '@/utils/api'
import { uploadMediaToS3, type UploadedMediaKey } from '@/utils/media'
import { useLocation } from 'react-router-dom'
interface State {
  inboxTopic?: string
  warnings?: string[]
  hasMore: boolean
  offset?: number
  me: CitizenAccount
  authority?: Authority
  staff: boolean
  issues: CivicIssue[]
  accounts: CitizenAccount[]
  notifications: ActivityNotification[]
  followingHandles: string[]
}

function appendPage(state: State, page: State): State {
  const offset = state.offset ?? state.issues.length
  const existing = new Set(state.issues.map((i) => i.id))
  const accounts = new Map(page.accounts.map((a) => [a.id, a]))
  return {
    ...state,
    issues: [
      ...state.issues,
      ...page.issues.filter((i) => !existing.has(i.id)),
    ],
    hasMore: page.hasMore,
    offset: offset + page.issues.length,
    accounts: state.accounts.map((a) => ({
      ...a,
      reports: (a.reports ?? 0) + (accounts.get(a.id)?.reports ?? 0),
    })),
  }
}

// After the shared first page, fetch only rows needed by the current view.
// Database ordering is identical, so already loaded matches form the prefix.
function collection(path: string, search: string, state?: State | null) {
  if (!state?.hasMore) return ''
  if (path === '/municipal/complaints')
    return new URLSearchParams(search).has('completed') ? 'completed' : 'active'
  if (path === '/municipal/completed') return 'completed'
  if (path === '/bookmarks') return 'saved'
  if (path === '/my-complaints') return 'author'
  return ''
}
function prefixLength(feed: State, subset: string) {
  return feed.issues.filter((i) => {
    if (subset === 'saved') return i.isBookmarked
    if (subset === 'author') return i.isMine
    return (
      ['awaiting', 'resolved'].includes(i.status) === (subset === 'completed')
    )
  }).length
}

function useSession() {
  const [feed, set] = useState<State | null>()
  const { pathname, search } = useLocation()
  const subset = collection(pathname, search, feed)
  const [extra, setExtra] = useState<{
    base: State
    key: string
    page: State
  }>()
  const state =
    subset && extra && extra.base === feed && extra.key === subset
      ? extra.page
      : feed
  const [error, setError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  const sequence = useRef(0)
  const more = useRef<Promise<void> | null>(null)
  const loaded = useRef(0)
  const pending = useRef<Promise<void> | null>(null)
  const lastRead = useRef(0)
  const [revision, changed] = useState(0)
  const [pageError, setPageError] = useState(false)
  const signedOut = feed === null
  const refresh = useCallback((force = true, initial?: State) => {
    if (!force && pending.current) return pending.current
    if (!force && Date.now() - lastRead.current < 10000)
      return Promise.resolve()
    const version = ++sequence.current
    const read = initial ? Promise.resolve(initial) : api<State | null>('state')
    const request = read
      .then(async (next) => {
        // Keep the loaded scroll range intact while refreshing a longer feed.
        if (!next) loaded.current = 0
        while (
          next?.hasMore &&
          (next.offset ?? next.issues.length) < loaded.current &&
          version === sequence.current
        ) {
          const page: State | null = await api<State | null>(
            'state?offset=' + (next.offset ?? next.issues.length) + '&limit=60',
          )
          if (!page || page.me.id !== next.me.id) {
            next = page
            break
          }
          if (!page.issues.length && page.hasMore)
            throw Error('Unable to load more complaints.')
          next = appendPage(next, page)
        }
        if (version !== sequence.current) return
        lastRead.current = Date.now()
        setPageError(false)
        changed((v) => v + 1)
        setExtra(undefined)
        set(next)
        setError((msg) =>
          msg.startsWith('Could not refresh ') || msg === 'Server unavailable.'
            ? ''
            : msg,
        )
        if (next?.warnings?.length)
          setError(
            'Could not refresh ' +
              next.warnings.join(' and ') +
              '. Retry to update.',
          )
      })
      .finally(() => {
        if (version === sequence.current) pending.current = null
      })
    more.current = null
    pending.current = request
    return request
  }, [])
  async function signIn(values: Record<string, FormDataEntryValue>) {
    const result = await api<{ authority: boolean; state?: State }>('login', {
      ...values,
      remember: !!values.remember,
      includeState: true,
    })
    loaded.current = 0
    // Older servers and temporarily unavailable feeds use the regular state read.
    await refresh(true, result.state)
    return result.authority
  }
  useEffect(() => {
    const update = (force = false) =>
      refresh(force).catch(() =>
        setError('Could not refresh community data. Please retry.'),
      )
    const focus = () => update()
    const invalidate = () => update(true)
    if (!signedOut) focus()
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel('civic-feed')
      channel.current.onmessage = invalidate
    }
    window.addEventListener('focus', focus)
    const timer = setInterval(() => {
      if (!signedOut && document.visibilityState === 'visible') focus()
    }, 30000)
    return () => {
      channel.current?.close()
      channel.current = null
      clearInterval(timer)
      window.removeEventListener('focus', focus)
    }
  }, [refresh, signedOut])

  useEffect(() => {
    if (!subset || !feed || !state?.hasMore || pageError) return
    let live = true
    const offset = state === feed ? prefixLength(feed, subset) : state.offset!
    api<State | null>(
      'state?subset=' + subset + '&offset=' + offset + '&limit=60',
    )
      .then((page) => {
        if (!live) return
        if (!page || page.me.id !== feed.me.id) {
          void refresh().catch(() => setPageError(true))
          return
        }
        setExtra({
          base: feed,
          key: subset,
          page: appendPage({ ...state, offset }, page),
        })
      })
      .catch(() => {
        if (live) setPageError(true)
      })
    return () => {
      live = false
    }
  }, [feed, state, subset, pageError, refresh])

  const loadMore = useCallback(() => {
    if (subset || !state?.hasMore || more.current || pending.current) return
    const version = sequence.current
    const offset = state.offset ?? state.issues.length
    more.current = api<State | null>('state?offset=' + offset + '&limit=60')
      .then((page) => {
        if (version !== sequence.current) return
        if (!page || page.me.id !== state.me.id) {
          void refresh().catch(() => setPageError(true))
          return
        }
        const next = appendPage(state, page)
        loaded.current = next.issues.length
        set(next)
      })
      .catch(() => setPageError(true))
      .finally(() => {
        more.current = null
      })
  }, [state, subset, refresh])
  const [filtered, setFiltered] = useState(false)
  useEffect(() => {
    if (subset || !state?.hasMore || pageError) return
    // Aggregate screens need every matching record. Home requests further pages on proximity.
    if (
      (pathname === '/dashboard' ||
        pathname === '/municipal/dashboard' ||
        pathname === '/municipal/explore') &&
      !filtered
    )
      return
    if (
      [
        '/',
        '/login',
        '/register',
        '/notifications',
        '/municipal/notifications',
      ].includes(pathname) ||
      pathname.startsWith('/profile') ||
      pathname.startsWith('/users/') ||
      pathname === '/municipal/profile' ||
      pathname === '/settings' ||
      pathname === '/municipal/settings' ||
      pathname === '/report' ||
      /^(\/municipal)?\/complaints\//.test(pathname)
    )
      return
    loadMore()
  }, [state, subset, pathname, search, filtered, pageError, loadMore])
  async function mutate(path: string, body: unknown = {}) {
    try {
      await api(path, body)
      channel.current?.postMessage('refresh')
      await refresh().catch(() =>
        setError('Saved. Retry to refresh the latest data.'),
      )
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  const act = (id: string, kind: string, text?: string) =>
    mutate('reports/' + id, { kind, text })
  const topic = state?.inboxTopic
  useEffect(()=>{
    if(!topic) return
    let disposed=false
    let cleanup=()=>{}
    let timer:number
    void import('@/lib/supabase').then(({supabase})=>{
      if(!supabase || disposed) return
      const channel=supabase.channel(topic).on('broadcast',{event:'refresh'},()=>{
        clearTimeout(timer)
        timer=window.setTimeout(()=>void refresh().catch(()=>setPageError(true)),200)
      }).subscribe()
      cleanup=()=>{void supabase.removeChannel(channel)}
    })
    return ()=>{disposed=true;clearTimeout(timer);cleanup()}
  },[topic,refresh])
  const [changes,patchComments]=useState<Record<string,CivicIssue['comments']>>({})
  function withComments(i:CivicIssue){
    const edits=changes[state!.me.id+i.id]
    if(!edits) return i
    const merged=new Map(i.comments.map(c=>[c.id,c]))
    for(const c of edits) if(c.deleted || !merged.has(c.id)) merged.set(c.id,c)
    return {...i,comments:[...merged.values()]}
  }
  const issues=(state?.issues??[]).map(withComments)
  function changeComment(id:string,remove:string,comment?:CivicIssue['comments'][number]){
    const key=state!.me.id+id
    patchComments(old=>({...old,[key]:[...(old[key]??[]).filter(c=>c.id!==remove),...(comment?[comment]:[])]}))
  }
  // Keep expanded histories across routes, isolated to the current session.
  const progressCache = useMemo(
    () => new Map<string, Promise<ComplaintHistory>>(),
    [state?.me.id, state?.staff],
  )
  const loadProgress = useCallback(
    (id: string, key: string, version: string) => {
      const cached = progressCache.get(key)
      if (cached) return cached
      const request = api<ComplaintHistory>(
        'reports/' + id + '/progress?v=' + encodeURIComponent(version),
      )
      progressCache.set(key, request)
      if (progressCache.size > 80)
        progressCache.delete(progressCache.keys().next().value!)
      request.catch(() => progressCache.delete(key))
      return request
    },
    [progressCache],
  )
  const notifications = state?.notifications ?? []
  // Profile tabs share reads for the current authenticated feed snapshot.
  const profileCache = useMemo(
    () => new Map<string, Promise<unknown>>(),
    [state?.me.id, revision],
  )
  return {
    ready: state !== undefined,
    hasMore: state?.hasMore,
    loadMore,
    loadProgress,
    pageError,
    retryPage: () => setPageError(false),
    revision,
    setFiltered,
    authenticated: !!state,
    me: state?.me!,
    authority: state?.authority,
    staff: state?.staff,
    error,
    setError,
    refresh,
    signIn,
    mutate,
    issues,
    notifications,
    accounts: state?.accounts ?? [],
    followingHandles: state?.followingHandles ?? [],
    profileCache,
    unreadCount: notifications.filter((n) => n.unread).length,
    bookmarkedCount: issues.filter((i) => i.isBookmarked).length,
    searchQuery,
    setSearchQuery,
    toggleAffected: (id: string, affected: boolean) =>
      mutate('reports/' + id, { kind: 'affected', affected }),
    deleteReport: (id: string) =>
      mutate('reports/' + id, { kind: 'delete', confirmed: true }),
    toggleFollow: (id: string) => act(id, 'follow'),
    toggleBookmark: (id: string) => act(id, 'bookmark'),
    incrementShare: (id: string) => act(id, 'share'),
    withComments,changeComment, communicationReady: !!topic,
    toggleFollowUser: (handle: string) => mutate('follow/' + handle),
    markAllNotificationsRead: () => mutate('read'),
    async addIssue(draft: NewIssueDraft) {
      const files = draft.files ?? []
      const s3Keys: UploadedMediaKey[] = []
      if (files.length > 0) {
        for (let idx = 0; idx < files.length; idx++) {
          const uploaded = await uploadMediaToS3(
            files[idx],
            'complaint',
            undefined,
            draft.images?.[idx]?.alt,
          )
          s3Keys.push(uploaded)
        }
      } else {
        for (const i of draft.images ?? []) {
          const blob = await (await fetch(i.url)).blob()
          s3Keys.push(await uploadMediaToS3(blob, 'complaint', undefined, i.alt))
        }
      }
      const { files: _ignored, ...rest } = draft
      void _ignored
      const ticket = await api<{ ticketCode: string; demo?: DemoCase }>(
        'reports',
        { ...rest, images: [], imageKeys: s3Keys },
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
      {value.error && value.ready && (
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
      {value.hasMore && value.pageError && (
        <button
          className="fixed z-50 bottom-8 left-4 bg-card p-3"
          onClick={value.retryPage}
        >
          Some records are unavailable. Retry
        </button>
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

export function useComplaint(id: string | undefined) {
  const { issues, hasMore, revision, withComments } = useCivicFeed()
  const known = issues.find((i) => i.id === id)
  const [extra, setExtra] = useState<{
    id: string
    issue?: CivicIssue
    error?: boolean
  }>()
  const [retry, request] = useState(0)
  useEffect(() => {
    if (known || !id || !hasMore) return
    let live = true
    api<State | null>('state?focus=' + encodeURIComponent(id))
      .then((data) => {
        if (live) setExtra({ id, issue: data?.issues[0] })
      })
      .catch(() => {
        if (live) setExtra({ id, error: true })
      })
    return () => {
      live = false
    }
  }, [known, id, hasMore, revision, retry])
  const result = hasMore && extra?.id === id ? extra : undefined
  const issue = known ?? (result?.issue && withComments(result.issue))
  const notice =
    !issue && hasMore ? (
      result?.error ? (
        <button
          onClick={() => {
            setExtra(undefined)
            request((v) => v + 1)
          }}
        >
          Could not load complaint. Retry
        </button>
      ) : !result ? (
        <p className="p-5">Loading complaint…</p>
      ) : null
    ) : null
  return { issue, notice }
}

export function FeedEnd() {
  const { loadMore, hasMore, pageError, retryPage } = useCivicFeed()
  const end = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!end.current || !hasMore || pageError) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMore()
      },
      { rootMargin: '600px' },
    )
    observer.observe(end.current)
    return () => observer.disconnect()
  }, [hasMore, pageError, loadMore])
  return hasMore ? (
    <button
      className="w-full py-4 text-sm text-primary"
      ref={end}
      onClick={pageError ? retryPage : loadMore}
    >
      {pageError ? 'Could not load more. Retry' : 'Load more complaints'}
    </button>
  ) : null
}
