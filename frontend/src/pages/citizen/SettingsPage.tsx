import { Bell, Eye, Shield } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { PlaceholderNotice } from '@/components/common/PlaceholderNotice'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const SETTING_SECTIONS = [
  {
    icon: Bell,
    title: 'Notification Preferences',
    description: 'Control email, SMS, and in-app updates for your complaints.',
    items: ['Status change alerts', 'Department assignment notices', 'Ward maintenance digests'],
  },
  {
    icon: Shield,
    title: 'Privacy & Security',
    description: 'Manage visibility of your reported issues and account security options.',
    items: ['Anonymous public feed display', 'Two-factor authentication', 'Active session history'],
  },
  {
    icon: Eye,
    title: 'Display & Accessibility',
    description: 'Adjust readability, contrast, and language preferences.',
    items: ['Interface language', 'High-contrast mode', 'Reduced motion'],
  },
]

export function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure account preferences, notifications, and privacy controls."
        badge={<Badge variant="muted">Placeholder</Badge>}
      />

      <div className="space-y-4">
        {SETTING_SECTIONS.map((section) => {
          const Icon = section.icon
          return (
            <Card key={section.title}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="h-4 w-4 text-primary" />
                  {section.title}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {section.description}
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {section.items.map((label) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-medium text-slate-700">{label}</span>
                    <Badge variant="outline" className="text-[11px] text-muted-foreground">
                      Coming later
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <PlaceholderNotice
        description="Settings toggles are placeholders only and are not persisted yet."
      />
    </div>
  )
}
