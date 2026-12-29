import { Info } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/utils/cn'

interface PlaceholderNoticeProps {
  title?: string
  description: string
  ownerHint?: string
  className?: string
}

/** Clearly marks Phase 2 UI foundation placeholders that will connect to live services later. */
export function PlaceholderNotice({
  title = 'Phase 2 UI Foundation',
  description,
  ownerHint,
  className,
}: PlaceholderNoticeProps) {
  return (
    <Card
      className={cn(
        'border-dashed border-primary/25 bg-accent/40 shadow-none',
        className,
      )}
    >
      <CardContent className="flex items-start gap-3 p-4">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Info className="h-4 w-4" />
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-foreground">{title}</p>
          <p className="leading-relaxed text-muted-foreground">{description}</p>
          {ownerHint && (
            <p className="text-xs font-medium text-primary/80">{ownerHint}</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
