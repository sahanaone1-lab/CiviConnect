import { lazy, Suspense } from 'react'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CitizenAccount } from '@/types/issue'
import type { ProfileSection } from './profile/CitizenProfile'

const CitizenProfile = lazy(() => import('./profile/CitizenProfile'))

export function ProfilePage({
  section = 'reports',
  account,
}: {
  section?: ProfileSection
  account?: CitizenAccount
}) {
  const { me } = useCivicFeed()
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="h-28 animate-pulse bg-muted"
          aria-label="Loading profile"
        />
      }
    >
      <CitizenProfile
        key={me.id}
        account={account ?? me}
        section={section}
        back={!!account}
      />
    </Suspense>
  )
}
