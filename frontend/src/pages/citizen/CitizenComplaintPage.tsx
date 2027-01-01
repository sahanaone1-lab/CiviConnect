import { useParams, Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { useCivicFeed, useComplaint } from '@/hooks/useCivicFeed'

export function CitizenComplaintPage() {
  const { id } = useParams()
  const { issue, notice } = useComplaint(id)
  const {
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
  } = useCivicFeed()
  if (notice) return notice
  if (!issue)
    return (
      <p className="p-6">
        Complaint unavailable.{' '}
        <Link className="underline" to="/dashboard">
          Return home
        </Link>
      </p>
    )
  return (
    <>
      <header className="border-b px-5 py-4">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 font-semibold"
        >
          <ArrowLeft size={18} />
          Back to feed
        </Link>
      </header>
      <IssuePostCard
        key={id}
        issue={issue}
        onShare={incrementShare}
        onToggleAffected={toggleAffected}
        onToggleBookmark={toggleBookmark}
        onToggleFollow={toggleFollow}
      />
    </>
  )
}
