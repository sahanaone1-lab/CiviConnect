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
      <BrandLogo to="/dashboard" onClick={onNavigate} />
      <nav>
        {[...CITIZEN_NAV_ITEMS, ...(staff ? MUNICIPAL_NAV_ITEMS : [])].map(
          ({ label, icon: Icon, to }) => (
            <NavLink
              key={to}
              onClick={onNavigate}
              to={to}
              title={label}
              aria-label={label}
            >
              <Icon size={22} />
              <span>{label}</span>
              {to === '/notifications' && unreadCount > 0 && (
                <b>{unreadCount}</b>
              )}
            </NavLink>
          ),
        )}
      </nav>
      <Link
        onClick={onNavigate}
        to="/report"
        aria-label="Report an Issue"
        className="pill"
      >
        <FilePlus2 size={19} />
        <span>Report an Issue</span>
      </Link>
      <div className="mt-auto pt-8 flex items-center gap-2">
        <Link
          to="/profile"
          onClick={onNavigate}
          className="flex items-center min-w-0 gap-2"
        >
          <UserAvatar name={me.name} src={me.avatar} />
          <span className="truncate font-semibold">{me.name}</span>
        </Link>
        <button
          className="ml-auto p-2"
          title="Log out"
          aria-label="Log out"
          onClick={async () => {
            if (await mutate('logout')) window.location.replace('/')
          }}
        >
          <LogOut size={19} />
        </button>
      </div>
    </div>
  )
}
export function Sidebar() {
  return (
    <aside className="hidden md:block sticky top-0 h-dvh border-r bg-card shrink-0">
      <SidebarContent />
    </aside>
  )
}
