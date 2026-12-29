import { Outlet } from 'react-router-dom'
import { SearchBar } from '@/components/common/SearchBar'
import { RightPanel } from '@/components/layout/RightPanel'
import { Sidebar, SidebarContent } from '@/components/layout/Sidebar'
import { Topbar } from '@/components/layout/Topbar'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet'
import { useMobileMenu } from '@/hooks/useMobileMenu'

interface AppLayoutProps {
  showRightPanel?: boolean
}

export function AppLayout({ showRightPanel = true }: AppLayoutProps) {
  const { isOpen, setIsOpen, open, close } = useMobileMenu()

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Left Sidebar */}
      <Sidebar />

      {/* Mobile / Tablet Navigation Drawer */}
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent showCloseButton>
          <SheetTitle className="sr-only">CivicConnect Navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Navigate between citizen and municipal sections of CivicConnect.
          </SheetDescription>
          <SidebarContent onNavigate={close} />
        </SheetContent>
      </Sheet>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileMenu={open} />

        {/* Mobile Search Bar */}
        <div className="border-b border-border bg-card px-4 py-2.5 sm:hidden">
          <SearchBar placeholder="Search complaints or wards..." />
        </div>

        <div className="flex flex-1">
          <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-4xl">
              <Outlet />
            </div>
          </main>

          {showRightPanel && <RightPanel />}
        </div>
      </div>
    </div>
  )
}
