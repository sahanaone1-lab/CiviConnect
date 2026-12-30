import { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import { FilePlus2, LogOut } from 'lucide-react'
import { BrandLogo } from './BrandLogo'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { CITIZEN_NAV_ITEMS, MUNICIPAL_NAV_ITEMS } from '@/utils/navigation'

export function SidebarContent({
  onNavigate,
  showLabels,
}: {
  onNavigate?: () => void
  showLabels?: boolean
}) {
  const { me, staff, mutate, unreadCount } = useCivicFeed()
  return (
    <div className={'rail ' + (showLabels ? 'drawer' : '')}>
      <BrandLogo
        iconOnly={!showLabels}
        to={staff ? '/municipal/dashboard' : '/dashboard'}
        onClick={onNavigate}
      />
      <nav>
        {(staff ? MUNICIPAL_NAV_ITEMS : CITIZEN_NAV_ITEMS).map(
          ({ label, icon: Icon, to }) => (
            <NavLink
              key={to}
              target={
                ['/municipal/complaints', '/municipal/completed'].includes(to)
                  ? '_blank'
                  : undefined
              }
              rel="noopener noreferrer"
              onClick={onNavigate}
              to={to}
              aria-label={label}
            >
              <Icon size={22} />
              {showLabels && <span>{label}</span>}
              {to.endsWith('/notifications') && unreadCount > 0 && (
                <b>{unreadCount}</b>
              )}
            </NavLink>
          ),
        )}
      </nav>
      {!staff && (
        <Link
          onClick={onNavigate}
          to="/report"
          aria-label="Report an Issue"
          data-tooltip="Report Issue"
          className="pill"
        >
          <FilePlus2 size={19} />
          {showLabels && <span>Report an Issue</span>}
        </Link>
      )}
      <div className="rail-account mt-auto pt-8 flex items-center gap-2">
        <Link
          to={staff ? '/municipal/profile' : '/profile'}
          aria-label={me.name}
          onClick={onNavigate}
          className="flex items-center min-w-0 gap-2"
        >
          <UserAvatar name={me.name} src={me.avatar} />
          {showLabels && (
            <span className="truncate font-semibold">{me.name}</span>
          )}
        </Link>
        <button
          className="ml-auto p-2"
          aria-label="Log out"
          onClick={async () => {
            if (await mutate('logout')) window.location.replace('/')
          }}
        >
          <LogOut size={19} />
          {staff && showLabels && 'Logout'}
        </button>
      </div>
    </div>
  )
}
export function Sidebar() {
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null)

  function showTip(target: EventTarget) {
    const item = target instanceof Element ? target.closest('a, button') : null
    const label =
      item?.getAttribute('data-tooltip') || item?.getAttribute('aria-label')
    if (!item || !label) return setTip(null)
    const rect = item.getBoundingClientRect()
    setTip({
      label,
      top: Math.max(18, Math.min(innerHeight - 18, rect.top + rect.height / 2)),
    })
  }

  return (
    <aside
      className="desktop-sidebar hidden md:block sticky top-0 z-40 h-dvh bg-card shrink-0"
      onMouseOver={(event) => showTip(event.target)}
      onMouseLeave={() => setTip(null)}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) showTip(event.target)
      }}
      onBlur={() => setTip(null)}
      onClick={() => setTip(null)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setTip(null)
      }}
      onScrollCapture={() => setTip(null)}
    >
      <SidebarContent />
      {tip && (
        <span
          key={tip.label}
          role="tooltip"
          className="rail-tip"
          style={{ top: tip.top }}
        >
          {tip.label}
        </span>
      )}
    </aside>
  )
}
