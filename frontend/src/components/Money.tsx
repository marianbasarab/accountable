import * as Tooltip from '@radix-ui/react-tooltip'
import { formatMoney, formatMoneyShort } from '../lib/format'

/** A shortened dashboard total, such as `$1.2M`, with the full figure in a tooltip (G4). The figure
 * is a button so the keyboard can focus it and open the tooltip. */
export function ShortMoney({ value, className = '' }: { value: number; className?: string }) {
  const short = formatMoneyShort(value)
  const full = formatMoney(value)
  if (short === full) return <span className={`num ${className}`}>{full}</span>
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          className={`num w-fit cursor-default text-left ${className}`}
          aria-label={full}
        >
          {short}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="panel-raised z-50 px-2.5 py-1.5 text-[12px] font-semibold num"
        >
          {full}
          <Tooltip.Arrow className="fill-raised" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
