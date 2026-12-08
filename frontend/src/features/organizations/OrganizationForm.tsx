import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { Organization, OrganizationCreate } from '../../api/client'
import { Field, FormError, TextArea, TextInput } from '../../components/Field'
import { errorMessage, FormFooter } from '../../components/FormFooter'

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  website: z.string().trim(),
  industry: z.string().trim(),
  notes: z.string().trim(),
})

type Values = z.infer<typeof schema>

type OrganizationFormProps = {
  organization?: Organization | null
  onSubmit: (values: OrganizationCreate) => Promise<unknown>
  onCancel: () => void
}

/** O2: Name (required), Website, Industry, Notes. */
export function OrganizationForm({ organization, onSubmit, onCancel }: OrganizationFormProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, formState, setFocus } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: organization?.name ?? '',
      website: organization?.website ?? '',
      industry: organization?.industry ?? '',
      notes: organization?.notes ?? '',
    },
  })
  // The first field to fill takes focus when the form opens, also once its dialog has loaded.
  // A layout effect, so focus lands before the first paint and never moves after typing starts.
  useLayoutEffect(() => setFocus('name'), [setFocus])
  const { errors, isSubmitting } = formState

  const submit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      await onSubmit({
        name: values.name,
        website: values.website || null,
        industry: values.industry || null,
        notes: values.notes || null,
      })
    } catch (error) {
      setServerError(errorMessage(error))
    }
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormError message={serverError} />
      <Field label="Name" error={errors.name?.message}>
        {(props) => <TextInput {...props} {...register('name')} />}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Website" optional>
          {(props) => <TextInput {...props} {...register('website')} placeholder="https://" />}
        </Field>
        <Field label="Industry" optional>
          {(props) => <TextInput {...props} {...register('industry')} />}
        </Field>
      </div>
      <Field label="Notes" optional>
        {(props) => <TextArea {...props} {...register('notes')} rows={4} />}
      </Field>
      <FormFooter submitLabel="Save organization" onCancel={onCancel} busy={isSubmitting} />
    </form>
  )
}
