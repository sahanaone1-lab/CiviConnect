import { Bell, Compass, FilePlus2, Home, User } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'

export function MobileBottomNav() {
  const { unreadCount } = useCivicFeed()

  const baseClass =
    'relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors'

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-card/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <NavLink
        to="/dashboard"
        className={({ isActive }) =>
          cn(baseClass, isActive ? 'text-primary' : 'text-muted-foreground')
        }
      >
        <Home className="h-5 w-5" />
        <span>Home</span>
      </NavLink>

      <NavLink
        to="/explore"
        className={({ isActive }) =>
          cn(baseClass, isActive ? 'text-primary' : 'text-muted-foreground')
        }
      >
        <Compass className="h-5 w-5" />
        <span>Explore</span>
      </NavLink>

      <NavLink
        to="/report"
        aria-label="Report an issue"
        className="mx-1 -mt-5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-lg ring-4 ring-card transition-transform active:scale-95"
      >
        <FilePlus2 className="h-5 w-5" />
      </NavLink>

      <NavLink
        to="/notifications"
        className={({ isActive }) =>
          cn(baseClass, isActive ? 'text-primary' : 'text-muted-foreground')
        }
      >
        <div className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card" />
          )}
        </div>
        <span>Alerts</span>
      </NavLink>

      <NavLink
        to="/profile"
        className={({ isActive }) =>
          cn(baseClass, isActive ? 'text-primary' : 'text-muted-foreground')
        }
      >
        <User className="h-5 w-5" />
        <span>Profile</span>
      </NavLink>
    </nav>
  )
}
