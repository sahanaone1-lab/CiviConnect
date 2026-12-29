import { Camera, MapPin, Sparkles } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function ReportIssuePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Report an Issue"
        subtitle="Preview layout for submitting a local civic complaint with location and photo details."
        badge={<Badge variant="muted">UI Preview Only</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>Complaint Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="issue-title" className="text-xs font-medium text-slate-700">
              Issue title
            </label>
            <Input
              id="issue-title"
              placeholder="e.g., Large pothole near Main Market bus stop"
              disabled
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="issue-category" className="text-xs font-medium text-slate-700">
                Category (AI-assisted in later phase)
              </label>
              <Input id="issue-category" placeholder="Auto-detect or select" disabled />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="issue-location" className="text-xs font-medium text-slate-700">
                Location / Ward
              </label>
              <div className="relative flex items-center">
                <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="issue-location"
                  placeholder="Ward number or landmark"
                  className="pl-9"
                  disabled
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="issue-description" className="text-xs font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="issue-description"
              rows={4}
              disabled
              placeholder="Describe the civic problem, how long it has been present, and any safety concerns..."
              className="flex w-full rounded-lg border border-input bg-card px-3.5 py-2.5 text-sm text-foreground shadow-xs placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="rounded-xl border border-dashed border-border bg-muted/40 p-6 text-center">
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-card text-muted-foreground shadow-xs">
              <Camera className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Evidence photo upload placeholder
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Secure image storage (AWS S3) will be connected in a later phase.
            </p>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-teal-200/70 bg-teal-50/70 p-3.5 text-xs text-teal-900 sm:flex-row sm:items-center">
            <Sparkles className="h-4 w-4 shrink-0 text-teal-700" />
            <span>
              In later phases, CivicConnect’s AI engine will automatically check
              for duplicate reports, classify the issue, assign priority, and
              route it to the right municipal department.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" disabled>
              Save Draft
            </Button>
            <Button type="button" disabled>
              Submit Complaint (Coming later)
            </Button>
          </div>
        </CardContent>
      </Card>

      <PlaceholderNotice
        title="Submission Disabled in Phase 2"
        description="Complaint creation, file upload, AI classification, and routing are intentionally excluded from this phase."
      />
    </div>
  )
}
