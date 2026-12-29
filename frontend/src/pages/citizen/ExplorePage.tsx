import { MapPin, MessageSquare, ThumbsUp } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { UserAvatar } from '@/components/common/UserAvatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'

const CATEGORIES = [
  'All Issues',
  'Roads & Potholes',
  'Garbage',
  'Drainage',
  'Water Leakage',
  'Streetlights',
]

const SAMPLE_FEED = [
  {
    id: 'feed-1',
    author: 'Priya Sharma',
    ward: 'Ward 14 · Central',
    time: '32m ago',
    category: 'Roads & Potholes',
    priority: 'High' as const,
    title: 'Wide pothole cluster outside City Library entrance',
    description:
      'Two deep potholes have formed after last night’s rain, creating a hazard for two-wheelers during peak hours.',
    department: 'Roads & Infrastructure',
    upvotes: 42,
    comments: 7,
  },
  {
    id: 'feed-2',
    author: 'Rohan Kulkarni',
    ward: 'Ward 08 · Indiranagar',
    time: '2h ago',
    category: 'Water Leakage',
    priority: 'Medium' as const,
    title: 'Continuous clean water leakage near 4th Cross valve',
    description:
      'Water has been pooling along the curb since morning. Reported for valve inspection to avoid wastage.',
    department: 'Water Works Dept.',
    upvotes: 28,
    comments: 4,
  },
]

export function ExplorePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Explore Complaints"
        subtitle="A public civic feed of reported issues across city wards."
        badge={<Badge variant="muted">Sample Feed</Badge>}
      />

      <div className="flex flex-wrap gap-2" aria-label="Category filter preview">
        {CATEGORIES.map((category, idx) => (
          <Badge
            key={category}
            variant={idx === 0 ? 'default' : 'outline'}
            className="cursor-default px-3.5 py-1.5 text-xs font-medium"
          >
            {category}
          </Badge>
        ))}
      </div>

      <div className="space-y-4">
        {SAMPLE_FEED.map((item) => (
          <Card
            key={item.id}
            className="transition-all duration-150 hover:border-slate-300 hover:shadow-[var(--shadow-card-hover)]"
          >
            <CardContent className="space-y-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <UserAvatar name={item.author} size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.author}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.ward} · {item.time}
                    </p>
                  </div>
                </div>
                <Badge
                  variant={item.priority === 'High' ? 'destructive' : 'warning'}
                >
                  {item.priority} Priority
                </Badge>
              </div>

              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  {item.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{item.category}</Badge>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-teal-600" />
                    {item.department}
                  </span>
                </div>
                <div className="flex items-center gap-4 font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {item.upvotes}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {item.comments}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <PlaceholderNotice
        description="Explore filters, upvotes, comments, and live ward feeds are static previews in Phase 2. Interactive filtering and backend integration will be added later."
      />
    </div>
  )
}
