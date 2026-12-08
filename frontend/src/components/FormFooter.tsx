import { Button } from './Button'

export function FormFooter({
  submitLabel,
  onCancel,
  busy,
}: {
  submitLabel: string
  onCancel: () => void
  busy: boolean
}) {
  return (
    <div className="mt-2 flex justify-end gap-2">
      <Button onClick={onCancel}>Cancel</Button>
      <Button type="submit" variant="primary" disabled={busy}>
        {submitLabel}
      </Button>
    </div>
  )
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}
