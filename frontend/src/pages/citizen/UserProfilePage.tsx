import { Link, useParams } from 'react-router-dom'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { ProfilePage } from './ProfilePage'

export function UserProfilePage() {
  const { handle = '' } = useParams()
  const { accounts } = useCivicFeed()
  const account = accounts.find((a) => a.handle === handle.replace(/^@/, ''))
  if (!account)
    return (
      <div className="px-6 py-12 text-center">
        <h1 className="font-bold">Citizen not found</h1>
        <Link className="text-sm underline" to="/profile">
          Back to my profile
        </Link>
      </div>
    )
  return <ProfilePage key={account.id} account={account} />
}
