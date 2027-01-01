import { useState, type FormEvent } from 'react'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { uploadMediaToS3 } from '@/utils/media'
export function SettingsPage() {
  const { me, mutate } = useCivicFeed()
  const [message, set] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const file = data.get('avatar') as File
    if (file.size > 5242880) return set('Choose a photo up to 5 MB.')
    set('Saving…')
    try {
      let avatarKey: string | undefined
      let avatarThumbnailKey: string | undefined
      if (file.size) {
        const uploaded = await uploadMediaToS3(file, 'profile')
        avatarKey = uploaded.objectKey
        avatarThumbnailKey = uploaded.thumbnailKey ?? undefined
      }
      const saved = await mutate('profile', {
        bio: data.get('bio'),
        locality: data.get('locality'),
        avatarKey,
        avatarThumbnailKey,
      })
      set(saved ? 'Profile saved.' : 'Could not save changes.')
    } catch (err) {
      set(err instanceof Error ? err.message : 'Could not upload profile photo.')
    }
  }
  return (
    <form className="form settings" onSubmit={save}>
      <h1>Settings</h1>
      <p>Public profile for @{me.handle}</p>
      <label>
        Neighbourhood
        <input
          defaultValue={me.locality}
          name="locality"
          maxLength={100}
          placeholder="Locality or ward"
        />
      </label>
      <small>
        Nearby reports match this text in the reported location. Leave out your
        home address.
      </small>
      <label>
        Bio
        <textarea defaultValue={me.bio} rows={4} name="bio" maxLength={240} />
      </label>
      <label>
        Profile photo
        <input
          type="file"
          name="avatar"
          accept="image/png,image/jpeg,image/webp"
        />
      </label>
      <button className="pill" disabled={message === 'Saving…'}>
        Save changes
      </button>
      <span role="status">{message}</span>
      <button
        type="button"
        onClick={async () => {
          if (await mutate('logout')) window.location.replace('/')
        }}
      >
        Log out
      </button>
    </form>
  )
}
