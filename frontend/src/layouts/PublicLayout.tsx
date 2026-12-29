import { Link, Outlet } from 'react-router-dom'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { Button } from '@/components/ui/button'

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <BrandLogo to="/" />

          <nav
            aria-label="Public navigation"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex"
          >
            <Link to="/explore" className="transition-colors hover:text-primary">
              Explore Issues
            </Link>
            <Link to="/dashboard" className="transition-colors hover:text-primary">
              Citizen Portal
            </Link>
            <Link
              to="/municipal/dashboard"
              className="transition-colors hover:text-primary"
            >
              Municipal Portal
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild size="sm" className="rounded-full px-4">
              <Link to="/register">Get started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} CivicConnect – Smart Complaint Management</p>
          <p>Phase 2 Frontend Foundation · Demo UI only</p>
        </div>
      </footer>
    </div>
  )
}
