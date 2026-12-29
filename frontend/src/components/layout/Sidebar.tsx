import { type ReactNode, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { FilePlus2 } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { UserAvatar } from '@/components/common/UserAvatar'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import { CITIZEN_NAV_ITEMS, MUNICIPAL_NAV_ITEMS } from '@/utils/navigation'

interface TooltipWrapperProps {
  label: string
  disabled?: boolean
  children: ReactNode
}

/**
 * Portal-based hover/focus tooltip so labels never clip behind sidebar scroll overflow.
 */
function SidebarTooltip({ label, disabled = false, children }: TooltipWrapperProps) {
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null)

  const show = useCallback(
    (el: HTMLElement) => {
      if (disabled) return
      const rect = el.getBoundingClientRect()
      setCoords({
        top: rect.top + rect.height / 2,
        left: rect.right + 12,
      })
    },
    [disabled],
  )

  const hide = useCallback(() => setCoords(null), [])

  if (disabled) {
    return <>{children}</>
  }

  return (
    <div
      className="relative flex justify-center"
      onMouseEnter={(e) => show(e.currentTarget)}
      onMouseLeave={hide}
      onFocus={(e) => show(e.currentTarget)}
      onBlur={hide}
    >
      {children}
      {coords &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: coords.top, left: coords.left }}
            className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg transition-opacity duration-150"
          >
            {label}
            <span
              className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 bg-slate-900"
              aria-hidden="true"
            />
          </div>,
          document.body,
        )}
    </div>
  )
}

interface SidebarContentProps {
  onNavigate?: () => void
  /** False on desktop/tablet icon-only rail; true inside the mobile touch drawer. */
  showLabels?: boolean
}

export function SidebarContent({
  onNavigate,
  showLabels = false,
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
          'flex h-16 shrink-0 items-center',
          showLabels ? 'px-6' : 'justify-center px-2',
        )}
      >
        {showLabels ? (
          <BrandLogo to="/" onClick={onNavigate} />
        ) : (
          <SidebarTooltip label="CivicConnect">
            <BrandLogo to="/" iconOnly onClick={onNavigate} />
          </SidebarTooltip>
        )}
      </div>

      {/* Navigation Links */}
      <nav
        aria-label="Primary navigation"
        className={cn(
          'min-h-0 flex-1 overflow-y-auto py-2',
          showLabels ? 'px-3' : 'px-2',
        )}
      >
        <div className="space-y-1">
          {CITIZEN_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const badge = getBadge(item.to)

            const linkEl = (
              <NavLink
                to={item.to}
                onClick={onNavigate}
                aria-label={item.label}
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center rounded-full transition-colors',
                    showLabels
                      ? 'w-full justify-between gap-3 px-3.5 py-2.5 text-[15px]'
                      : 'h-11 w-11 justify-center',
                    isActive
                      ? 'bg-accent font-bold text-primary'
                      : 'font-medium text-slate-600 hover:bg-muted hover:text-slate-950',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex min-w-0 items-center gap-3.5">
                      <Icon
                        className={cn(
                          'h-5 w-5 shrink-0 transition-transform duration-150 group-hover:scale-105',
                          isActive
                            ? 'text-primary'
                            : 'text-slate-600 group-hover:text-slate-900',
                        )}
                        strokeWidth={isActive ? 2.4 : 1.9}
                      />
                      {showLabels && (
                        <span className="truncate whitespace-nowrap">
                          {item.label}
                        </span>
                      )}
                    </span>
                    {badge !== undefined &&
                      (showLabels ? (
                        <span
                          className={cn(
                            'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold',
                            isActive
                              ? 'bg-primary text-white'
                              : 'bg-teal-600 text-white',
                          )}
                        >
                          {badge}
                        </span>
                      ) : (
                        <span
                          className="absolute right-2 top-2 h-2 w-2 rounded-full bg-teal-600 ring-2 ring-card"
                          aria-hidden="true"
                        />
                      ))}
                  </>
                )}
              </NavLink>
            )

            return (
              <SidebarTooltip
                key={item.to}
                label={badge ? `${item.label} (${badge})` : item.label}
                disabled={showLabels}
              >
                {linkEl}
              </SidebarTooltip>
            )
          })}
        </div>

        {/* Report an Issue CTA */}
        <div className={cn('mt-4', showLabels ? 'w-full' : 'flex justify-center')}>
          <SidebarTooltip label="Report an Issue" disabled={showLabels}>
            <Button
              asChild
              size={showLabels ? 'lg' : 'icon'}
              className={cn(
                'rounded-full font-semibold shadow-sm',
                showLabels ? 'w-full' : 'h-11 w-11',
              )}
            >
              <Link to="/report" onClick={onNavigate} aria-label="Report an Issue">
                <FilePlus2 className="h-[19px] w-[19px]" />
                {showLabels && <span>Report an Issue</span>}
              </Link>
            </Button>
          </SidebarTooltip>
        </div>

        <Separator className="my-4" />

        {/* Municipal Portal Links */}
        <div className="space-y-1">
          {showLabels && (
            <p className="mb-1.5 px-3.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Municipal Portal
            </p>
          )}
          {MUNICIPAL_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <SidebarTooltip
                key={item.to}
                label={item.label}
                disabled={showLabels}
              >
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  aria-label={item.label}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center rounded-full transition-colors',
                      showLabels
                        ? 'w-full gap-3.5 px-3.5 py-2.5 text-[15px]'
                        : 'h-10 w-10 justify-center',
                      isActive
                        ? 'bg-accent font-bold text-primary'
                        : 'font-medium text-slate-600 hover:bg-muted hover:text-slate-950',
                    )
                  }
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.9} />
                  {showLabels && (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  )}
                </NavLink>
              </SidebarTooltip>
            )
          })}
        </div>
      </nav>

      {/* Citizen Profile Avatar */}
      <div
        className={cn(
          'shrink-0 border-t border-border p-3',
          !showLabels && 'flex justify-center px-2',
        )}
      >
        <SidebarTooltip label="Aarav Mehta · Ward 12" disabled={showLabels}>
          <Link
            to="/profile"
            onClick={onNavigate}
            aria-label="Open profile"
            className={cn(
              'flex items-center rounded-full transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              showLabels ? 'w-full gap-3 p-2' : 'p-1',
            )}
          >
            <UserAvatar name="Aarav Mehta" size="md" />
            {showLabels && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">
                  Aarav Mehta
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Ward 12 · Indiranagar
                </p>
              </div>
            )}
          </Link>
        </SidebarTooltip>
      </div>
    </div>
  )
}

export function Sidebar() {
  return (
    <aside
      aria-label="Sidebar navigation"
      className="sticky top-0 hidden h-dvh w-[76px] shrink-0 self-start border-r border-border bg-card md:flex md:flex-col"
    >
      <SidebarContent />
    </aside>
  )
}
