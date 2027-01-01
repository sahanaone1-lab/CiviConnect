import { ComplaintPhoto } from './ComplaintPhoto'
import { ImageOff } from 'lucide-react'
import { cn } from '@/utils/cn'
import { canonicalImageKey } from '@/utils/media'
import type { IssueImage } from '@/types/issue'

interface IssueImageGalleryProps {
  images?: IssueImage[]
  fallbackUrl?: string
  fallbackThumbnailUrl?: string
  fallbackAlt?: string
  categoryLabel?: string
  onClick?: () => void
  className?: string
  compact?: boolean
  original?: boolean
  priority?: boolean
}

function ImageTile({
  image,
  original,
  priority,
  className,
  overlayCount,
}: {
  original: boolean
  priority?: boolean
  image: IssueImage
  className?: string
  overlayCount?: number
}) {
  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden bg-muted',
        className,
      )}
    >
      <ComplaintPhoto
        variant={original ? 'original' : 'feed'}
        priority={priority}
        src={image.url}
        thumbnailSrc={image.thumbnailUrl}
        alt={image.alt}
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
  fallbackThumbnailUrl,
  fallbackAlt,
  categoryLabel,
  onClick,
  className,
  compact = false,
  original = false,
  priority = false,
}: IssueImageGalleryProps) {
  const rawImages: IssueImage[] =
    images && images.length > 0
      ? images
      : fallbackUrl
        ? [
            {
              url: fallbackUrl,
              thumbnailUrl: fallbackThumbnailUrl,
              alt: fallbackAlt ?? categoryLabel ?? 'Civic issue photo',
            },
          ]
        : []
  const seenKeys = new Set<string>()
  const resolved = rawImages.filter((img) => {
    const key = canonicalImageKey(img.url)
    if (!key || seenKeys.has(key)) return false
    seenKeys.add(key)
    return true
  })

  const content = (() => {
    if (resolved.length === 0) {
      return (
        <div
          aria-label="No photo attached"
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-primary via-primary/80 to-accent/25 text-muted-foreground',
            compact ? 'aspect-[16/9]' : 'aspect-[16/8]',
          )}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/90 text-muted-foreground shadow-xs ring-1 ring-border/60">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="px-3 text-center text-xs font-medium text-muted-foreground">
            No photo attached
          </span>
        </div>
      )
    }

    if (resolved.length === 1) {
      return (
        <div
          className={cn('w-full', compact ? 'aspect-[16/10]' : 'aspect-[16/9]')}
        >
          <ImageTile original={original} priority={priority} image={resolved[0]} />
        </div>
      )
    }

    if (resolved.length === 2) {
      return (
        <div className="grid aspect-[16/9] w-full grid-cols-2 gap-1 bg-card">
          <ImageTile original={original} image={resolved[0]} />
          <ImageTile original={original} image={resolved[1]} />
        </div>
      )
    }

    if (resolved.length === 3) {
      return (
        <div className="grid aspect-[16/9] w-full grid-cols-2 gap-1 bg-card">
          <ImageTile original={original} image={resolved[0]} />
          <div className="grid grid-rows-2 gap-1">
            <ImageTile original={original} image={resolved[1]} />
            <ImageTile original={original} image={resolved[2]} />
          </div>
        </div>
      )
    }

    const extraCount = resolved.length - 4
    return (
      <div className="grid aspect-[16/9] w-full grid-cols-2 grid-rows-2 gap-1 bg-card">
        <ImageTile original={original} image={resolved[0]} />
        <ImageTile original={original} image={resolved[1]} />
        <ImageTile original={original} image={resolved[2]} />
        <ImageTile
          original={original}
          image={resolved[3]}
          overlayCount={extraCount > 0 ? extraCount : undefined}
        />
      </div>
    )
  })()

  const wrapperClass = cn(
    'block w-full overflow-hidden border border-border bg-muted',
    onClick &&
      'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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
