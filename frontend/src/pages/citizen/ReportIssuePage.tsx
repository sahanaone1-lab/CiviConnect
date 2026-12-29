import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { IssueComposer } from '@/components/feed/IssueComposer'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'

export function ReportIssuePage() {
  const { addIssue } = useCivicFeed()
  const navigate = useNavigate()

  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 flex items-center gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-md sm:px-5 md:top-0">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="h-9 w-9 rounded-full"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
            Report an Issue
          </h1>
          <p className="text-xs text-muted-foreground">
            Share a local civic problem with your ward feed (frontend demo).
          </p>
        </div>
      </div>

      <IssueComposer
        defaultExpanded
        onSubmitIssue={addIssue}
        onSubmitted={() => {
          window.setTimeout(() => navigate('/dashboard'), 900)
        }}
      />

      <div className="m-4 flex items-start gap-3 rounded-2xl border border-teal-200/70 bg-teal-50/70 p-4 text-xs leading-relaxed text-teal-900 sm:m-5">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
        <div>
          <p className="font-semibold">Frontend-only demo notice</p>
          <p className="mt-0.5">
            Posting here adds your complaint to the local React state timeline so
            you can test &ldquo;I&apos;m affected too&rdquo;, comments, bookmarks,
            and My Complaints. Backend submission, AWS S3 photo uploads, and AI
            classification will be connected in later phases.
          </p>
        </div>
      </div>
    </div>
  )
}
