import { done, localityKey } from '@/pages/municipal/records'
import { useState } from 'react'
import { ComplaintProgress } from '@/components/feed/ComplaintProgress'
import { IssueImageGallery } from '@/components/feed/IssueImageGallery'
import { Link } from 'react-router-dom'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'

export function DigestItem({
  issue,
  label,
}: {
  issue: CivicIssue
  label: string
}) {
  const [expanded, setExpanded] = useState(false)
  function showReport() {
    const card = document.getElementById('post-' + issue.id)
    if (card) card.scrollIntoView({ block: 'start' })
    else setExpanded((value) => !value)
  }
  return (
    <div className="border-t first-of-type:border-0">
      <button type="button" onClick={showReport}>
        <strong>{issue.title}</strong>
        <small>{label}</small>
      </button>
      {expanded && (
        <div className="space-y-2 pb-3 text-sm">
          <p>
            {issue.authorName} · {issue.locality}
          </p>
          <IssueImageGallery
            compact
            images={issue.images}
            fallbackUrl={issue.imageUrl}
            fallbackAlt={issue.title}
          />
          <p>{issue.description}</p>
          <ComplaintProgress issue={issue} />
        </div>
      )}
    </div>
  )
}

export function RightPanelSections({ compact }: { compact?: boolean }) {
  const { me, issues, staff } = useCivicFeed()
  const count = (issue:CivicIssue) => issue.comments.filter(c=>!c.deleted).length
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
        {items.slice(0, 3).map((i) =>
          staff ? (
            <Link
              key={i.id}
              to={'/municipal/complaints/' + i.id}
              target="_blank"
              rel="noopener noreferrer"
              className="border-t first-of-type:border-0"
            >
              <strong>{i.title}</strong>
              <small>{label(i)}</small>
            </Link>
          ) : (
            <DigestItem key={i.id} issue={i} label={label(i)} />
          ),
        )}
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
          .filter((i) => count(i))
          .sort((a, b) => count(b) - count(a)),
        (i) => count(i) + ' comments',
      )}
      {staff ? (
        <LocalitySummary />
      ) : area ? (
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
        issues.filter((i) => i.latestUpdate || i.updates.length > 1),
        (i) =>
          (i.demo ? 'Demo · ' : '') +
          (i.latestUpdate?.detail ||
            i.latestUpdate?.label ||
            i.updates.at(-1)?.detail),
      )}
      {!staff && !issues.length && (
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

function LocalitySummary() {
  const { issues, authority } = useCivicFeed()
  const active = authority?.workload ?? issues.filter((i) => !done(i))
  const areas = new Map<string, typeof active>()
  for (const i of active) {
    const key = localityKey(i.locality)
    areas.set(key, [...(areas.get(key) ?? []), i])
  }
  return (
    <>
      <section>
        <h2 className="text-lg font-bold mb-2">Locality-Based Issues</h2>
        {!areas.size && <small>No active complaints.</small>}
        {[...areas]
          .sort((a, b) => b[1].length - a[1].length)
          .map(([key, list]) => (
            <Link
              key={key}
              className="block py-3 border-b text-sm hover:text-primary"
              to={'/municipal/explore?area=' + encodeURIComponent(key)}
            >
              <strong>
                {list[0].locality} · {list.length} active
              </strong>
              <small>
                {[...new Set(list.map((i) => i.category))]
                  .map(
                    (c) =>
                      list.filter((i) => i.category === c).length + ' ' + c,
                  )
                  .join(' · ')}
              </small>
            </Link>
          ))}
      </section>
      <section>
        <h2>Department workload</h2>
        {authority!.departments.map((d) => (
          <p className="flex justify-between text-sm gap-2 mt-3" key={d}>
            {d}
            <b>{active.filter((i) => i.department === d).length}</b>
          </p>
        ))}
      </section>
    </>
  )
}
