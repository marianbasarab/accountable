import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import type { Contact, ContactCreate, Organization } from '../../api/client'
import { Field, FormError, Segmented, TextInput } from '../../components/Field'
import { errorMessage, FormFooter } from '../../components/FormFooter'
import { RecordPicker } from '../../components/RecordPicker'
import { STATUSES } from '../../lib/stages'

const email = z.email()

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || email.safeParse(value).success,
      'Enter a valid email address, such as jane@example.com',
    ),
  phone: z.string().trim(),
  job_title: z.string().trim(),
  organization_id: z.number().nullable(),
  status: z.enum(['lead', 'qualified', 'customer']),
})

type Values = z.infer<typeof schema>

type ContactFormProps = {
  contact?: Contact | null
  organizations: Pick<Organization, 'id' | 'name'>[]
  /** Pre-select an organization, as when adding from its page. */
  organizationId?: number | null
  onSubmit: (values: ContactCreate) => Promise<unknown>
  onCancel: () => void
}

/** C3: Name (required), Email (checked if given), Phone, Job title, Organization (optional), Status (Lead by default). */
export function ContactForm({
  contact,
  organizations,
  organizationId = null,
  onSubmit,
  onCancel,
}: ContactFormProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, control, formState, setFocus } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: contact?.name ?? '',
      email: contact?.email ?? '',
      phone: contact?.phone ?? '',
      job_title: contact?.job_title ?? '',
      organization_id: contact ? contact.organization_id : organizationId,
      status: contact?.status ?? 'lead',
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
        email: values.email || null,
        phone: values.phone || null,
        job_title: values.job_title || null,
        organization_id: values.organization_id,
        status: values.status,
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
        <Field label="Email" optional error={errors.email?.message}>
          {(props) => <TextInput {...props} {...register('email')} type="email" />}
        </Field>
        <Field label="Phone" optional>
          {(props) => <TextInput {...props} {...register('phone')} type="tel" />}
        </Field>
      </div>
      <Field label="Job title" optional>
        {(props) => <TextInput {...props} {...register('job_title')} />}
      </Field>
      <Field label="Organization" optional>
        {(props) => (
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <RecordPicker
                {...props}
                options={organizations.map((o) => ({ id: o.id, label: o.name }))}
                value={field.value}
                onChange={field.onChange}
                placeholder="No organization"
                emptyLabel="No organization"
                searchLabel="Search organizations"
              />
            )}
          />
        )}
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-ink-muted">Status</span>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Segmented
              name="status"
              label="Status"
              value={field.value}
              onChange={field.onChange}
              options={STATUSES.map((s) => ({ value: s.id, label: s.label }))}
            />
          )}
        />
      </div>
      <FormFooter submitLabel="Save contact" onCancel={onCancel} busy={isSubmitting} />
    </form>
  )
}
