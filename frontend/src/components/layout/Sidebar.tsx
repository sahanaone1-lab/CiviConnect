import { FilePlus2 } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { UserAvatar } from '@/components/common/UserAvatar'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import { CITIZEN_NAV_ITEMS, MUNICIPAL_NAV_ITEMS } from '@/utils/navigation'

interface SidebarContentProps {
  onNavigate?: () => void
  compactOnTablet?: boolean
}

export function SidebarContent({
  onNavigate,
  compactOnTablet = false,
}: SidebarContentProps) {
  const { unreadCount, bookmarkedCount } = useCivicFeed()

  function getBadge(to: string): number | undefined {
    if (to === '/notifications' && unreadCount > 0) return unreadCount
    if (to === '/bookmarks' && bookmarkedCount > 0) return bookmarkedCount
    return undefined
  }

  return (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center px-4',
          compactOnTablet && 'md:justify-center md:px-2 lg:justify-start lg:px-5',
        )}
      >
        <div className={cn(compactOnTablet && 'md:hidden lg:block')}>
          <BrandLogo to="/" onClick={onNavigate} />
        </div>
        {compactOnTablet && (
          <div className="hidden md:block lg:hidden">
            <BrandLogo to="/" iconOnly onClick={onNavigate} />
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Primary navigation"
        className={cn(
          'flex-1 overflow-y-auto px-3 py-2',
          compactOnTablet && 'md:px-2 lg:px-3',
        )}
      >
        <div className="space-y-1">
          {CITIZEN_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const badge = getBadge(item.to)

            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                title={item.label}
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center justify-between gap-3 rounded-full px-3.5 py-2.5 text-[15px] transition-colors',
                    compactOnTablet &&
                      'md:justify-center md:px-0 lg:justify-between lg:px-3.5',
                    isActive
                      ? 'bg-accent font-bold text-primary'
                      : 'font-medium text-slate-700 hover:bg-muted hover:text-slate-950',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex min-w-0 items-center gap-3.5">
                      <Icon
                        className={cn(
                          'h-[20px] w-[20px] shrink-0 transition-transform duration-150 group-hover:scale-105',
                          isActive
                            ? 'text-primary'
                            : 'text-slate-600 group-hover:text-slate-900',
                        )}
                        strokeWidth={isActive ? 2.4 : 1.9}
                      />
                      <span
                        className={cn(
                          'truncate',
                          compactOnTablet && 'md:hidden lg:inline',
                        )}
                      >
                        {item.label}
                      </span>
                    </span>
                    {badge !== undefined && (
                      <>
                        <span
                          className={cn(
                            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold',
                            compactOnTablet && 'md:hidden lg:inline-flex',
                            isActive
                              ? 'bg-primary text-white'
                              : 'bg-teal-600 text-white',
                          )}
                        >
                          {badge}
                        </span>
                        {compactOnTablet && (
                          <span
                            className="absolute right-2.5 top-2 hidden h-2 w-2 rounded-full bg-teal-600 md:block lg:hidden"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    )}
                  </>
                )}
              </NavLink>
            )
          })}
        </div>

        {/* Prominent Report an Issue CTA */}
        <div className={cn('mt-5 px-1', compactOnTablet && 'md:px-0 lg:px-1')}>
          <Button
            asChild
            size="lg"
            className={cn(
              'w-full rounded-full font-semibold shadow-sm',
              compactOnTablet && 'md:h-11 md:w-11 md:mx-auto md:flex md:p-0 lg:w-full lg:px-5',
            )}
          >
            <Link to="/report" onClick={onNavigate} title="Report an Issue">
              <FilePlus2 className="h-[18px] w-[18px]" />
              <span className={cn(compactOnTablet && 'md:hidden lg:inline')}>
                Report an Issue
              </span>
            </Link>
          </Button>
        </div>

        <Separator className="my-5" />

        <div className="space-y-1">
          <p
            className={cn(
              'mb-1.5 px-3.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground',
              compactOnTablet && 'md:hidden lg:block',
            )}
          >
            Municipal Portal
          </p>
          {MUNICIPAL_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                title={item.label}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-full px-3.5 py-2 text-sm transition-colors',
                    compactOnTablet && 'md:justify-center md:px-0 lg:justify-start lg:px-3.5',
                    isActive
                      ? 'bg-accent font-semibold text-primary'
                      : 'font-medium text-slate-600 hover:bg-muted hover:text-slate-900',
                  )
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span
                  className={cn(
                    'truncate',
                    compactOnTablet && 'md:hidden lg:inline',
                  )}
                >
                  {item.label}
                </span>
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* Citizen Profile Card */}
      <div
        className={cn(
          'shrink-0 border-t border-border p-3',
          compactOnTablet && 'md:px-2 lg:p-3',
        )}
      >
        <Link
          to="/profile"
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-3 rounded-full p-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            compactOnTablet && 'md:justify-center lg:justify-start',
          )}
        >
          <UserAvatar name="Aarav Mehta" size="md" />
          <div
            className={cn(
              'min-w-0 flex-1',
              compactOnTablet && 'md:hidden lg:block',
            )}
          >
            <p className="truncate text-sm font-bold text-slate-900">
              Aarav Mehta
            </p>
            <p className="truncate text-xs text-muted-foreground">
              Ward 12 · Indiranagar
            </p>
          </div>
        </Link>
      </div>
    </div>
  )
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen shrink-0 border-r border-border bg-card md:flex md:w-[76px] md:flex-col lg:w-[256px]">
      <SidebarContent compactOnTablet />
    </aside>
  )
}
