import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import type { Activity, ActivityCreate } from '../../api/client'
import { Field, FormError, Segmented, TextArea, TextInput } from '../../components/Field'
import { errorMessage, FormFooter } from '../../components/FormFooter'
import { dateTimeInput } from '../../lib/format'
import { ACTIVITY_TYPES } from '../../lib/stages'

const schema = z.object({
  type: z.enum(['note', 'call', 'email']),
  description: z.string().trim().min(1, 'Description is required'),
  occurred_at: z.string().min(1, 'Choose when it happened'),
  follow_up_date: z.string(),
})

type Values = z.infer<typeof schema>

type ActivityFormProps = {
  activity?: Activity | null
  onSubmit: (values: Required<ActivityCreate>) => Promise<unknown>
  onCancel: () => void
}

/** A1: type, description (required), when it happened (now by default), and an optional follow-up date. */
export function ActivityForm({ activity, onSubmit, onCancel }: ActivityFormProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, control, formState, setFocus } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: activity && activity.type !== 'system' ? activity.type : 'call',
      description: activity?.description ?? '',
      occurred_at: activity ? activity.occurred_at.slice(0, 16) : dateTimeInput(new Date()),
      follow_up_date: activity?.follow_up_date ?? '',
    },
  })
  // The first field to fill takes focus when the form opens, also once its dialog has loaded.
  // A layout effect, so focus lands before the first paint and never moves after typing starts.
  useLayoutEffect(() => setFocus('description'), [setFocus])
  const { errors, isSubmitting } = formState

  const submit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      await onSubmit({
        type: values.type,
        description: values.description,
        occurred_at:
          values.occurred_at.length === 16 ? `${values.occurred_at}:00` : values.occurred_at,
        follow_up_date: values.follow_up_date || null,
      })
    } catch (error) {
      setServerError(errorMessage(error))
    }
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormError message={serverError} />
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-ink-muted">Type</span>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Segmented
              name="type"
              label="Type"
              value={field.value}
              onChange={field.onChange}
              options={ACTIVITY_TYPES.map((t) => ({ value: t.id, label: t.label }))}
            />
          )}
        />
      </div>
      <Field label="Description" error={errors.description?.message}>
        {(props) => <TextArea {...props} {...register('description')} rows={3} />}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="When" error={errors.occurred_at?.message}>
          {(props) => <TextInput {...props} {...register('occurred_at')} type="datetime-local" />}
        </Field>
        <Field label="Follow-up date" optional>
          {(props) => <TextInput {...props} {...register('follow_up_date')} type="date" />}
        </Field>
      </div>
      <FormFooter submitLabel="Save activity" onCancel={onCancel} busy={isSubmitting} />
    </form>
  )
}
