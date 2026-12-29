import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { CivicFeedProvider } from '@/hooks/useCivicFeed'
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
import { MunicipalComplaintsPage } from '@/pages/municipal/MunicipalComplaintsPage'
import { MunicipalDashboardPage } from '@/pages/municipal/MunicipalDashboardPage'

export function AppRouter() {
  return (
    <CivicFeedProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* Citizen Social-Feed Routes (3-column X.com-inspired layout) */}
          <Route element={<AppLayout feedMode />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/my-complaints" element={<MyComplaintsPage />} />
            <Route path="/bookmarks" element={<BookmarksPage />} />
            <Route path="/report" element={<ReportIssuePage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/municipal-updates" element={<MunicipalUpdatesPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          {/* Municipal Authority Routes (Authority Dashboard layout) */}
          <Route element={<AppLayout showRightPanel={false} />}>
            <Route
              path="/municipal/dashboard"
              element={<MunicipalDashboardPage />}
            />
            <Route
              path="/municipal/complaints"
              element={<MunicipalComplaintsPage />}
            />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </CivicFeedProvider>
  )
}
