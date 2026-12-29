import { useState, type FormEvent } from 'react'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { readPhoto } from '@/utils/api'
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
      const saved = await mutate('profile', {
        bio: data.get('bio'),
        locality: data.get('locality'),
        avatar: file.size ? await readPhoto(file) : undefined,
      })
      set(saved ? 'Profile saved.' : 'Could not save changes.')
    } catch {
      set('Could not read this image.')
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
