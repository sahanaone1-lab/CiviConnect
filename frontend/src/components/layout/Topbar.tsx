import { FilePlus2, Menu } from 'lucide-react'
import { Link } from 'react-router-dom'
import { NotificationBell } from '@/components/common/NotificationBell'
import { SearchBar } from '@/components/common/SearchBar'
import { UserAvatar } from '@/components/common/UserAvatar'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'

interface TopbarProps {
  onOpenMobileMenu: () => void
  className?: string
}

export function Topbar({ onOpenMobileMenu, className }: TopbarProps) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur-md sm:px-6',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileMenu}
          className="shrink-0 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="lg:hidden">
          <BrandLogo to="/" showSubtitle={false} />
        </div>

        <SearchBar className="hidden max-w-md sm:flex" />
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <Button
          asChild
          size="sm"
          className="hidden rounded-full px-4 sm:inline-flex"
        >
          <Link to="/report">
            <FilePlus2 className="h-4 w-4" />
            <span>Report Issue</span>
          </Link>
        </Button>

        <NotificationBell unreadCount={3} />

        <Link
          to="/profile"
          aria-label="Open user profile"
          className="rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <UserAvatar name="Aarav Mehta" size="md" />
        </Link>
      </div>
    </header>
  )
}
