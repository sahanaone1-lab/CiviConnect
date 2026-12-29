import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { StatCard } from '@/components/common/StatCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function MunicipalDashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Municipal Dashboard"
        subtitle="Central command overview for municipal departments, SLA tracking, and escalated complaints."
        badge={<Badge variant="default">Authority Portal</Badge>}
        actions={
          <Button asChild size="sm">
            <Link to="/municipal/complaints">
              <ShieldCheck className="h-4 w-4" />
              Manage Complaints
            </Link>
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Open Queue"
          value="—"
          hint="Live queue in later phase"
          icon={Building2}
          tone="primary"
        />
        <StatCard
          label="High Priority"
          value="—"
          hint="AI-scored urgency"
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label="SLA At Risk"
          value="—"
          hint="Escalation engine"
          icon={Clock}
          tone="teal"
        />
        <StatCard
          label="Resolved Today"
          value="—"
          hint="Across all wards"
          icon={CheckCircle2}
          tone="emerald"
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Department Routing Queue (Scaffold)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {[
            'Roads & Infrastructure',
            'Water Works Department',
            'Stormwater & Drainage',
            'Sanitation & Solid Waste',
            'Electrical & Streetlights',
            'Parks & Public Spaces',
          ].map((dept) => (
            <div
              key={dept}
              className="flex items-center justify-between rounded-xl border border-border bg-background/60 px-4 py-3 text-sm"
            >
              <span className="font-medium text-slate-800">{dept}</span>
              <Badge variant="muted">Pending API</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <PlaceholderNotice
        title="Municipal Portal Scaffold"
        description="This workspace is prepared for Member 5 to implement department analytics, SLA tracking, and escalation workflows in later phases."
        ownerHint="Branch: feature/municipal-dashboard"
      />
    </div>
  )
}
