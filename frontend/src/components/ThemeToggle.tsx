import * as Tooltip from '@radix-ui/react-tooltip'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../lib/theme'

/** The round mode toggle in the top bar (G9): a moon in light mode, a sun in dark mode. */
export function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          onClick={toggle}
          aria-label={label}
          className="inline-flex size-9 items-center justify-center rounded-full bg-ghost text-ink transition hover:bg-ghost-hover"
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="panel-raised z-50 px-2.5 py-1.5 text-[12px] font-medium"
        >
          {label}
          <Tooltip.Arrow className="fill-raised" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
