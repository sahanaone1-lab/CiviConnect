import { useCivicFeed } from '@/hooks/useCivicFeed'
import { Navigate, Link, Outlet, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { BrandLogo } from '@/components/layout/BrandLogo'

export function PublicLayout() {
  const [menu, setMenu] = useState(false)
  const { pathname, hash, state } = useLocation()
  useEffect(() => {
    setMenu(false)
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])
  if (useCivicFeed().authenticated)
    return <Navigate to={state?.from || '/dashboard'} replace />
  return (
    <div className="public">
      <header className="mast">
        <BrandLogo />
        <nav className={menu ? 'visible-menu' : ''} aria-label="Main">
          <Link to="/#about">About</Link>
          <Link to="/#how">How It Works</Link>
          <Link to="/#issues">Explore Issues</Link>
          <Link to="/#impact">Community</Link>
        </nav>
        <div className="flex items-center gap-6 font-semibold">
          <Link to="/login">Login</Link>
          <Link className="pill" to="/register">
            Sign Up
          </Link>
        </div>
        <button
          aria-label="Toggle navigation"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </header>
      <main key={pathname}>
        <Outlet />
      </main>
    </div>
  )
}
