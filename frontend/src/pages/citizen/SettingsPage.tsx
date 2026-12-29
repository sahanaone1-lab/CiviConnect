import { useState } from 'react'
import { Bell, Eye, Shield } from 'lucide-react'
import { cn } from '@/utils/cn'

interface ToggleItem {
  id: string
  label: string
  description: string
  defaultOn: boolean
}

const SECTIONS: Array<{
  title: string
  icon: typeof Bell
  items: ToggleItem[]
}> = [
  {
    title: 'Notifications',
    icon: Bell,
    items: [
      {
        id: 'notif-status',
        label: 'Resolution status updates',
        description: 'Get alerted when followed complaints move forward.',
        defaultOn: true,
      },
      {
        id: 'notif-affected',
        label: '"I\'m affected too" milestones',
        description: 'Notify when neighbors support a complaint you posted.',
        defaultOn: true,
      },
    ],
  },
  {
    title: 'Privacy & Safety',
    icon: Shield,
    items: [
      {
        id: 'priv-anon',
        label: 'Hide full name on public feed',
        description: 'Display only your ward handle on community reports.',
        defaultOn: false,
      },
      {
        id: 'priv-location',
        label: 'Approximate locality only',
        description: 'Avoid sharing exact apartment numbers publicly.',
        defaultOn: true,
      },
    ],
  },
  {
    title: 'Display',
    icon: Eye,
    items: [
      {
        id: 'disp-compact',
        label: 'High-contrast priority badges',
        description: 'Strengthen colors for critical and high priority labels.',
        defaultOn: true,
      },
    ],
  },
]

export function SettingsPage() {
  const [toggles, setToggles] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {}
    SECTIONS.forEach((s) =>
      s.items.forEach((i) => {
        init[i.id] = i.defaultOn
      }),
    )
    return init
  })

  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 border-b border-border bg-card/90 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="text-xs text-muted-foreground">
          UI preference toggles (local React state only, not persisted).
        </p>
      </div>

      <div className="divide-y divide-border">
        {SECTIONS.map((section) => {
          const Icon = section.icon
          return (
            <section key={section.title} className="space-y-3 bg-card px-4 py-5 sm:px-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Icon className="h-4 w-4 text-primary" />
                {section.title}
              </h2>

              <div className="space-y-2.5">
                {section.items.map((item) => {
                  const enabled = Boolean(toggles[item.id])
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-border/80 bg-slate-50/50 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {item.label}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() =>
                          setToggles((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        className={cn(
                          'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          enabled ? 'bg-teal-600' : 'bg-slate-300',
                        )}
                      >
                        <span
                          className={cn(
                            'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform',
                            enabled ? 'translate-x-5' : 'translate-x-0',
                          )}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
