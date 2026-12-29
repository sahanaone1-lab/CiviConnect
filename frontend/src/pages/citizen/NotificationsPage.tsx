import { CheckCircle2, Info, ShieldAlert } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'

const SAMPLE_NOTIFICATIONS = [
  {
    id: 'n-1',
    icon: CheckCircle2,
    tone: 'bg-emerald-50 text-emerald-700',
    title: 'Sample: Complaint status updated to Resolved',
    description: 'Stormwater drain clearance near Ward 12 Park Road marked complete.',
    time: '1h ago',
    unread: true,
  },
  {
    id: 'n-2',
    icon: Info,
    tone: 'bg-primary/10 text-primary',
    title: 'Sample: Assigned to Municipal Department',
    description: 'Streetlight outage report routed to Electrical Maintenance.',
    time: '4h ago',
    unread: true,
  },
  {
    id: 'n-3',
    icon: ShieldAlert,
    tone: 'bg-amber-50 text-amber-700',
    title: 'Sample: High-priority alert in your ward',
    description: 'Scheduled water pipeline inspection affecting Wards 07 and 08.',
    time: 'Yesterday',
    unread: true,
  },
]

export function NotificationsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Stay updated on complaint progress, department assignments, and ward alerts."
        badge={<Badge variant="secondary">3 Sample Unread</Badge>}
      />

      <div className="flex flex-wrap gap-2">
        <Badge variant="default" className="px-3.5 py-1.5 text-xs">
          All
        </Badge>
        <Badge variant="outline" className="px-3.5 py-1.5 text-xs">
          Status Updates
        </Badge>
        <Badge variant="outline" className="px-3.5 py-1.5 text-xs">
          Ward Announcements
        </Badge>
      </div>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {SAMPLE_NOTIFICATIONS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.id}
                className="flex items-start gap-3.5 p-4 transition-colors hover:bg-muted/40 sm:p-5"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.tone}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </p>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {item.time}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">{item.description}</p>
                </div>
                {item.unread && (
                  <span
                    className="mt-2 h-2 w-2 shrink-0 rounded-full bg-teal-600"
                    aria-label="Unread"
                  />
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      <PlaceholderNotice
        title="Real-Time Notifications Planned"
        description="These entries are static layout previews. Push/email alerts and backend notification endpoints will be added in a later phase."
        ownerHint="Related backend stub: backend/app/services/notifications.py"
      />
    </div>
  )
}
