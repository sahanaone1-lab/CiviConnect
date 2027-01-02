import { useState, useEffect } from 'react'
import { api, apiUrl } from '@/utils/api'
import { uploadMediaToS3 } from '@/utils/media'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'
import { ComplaintPhoto } from './ComplaintPhoto'

type Message = {
  id: string
  sender_id: string
  sender_name?: string
  body: string
  photo?: string
  created_at: string
  deleted_at?: string
  deleted_by?: string
  deleted_by_name?: string
  deletion_reason?: string
  reason?: string
}
type Thread = { messages: Message[]; closed: boolean }
const stamp = (s: string) => new Date(s).toLocaleString('en-IN')
const style =
  'cursor-pointer rounded-full border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50'

const CLARIFICATION_PROMPTS = [
  'Please share another photograph.',
  'Please confirm the exact location.',
  'Please clarify the incident.',
  'Can you confirm the reported issue?',
  'Can you confirm the completed work?',
]

function Entry({ message: m, audit }: { message: Message; audit: boolean }) {
  const { accounts } = useCivicFeed()
  const person = (id: string, fallback?: string) =>
    fallback || accounts.find((a) => a.id === id)?.name || 'Account unavailable'
  return (
    <div className="space-y-1 break-words">
      <p>
        <strong>{person(m.sender_id, m.sender_name)}</strong> ·{' '}
        <span className="text-muted-foreground">{stamp(m.created_at)}</span>
      </p>
      {m.deleted_at && (
        <p className="italic text-muted-foreground">
          {audit ? 'Deleted message (audit record):' : 'This message was deleted.'}
        </p>
      )}
      {(!m.deleted_at || audit) && (
        <>
          <p className="whitespace-pre-wrap">{m.body}</p>
          {m.photo && (
            <ComplaintPhoto
              src={m.photo.startsWith('/api/') ? apiUrl(m.photo) : m.photo}
              alt="Private attachment"
              className="max-h-60 rounded-lg object-contain"
            />
          )}
          {m.deleted_at && (
            <p className="text-[11px] text-muted-foreground">
              Account ID: {m.sender_id} · Deleted {stamp(m.deleted_at)} by{' '}
              {person(m.deleted_by!, m.deleted_by_name)} ({m.deleted_by})
              {m.deletion_reason || m.reason
                ? ' · Reason: ' + (m.deletion_reason || m.reason)
                : ''}
            </p>
          )}
        </>
      )}
    </div>
  )
}

export function DeletedComments({ issue }: { issue: CivicIssue }) {
  const [rows, set] = useState<Message[]>()
  const [error, fail] = useState(false)
  return (
    <section className="mt-3 text-xs">
      <button
        type="button"
        className={style}
        onClick={async () => {
          if (rows) {
            set(undefined)
            return
          }
          fail(false)
          try {
            set(await api<Message[]>('reports/' + issue.id + '/deleted-comments'))
          } catch {
            fail(true)
          }
        }}
      >
        {rows ? 'Hide history' : 'Deleted Comments'}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-red-700">
          Could not load history. Please retry.
        </p>
      )}
      {rows && (
        <div className="mt-2 space-y-2 rounded-xl border border-border bg-muted/40 p-3">
          <p className="font-semibold text-muted-foreground">
            {issue.ticketCode} · {issue.id}
          </p>
          {!rows.length && (
            <p className="text-muted-foreground">No deleted comments.</p>
          )}
          {rows.map((m) => (
            <div key={m.id} className="rounded-lg bg-card p-2.5">
              <Entry message={m} audit />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function PrivateChat({ issue }: { issue: CivicIssue }) {
  const { me, staff, refresh } = useCivicFeed()
  const [open, toggle] = useState(false)
  const [data, set] = useState<Thread>()
  const [text, draft] = useState('')
  const [file, attach] = useState<File>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [fileKey, resetFile] = useState(0)
  const [remove, choose] = useState('')
  const [reason, explain] = useState('')
  const path = 'reports/' + issue.id + '/chat/'
  const chat = issue.chat

  useEffect(() => {
    if (!open || !chat?.started) return
    let active = true
    api<Thread>(path.slice(0, -1))
      .then(async (result) => {
        if (!active) return
        set(result)
        if (chat.unread) {
          await api(path + 'read', {})
          if (active) await refresh()
        }
      })
      .catch((e) => {
        if (active) fail(e.message)
      })
    return () => {
      active = false
    }
  }, [open, path, chat?.started, chat?.unread, chat?.closed, chat?.version, refresh])

  if (!chat || (!staff && !issue.isMine)) return null

  async function act(action: string) {
    if (busy) return
    if (action === 'send' && file && file.size > 5242880) {
      fail('Choose an image up to 5 MB.')
      return
    }
    wait(true)
    fail('')
    try {
      let body: Record<string, unknown> = { parentId: remove || undefined, reason }
      if (action === 'send') {
        if (file) {
          const uploaded = await uploadMediaToS3(file, 'chat', issue.id)
          body = { text, imageKey: uploaded.objectKey }
        } else {
          body = { text }
        }
      }
      await api(path + action, body)
      if (action === 'send') {
        draft('')
        attach(undefined)
        resetFile((v) => v + 1)
      }
      choose('')
      explain('')
      await refresh()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }

  return (
    <section className="my-2 space-y-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        className={style + ' inline-flex items-center gap-1.5'}
        onClick={() => toggle(!open)}
      >
        <span>{staff ? 'Contact Citizen' : 'Chat with Authority'}</span>
        {chat.unread > 0 && (
          <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
            {chat.unread} unread
          </span>
        )}
      </button>
      {open && (
        <div className="space-y-3 rounded-xl border border-border bg-muted p-3">
          <strong>Private conversation · {issue.ticketCode}</strong>
          <p className="text-muted-foreground">
            Only for complaint clarification and resolution. Deleted messages
            may be retained for authorised verification.
          </p>
          {data?.messages.map((m) => (
            <div className="rounded-lg bg-card p-2.5" key={m.id}>
              <Entry message={m} audit={!!staff} />
              {m.sender_id === me.id && !m.deleted_at && (
                <button
                  type="button"
                  className="mt-1 cursor-pointer font-medium text-primary hover:underline"
                  onClick={() => choose(m.id)}
                >
                  Delete message
                </button>
              )}
              {remove === m.id && (
                <div className="mt-2 space-y-2 border-t border-border/60 pt-2">
                  <input
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    value={reason}
                    onChange={(e) => explain(e.target.value)}
                    placeholder="Optional deletion reason"
                    maxLength={300}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="cursor-pointer rounded-full bg-primary px-3 py-1 font-semibold text-white disabled:opacity-50"
                      disabled={busy}
                      onClick={() => act('delete')}
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer rounded-full border border-border px-3 py-1 font-semibold text-foreground hover:bg-muted"
                      onClick={() => choose('')}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {chat.closed || data?.closed ? (
            <p className="font-semibold text-muted-foreground">
              Conversation closed
            </p>
          ) : (
            <>
              {staff && (
                <select
                  className="w-full rounded-lg border border-border bg-card p-2"
                  value=""
                  onChange={(e) => draft(e.target.value)}
                  aria-label="Clarification request"
                >
                  <option value="">Choose a request or write your own</option>
                  {CLARIFICATION_PROMPTS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              )}
              <textarea
                aria-label="Private message"
                maxLength={1500}
                rows={3}
                placeholder="Write a private message…"
                className="w-full rounded-lg border border-border bg-card p-2"
                value={text}
                onChange={(e) => draft(e.target.value)}
              />
              <input
                type="file"
                key={fileKey}
                className="w-full text-[11px]"
                aria-label="Attach private photo"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => attach(e.target.files?.[0])}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="cursor-pointer rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={busy || (!text.trim() && !file)}
                  onClick={() => act('send')}
                >
                  {busy ? 'Sending…' : 'Send privately'}
                </button>
                {staff && chat.started && (
                  <button
                    type="button"
                    className={style}
                    disabled={busy}
                    onClick={() => act('close')}
                  >
                    Close conversation
                  </button>
                )}
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
