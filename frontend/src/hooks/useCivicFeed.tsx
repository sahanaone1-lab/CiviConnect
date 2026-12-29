import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import {
  DEPARTMENT_BY_CATEGORY,
  INITIAL_CIVIC_ISSUES,
  INITIAL_NOTIFICATIONS,
} from '@/utils/mockIssues'
import type {
  ActivityNotification,
  CivicIssue,
  NewIssueDraft,
} from '@/types/issue'

interface CivicFeedContextValue {
  issues: CivicIssue[]
  notifications: ActivityNotification[]
  unreadCount: number
  bookmarkedCount: number
  searchQuery: string
  setSearchQuery: (q: string) => void
  selectedIssue: CivicIssue | null
  openIssueDetails: (issue: CivicIssue) => void
  closeIssueDetails: () => void
  toggleAffected: (id: string) => void
  toggleBookmark: (id: string) => void
  toggleFollow: (id: string) => void
  incrementShare: (id: string) => void
  addComment: (id: string, text: string) => void
  addIssue: (draft: NewIssueDraft) => CivicIssue
  markAllNotificationsRead: () => void
}

const CivicFeedContext = createContext<CivicFeedContextValue | null>(null)

export function CivicFeedProvider({ children }: { children: ReactNode }) {
  const [issues, setIssues] = useState<CivicIssue[]>(INITIAL_CIVIC_ISSUES)
  const [notifications, setNotifications] =
    useState<ActivityNotification[]>(INITIAL_NOTIFICATIONS)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null)

  const selectedIssue = useMemo(
    () => issues.find((item) => item.id === selectedIssueId) ?? null,
    [issues, selectedIssueId],
  )

  const unreadCount = useMemo(
    () => notifications.filter((n) => n.unread).length,
    [notifications],
  )

  const bookmarkedCount = useMemo(
    () => issues.filter((item) => item.isBookmarked).length,
    [issues],
  )

  const openIssueDetails = useCallback((issue: CivicIssue) => {
    setSelectedIssueId(issue.id)
  }, [])

  const closeIssueDetails = useCallback(() => {
    setSelectedIssueId(null)
  }, [])

  const toggleAffected = useCallback((id: string) => {
    setIssues((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const nextAffected = !item.isAffectedByMe
        return {
          ...item,
          isAffectedByMe: nextAffected,
          affectedCount: Math.max(0, item.affectedCount + (nextAffected ? 1 : -1)),
        }
      }),
    )
  }, [])

  const toggleBookmark = useCallback((id: string) => {
    setIssues((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isBookmarked: !item.isBookmarked } : item,
      ),
    )
  }, [])

  const toggleFollow = useCallback((id: string) => {
    setIssues((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isFollowing: !item.isFollowing } : item,
      ),
    )
  }, [])

  const incrementShare = useCallback((id: string) => {
    setIssues((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, shareCount: item.shareCount + 1 } : item,
      ),
    )
  }, [])

  const addComment = useCallback((id: string, text: string) => {
    setIssues((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        return {
          ...item,
          comments: [
            ...item.comments,
            {
              id: `c-${Date.now()}`,
              authorName: 'Aarav Mehta',
              ward: 'Ward 12',
              timeAgo: 'Just now',
              text,
            },
          ],
        }
      }),
    )
  }, [])

  const addIssue = useCallback((draft: NewIssueDraft): CivicIssue => {
    const newIssue: CivicIssue = {
      id: `iss-${Date.now()}`,
      ticketCode: `CC-2026-${Math.floor(1500 + Math.random() * 499)}`,
      authorName: 'Aarav Mehta',
      authorHandle: '@aarav_w12',
      ward: 'Ward 12',
      locality: draft.locality,
      timeAgo: 'Just now',
      createdAtMs: Date.now(),
      category: draft.category,
      priority: 'medium',
      status: 'reported',
      department: DEPARTMENT_BY_CATEGORY[draft.category],
      title: draft.title,
      description: draft.description,
      imageUrl: draft.imageUrl,
      imageAlt: draft.imageAlt,
      affectedCount: 1,
      isAffectedByMe: true,
      isBookmarked: false,
      isFollowing: true,
      isMine: true,
      shareCount: 0,
      feedBucket: 'both',
      distanceKm: 0.2,
      comments: [],
      updates: [
        {
          id: `u-${Date.now()}`,
          status: 'reported',
          label: 'Issue reported (demo)',
          detail: 'Added locally to the CivicConnect social feed preview.',
          department: 'CivicConnect Intake',
          timestamp: 'Just now',
        },
      ],
    }

    setIssues((prev) => [newIssue, ...prev])
    return newIssue
  }, [])

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
  }, [])

  const value = useMemo(
    () => ({
      issues,
      notifications,
      unreadCount,
      bookmarkedCount,
      searchQuery,
      setSearchQuery,
      selectedIssue,
      openIssueDetails,
      closeIssueDetails,
      toggleAffected,
      toggleBookmark,
      toggleFollow,
      incrementShare,
      addComment,
      addIssue,
      markAllNotificationsRead,
    }),
    [
      issues,
      notifications,
      unreadCount,
      bookmarkedCount,
      searchQuery,
      selectedIssue,
      openIssueDetails,
      closeIssueDetails,
      toggleAffected,
      toggleBookmark,
      toggleFollow,
      incrementShare,
      addComment,
      addIssue,
      markAllNotificationsRead,
    ],
  )

  return (
    <CivicFeedContext.Provider value={value}>
      {children}
    </CivicFeedContext.Provider>
  )
}

export function useCivicFeed() {
  const ctx = useContext(CivicFeedContext)
  if (!ctx) {
    throw new Error('useCivicFeed must be used inside CivicFeedProvider')
  }
  return ctx
}
