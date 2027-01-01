import { useState, type ImgHTMLAttributes } from 'react'
import { ImageOff } from 'lucide-react'
import { resolveImageUrl } from '@/utils/media'

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  src: string
  thumbnailSrc?: string
  alt: string
  variant?: 'card' | 'feed' | 'original'
  priority?: boolean
}

export function ComplaintPhoto({
  src,
  thumbnailSrc,
  alt,
  variant = 'original',
  priority = false,
  className,
  ...props
}: Props) {
  const [fallback, setFallback] = useState('')
  const [failed, setFailed] = useState('')
  const [loaded, setLoaded] = useState('')

  const useThumb = variant !== 'original' && Boolean(thumbnailSrc) && fallback !== src
  const url = resolveImageUrl(src, {
    variant,
    thumbnailSrc: useThumb ? thumbnailSrc : undefined,
  })

  if (!src || failed === src)
    return (
      <span className="flex h-full min-h-16 flex-1 flex-wrap items-center justify-center gap-1 bg-muted p-2 text-xs">
        <ImageOff size={16} />
        {src ? 'Photo unavailable' : 'No photo attached'}
      </span>
    )

  return (
    <img
      key={url}
      {...props}
      src={url}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      onLoad={() => setLoaded(url)}
      onError={() => (useThumb ? setFallback(src) : setFailed(src))}
      className={
        (className ?? '') +
        (loaded === url ? '' : ' bg-muted opacity-60 transition-opacity duration-200')
      }
    />
  )
}
