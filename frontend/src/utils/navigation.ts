import {
  Bell,
  Bookmark,
  Building2,
  ClipboardList,
  Compass,
  Home,
  Megaphone,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react'
import type { NavItemConfig } from '@/types/navigation'

export const CITIZEN_NAV_ITEMS: NavItemConfig[] = [
  { label: 'Home', to: '/dashboard', icon: Home },
  { label: 'Explore Issues', to: '/explore', icon: Compass },
  { label: 'My Complaints', to: '/my-complaints', icon: ClipboardList },
  { label: 'Bookmarks', to: '/bookmarks', icon: Bookmark },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Municipal Updates', to: '/municipal-updates', icon: Megaphone },
  { label: 'Profile', to: '/profile', icon: User },
  { label: 'Settings', to: '/settings', icon: Settings },
]

export const MUNICIPAL_NAV_ITEMS: NavItemConfig[] = [
  { label: 'Municipal Dashboard', to: '/municipal/dashboard', icon: Building2 },
  { label: 'Complaint Management', to: '/municipal/complaints', icon: ShieldCheck },
]
