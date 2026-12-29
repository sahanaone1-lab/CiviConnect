import { Mail, MapPin, ShieldCheck } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { UserAvatar } from '@/components/common/UserAvatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

export function ProfilePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        subtitle="Manage your CivicConnect citizen identity and ward preferences."
      />

      <Card>
        <CardContent className="flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center">
          <UserAvatar name="Aarav Mehta" size="lg" />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Aarav Mehta (Demo)
              </h2>
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                Preview Profile
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-4 w-4" />
                citizen@example.com
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-teal-600" />
                Ward 12 · Central Zone
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Personal Information (Placeholder)</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="text-xs font-medium text-slate-700">
              Full name
            </label>
            <Input id="profile-name" value="Aarav Mehta" disabled />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="profile-ward" className="text-xs font-medium text-slate-700">
              Default ward
            </label>
            <Input id="profile-ward" value="Ward 12 · Central Zone" disabled />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="profile-email" className="text-xs font-medium text-slate-700">
              Email address
            </label>
            <Input id="profile-email" value="citizen@example.com" disabled />
          </div>
        </CardContent>
      </Card>

      <PlaceholderNotice
        description="Do not enter real personal or Aadhaar information. Profile editing and user sessions will be enabled in a later phase."
      />
    </div>
  )
}
