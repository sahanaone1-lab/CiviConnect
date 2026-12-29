import { Link } from 'react-router-dom'
import { NavigationItem } from '@/components/common/NavigationItem'
import { UserAvatar } from '@/components/common/UserAvatar'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/utils/cn'
import { CITIZEN_NAV_ITEMS, MUNICIPAL_NAV_ITEMS } from '@/utils/navigation'

interface SidebarContentProps {
  onNavigate?: () => void
}

/** Shared navigation content rendered in both the desktop sidebar and mobile drawer. */
export function SidebarContent({ onNavigate }: SidebarContentProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
        <BrandLogo to="/" onClick={onNavigate} />
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        <div className="space-y-1">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Citizen Portal
          </p>
          {CITIZEN_NAV_ITEMS.map((item) => (
            <NavigationItem key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        </div>

        <Separator />

        <div className="space-y-1">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Municipal Authority
          </p>
          {MUNICIPAL_NAV_ITEMS.map((item) => (
            <NavigationItem key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        </div>
      </nav>

      <div className="shrink-0 border-t border-border p-3">
        <Link
          to="/profile"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <UserAvatar name="Aarav Mehta" size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              Aarav Mehta
            </p>
            <p className="truncate text-xs text-muted-foreground">
              Citizen · Ward 12 (Demo)
            </p>
          </div>
        </Link>
      </div>
    </div>
  )
}

interface SidebarProps {
  className?: string
}

export function Sidebar({ className }: SidebarProps) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-screen w-64 shrink-0 border-r border-border bg-card lg:flex lg:flex-col',
        className,
      )}
    >
      <SidebarContent />
    </aside>
  )
}
