import { Link } from 'react-router-dom'
import { cn } from '@/utils/cn'

interface Props {
  to?: string
  showSubtitle?: boolean
  iconOnly?: boolean
  className?: string
  onClick?: () => void
}

export function BrandLogo({ to = '/', iconOnly, className, onClick }: Props) {
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-label="Civic Connect home"
      className={cn('brand', className)}
    >
      <img src="/mark.svg" width="42" height="42" alt="" />
      {!iconOnly && (
        <span>
          Civic<span className="text-primary">Connect</span>
        </span>
      )}
    </Link>
  )
}
