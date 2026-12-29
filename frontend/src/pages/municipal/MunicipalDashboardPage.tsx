import { Link } from 'react-router-dom'
import { useCivicFeed } from '@/hooks/useCivicFeed'
export function MunicipalDashboardPage() {
  const { issues: all, me } = useCivicFeed()
  const issues = all.filter((i) => !me.demo || i.demo)
  const progress = issues.filter((i) => i.status === 'in_progress').length
  const resolved = issues.filter((i) => i.status === 'resolved').length
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold">Municipal Dashboard</h1>
      <p>
        {issues.length} reports · {resolved} resolved · {progress} in progress ·{' '}
        {issues.length - resolved - progress} pending ·{' '}
        {issues.reduce((sum, i) => sum + i.affectedCount, 0)} affected marks
      </p>
      {me.demo && <p>Demo · Simulated department assignments</p>}
      {[...new Set(issues.map((i) => i.department))].map((dept) => (
        <p key={dept}>
          {dept} · {issues.filter((i) => i.department === dept).length}
        </p>
      ))}
      <Link to="/municipal/complaints" className="pill">
        Manage complaints
      </Link>
    </section>
  )
}
