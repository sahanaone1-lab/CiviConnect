import { Comments } from '@/components/feed/Comments'
import { PrivateChat,DeletedComments } from '@/components/feed/PrivateChat'
import { ComplaintPhoto } from '@/components/feed/ComplaintPhoto'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useComplaint, useCivicFeed } from '@/hooks/useCivicFeed'
import { uploadMediaToS3, type UploadedMediaKey } from '@/utils/media'
import { readPhoto } from '@/utils/api'
import type { CivicIssue } from '@/types/issue'
import {
  localityKey,
  Badges,
  done,
  field,
  levels,
  tab,
  detail,
} from './records'

function Work({ issue: i }: { issue: CivicIssue }) {
  const { authority, mutate, setError } = useCivicFeed()
  const a = authority!
  const [text, write] = useState('')
  const [images, preview] = useState<string[]>([])
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [busy, working] = useState(false)
  const [priority, choose] = useState(i.rank!.band)
  const [department, route] = useState(i.department)
  const [officer, assign] = useState(i.officer ?? '')
  const [reason, explain] = useState('')
  const [message, setMessage] = useState('')
  const started = i.status === 'in_progress'
  async function submit(kind: string, status?: string) {
    const confirmed = status === 'awaiting'
    if (
      confirmed &&
      !window.confirm(
        'Submit completed work and photos for citizen confirmation?',
      )
    )
      return
    working(true)
    setMessage('')
    const supervisor = kind === 'assign' || kind === 'priority'
    let resolutionKeys: UploadedMediaKey[] = []
    if (confirmed && imageFiles.length > 0) {
      try {
        for (const f of imageFiles) {
          resolutionKeys.push(
            await uploadMediaToS3(f, 'resolution', i.id, 'Resolution photograph'),
          )
        }
      } catch (err) {
        working(false)
        setError(err instanceof Error ? err.message : 'Could not upload resolution photograph to S3.')
        return
      }
    }
    const ok = await mutate('reports/' + i.id, {
      kind,
      status,
      text: supervisor ? reason : text,
      confirmed,
      images: [],
      resolutionKeys: confirmed ? resolutionKeys : [],
      priority,
      department,
      officer: officer || null,
    })
    working(false)
    if (ok) {
      if (supervisor) explain('')
      else {
        write('')
        preview([])
        setImageFiles([])
      }
      setMessage('Update saved.')
    }
  }
  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-bold text-lg">Manage complaint</h2>
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        {!started && i.status !== 'verified' && (
          <Button onClick={() => submit('status', 'verified')}>
            Mark as Viewed
          </Button>
        )}
        <label className="block text-sm font-semibold">
          {started ? 'Authority or resolution remarks' : 'Authority remarks'}
          <textarea
            className={field + ' w-full font-normal mt-1'}
            rows={4}
            maxLength={1500}
            value={text}
            onChange={(e) => write(e.target.value)}
            placeholder={
              started
                ? 'Describe the work completed'
                : 'Add an inspection note or initial work plan'
            }
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!text.trim()}
            onClick={() => submit('remark')}
          >
            Add remark
          </Button>
          {i.status === 'verified' && (
            <Button onClick={() => submit('status', 'in_progress')}>
              Start Work
            </Button>
          )}
        </div>
        {started && (
          <div className="border-t pt-4 space-y-3">
            <label className="block text-sm font-bold">
              Resolution photographs
              <input
                className="block w-full font-normal my-2 file:rounded-full file:px-3 file:py-2 file:bg-muted"
                type="file"
                multiple
                accept="image/jpeg,image/webp,image/png"
                onChange={async (e) => {
                  const files = Array.from(e.target.files ?? [])
                  preview([])
                  if (files.length > 4 || files.some((f) => f.size > 5242880)) {
                    e.target.value = ''
                    return setError(
                      'Select up to four photos, each up to 5 MB.',
                    )
                  }
                  working(true)
                  try {
                    setImageFiles(files)
                    preview(await Promise.all(files.map(readPhoto)))
                  } catch {
                    setError('Unable to read the selected files.')
                  } finally {
                    working(false)
                  }
                }}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {images.map((src, n) => (
                <ComplaintPhoto
                  className="h-32 w-full object-contain rounded-xl"
                  key={n}
                  src={src}
                  alt="Resolution preview"
                />
              ))}
            </div>
            <p className="text-xs">
              Add remarks and 1–4 photos (5 MB each). Photos upload when you
              confirm submission.
            </p>
            <Button
              disabled={!text.trim() || !images.length}
              onClick={() => submit('status', 'awaiting')}
            >
              Mark as Resolved
            </Button>
          </div>
        )}
        {!!a.supervisor && (
          <details className="border-t pt-4 text-sm">
            <summary className="cursor-pointer font-bold">
              Supervisor controls
            </summary>
            <div className="grid gap-3 mt-3">
              <textarea
                className={field}
                aria-label="Reason for change"
                placeholder="Reason for change (required)"
                value={reason}
                onChange={(e) => explain(e.target.value)}
                maxLength={1500}
              />
              <select
                className={field}
                aria-label="Override priority"
                value={priority}
                onChange={(e) => choose(e.target.value as typeof priority)}
              >
                {levels.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <Button
                variant="outline"
                disabled={!reason.trim() || priority === i.priority}
                onClick={() => submit('priority')}
              >
                Change priority
              </Button>
              <select
                className={field}
                aria-label="Assigned department"
                value={department}
                onChange={(e) => {
                  route(e.target.value)
                  assign('')
                }}
              >
                {a.departments.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
              <select
                className={field}
                aria-label="Assigned officer"
                value={officer}
                onChange={(e) => assign(e.target.value)}
              >
                <option value="">Department queue</option>
                {a.directory
                  .filter(
                    (o) => o.department === '*' || o.department === department,
                  )
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
              </select>
              <Button
                disabled={
                  !reason.trim() ||
                  (department === i.department && officer === (i.officer ?? ''))
                }
                onClick={() => submit('assign')}
              >
                Reassign complaint
              </Button>
            </div>
          </details>
        )}
      </fieldset>
      <p role="status" className="text-sm">
        {busy ? 'Saving…' : message}
      </p>
    </Card>
  )
}
function similar(i: CivicIssue, j: CivicIssue) {
  if (
    j.id === i.id ||
    localityKey(j.locality) !== localityKey(i.locality) ||
    i.category !== j.category
  )
    return false
  const words = (c: CivicIssue) =>
    new Set((c.title + ' ' + c.description).toLowerCase().match(/[a-z]{5,}/g))
  const a = words(i)
  return [...words(j)].filter((w) => a.has(w)).length >= 2
}
export function ComplaintDetail() {
  const { id } = useParams()
  const { issues, accounts } = useCivicFeed()
  const { issue: i, notice } = useComplaint(id)
  useEffect(() => {
    const previous = document.title
    if (i) document.title = i.ticketCode + ' · ' + i.title
    return () => {
      document.title = previous
    }
  }, [i?.ticketCode, i?.title])
  if (notice) return notice
  if (!i)
    return (
      <Card className="p-5">Complaint unavailable in your department.</Card>
    )
  const prediction = i.demo ?? i.classification
  const rank = i.rank!
  const matches = issues.filter((j) => similar(i, j))
  const override = i.updates.filter((u) => u.status === 'priority').at(-1)
  return (
    <article className="space-y-5 [overflow-wrap:anywhere]">
      <div className="space-y-2">
        <p className="text-sm">
          {i.ticketCode} ·{' '}
          {i.demo ? 'Simulated demo activity' : 'Complaint information'}
        </p>
        <h1 className="font-extrabold text-2xl">{i.title}</h1>
        <Badges issue={i} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr] items-start">
        <div className="space-y-4 min-w-0">
          <Card className="p-5 space-y-4">
            <Link
              to={'/users/' + i.authorHandle}
              className="flex flex-wrap items-center gap-2 hover:text-primary"
            >
              <UserAvatar name={i.authorName} src={i.avatar} />
              <strong>{i.authorName}</strong> @{i.authorHandle}
            </Link>
            <p className="text-sm">
              {i.updates[0].timestamp} · {i.locality} · {i.affectedCount}{' '}
              affected
            </p>
            <p className="whitespace-pre-wrap">{i.description}</p>
            {!i.images?.length && (
              <p className="bg-muted p-4 text-sm">No photo attached</p>
            )}
            {i.images?.map((img) => (
              <a {...tab} className="block" key={img.url} href={img.url}>
                <ComplaintPhoto
                  src={img.url}
                  alt={img.alt}
                  className="w-full max-h-96 object-contain bg-muted"
                />
              </a>
            ))}
            <p className="text-sm">
              Assigned to {i.department} ·{' '}
              {accounts.find((c) => c.id === String(i.officer))?.name ??
                'Department queue'}
            </p>
          </Card>
          <Card className="p-5 space-y-2 text-sm">
            <h2 className="font-bold text-lg">
              {i.demo ? 'Demo AI classification' : 'Rule-based classification'}
            </h2>
            <p>
              {prediction?.detection ?? i.category} · {i.category} ·{' '}
              {i.demo?.severity ?? i.originalPriority} severity
            </p>
            <p>
              Recommended department · {prediction?.department ?? i.department}
            </p>
            <p>Category and title rules only. No live image analysis.</p>
            <h3 className="font-bold">Priority explanation</h3>
            <p>
              {override?.detail ??
                prediction?.reason ??
                i.updates.find((u) => u.status === 'classified')?.detail ??
                i.category}
            </p>
            {i.priority === 'medium' && (
              <p>
                Original Medium is retained. Maintenance and other cases enter
                Low, all other Medium cases enter High.
              </p>
            )}
            <p>
              Queue score {rank.score} · Target {rank.target} hours from
              submission
            </p>
            {Object.entries(rank.factors).map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <span>{k}</span>
                <b>+{v}</b>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Facility and safety signals come from report text. No verified GPS
              or population density data is available.
            </p>
          </Card>
          {matches.length > 0 && (
            <Card className="p-5">
              <h2 className="font-bold">
                Possible duplicates in this locality
              </h2>
              {matches.map((j) => (
                <Link
                  key={j.id}
                  className="block underline"
                  {...tab}
                  to={detail(j)}
                >
                  {j.ticketCode} · {j.title}
                </Link>
              ))}
            </Card>
          )}
        </div>
        <div className="space-y-4 min-w-0">
          {!done(i) && (
            <Work
              key={[i.id, i.status, i.department, i.officer, i.priority].join(
                '-',
              )}
              issue={i}
            />
          )}
          <Card className="p-5">
            <h2 className="text-lg font-bold mb-4">Complaint timeline</h2>
            <ol className="border-l-2 pl-4 space-y-4">
              {i.updates.map((u) => (
                <li className="relative text-sm" key={u.id}>
                  <span className="absolute -left-[23px] top-1 size-3 rounded-full bg-primary border-2 border-white" />
                  <strong>{u.label}</strong>
                  <p className="text-xs text-muted-foreground">
                    {u.actor} · {u.timestamp}
                  </p>
                  <p className="whitespace-pre-wrap mt-1">{u.detail}</p>
                  {u.completion && (
                    <ComplaintPhoto
                      className="w-full object-contain mt-2"
                      src={u.completion}
                      alt="Resolution photograph"
                    />
                  )}
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-5">
            <PrivateChat key={i.id} issue={i}/>
            <Comments key={i.id} issue={i}/>
            <DeletedComments key={i.id} issue={i}/>
          </Card>
        </div>
      </div>
    </article>
  )
}
