import { zodResolver } from '@hookform/resolvers/zod'
import { addDays } from 'date-fns'
import { useLayoutEffect, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import type { Contact, Deal, DealCreate, Organization, Stage } from '../../api/client'
import { Field, FormError, Select, TextInput } from '../../components/Field'
import { errorMessage, FormFooter } from '../../components/FormFooter'
import { RecordPicker } from '../../components/RecordPicker'
import { dateInput } from '../../lib/format'
import { STAGES, stageInfo } from '../../lib/stages'

/** The largest deal value the API takes, as in backend/crm/schemas.py. */
export const MAX_VALUE = 1_000_000_000

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  organization_id: z
    .number()
    .nullable()
    .refine((value) => value !== null, 'Organization is required'),
  contact_id: z.number().nullable(),
  stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
  value: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Enter a whole number of dollars, 0 or more')
    .refine((value) => Number(value) <= MAX_VALUE, 'Enter a value up to $1,000,000,000'),
  probability: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Enter a number from 0 to 100')
    .refine((value) => Number(value) <= 100, 'Enter a number from 0 to 100'),
  close_date: z.string().min(1, 'Choose a close date'),
})

type Values = z.infer<typeof schema>

type DealFormProps = {
  deal?: Deal | null
  /** The stage a new deal starts at, as from a pipeline column (P7). */
  stage?: Stage
  organizationId?: number | null
  contactId?: number | null
  organizations: Pick<Organization, 'id' | 'name'>[]
  contacts: Pick<Contact, 'id' | 'name' | 'organization_id' | 'organization_name'>[]
  onSubmit: (values: DealCreate) => Promise<unknown>
  onCancel: () => void
}

/** DL2: Name, Organization (required), Main contact (optional), Stage, Value, Probability, Close date. */
export function DealForm({
  deal,
  stage = 'new',
  organizationId = null,
  contactId = null,
  organizations,
  contacts,
  onSubmit,
  onCancel,
}: DealFormProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const { register, handleSubmit, control, formState, setFocus, setValue } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: deal
      ? {
          name: deal.name,
          organization_id: deal.organization_id,
          contact_id: deal.contact_id,
          stage: deal.stage,
          value: String(deal.value),
          probability: String(deal.probability),
          close_date: deal.close_date,
        }
      : {
          name: '',
          organization_id: organizationId,
          contact_id: contactId,
          stage,
          value: '',
          probability: String(stageInfo(stage).probability),
          close_date: dateInput(addDays(new Date(), 30)),
        },
  })
  // The first field to fill takes focus when the form opens, also once its dialog has loaded.
  // A layout effect, so focus lands before the first paint and never moves after typing starts.
  useLayoutEffect(() => setFocus('name'), [setFocus])
  const { errors, isSubmitting } = formState
  const chosenOrganization = useWatch({ control, name: 'organization_id' })

  // The chosen organization's people first, then everyone else.
  const contactOptions = useMemo(() => {
    const options = contacts.map((c) => ({
      id: c.id,
      label: c.name,
      hint: c.organization_name,
      org: c.organization_id,
    }))
    return [
      ...options.filter((o) => o.org === chosenOrganization),
      ...options.filter((o) => o.org !== chosenOrganization),
    ]
  }, [contacts, chosenOrganization])

  const submit = handleSubmit(async (values) => {
    setServerError(null)
    try {
      await onSubmit({
        name: values.name,
        organization_id: values.organization_id!,
        contact_id: values.contact_id,
        stage: values.stage,
        value: Number(values.value),
        probability: Number(values.probability),
        close_date: values.close_date,
      })
    } catch (error) {
      setServerError(errorMessage(error))
    }
  })

  const stageField = register('stage', {
    // DL3: choosing a stage fills in its usual probability, which can then be changed.
    onChange: (event: { target: { value: Stage } }) =>
      setValue('probability', String(stageInfo(event.target.value).probability), {
        shouldDirty: true,
      }),
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <FormError message={serverError} />
      <Field label="Name" error={errors.name?.message}>
        {(props) => <TextInput {...props} {...register('name')} />}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Organization" error={errors.organization_id?.message}>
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
                  placeholder="Choose an organization"
                  searchLabel="Search organizations"
                />
              )}
            />
          )}
        </Field>
        <Field label="Main contact" optional>
          {(props) => (
            <Controller
              control={control}
              name="contact_id"
              render={({ field }) => (
                <RecordPicker
                  {...props}
                  options={contactOptions}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="No main contact"
                  emptyLabel="No main contact"
                  searchLabel="Search contacts"
                />
              )}
            />
          )}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Stage">
          {(props) => (
            <Select {...props} {...stageField}>
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Close date" error={errors.close_date?.message}>
          {(props) => <TextInput {...props} {...register('close_date')} type="date" />}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Value in dollars" error={errors.value?.message}>
          {(props) => (
            <TextInput
              {...props}
              {...register('value')}
              inputMode="numeric"
              className="num"
              placeholder="0"
            />
          )}
        </Field>
        <Field label="Probability (%)" error={errors.probability?.message}>
          {(props) => (
            <TextInput
              {...props}
              {...register('probability')}
              inputMode="numeric"
              className="num"
            />
          )}
        </Field>
      </div>
      <FormFooter submitLabel="Save deal" onCancel={onCancel} busy={isSubmitting} />
    </form>
  )
}
