import { Link } from 'react-router-dom'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'
export function RightPanelSections({ compact }: { compact?: boolean }) {
  const { me, issues, openIssueDetails } = useCivicFeed()
  const area = me.locality.toLowerCase()
  function section(
    title: string,
    items: CivicIssue[],
    label: (i: CivicIssue) => string,
  ) {
    if (!items.length) return null
    return (
      <section>
        <h2>{title}</h2>
        {items.slice(0, 3).map((i) => (
          <button key={i.id} onClick={() => openIssueDetails(i)}>
            <strong>{i.title}</strong>
            <small>{label(i)}</small>
          </button>
        ))}
      </section>
    )
  }
  return (
    <div className={'digest ' + (compact ? 'compact' : '')}>
      {section(
        'Trending issues',
        issues
          .filter((i) => i.affectedCount)
          .sort((a, b) => b.affectedCount - a.affectedCount),
        (i) => i.affectedCount + ' affected · ' + i.locality,
      )}
      {section(
        'Popular discussions',
        issues
          .filter((i) => i.comments.length)
          .sort((a, b) => b.comments.length - a.comments.length),
        (i) => i.comments.length + ' comments',
      )}
      {area ? (
        section(
          'Near you',
          issues.filter((i) => i.locality.toLowerCase().includes(area)),
          (i) => i.locality,
        )
      ) : (
        <section>
          <h2>Near you</h2>
          <Link to="/settings">
            Set your neighbourhood to discover nearby reports →
          </Link>
        </section>
      )}
      {section(
        'Municipal updates',
        issues.filter((i) => i.updates.length > 1),
        (i) => (i.demo ? 'Demo · ' : '') + i.updates.at(-1)!.detail,
      )}
      {!issues.length && (
        <section>
          <h2>Community reports</h2>
          <Link to="/report">
            Share a photo and a location to start a local discussion.
          </Link>
        </section>
      )}
    </div>
  )
}
export function RightPanel() {
  return (
    <aside className="hidden lg:block w-[305px] xl:w-[340px] shrink-0">
      <RightPanelSections />
    </aside>
  )
}
