import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/utils/cn'

interface SearchBarProps {
  placeholder?: string
  value?: string
  onChange?: (value: string) => void
  className?: string
  ariaLabel?: string
}

export function SearchBar({
  placeholder = 'Search complaints, wards, or departments...',
  value,
  onChange,
  className,
  ariaLabel = 'Search CivicConnect',
}: SearchBarProps) {
  return (
    <div className={cn('relative flex w-full items-center', className)}>
      <Search
        className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-10 rounded-full border-slate-200 bg-slate-100/80 pl-10 pr-4 text-sm shadow-none transition-all focus-visible:bg-white"
      />
    </div>
  )
}
