import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import { CheckCircle2, ImagePlus, MapPin, Send, Tag, X } from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/utils/cn'
import type { IssueCategory, NewIssueDraft } from '@/types/issue'

const CATEGORY_OPTIONS: IssueCategory[] = [
  'Roads & Potholes',
  'Garbage & Sanitation',
  'Water Leakage',
  'Streetlights',
  'Drainage & Waterlogging',
  'Footpaths & Parks',
]

interface IssueComposerProps {
  onSubmitIssue: (draft: NewIssueDraft) => void
  onSubmitted?: () => void
  className?: string
  defaultExpanded?: boolean
}

export function IssueComposer({
  onSubmitIssue,
  onSubmitted,
  className,
  defaultExpanded = false,
}: IssueComposerProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<IssueCategory>('Roads & Potholes')
  const [locality, setLocality] = useState('Ward 12 · Indiranagar')
  const [showLocation, setShowLocation] = useState(defaultExpanded)
  const [showCategory, setShowCategory] = useState(defaultExpanded)
  const [imagePreview, setImagePreview] = useState<string | undefined>()
  const [imageName, setImageName] = useState<string | undefined>()
  const [photoError, setPhotoError] = useState<string | undefined>()
  const [justPosted, setJustPosted] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const canSubmit =
    (description.trim().length > 0 || title.trim().length > 0) && Boolean(imagePreview)

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const validType =
      ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      /\.(jpe?g|png|webp)$/i.test(file.name)
    if (!validType) {
      setPhotoError('Only JPG, JPEG, PNG, and WEBP images are supported.')
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Image must be 5 MB or smaller.')
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    const localUrl = URL.createObjectURL(file)
    setImagePreview(localUrl)
    setImageName(file.name)
    setPhotoError(undefined)
  }

  function clearPhoto() {
    if (imagePreview) URL.revokeObjectURL(imagePreview)
    setImagePreview(undefined)
    setImageName(undefined)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!imagePreview) {
      setPhotoError(
        'Please upload at least one photograph of the issue before submitting your complaint.',
      )
      return
    }
    if (!canSubmit) return

    const derivedTitle =
      title.trim() ||
      description.trim().slice(0, 72) + (description.trim().length > 72 ? '…' : '')

    onSubmitIssue({
      title: derivedTitle,
      description:
        description.trim() ||
        'Reported from the CivicConnect citizen composer (frontend demo).',
      category,
      locality: locality.trim() || 'Ward 12 · Central',
      images: imagePreview
        ? [
            {
              url: imagePreview,
              alt: imageName ? `Attached photo: ${imageName}` : 'Citizen issue photo',
            },
          ]
        : undefined,
    })

    setTitle('')
    setDescription('')
    setImagePreview(undefined)
    setImageName(undefined)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setJustPosted(true)
    window.setTimeout(() => setJustPosted(false), 3200)
    onSubmitted?.()
  }

  return (
    <section
      aria-label="Report a civic issue"
      className={cn('border-b border-border bg-card px-4 py-4 sm:px-5', className)}
    >
      <form onSubmit={handleSubmit} className="flex gap-3">
        <UserAvatar name="Aarav Mehta" size="md" className="mt-1" />

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              What&apos;s happening in your area?
            </h2>
            <span className="text-[11px] font-medium text-muted-foreground">
              Demo composer · Local only
            </span>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Short issue headline (optional)"
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-sm font-semibold text-foreground placeholder:font-normal placeholder:text-muted-foreground focus:border-border focus:bg-muted/70 focus:px-2.5 focus:outline-none"
          />

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={defaultExpanded ? 4 : 2}
            placeholder="Describe the civic issue, exact landmark, and how it affects residents..."
            className="w-full resize-none rounded-lg border border-transparent bg-transparent px-1 py-1 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-border focus:bg-muted/70 focus:px-2.5 focus:outline-none"
          />

          {/* Local photo preview */}
          {imagePreview && (
            <div className="relative overflow-hidden rounded-xl border border-border bg-muted">
              <img
                src={imagePreview}
                alt={imageName ?? 'Attached civic issue preview'}
                className="max-h-60 w-full object-cover"
              />
              <button
                type="button"
                onClick={clearPhoto}
                aria-label="Remove attached photo"
                className="absolute right-2 top-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-secondary/75 text-white transition-colors hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Optional location / category selectors */}
          {(showLocation || showCategory) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/80 bg-muted/75 p-2.5">
              {showCategory && (
                <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                  <Tag className="h-3.5 w-3.5 text-primary" />
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as IssueCategory)}
                    className="rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {showLocation && (
                <label className="flex min-w-[180px] flex-1 items-center gap-1.5 text-xs font-medium text-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <input
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="Ward or street landmark"
                    className="w-full rounded-md border border-border bg-card px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </label>
              )}
            </div>
          )}

          {/* Confirmation / Validation messages */}
          {photoError && (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground">
              {photoError}
            </p>
          )}
          {justPosted && (
            <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs font-medium text-foreground">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
              Posted to the local CivicConnect feed (demo state only).
            </div>
          )}

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
            <div className="flex flex-wrap items-center gap-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-accent"
              >
                <ImagePlus className="h-4 w-4" />
                <span className="hidden sm:inline">Add photo</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLocation((v) => !v)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                  showLocation
                    ? 'bg-accent text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <MapPin className="h-4 w-4" />
                <span className="hidden sm:inline">Location</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCategory((v) => !v)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                  showCategory
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Tag className="h-4 w-4" />
                <span className="hidden sm:inline">{category.split(' ')[0]}</span>
              </button>
            </div>

            <Button
              type="submit"
              size="sm"
              disabled={!canSubmit}
              className="rounded-full px-4 font-semibold"
            >
              <Send className="h-3.5 w-3.5" />
              Report Issue
            </Button>
          </div>
        </div>
      </form>
    </section>
  )
}
