import { Bell, Menu } from 'lucide-react'
import { Link, Outlet } from 'react-router-dom'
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
  const {
    unreadCount,
    selectedIssue,
    closeIssueDetails,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    addComment,
  } = useCivicFeed()

  return (
    <div className="min-h-screen w-full bg-background text-foreground">
      {/* Centered 3-Column Civic Platform Frame */}
      <div className="mx-auto flex min-h-screen w-full max-w-[1300px]">
        {/* Left Navigation Column (Desktop & Compact Tablet Rail) */}
        <Sidebar />

        {/* Mobile Slide-Out Navigation Drawer */}
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetContent showCloseButton>
            <SheetTitle className="sr-only">CivicConnect Navigation</SheetTitle>
            <SheetDescription className="sr-only">
              Navigate between CivicConnect pages.
            </SheetDescription>
            <SidebarContent onNavigate={close} />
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
              'min-w-0 flex-1 pb-20 md:pb-8',
              feedMode
                ? 'border-r border-border bg-card'
                : 'px-4 py-6 sm:px-6 lg:px-8',
              showRightPanel && feedMode && 'xl:border-r',
            )}
          >
            <div
              className={cn(
                'mx-auto w-full',
                feedMode ? 'max-w-[700px] xl:max-w-none' : 'max-w-4xl',
              )}
            >
              <Outlet />
            </div>
          </main>

          {/* Right Civic Information Column (Desktop XL+) */}
          {showRightPanel && <RightPanel />}
        </div>
      </div>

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
