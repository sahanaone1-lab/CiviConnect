import { NavLink } from 'react-router-dom'
import { cn } from '@/utils/cn'
import type { NavItemConfig } from '@/types/navigation'

interface NavigationItemProps {
  item: NavItemConfig
  onNavigate?: () => void
}

export function NavigationItem({ item, onNavigate }: NavigationItemProps) {
  const Icon = item.icon

  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
          isActive
            ? 'bg-primary text-primary-foreground shadow-sm'
            : item.highlight
              ? 'bg-secondary/10 text-teal-800 hover:bg-secondary/18'
              : 'text-slate-700 hover:bg-muted hover:text-slate-950',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="flex min-w-0 items-center gap-3">
            <Icon
              className={cn(
                'h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105',
                isActive
                  ? 'text-primary-foreground'
                  : item.highlight
                    ? 'text-teal-700'
                    : 'text-slate-500 group-hover:text-slate-800',
              )}
            />
            <span className="truncate">{item.label}</span>
          </span>
          {item.badge !== undefined && (
            <span
              className={cn(
                'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold',
                isActive
                  ? 'bg-white/20 text-white'
                  : 'bg-teal-600 text-white',
              )}
            >
              {item.badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}
