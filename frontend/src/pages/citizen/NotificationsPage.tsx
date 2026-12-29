import {
  CheckCheck,
  CheckCircle2,
  Hand,
  Megaphone,
  MessageSquare,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'

const ICON_MAP = {
  affected: { icon: Hand, className: 'bg-teal-50 text-teal-700' },
  comment: { icon: MessageSquare, className: 'bg-indigo-50 text-primary' },
  status: { icon: CheckCircle2, className: 'bg-emerald-50 text-emerald-700' },
  announcement: { icon: Megaphone, className: 'bg-amber-50 text-amber-700' },
}

export function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    issues,
    openIssueDetails,
    markAllNotificationsRead,
  } = useCivicFeed()

  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 flex items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="text-xs text-muted-foreground">
            {unreadCount > 0
              ? `${unreadCount} unread activity alerts`
              : 'You are all caught up'}
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={markAllNotificationsRead}
            className="rounded-full text-xs text-primary"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        )}
      </div>

      <div className="divide-y divide-border">
        {notifications.map((item) => {
          const { icon: Icon, className } = ICON_MAP[item.type]
          const linkedIssue = item.issueId
            ? issues.find((i) => i.id === item.issueId)
            : undefined

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (linkedIssue) openIssueDetails(linkedIssue)
              }}
              className={cn(
                'flex w-full cursor-pointer items-start gap-3.5 px-4 py-4 text-left transition-colors hover:bg-slate-50/80 sm:px-5',
                item.unread ? 'bg-accent/25' : 'bg-card',
              )}
            >
              <div
                className={cn(
                  'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                  className,
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {item.timeAgo}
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
            </button>
          )
        })}
      </div>
    </div>
  )
}
