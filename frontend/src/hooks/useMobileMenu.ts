import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

/** Controls the responsive mobile navigation drawer and auto-closes on route changes. */
export function useMobileMenu() {
  const [isOpen, setIsOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => {
    setIsOpen(false)
  }, [pathname])

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => setIsOpen((prev) => !prev), [])

  return { isOpen, setIsOpen, open, close, toggle }
}
