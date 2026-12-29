import {
  Bell,
  Building2,
  ClipboardList,
  Compass,
  FilePlus2,
  Home,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react'
import type {
  Announcement,
  NavItemConfig,
  NearbyIssue,
  PlatformStat,
  TrendingIssue,
} from '@/types/navigation'

export const CITIZEN_NAV_ITEMS: NavItemConfig[] = [
  { label: 'Home', to: '/dashboard', icon: Home },
  { label: 'Explore Complaints', to: '/explore', icon: Compass },
  { label: 'My Complaints', to: '/my-complaints', icon: ClipboardList },
  { label: 'Report an Issue', to: '/report', icon: FilePlus2, highlight: true },
  { label: 'Notifications', to: '/notifications', icon: Bell, badge: 3 },
  { label: 'Profile', to: '/profile', icon: User },
  { label: 'Settings', to: '/settings', icon: Settings },
]

export const MUNICIPAL_NAV_ITEMS: NavItemConfig[] = [
  { label: 'Municipal Dashboard', to: '/municipal/dashboard', icon: Building2 },
  { label: 'Complaint Management', to: '/municipal/complaints', icon: ShieldCheck },
]

/** Static sample data for Phase 2 UI foundation previews only. */
export const SAMPLE_PLATFORM_STATS: PlatformStat[] = [
  { label: 'Total Reports', value: '12,480', delta: '+8%' },
  { label: 'Resolved', value: '9,842', delta: '79%' },
  { label: 'Avg. Resolution', value: '36 hrs', delta: '-14%' },
  { label: 'Active Wards', value: '42', delta: 'Live' },
]

export const SAMPLE_TRENDING_ISSUES: TrendingIssue[] = [
  {
    id: 'tr-1',
    category: 'Roads & Potholes',
    title: 'Severe potholes near MG Road junction',
    location: 'Ward 14 · Central',
    reportsCount: 48,
    urgency: 'high',
  },
  {
    id: 'tr-2',
    category: 'Water Supply',
    title: 'Underground pipeline leakage on 4th Cross',
    location: 'Ward 08 · Indiranagar',
    reportsCount: 29,
    urgency: 'high',
  },
  {
    id: 'tr-3',
    category: 'Streetlights',
    title: 'Non-functional LED lamps along Park Avenue',
    location: 'Ward 21 · West Zone',
    reportsCount: 19,
    urgency: 'medium',
  },
]

export const SAMPLE_NEARBY_ISSUES: NearbyIssue[] = [
  {
    id: 'nb-1',
    title: 'Garbage bin overflow near Bus Stop 6',
    ward: 'Ward 12',
    distance: '0.4 km',
    timeAgo: '24m ago',
    status: 'reported',
  },
  {
    id: 'nb-2',
    title: 'Blocked stormwater drain cleared',
    ward: 'Ward 12',
    distance: '0.9 km',
    timeAgo: '2h ago',
    status: 'resolved',
  },
  {
    id: 'nb-3',
    title: 'Broken footpath slab by Metro Gate B',
    ward: 'Ward 13',
    distance: '1.2 km',
    timeAgo: '5h ago',
    status: 'in_progress',
  },
]

export const SAMPLE_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'an-1',
    title: 'Pre-Monsoon Drainage Inspection Drive',
    summary:
      'Municipal teams are inspecting stormwater drains across Zones 1–4 this week. Report waterlogging hotspots early.',
    date: 'Updated today',
    department: 'Stormwater & Sanitation',
  },
  {
    id: 'an-2',
    title: 'Scheduled Water Line Maintenance',
    summary:
      'Brief supply interruption expected in Wards 07 and 08 on Sunday, 10:00 AM – 2:00 PM.',
    date: 'Notice #204',
    department: 'Water Works Dept.',
  },
]
