import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import { PublicLayout } from '@/layouts/PublicLayout'
import { LandingPage } from '@/pages/LandingPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { DashboardPage } from '@/pages/citizen/DashboardPage'
import { ExplorePage } from '@/pages/citizen/ExplorePage'
import { MyComplaintsPage } from '@/pages/citizen/MyComplaintsPage'
import { NotificationsPage } from '@/pages/citizen/NotificationsPage'
import { ProfilePage } from '@/pages/citizen/ProfilePage'
import { ReportIssuePage } from '@/pages/citizen/ReportIssuePage'
import { SettingsPage } from '@/pages/citizen/SettingsPage'
import { MunicipalComplaintsPage } from '@/pages/municipal/MunicipalComplaintsPage'
import { MunicipalDashboardPage } from '@/pages/municipal/MunicipalDashboardPage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        {/* Citizen Portal Routes */}
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/my-complaints" element={<MyComplaintsPage />} />
          <Route path="/report" element={<ReportIssuePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        {/* Municipal Authority Routes */}
        <Route element={<AppLayout showRightPanel={false} />}>
          <Route path="/municipal/dashboard" element={<MunicipalDashboardPage />} />
          <Route
            path="/municipal/complaints"
            element={<MunicipalComplaintsPage />}
          />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
