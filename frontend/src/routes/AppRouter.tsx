import { CitizenComplaintPage } from '@/pages/citizen/CitizenComplaintPage'
import {
  BrowserRouter,
  Route,
  Routes,
  Navigate,
  Outlet,
  useLocation,
} from 'react-router-dom'
import { CivicFeedProvider, useCivicFeed } from '@/hooks/useCivicFeed'
import { AppLayout } from '@/layouts/AppLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { LandingPage } from '@/pages/LandingPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { BookmarksPage } from '@/pages/citizen/BookmarksPage'
import { DashboardPage } from '@/pages/citizen/DashboardPage'
import { ExplorePage } from '@/pages/citizen/ExplorePage'
import { MunicipalUpdatesPage } from '@/pages/citizen/MunicipalUpdatesPage'
import { MyComplaintsPage } from '@/pages/citizen/MyComplaintsPage'
import { NotificationsPage } from '@/pages/citizen/NotificationsPage'
import { ProfilePage } from '@/pages/citizen/ProfilePage'
import { ReportIssuePage } from '@/pages/citizen/ReportIssuePage'
import { SettingsPage } from '@/pages/citizen/SettingsPage'
import { UserProfilePage } from '@/pages/citizen/UserProfilePage'
import { MunicipalComplaintsPage } from '@/pages/municipal/MunicipalComplaintsPage'
import { ComplaintDetail } from '@/pages/municipal/ComplaintDetail'
import {
  MunicipalDashboardPage,
  AuthorityProfile,
} from '@/pages/municipal/MunicipalDashboardPage'

function Gate({ staff = false }: { staff?: boolean }) {
  const {
    ready,
    authenticated,
    issues,
    staff: allowed,
    error,
    refresh,
    hasMore,
  } = useCivicFeed()
  const { pathname, search } = useLocation()
  if (!ready)
    return error ? (
      <button className="p-8" onClick={() => refresh().catch(() => {})}>
        Could not load your session. Retry
      </button>
    ) : (
      <main
        aria-label="Loading your feed"
        aria-busy="true"
        className="mx-auto max-w-3xl bg-card min-h-screen p-5 space-y-5"
      >
        <div className="h-8 w-32 rounded bg-muted" />
        <div className="h-12 rounded-xl bg-muted" />
        <div className="aspect-video rounded-xl bg-muted" />
      </main>
    )
  if (!authenticated)
    return <Navigate replace to="/login" state={{ from: pathname + search }} />
  if (staff && !allowed) return <Navigate replace to="/dashboard" />
  if (allowed && pathname === '/explore') {
    const code = new URLSearchParams(search).get('issue')
    const shared = issues.find((issue) => issue.ticketCode === code)
    if (code && !shared && hasMore)
      return <p className="p-5">Finding complaint…</p>
    if (shared)
      return <Navigate replace to={'/municipal/complaints/' + shared.id} />
  }
  if (!staff && allowed && !pathname.startsWith('/users/'))
    return <Navigate replace to="/municipal/dashboard" />
  return <Outlet />
}
export function AppRouter() {
  return (
    <BrowserRouter>
      <CivicFeedProvider>
        <Routes>
          {/* Public Routes */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* Citizen Social-Feed Routes */}
          <Route element={<Gate />}>
            <Route element={<AppLayout feedMode />}>
              <Route
                path="/complaints/:id"
                element={<CitizenComplaintPage />}
              />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/my-complaints" element={<MyComplaintsPage />} />
              <Route path="/bookmarks" element={<BookmarksPage />} />
              <Route path="/report" element={<ReportIssuePage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route
                path="/municipal-updates"
                element={<MunicipalUpdatesPage />}
              />
              <Route
                path="/profile"
                element={<ProfilePage section="reports" />}
              />
              <Route
                path="/profile/reports"
                element={<ProfilePage section="reports" />}
              />
              <Route
                path="/profile/affected"
                element={<ProfilePage section="affected" />}
              />
              <Route
                path="/profile/following"
                element={<ProfilePage section="following" />}
              />
              <Route path="/users/:handle" element={<UserProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route element={<Gate staff />}>
            <Route element={<AppLayout feedMode />}>
              <Route
                path="/municipal/dashboard"
                element={<MunicipalDashboardPage />}
              />
            </Route>
            <Route element={<AppLayout showRightPanel={false} />}>
              <Route
                path="/municipal/explore"
                element={<MunicipalComplaintsPage mode="explore" />}
              />
              <Route
                path="/municipal/completed"
                element={<MunicipalComplaintsPage mode="completed" />}
              />
              <Route
                path="/municipal/complaints/:id"
                element={<ComplaintDetail />}
              />
              <Route path="/municipal/profile" element={<AuthorityProfile />} />
              <Route path="/municipal/settings" element={<SettingsPage />} />
              <Route
                path="/municipal/notifications"
                element={<NotificationsPage />}
              />
              <Route
                path="/municipal/complaints"
                element={<MunicipalComplaintsPage />}
              />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </CivicFeedProvider>
    </BrowserRouter>
  )
}
