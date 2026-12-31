import {
  CheckCheck,
  CheckCircle2,
  Hand,
  Megaphone,
  MessageSquare,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'

const ICON_MAP = {
  affected: { icon: Hand, className: 'bg-muted text-foreground' },
  comment: { icon: MessageSquare, className: 'bg-muted text-primary' },
  status: { icon: CheckCircle2, className: 'bg-muted text-foreground' },
  announcement: { icon: Megaphone, className: 'bg-muted text-foreground' },
}

export function NotificationsPage() {
  const {
    staff,
    notifications,
    mutate,
    unreadCount,
    issues,
    openIssueDetails,
    markAllNotificationsRead,
  } = useCivicFeed()

  const navigate = useNavigate()
  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 flex items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-foreground">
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
                if (linkedIssue)
                  staff
                    ? navigate('/municipal/complaints/' + linkedIssue.id)
                    : openIssueDetails(linkedIssue)
                else if (item.issueId)
                  navigate(
                    (staff ? '/municipal/complaints/' : '/complaints/') +
                      item.issueId,
                  )
                if (item.unread) void mutate('read/' + item.id)
              }}
              className={cn(
                'flex w-full cursor-pointer items-start gap-3.5 px-4 py-4 text-left transition-colors hover:bg-muted/80 sm:px-5',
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
                  <p className="text-sm font-semibold text-foreground">
                    {item.title}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground max-w-[42%]">
                    {item.timeAgo}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {item.description}
                </p>
              </div>
              {item.unread && (
                <span
                  className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary"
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
