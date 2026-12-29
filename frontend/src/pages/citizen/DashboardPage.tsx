import {
  CheckCircle2,
  Clock,
  Compass,
  FilePlus2,
  FileText,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { StatCard } from '@/components/common/StatCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Citizen Dashboard"
        subtitle="Overview of civic activity, your recent reports, and neighborhood updates."
        badge={<Badge variant="secondary">Preview</Badge>}
        actions={
          <Button asChild size="sm">
            <Link to="/report">
              <FilePlus2 className="h-4 w-4" />
              Report an Issue
            </Link>
          </Button>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="My Reports"
          value="0"
          hint="Live count in later phase"
          icon={FileText}
          tone="primary"
        />
        <StatCard
          label="In Progress"
          value="0"
          hint="Assigned to departments"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Resolved"
          value="0"
          hint="Verified by ward teams"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          label="AI Triaged"
          value="—"
          hint="Planned AI phase"
          icon={Sparkles}
          tone="teal"
        />
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="transition-shadow hover:shadow-[var(--shadow-card-hover)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-primary" />
              Explore Community Issues
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Browse civic issues reported across your city, filter by category,
              and follow ward-level resolution updates.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link to="/explore">Go to Explore Complaints</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="transition-shadow hover:shadow-[var(--shadow-card-hover)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-teal-600" />
              Report a New Issue
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Preview the complaint submission workspace designed for potholes,
              garbage overflow, drainage, water leaks, and streetlights.
            </p>
            <Button asChild variant="secondary" size="sm">
              <Link to="/report">Open Report Form Preview</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <PlaceholderNotice
        description="Dashboard widgets are displaying foundation layout placeholders. Real citizen metrics, complaint feeds, and AI triage insights will be wired to the FastAPI backend in upcoming phases."
        ownerHint="Branch: feature/frontend · Ready to extend with API hooks in src/services/"
      />
    </div>
  )
}
