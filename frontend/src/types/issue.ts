export type IssueCategory =
  | 'Roads & Potholes'
  | 'Garbage & Sanitation'
  | 'Water Leakage'
  | 'Streetlights'
  | 'Drainage & Waterlogging'
  | 'Footpaths & Parks'

export type IssuePriority = 'critical' | 'high' | 'medium' | 'low'

export type IssueStatus = 'reported' | 'verified' | 'in_progress' | 'resolved'

export interface IssueComment {
  id: string
  authorName: string
  ward: string
  timeAgo: string
  text: string
  isAuthority?: boolean
}

export interface ResolutionUpdate {
  id: string
  status: IssueStatus
  label: string
  detail: string
  department: string
  timestamp: string
}

export interface CivicIssue {
  id: string
  ticketCode: string
  authorName: string
  authorHandle: string
  ward: string
  locality: string
  timeAgo: string
  createdAtMs: number
  category: IssueCategory
  priority: IssuePriority
  status: IssueStatus
  department: string
  title: string
  description: string
  imageUrl?: string
  imageAlt?: string
  affectedCount: number
  isAffectedByMe: boolean
  isBookmarked: boolean
  isFollowing: boolean
  isMine: boolean
  shareCount: number
  feedBucket: 'for_you' | 'following' | 'both'
  distanceKm: number
  comments: IssueComment[]
  updates: ResolutionUpdate[]
}

export interface NewIssueDraft {
  title: string
  description: string
  category: IssueCategory
  locality: string
  imageUrl?: string
  imageAlt?: string
}

export interface MunicipalUpdateItem {
  id: string
  type: 'announcement' | 'work_started' | 'resolved'
  department: string
  title: string
  summary: string
  ward: string
  timeAgo: string
  ticketCode?: string
}

export interface ActivityNotification {
  id: string
  type: 'affected' | 'comment' | 'status' | 'announcement'
  title: string
  description: string
  timeAgo: string
  unread: boolean
  issueId?: string
}
