import { CheckCircle2, ClipboardList, Clock, FilePlus2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { StatCard } from '@/components/common/StatCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export function MyComplaintsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="My Complaints"
        subtitle="Track the status, assigned department, and resolution history of issues you have submitted."
        actions={
          <Button asChild size="sm">
            <Link to="/report">
              <FilePlus2 className="h-4 w-4" />
              New Report
            </Link>
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Open Tickets"
          value="0"
          icon={ClipboardList}
          tone="primary"
        />
        <StatCard
          label="Awaiting Action"
          value="0"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Closed"
          value="0"
          icon={CheckCircle2}
          tone="emerald"
        />
      </section>

      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <ClipboardList className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              No complaints connected yet
            </h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Once authentication and database endpoints are connected, your
              submitted issues and live status timelines will appear here.
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link to="/report">Preview Report Form</Link>
          </Button>
        </CardContent>
      </Card>

      <PlaceholderNotice
        description="Complaint history, SLA timers, and status timeline updates will be implemented when backend APIs and authentication are ready."
      />
    </div>
  )
}
