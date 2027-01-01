import { useEffect, useState, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { uploadMediaToS3 } from '@/utils/media'
import { field, pill } from './Controls'

export function Editor({ close }: { close: (saved: boolean) => void }) {
  const { me, mutate } = useCivicFeed()
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [preview, show] = useState('')
  const [file, choose] = useState<File>()
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    show(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  function select(file?: File) {
    if (!file) return
    fail('')
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      !file.size ||
      file.size > 5242880
    ) {
      choose(undefined)
      show('')
      fail('Choose a JPG, PNG or WebP photo up to 5 MB.')
      return
    }
    choose(file)
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const name = String(data.get('name')).trim()
    if (!name) {
      fail('Enter your full name.')
      return
    }
    if (busy) return
    setBusy(true)
    fail('')
    try {
      if (file) {
        const img = new Image()
        img.src = preview
        await img.decode().catch(() => {
          throw Error('The photo could not be opened. Choose another image.')
        })
        if (img.naturalWidth * img.naturalHeight > 20000000)
          throw Error('Choose a photo up to 20 megapixels.')
      }
      const photo = file ? await uploadMediaToS3(file, 'profile') : undefined
      const saved = await mutate('profile', {
        name,
        bio: data.get('bio'),
        locality: data.get('locality'),
        avatarKey: photo?.objectKey,
        avatarThumbnailKey: photo?.thumbnailKey ?? undefined,
      })
      if (saved) close(true)
      else fail('Could not save your profile. Your changes are still here.')
    } catch (err) {
      fail((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="mt-4 space-y-3 rounded-xl border bg-muted/50 p-4"
      onSubmit={save}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <legend className="mb-3 font-bold">Edit Profile</legend>
        <div className="flex items-center gap-3">
          <UserAvatar size="lg" src={preview || me.avatar} name={me.name} />
          <div>
            <label className="relative inline-flex items-center gap-1.5 text-sm font-semibold text-primary focus-within:ring-2">
              <Camera size={16} />
              Change photo
              <input
                className="absolute inset-0 w-full cursor-pointer opacity-0"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  select(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              JPG, PNG or WebP · Up to 5 MB
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Full name
            <input
              className={field + ' mt-1 font-normal'}
              name="name"
              maxLength={80}
              required
              defaultValue={me.name}
            />
          </label>
          <label className="text-xs font-semibold">
            Locality
            <input
              className={field + ' mt-1 font-normal'}
              name="locality"
              maxLength={100}
              defaultValue={me.locality}
            />
          </label>
        </div>
        <label className="block text-xs font-semibold">
          Biography
          <textarea
            className={field + ' mt-1 resize-y font-normal'}
            name="bio"
            maxLength={240}
            defaultValue={me.bio}
            rows={3}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          This information is public. Leave out your home address and private
          contact details.
        </p>
        {error && (
          <p role="alert" className="text-sm font-medium">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={pill} onClick={() => close(false)}>
            Cancel
          </button>
          <button className="rounded-full bg-secondary px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
