import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { cn } from '@/utils/cn'
import type { IssueImage } from '@/types/issue'

interface IssueImageGalleryProps {
  images?: IssueImage[]
  fallbackUrl?: string
  fallbackAlt?: string
  categoryLabel?: string
  onClick?: () => void
  className?: string
  compact?: boolean
}

function ImageTile({
  image,
  className,
  overlayCount,
}: {
  image: IssueImage
  className?: string
  overlayCount?: number
}) {
  const [failed, setFailed] = useState(false)

  if (failed || !image.url) {
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col items-center justify-center gap-1 bg-muted text-muted-foreground',
          className,
        )}
      >
        <ImageOff className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        <span className="text-[11px] font-medium text-muted-foreground">
          Image unavailable
        </span>
      </div>
    )
  }

  return (
    <div className={cn('relative h-full w-full overflow-hidden bg-muted', className)}>
      <img
        src={image.url}
        alt={image.alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.015]"
      />
      {overlayCount !== undefined && overlayCount > 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-secondary/55 text-lg font-bold text-white backdrop-blur-[1px]">
          +{overlayCount}
        </div>
      )}
    </div>
  )
}

/**
 * Responsive 1 / 2 / 3 / 4+ image grid with aspect-ratio lock and broken-image fallback.
 * Never replaces real uploaded images with stock images.
 */
export function IssueImageGallery({
  images,
  fallbackUrl,
  fallbackAlt,
  categoryLabel,
  onClick,
  className,
  compact = false,
}: IssueImageGalleryProps) {
  const resolved: IssueImage[] =
    images && images.length > 0
      ? images
      : fallbackUrl
        ? [{ url: fallbackUrl, alt: fallbackAlt ?? categoryLabel ?? 'Civic issue photo' }]
        : []

  const content = (() => {
    if (resolved.length === 0) {
      return (
        <div
          aria-label="Image unavailable"
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-primary via-primary/80 to-accent/25 text-muted-foreground',
            compact ? 'aspect-[16/9]' : 'aspect-[16/8]',
          )}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/90 text-muted-foreground shadow-xs ring-1 ring-border/60">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="px-3 text-center text-xs font-medium text-muted-foreground">
            Image unavailable
          </span>
        </div>
      )
    }

    if (resolved.length === 1) {
      return (
        <div className={cn('w-full', compact ? 'aspect-[16/10]' : 'aspect-[16/9]')}>
          <ImageTile image={resolved[0]} />
        </div>
      )
    }

    if (resolved.length === 2) {
      return (
        <div className="grid aspect-[16/9] w-full grid-cols-2 gap-1 bg-card">
          <ImageTile image={resolved[0]} />
          <ImageTile image={resolved[1]} />
        </div>
      )
    }

    if (resolved.length === 3) {
      return (
        <div className="grid aspect-[16/9] w-full grid-cols-2 gap-1 bg-card">
          <ImageTile image={resolved[0]} />
          <div className="grid grid-rows-2 gap-1">
            <ImageTile image={resolved[1]} />
            <ImageTile image={resolved[2]} />
          </div>
        </div>
      )
    }

    const extraCount = resolved.length - 4
    return (
      <div className="grid aspect-[16/9] w-full grid-cols-2 grid-rows-2 gap-1 bg-card">
        <ImageTile image={resolved[0]} />
        <ImageTile image={resolved[1]} />
        <ImageTile image={resolved[2]} />
        <ImageTile image={resolved[3]} overlayCount={extraCount > 0 ? extraCount : undefined} />
      </div>
    )
  })()

  const wrapperClass = cn(
    'block w-full overflow-hidden rounded-xl border border-border bg-muted',
    onClick && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    className,
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={wrapperClass}>
        {content}
      </button>
    )
  }

  return <div className={wrapperClass}>{content}</div>
}
