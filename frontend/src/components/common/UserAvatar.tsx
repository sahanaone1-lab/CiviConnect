import { cn } from '@/utils/cn'

interface UserAvatarProps {
  name?: string
  initials?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-14 w-14 text-lg',
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'CC'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function UserAvatar({
  name = 'Citizen User',
  initials,
  size = 'md',
  className,
}: UserAvatarProps) {
  const displayInitials = initials ?? getInitials(name)

  return (
    <div
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-primary to-teal-600 font-semibold text-white ring-2 ring-white shadow-xs',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {displayInitials}
    </div>
  )
}
