import { useState, type ImgHTMLAttributes } from 'react'
import { ImageOff } from 'lucide-react'

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  src: string
  alt: string
  variant?: 'card' | 'feed' | 'original'
}

export function ComplaintPhoto({
  src,
  alt,
  variant = 'original',
  className,
  ...props
}: Props) {
  const [fallback, setFallback] = useState('')
  const [failed, setFailed] = useState('')
  const [loaded, setLoaded] = useState('')
  const preview =
    src.startsWith('/api/image/') && variant !== 'original' && fallback !== src
  const url = preview ? src + '?width=480' : src
  if (failed === src)
    return (
      <span className="flex flex-1 items-center justify-center gap-1 bg-muted p-2 text-xs">
        <ImageOff size={16} />
        Photo unavailable
      </span>
    )
  return (
    <img
      {...props}
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      srcSet={preview ? url + ' 480w, ' + src + '?width=960 960w' : undefined}
      sizes={
        preview
          ? variant === 'card'
            ? '(min-width: 1024px) 360px, (min-width: 640px) 45vw, 92vw'
            : '(min-width: 960px) 830px, 94vw'
          : undefined
      }
      onLoad={() => setLoaded(url)}
      onError={() => (preview ? setFallback(src) : setFailed(src))}
      className={
        (className ?? '') + (loaded === url ? '' : ' bg-muted opacity-60')
      }
    />
  )
}
