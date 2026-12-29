import { Filter, Search } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

const COLUMNS = ['Ticket ID', 'Issue', 'Department', 'Priority', 'Status', 'Ward']

export function MunicipalComplaintsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Complaint Management"
        subtitle="Review, filter, assign, and resolve incoming civic complaints."
        badge={<Badge variant="default">Authority Portal</Badge>}
      />

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by ticket ID or ward..."
                className="pl-9"
                disabled
              />
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled>
                <Filter className="h-4 w-4" />
                Filters
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {COLUMNS.map((col) => (
                    <th key={col} className="px-4 py-3">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td
                    colSpan={COLUMNS.length}
                    className="px-4 py-12 text-center text-sm text-muted-foreground"
                  >
                    Complaint queue table scaffold — live ticket management logic
                    will be connected in a later phase.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <PlaceholderNotice
        description="Assignment actions, status transitions, SLA escalations, and bulk triage are intentionally not implemented in Phase 2."
        ownerHint="Branch: feature/municipal-dashboard"
      />
    </div>
  )
}
