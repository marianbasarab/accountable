import * as Popover from '@radix-ui/react-popover'
import { Command } from 'cmdk'
import { Check, ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { inputClass } from './Field'

export type PickerOption = { id: number; label: string; hint?: string | null }

type RecordPickerProps = {
  id?: string
  options: PickerOption[]
  value: number | null
  onChange: (value: number | null) => void
  placeholder: string
  /** The label of the empty choice, for an optional field. Leave out for a required one. */
  emptyLabel?: string
  searchLabel: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** A searchable list for choosing an organization or a contact. */
export function RecordPicker({
  id,
  options,
  value,
  onChange,
  placeholder,
  emptyLabel,
  searchLabel,
  ...aria
}: RecordPickerProps) {
  const [open, setOpen] = useState(false)
  const popupId = useId()
  const selected = options.find((option) => option.id === value)

  const choose = (next: number | null) => {
    onChange(next)
    setOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={popupId}
          aria-invalid={aria['aria-invalid']}
          aria-describedby={aria['aria-describedby']}
          className={`${inputClass} flex items-center justify-between text-left`}
        >
          <span className={selected ? '' : 'text-ink-muted/80'}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown size={16} className="text-ink-muted" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          id={popupId}
          align="start"
          sideOffset={4}
          className="z-[60] rounded-panel bg-picker shadow-(--shadow-panel) w-[var(--radix-popover-trigger-width)] p-1.5"
        >
          <Command label={searchLabel}>
            <Command.Input
              placeholder={searchLabel}
              aria-label={searchLabel}
              className={`${inputClass} mb-1.5`}
            />
            <Command.List className="max-h-60 overflow-y-auto">
              <Command.Empty className="px-3 py-2 text-ink-muted">No matches</Command.Empty>
              {emptyLabel && (
                <PickerItem
                  label={emptyLabel}
                  selected={value === null}
                  onSelect={() => choose(null)}
                  muted
                />
              )}
              {options.map((option) => (
                <PickerItem
                  key={option.id}
                  label={option.label}
                  hint={option.hint}
                  selected={option.id === value}
                  onSelect={() => choose(option.id)}
                  keywords={[option.hint ?? '']}
                  value={`${option.label} ${option.id}`}
                />
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function PickerItem({
  label,
  hint,
  selected,
  onSelect,
  muted,
  keywords,
  value,
}: {
  label: string
  hint?: string | null
  selected: boolean
  onSelect: () => void
  muted?: boolean
  keywords?: string[]
  value?: string
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      keywords={keywords}
      value={value ?? label}
      className="flex cursor-pointer items-center justify-between gap-2 rounded-[6px] px-3 py-1.5 data-[selected=true]:bg-page"
    >
      <span className={muted ? 'text-ink-muted' : ''}>
        {label}
        {hint && <span className="ml-2 text-[12px] text-ink-muted">{hint}</span>}
      </span>
      {selected && <Check size={14} aria-hidden="true" className="text-sea-green-ink" />}
    </Command.Item>
  )
}
