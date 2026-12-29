import {
  Activity,
  Flame,
  MapPin,
  Megaphone,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/utils/cn'
import {
  SAMPLE_ANNOUNCEMENTS,
  SAMPLE_NEARBY_ISSUES,
  SAMPLE_PLATFORM_STATS,
  SAMPLE_TRENDING_ISSUES,
} from '@/utils/navigation'

const STATUS_DOT: Record<'reported' | 'in_progress' | 'resolved', string> = {
  reported: 'bg-amber-500',
  in_progress: 'bg-blue-600',
  resolved: 'bg-emerald-500',
}

const STATUS_LABEL: Record<'reported' | 'in_progress' | 'resolved', string> = {
  reported: 'Reported',
  in_progress: 'In progress',
  resolved: 'Resolved',
}

interface RightPanelProps {
  className?: string
}

export function RightPanel({ className }: RightPanelProps) {
  return (
    <aside
      aria-label="Civic insights and updates"
      className={cn(
        'hidden w-80 shrink-0 border-l border-border bg-card/50 xl:block',
        className,
      )}
    >
      <div className="sticky top-16 flex max-h-[calc(100vh-4rem)] flex-col gap-4 overflow-y-auto p-4">
        {/* Platform Statistics */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-primary" />
              Platform Statistics
            </CardTitle>
            <Badge variant="muted" className="text-[10px]">
              Sample
            </Badge>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2.5">
            {SAMPLE_PLATFORM_STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-border/80 bg-background/70 p-2.5"
              >
                <p className="text-[11px] font-medium text-muted-foreground">
                  {stat.label}
                </p>
                <div className="mt-0.5 flex items-baseline justify-between gap-1">
                  <span className="text-base font-bold tracking-tight text-slate-900">
                    {stat.value}
                  </span>
                  {stat.delta && (
                    <span className="text-[10px] font-semibold text-teal-700">
                      {stat.delta}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Trending Civic Issues */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Flame className="h-4 w-4 text-amber-600" />
              Trending Civic Issues
            </CardTitle>
            <Link
              to="/explore"
              className="text-xs font-medium text-primary hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {SAMPLE_TRENDING_ISSUES.map((issue) => (
              <Link
                key={issue.id}
                to="/explore"
                className="block rounded-lg border border-transparent p-2 transition-colors hover:border-border hover:bg-muted/70"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-teal-700">
                    {issue.category}
                  </span>
                  <Badge
                    variant={issue.urgency === 'high' ? 'destructive' : 'warning'}
                    className="px-2 py-0 text-[10px]"
                  >
                    {issue.reportsCount} reports
                  </Badge>
                </div>
                <p className="mt-1 text-xs font-semibold leading-snug text-slate-900">
                  {issue.title}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {issue.location}
                </p>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Nearby Reported Issues */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-teal-600" />
              Nearby Reported Issues
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {SAMPLE_NEARBY_ISSUES.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2.5 text-xs"
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    STATUS_DOT[item.status],
                  )}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug text-slate-800">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {item.ward} · {item.distance} · {STATUS_LABEL[item.status]} ·{' '}
                    {item.timeAgo}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Important Announcements */}
        <Card className="border-primary/15 bg-gradient-to-br from-white to-accent/35">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Megaphone className="h-4 w-4 text-primary" />
              Important Announcements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {SAMPLE_ANNOUNCEMENTS.map((notice) => (
              <div
                key={notice.id}
                className="rounded-lg border border-primary/10 bg-white/85 p-3"
              >
                <p className="text-xs font-semibold text-slate-900">
                  {notice.title}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  {notice.summary}
                </p>
                <p className="mt-1.5 text-[10px] font-medium text-primary">
                  {notice.department} · {notice.date}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </aside>
  )
}
