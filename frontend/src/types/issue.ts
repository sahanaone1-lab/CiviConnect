export type IssueCategory =
  | 'Roads & Potholes'
  | 'Garbage & Sanitation'
  | 'Water Leakage'
  | 'Streetlights'
  | 'Drainage & Waterlogging'
  | 'Footpaths & Parks'
  | 'Other'

export type IssuePriority = 'critical' | 'high' | 'medium' | 'low'

export type IssueStatus =
  | 'classified'
  | 'forwarded'
  | 'awaiting'
  | 'reopened'
  | 'reported'
  | 'verified'
  | 'in_progress'
  | 'resolved'

export interface IssueImage {
  url: string
  thumbnailUrl?: string
  alt: string
}

export interface CitizenAccount {
  demo?: boolean
  city?: string
  followers?: number
  following?: number
  reports?: number
  avatar?: string
  id: string
  name: string
  handle: string
  ward: string
  locality: string
  bio: string
  joinedLabel: string
  isVerifiedResident?: boolean
}

export interface AffectedUserEntry {
  userHandle: string
  issueId: string
  issueTicketCode: string
  issueTitle: string
  markedAgo: string
}

export interface IssueComment {
  mine?:boolean
  pending?:boolean
  deleted?:boolean
  parentId?:string
  authorHandle?: string
  avatar?: string
  id: string
  authorName: string
  ward: string
  timeAgo: string
  text: string
  isAuthority?: boolean
}

export interface Authority {
  workload?: Pick<CivicIssue, 'department' | 'category' | 'locality'>[]
  department: string
  jurisdiction: string
  supervisor: number
  contact: string
  departments: string[]
  directory: { id: string; name: string; department: string }[]
}
export interface ResolutionUpdate {
  actor?: string
  actorId?: string
  at?: number
  completion?: string
  id: string
  status:
    | IssueStatus
    | 'completed'
    | 'photo'
    | 'feedback'
    | 'priority'
    | 'assigned'
    | 'remark'
  label: string
  detail: string
  department: string
  timestamp: string
}

export interface ComplaintHistory {
  status: IssueStatus
  department: string | null
  officer: string | null
  updates: ResolutionUpdate[]
}

export interface CivicIssue {
  chat?:{version?:string;started:boolean;closed:boolean;unread:number}
  progressVersion?: string
  latestUpdate?: Pick<ResolutionUpdate, 'label' | 'detail'>
  classification?: Pick<DemoCase, 'detection' | 'department' | 'reason'>
  rank?: {
    band: 'critical' | 'high' | 'low'
    score: number
    factors: Record<string, number>
    target: number
    hours: number
  }
  officer?: string
  originalPriority?: IssuePriority
  demo?: DemoCase
  avatar?: string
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
  thumbnailUrl?: string
  imageAlt?: string
  images?: IssueImage[]
  affectedCount: number
  isAffectedByMe: boolean
  isBookmarked: boolean
  isFollowing: boolean
  isMine: boolean
  isPublic?: boolean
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
  images?: IssueImage[]
  files?: File[]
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

export interface DemoCase {
  detection: string

  department: string
  officer: string
  severity: string
  reason: string
}
