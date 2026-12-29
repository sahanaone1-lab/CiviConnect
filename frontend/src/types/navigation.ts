import type { LucideIcon } from 'lucide-react'

export interface NavItemConfig {
  label: string
  to: string
  icon: LucideIcon
  badge?: string | number
  highlight?: boolean
}

export interface TrendingIssue {
  id: string
  category: string
  title: string
  location: string
  reportsCount: number
  urgency: 'high' | 'medium' | 'low'
}

export interface NearbyIssue {
  id: string
  title: string
  ward: string
  distance: string
  timeAgo: string
  status: 'reported' | 'in_progress' | 'resolved'
}

export interface Announcement {
  id: string
  title: string
  summary: string
  date: string
  department: string
}

export interface PlatformStat {
  label: string
  value: string
  delta?: string
}
