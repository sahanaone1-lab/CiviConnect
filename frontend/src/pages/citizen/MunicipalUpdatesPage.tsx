import { useCivicFeed } from '@/hooks/useCivicFeed'
export function MunicipalUpdatesPage() {
  const { issues, openIssueDetails } = useCivicFeed()
  const reports = issues.filter((i) => i.updates.length > 1)
  return (
    <section className="digest">
      <h1 className="text-xl font-bold">Municipal Updates</h1>
      {!reports.length && <p>No municipal updates have been posted yet.</p>}
      {reports.map((i) => (
        <button key={i.id} onClick={() => openIssueDetails(i)}>
          <strong>{i.title}</strong>
          <small>
            {i.demo ? 'Demo · ' : ''}
            {i.department} · {i.updates.at(-1)?.label}
          </small>
          {i.updates.at(-1)?.detail}
        </button>
      ))}
    </section>
  )
}
