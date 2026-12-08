import {
  Briefcase,
  Building,
  LayoutDashboard,
  Plus,
  SquareKanban,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { NavLink } from 'react-router'
import { useDealDialog } from '../features/deals/DealDialog'
import { Button } from './Button'
import { ThemeToggle } from './ThemeToggle'

const SECTIONS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/organizations', label: 'Organizations', icon: Building },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/deals', label: 'Deals', icon: Briefcase },
  { to: '/pipeline', label: 'Pipeline', icon: SquareKanban },
]

export function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--color-sea-green)" />
      <path
        d="M8 14.5l4 4 8-9"
        fill="none"
        stroke="var(--color-midnight)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** The floating top bar: logo, the five sections with the open one in Midnight, the mode toggle
 * and "Add deal" (G1, G8, G9). */
export function TopBar() {
  const { openDealForm } = useDealDialog()
  return (
    <header className="panel mx-4 mt-4 flex h-16 items-center gap-7 pr-4 pl-5">
      <NavLink
        to="/"
        className="flex items-center gap-2.5 text-[18px] font-bold"
        aria-label="Accountable, go to the dashboard"
      >
        <Logo />
        Accountable
      </NavLink>
      <nav aria-label="Sections" className="flex gap-1">
        {SECTIONS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group flex h-[38px] items-center gap-2 rounded-full px-3.5 font-medium transition ${
                isActive ? 'bg-midnight text-white' : 'text-ink hover:bg-page'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  size={18}
                  aria-hidden="true"
                  className={isActive ? 'text-sea-green' : 'text-ink-muted'}
                />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle />
        <Button variant="primary" onClick={() => openDealForm()}>
          <Plus size={15} aria-hidden="true" />
          Add deal
        </Button>
      </div>
    </header>
  )
}
