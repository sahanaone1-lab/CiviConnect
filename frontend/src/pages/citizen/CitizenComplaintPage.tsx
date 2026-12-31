import { useLocation, useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { IssueDetailDialog } from '@/components/feed/IssueDetailDialog'
import { useCivicFeed, useComplaint } from '@/hooks/useCivicFeed'

export function CitizenComplaintPage() {
  const { id } = useParams()
  const { issue, notice } = useComplaint(id)
  const {
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    addComment,
    closeIssueDetails,
  } = useCivicFeed()
  const navigate = useNavigate()
  const location = useLocation()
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
        <button
          type="button"
          className="inline-flex items-center gap-2 font-semibold"
          onClick={() =>
            location.state?.fromHome ? navigate(-1) : navigate('/dashboard')
          }
        >
          <ArrowLeft size={18} />
          Back to feed
        </button>
      </header>
      <IssueDetailDialog
        page
        key={id}
        issue={issue}
        open
        onOpenChange={closeIssueDetails}
        onToggleAffected={toggleAffected}
        onToggleBookmark={toggleBookmark}
        onToggleFollow={toggleFollow}
        onAddComment={addComment}
      />
    </>
  )
}
