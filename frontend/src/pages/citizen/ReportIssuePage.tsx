import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  MapPin,
  Send,
  X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import type { IssueCategory, IssueImage } from '@/types/issue'

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const ALLOWED_EXTENSION_RE = /\.(jpe?g|png|webp)$/i
const MAX_FILE_SIZE_MB = 5
const MAX_PHOTOS = 4
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024

const REPORT_CATEGORIES: Array<{ label: string; value: IssueCategory }> = [
  { label: 'Road Damage & Potholes', value: 'Roads & Potholes' },
  { label: 'Garbage & Sanitation', value: 'Garbage & Sanitation' },
  { label: 'Drainage & Waterlogging', value: 'Drainage & Waterlogging' },
  { label: 'Water Leakage', value: 'Water Leakage' },
  { label: 'Streetlight', value: 'Streetlights' },
  { label: 'Footpaths & Parks', value: 'Footpaths & Parks' },
  { label: 'Other Civic Issue', value: 'Other' },
]

interface UploadedPhoto extends IssueImage {
  sizeLabel: string
  file: File
}

interface FormErrors {
  title?: string
  description?: string
  locality?: string
  photos?: string
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ReportIssuePage() {
  const { addIssue, issues } = useCivicFeed()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<IssueCategory>('Roads & Potholes')
  const [locality, setLocality] = useState('')
  const [photos, setPhotos] = useState<UploadedPhoto[]>([])
  const previews = useRef(new Set<string>())
  useEffect(() => {
    const urls = previews.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  function releasePreview(url: string) {
    previews.current.delete(url)
    URL.revokeObjectURL(url)
  }
  const [errors, setErrors] = useState<FormErrors>({})
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null)

  const submitted = issues.find((i) => i.ticketCode === submittedTicket)
  function handleFilesChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return

    const validPhotos: UploadedPhoto[] = []
    const rejectedMessages: string[] = []

    for (const file of files) {
      if (photos.length + validPhotos.length >= MAX_PHOTOS) {
        rejectedMessages.push('Only four photos fit. Remove one to add another.')
        break
      }
      const hasValidType =
        ALLOWED_IMAGE_TYPES.includes(file.type) ||
        ALLOWED_EXTENSION_RE.test(file.name)

      if (!hasValidType) {
        rejectedMessages.push(
          `"${file.name}" is unsupported. Only JPG, JPEG, PNG, and WEBP images are allowed.`,
        )
        continue
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejectedMessages.push(
          `"${file.name}" exceeds the ${MAX_FILE_SIZE_MB} MB maximum file size.`,
        )
        continue
      }

      const url = URL.createObjectURL(file)
      previews.current.add(url)
      validPhotos.push({
        url,
        alt: file.name,
        sizeLabel: formatFileSize(file.size),
        file,
      })
    }

    if (validPhotos.length > 0) {
      setPhotos((prev) => [...prev, ...validPhotos])
    }

    setErrors((prev) => ({
      ...prev,
      photos:
        rejectedMessages.length > 0 ? rejectedMessages.join(' ') : undefined,
    }))

    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function removePhoto(index: number) {
    releasePreview(photos[index].url)
    setPhotos((prev) => prev.filter((_, i) => i !== index))
    setErrors((prev) => ({ ...prev, photos: undefined }))
  }

  function validate(): boolean {
    const nextErrors: FormErrors = {}
    if (title.trim().length < 5) {
      nextErrors.title =
        'Please enter a short issue title (at least 5 characters).'
    }
    if (description.trim().length < 15) {
      nextErrors.description =
        'Please describe the issue in at least 15 characters so teams can locate it.'
    }
    if (locality.trim().length < 3) {
      nextErrors.locality =
        'Please enter the street name, ward, or nearest landmark.'
    }
    if (photos.length > MAX_PHOTOS) nextErrors.photos = 'Choose up to four photos.'
    if (photos.length === 0) {
      nextErrors.photos =
        'Please upload at least one photograph of the issue before submitting your complaint.'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const [pending, setPending] = useState(false)
  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmittedTicket(null)
    if (!validate()) return

    try {
      setPending(true)
      const created = await addIssue({
        title: title.trim(),
        description: description.trim(),
        category,
        locality: locality.trim(),
        images: photos.map(({ url, alt }) => ({ url, alt })),
        files: photos.map((p) => p.file),
      })

      photos.forEach((p) => releasePreview(p.url))
      window.scrollTo(0, 0)
      setSubmittedTicket(created.ticketCode)
      setTitle('')
      setDescription('')
      setLocality('')
      setPhotos([])
      setErrors({})
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        photos:
          err instanceof Error
            ? err.message
            : 'Please upload at least one photograph of the issue before submitting your complaint.',
      }))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col">
      {/* Dedicated Header */}
      <div className="sticky top-14 z-20 flex items-center gap-3 border-b border-border bg-card/95 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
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
          <h1 className="text-lg font-extrabold tracking-tight text-foreground">
            Report an Issue
          </h1>
          <p className="text-xs text-muted-foreground">
            Submit a structured civic complaint with mandatory photographic
            evidence.
          </p>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {/* Success Confirmation */}
        {submittedTicket && (
          <div className="mb-6 rounded-2xl border border-border bg-muted p-4 text-sm text-foreground">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="space-y-2">
                <div>
                  <p className="font-bold">Report submitted successfully</p>
                  <p className="mt-0.5 text-xs text-foreground">
                    Ticket{' '}
                    <span className="font-mono font-semibold">
                      #{submittedTicket}
                    </span>{' '}
                    and its photo evidence have been added to your feed and My
                    Reports list.
                    {submitted?.demo && (
                      <span className="block mt-2">
                        Demo AI classification · {submitted.demo.detection} ·
                        Assigned to {submitted.department} in simulation.
                      </span>
                    )}{' '}
                    <Link className="underline" to="/my-complaints">
                      Track complaint
                    </Link>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    asChild
                    size="sm"
                    className="rounded-full bg-secondary hover:bg-secondary"
                  >
                    <Link to="/profile">View in My Reports</Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="rounded-full border-primary bg-white text-foreground hover:bg-muted"
                  >
                    <Link to="/dashboard">Back to Home Feed</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Dedicated Civic Reporting Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          {/* Issue Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="report-title"
              className="block text-sm font-semibold text-foreground"
            >
              Issue Title <span className="text-primary">*</span>
            </label>
            <Input
              id="report-title"
              maxLength={150}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (errors.title)
                  setErrors((prev) => ({ ...prev, title: undefined }))
              }}
              placeholder="e.g., Deep pothole near MG Road bus shelter"
              className={cn(
                errors.title && 'border-primary focus-visible:border-primary',
              )}
            />
            {errors.title && (
              <p className="flex items-center gap-1 text-xs font-medium text-primary">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errors.title}
              </p>
            )}
          </div>

          {/* Category & Location */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="report-category"
                className="block text-sm font-semibold text-foreground"
              >
                Issue Category <span className="text-primary">*</span>
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-xs transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              >
                {REPORT_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="report-location"
                className="block text-sm font-semibold text-foreground"
              >
                Location / Address <span className="text-primary">*</span>
              </label>
              <div className="relative flex items-center">
                <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-primary" />
                <Input
                  id="report-location"
                  maxLength={150}
                  value={locality}
                  onChange={(e) => {
                    setLocality(e.target.value)
                    if (errors.locality)
                      setErrors((prev) => ({ ...prev, locality: undefined }))
                  }}
                  placeholder="Street, ward, or landmark"
                  className={cn(
                    'pl-9',
                    errors.locality &&
                      'border-primary focus-visible:border-primary',
                  )}
                />
              </div>
              {errors.locality && (
                <p className="flex items-center gap-1 text-xs font-medium text-primary">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {errors.locality}
                </p>
              )}
            </div>
          </div>

          {/* Issue Description */}
          <div className="space-y-1.5">
            <label
              htmlFor="report-description"
              className="block text-sm font-semibold text-foreground"
            >
              Issue Description <span className="text-primary">*</span>
            </label>
            <textarea
              id="report-description"
              rows={5}
              maxLength={3000}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                if (errors.description)
                  setErrors((prev) => ({ ...prev, description: undefined }))
              }}
              placeholder="Explain what happened, how long it has been an issue, and any immediate safety risks for residents or commuters..."
              className={cn(
                'flex w-full rounded-lg border border-input bg-card px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30',
                errors.description &&
                  'border-primary focus-visible:border-primary',
              )}
            />
            {errors.description && (
              <p className="flex items-center gap-1 text-xs font-medium text-primary">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errors.description}
              </p>
            )}
          </div>

          {/* Mandatory Photo Evidence Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="report-photos"
                className="block text-sm font-semibold text-foreground"
              >
                Photo Evidence <span className="text-primary">*</span>{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  (1–4 photos)
                </span>
              </label>
              {photos.length > 0 && (
                <span className="shrink-0 text-xs font-semibold text-foreground">
                  {photos.length} attached
                </span>
              )}
            </div>

            <input
              id="report-photos"
              disabled={pending || photos.length >= MAX_PHOTOS}
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFilesChange}
              className="sr-only"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={pending || photos.length >= MAX_PHOTOS}
              className={cn(
                'flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                errors.photos
                  ? 'border-primary bg-muted/50 hover:bg-muted'
                  : 'border-border bg-muted/70 hover:border-primary/50 hover:bg-accent/30',
              )}
            >
              <div
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-xs',
                  errors.photos ? 'text-primary' : 'text-primary',
                )}
              >
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {photos.length >= MAX_PHOTOS ? 'Four photos attached' : 'Tap to upload issue photographs'}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  JPG, JPEG, PNG, or WEBP · Max {MAX_FILE_SIZE_MB} MB per image
                </p>
              </div>
            </button>

            {errors.photos && (
              <p
                role="alert"
                className="flex items-start gap-1.5 text-xs font-medium text-primary"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errors.photos}</span>
              </p>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3">
                {photos.map((photo, index) => (
                  <div
                    key={`${photo.url}-${index}`}
                    className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted"
                  >
                    <img
                      src={photo.url}
                      alt={photo.alt}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-secondary/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      {photo.sizeLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePhoto(index)}
                      disabled={pending}
                      aria-label={`Remove ${photo.alt}`}
                      className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-secondary/75 text-white transition-colors hover:bg-primary"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Submit Row */}
          <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-muted-foreground">
              Reports and photos are visible to other members.
            </p>
            <Button
              type="submit"
              disabled={pending}
              size="lg"
              className="w-full rounded-full font-semibold sm:w-auto sm:px-7"
            >
              <Send className="h-4 w-4" />
              {pending ? 'Submitting…' : 'Submit Report'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
