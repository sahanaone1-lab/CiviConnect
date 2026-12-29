import { readPhoto } from '@/utils/api'
import { useState } from 'react'
import { useCivicFeed } from '@/hooks/useCivicFeed'
export function MunicipalComplaintsPage() {
  const { issues, mutate, openIssueDetails, me, setError } = useCivicFeed()
  const [pending, setPending] = useState(false)
  const [query, set] = useState('')
  return (
    <div className="space-y-4">
      <h1 className="font-bold text-xl">Complaint Management</h1>
      <input
        type="search"
        placeholder="Ticket, title or location"
        className="bg-white p-3 w-full"
        onChange={(e) => set(e.target.value)}
      />
      {issues
        .filter((i) => !me.demo || i.demo)
        .filter((i) =>
          [i.ticketCode, i.title, i.locality, i.department, i.demo?.officer]
            .join(' ')
            .toLowerCase()
            .includes(query.toLowerCase()),
        )
        .map((i) => (
          <form
            key={i.id + '-' + i.updates.length}
            className="form settings"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              const fields = new FormData(form)
              const completion = fields.get('completion') as File | null
              if (completion && completion.size > 5242880)
                return setError('Choose a photo up to 5 MB.')
              setPending(true)
              try {
                const ok = await mutate('reports/' + i.id, {
                  kind: 'status',
                  text: fields.get('text'),
                  priority: fields.get('priority'),
                  status: fields.get('status'),
                  completion: completion?.size
                    ? await readPhoto(completion)
                    : undefined,
                })
                if (ok) form.reset()
              } catch {
                setError('Could not read this image.')
              } finally {
                setPending(false)
              }
            }}
          >
            <button type="button" onClick={() => openIssueDetails(i)}>
              {i.ticketCode} · {i.title}
            </button>
            {i.demo && (
              <p>
                Demo · {i.department} · {i.demo.officer} ·{' '}
                {i.status.replace('_', ' ')}
              </p>
            )}
            {i.demo && ['awaiting', 'resolved'].includes(i.status) ? (
              <p>
                {i.status === 'awaiting'
                  ? 'Waiting for citizen confirmation'
                  : 'Confirmed by citizen'}
              </p>
            ) : (
              <>
                <label>
                  Status
                  <select
                    name="status"
                    defaultValue={
                      i.demo
                        ? i.status === 'in_progress'
                          ? 'in_progress'
                          : 'verified'
                        : i.status
                    }
                  >
                    {i.demo ? (
                      <>
                        <option
                          value="verified"
                          disabled={i.status === 'in_progress'}
                        >
                          Viewed by authority
                        </option>
                        <option value="in_progress">In progress</option>
                        <option value="awaiting">
                          Work completed · Request citizen confirmation
                        </option>
                      </>
                    ) : (
                      ['reported', 'verified', 'in_progress', 'resolved'].map(
                        (s) => (
                          <option key={s} value={s}>
                            {s.replace('_', ' ')}
                          </option>
                        ),
                      )
                    )}
                  </select>
                </label>
                <label>
                  Priority
                  <select name="priority" defaultValue={i.priority}>
                    {['low', 'medium', 'high', 'critical'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Public update
                  <textarea name="text" maxLength={1500} required />
                </label>
                {i.demo && (
                  <label>
                    Completion photograph
                    <input
                      name="completion"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                    />
                    <small>
                      Required when requesting citizen confirmation.
                    </small>
                  </label>
                )}
                <button disabled={pending} className="pill">
                  {pending ? 'Publishing…' : 'Publish update'}
                </button>
              </>
            )}
            <p>{i.updates.at(-1)?.detail}</p>
          </form>
        ))}
    </div>
  )
}
