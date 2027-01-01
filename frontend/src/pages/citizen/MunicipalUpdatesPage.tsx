import { DigestItem } from '@/components/layout/RightPanel'
import { useCivicFeed } from '@/hooks/useCivicFeed'
export function MunicipalUpdatesPage() {
  const { issues } = useCivicFeed()
  const reports = issues.filter((i) => i.latestUpdate)
  return (
    <section className="digest">
      <h1 className="text-xl font-bold">Municipal Updates</h1>
      {!reports.length && <p>No municipal updates have been posted yet.</p>}
      {reports.map((i) => (
        <DigestItem
          key={i.id}
          issue={i}
          label={[
            i.demo && 'Demo',
            i.department,
            i.latestUpdate?.label,
            i.latestUpdate?.detail,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      ))}
    </section>
  )
}
