import { useState } from 'react'
import { cn } from '@/utils/cn'

interface UserAvatarProps {
  src?: string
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
  src,
  name = 'Citizen User',
  initials,
  size = 'md',
  className,
}: UserAvatarProps) {
  const displayInitials = initials ?? getInitials(name)
  const [failed, setFailed] = useState<string>()

  if (src && failed !== src)
    return (
      <img
        key={src}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(src)}
        src={src}
        alt={name}
        className={cn(
          'rounded-full shrink-0 object-cover',
          SIZE_CLASSES[size],
          className,
        )}
      />
    )
  return (
    <div
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full bg-primary font-semibold text-white ring-2 ring-white shadow-xs',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {displayInitials}
    </div>
  )
}
