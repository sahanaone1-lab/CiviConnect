import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  FilePlus2,
  MapPin,
  Route,
  Sparkles,
  ThumbsUp,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

const FEATURES = [
  {
    icon: FilePlus2,
    title: 'Report in Seconds',
    description:
      'Log potholes, garbage overflow, water leaks, drainage blocks, or broken streetlights with clear location context.',
    tone: 'bg-primary/10 text-primary',
  },
  {
    icon: Sparkles,
    title: 'Smart AI Routing',
    description:
      'Upcoming AI services will classify complaints, detect duplicates, assign priority scores, and route to the right department.',
    tone: 'bg-teal-50 text-teal-700',
  },
  {
    icon: Route,
    title: 'Transparent Resolution',
    description:
      'Track every ticket from submission to field resolution with ward-level visibility and civic accountability.',
    tone: 'bg-amber-50 text-amber-700',
  },
]

const CATEGORIES = [
  'Potholes & Roads',
  'Garbage Overflow',
  'Drainage Problems',
  'Water Leakage',
  'Broken Streetlights',
  'Footpath Damage',
]

export function LandingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-20">
      {/* Hero */}
      <section className="grid items-center gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Badge variant="secondary" className="px-3 py-1 text-xs font-semibold">
            Smart Civic Infrastructure Platform
          </Badge>

          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-[54px]">
            Report local issues.{' '}
            <span className="bg-gradient-to-r from-primary to-teal-600 bg-clip-text text-transparent">
              See your city respond.
            </span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            CivicConnect brings citizens and municipal departments onto one
            transparent, easy-to-use platform for faster civic complaint
            tracking and resolution.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild size="lg" className="rounded-full px-6">
              <Link to="/dashboard">
                Open Citizen Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="rounded-full px-6"
            >
              <Link to="/explore">
                <Compass className="h-4 w-4" />
                Explore Complaints
              </Link>
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {CATEGORIES.map((category) => (
              <span
                key={category}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-slate-600"
              >
                {category}
              </span>
            ))}
          </div>
        </div>

        {/* Visual Preview Card (static illustration) */}
        <div className="lg:col-span-5">
          <div className="relative rounded-2xl border border-border bg-gradient-to-br from-primary/5 via-card to-teal-50/60 p-4 shadow-[var(--shadow-card-hover)] sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Live Feed Preview (Sample)
              </span>
              <Badge variant="success" className="text-[10px]">
                <CheckCircle2 className="h-3 w-3" />
                Verified Ward
              </Badge>
            </div>

            <div className="space-y-3">
              <Card className="border-border/80">
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="destructive">High Priority</Badge>
                    <span className="text-[11px] text-muted-foreground">
                      18m ago
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    Deep pothole causing traffic slowdown near MG Road Signal
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-teal-600" />
                      Ward 14 · Roads Dept.
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-primary">
                      <ThumbsUp className="h-3.5 w-3.5" />
                      48
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/80">
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="secondary">In Progress</Badge>
                    <span className="text-[11px] text-muted-foreground">
                      2h ago
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    Streetlight outage reported along 4th Avenue Park path
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-teal-600" />
                      Ward 21 · Electrical Dept.
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-primary">
                      <ThumbsUp className="h-3.5 w-3.5" />
                      19
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="mt-16 grid gap-5 md:grid-cols-3 lg:mt-24">
        {FEATURES.map((feature) => {
          const Icon = feature.icon
          return (
            <Card
              key={feature.title}
              className="transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
            >
              <CardContent className="space-y-3 p-6">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${feature.tone}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold text-slate-900">
                  {feature.title}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </section>

      {/* Municipal Authority Banner */}
      <section className="mt-12">
        <Card className="overflow-hidden border-primary/15 bg-gradient-to-r from-civic-navy via-primary to-teal-700 text-white">
          <CardContent className="flex flex-col items-start justify-between gap-6 p-7 sm:flex-row sm:items-center sm:p-9">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                <Building2 className="h-3.5 w-3.5" />
                For Municipal Departments
              </div>
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Coordinate wards, triage issues, and monitor SLA progress
              </h2>
              <p className="max-w-xl text-sm text-blue-100">
                Preview the Municipal Authority workspace scaffold designed for
                department queues and resolution tracking.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="shrink-0 rounded-full border-white/30 bg-white text-primary hover:bg-blue-50"
            >
              <Link to="/municipal/dashboard">
                Open Municipal Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
