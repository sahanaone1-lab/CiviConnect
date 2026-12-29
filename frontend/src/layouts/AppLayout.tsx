import { Bell, FilePlus2, Menu } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { IssueDetailDialog } from '@/components/feed/IssueDetailDialog'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { MobileBottomNav } from '@/components/layout/MobileBottomNav'
import { RightPanel } from '@/components/layout/RightPanel'
import { Sidebar, SidebarContent } from '@/components/layout/Sidebar'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { useMobileMenu } from '@/hooks/useMobileMenu'
import { cn } from '@/utils/cn'

interface AppLayoutProps {
  showRightPanel?: boolean
  feedMode?: boolean
}

export function AppLayout({
  showRightPanel = true,
  feedMode = false,
}: AppLayoutProps) {
  const { isOpen, setIsOpen, open, close } = useMobileMenu()
  const { pathname } = useLocation()
  const {
    unreadCount,
    selectedIssue,
    closeIssueDetails,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    addComment,
  } = useCivicFeed()

  const showFloatingReportButton =
    feedMode && pathname !== '/report'

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-background text-foreground">
      {/* Centered 3-Column Civic Platform Frame */}
      <div className="mx-auto flex min-h-screen w-full max-w-[1300px]">
        {/* Left Icon-Only Sidebar (Desktop & Tablet) */}
        <Sidebar />

        {/* Mobile Slide-Out Navigation Drawer */}
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetContent showCloseButton>
            <SheetTitle className="sr-only">CivicConnect Navigation</SheetTitle>
            <SheetDescription className="sr-only">
              Navigate between CivicConnect pages.
            </SheetDescription>
            <SidebarContent showLabels onNavigate={close} />
          </SheetContent>
        </Sheet>

        {/* Center Content Column + Optional Right Column */}
        <div className="flex min-w-0 flex-1 flex-col md:flex-row">
          {/* Mobile Compact Top Bar */}
          <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/95 px-3 backdrop-blur-md md:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={open}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <BrandLogo to="/dashboard" showSubtitle={false} />

            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-muted"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-teal-600 ring-2 ring-card" />
              )}
            </Link>
          </header>

          {/* Primary Center Column */}
          <main
            className={cn(
              'min-w-0 flex-1 pb-28 md:pb-12',
              feedMode
                ? 'border-r border-border bg-card'
                : 'px-4 py-6 sm:px-6 lg:px-8',
              showRightPanel && feedMode && 'lg:border-r',
            )}
          >
            <div
              className={cn(
                'mx-auto w-full',
                feedMode ? 'max-w-[740px] lg:max-w-none' : 'max-w-4xl',
              )}
            >
              <Outlet />
            </div>
          </main>

          {/* Right Civic Information Column */}
          {showRightPanel && <RightPanel />}
        </div>
      </div>

      {/* Prominent Floating "Report an Issue" Button (Right side on desktop, compact above bottom nav on mobile) */}
      {showFloatingReportButton && (
        <Link
          to="/report"
          aria-label="Report an Issue"
          className="fixed bottom-[76px] right-4 z-40 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-teal-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-primary/25 ring-1 ring-white/20 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.97] md:bottom-6 md:right-6 md:gap-2 md:px-5 md:py-3.5 md:text-sm"
        >
          <FilePlus2 className="h-4 w-4 shrink-0 md:h-5 md:w-5" aria-hidden="true" />
          <span className="whitespace-nowrap">Report an Issue</span>
        </Link>
      )}

      {/* Mobile Fixed Bottom Navigation */}
      <MobileBottomNav />

      {/* Shared Issue Detail & Resolution Updates Modal */}
      <IssueDetailDialog
        issue={selectedIssue}
        open={Boolean(selectedIssue)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeIssueDetails()
        }}
        onToggleAffected={toggleAffected}
        onToggleBookmark={toggleBookmark}
        onToggleFollow={toggleFollow}
        onAddComment={addComment}
      />
    </div>
  )
}
