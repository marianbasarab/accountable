import { zodResolver } from '@hookform/resolvers/zod'
import { useLayoutEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '../../components/Button'
import { Field, TextInput } from '../../components/Field'
import { Logo } from '../../components/TopBar'
import { signIn, UNREACHABLE, type Mode } from '../../lib/auth'

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
})

type Values = z.infer<typeof schema>

/** Decision 15: in local mode the screen says who can sign in. */
function LocalModeNote() {
  return (
    <p className="mt-4 rounded-control bg-cerulean-tint px-3 py-2.5 text-[13px] text-ink">
      Local mode. Sign in as Sam Rivera (<span className="font-mono">sam@accountable.test</span>) or
      Jo Chen (<span className="font-mono">jo@accountable.test</span>) with the password{' '}
      <span className="font-mono">local-only</span>.
    </p>
  )
}

type SignInScreenProps = {
  /** Null when the backend couldn't be reached to ask. */
  mode: Mode | null
  /** The API said the session was over (AU4). */
  ended: boolean
}

/** AU2: email and password, nothing else. Shown in place of any page while signed out. */
export function SignInScreen({ mode, ended }: SignInScreenProps) {
  const [failure, setFailure] = useState<string | null>(null)
  const { register, handleSubmit, formState, setFocus } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })
  useLayoutEffect(() => setFocus('email'), [setFocus])
  const { errors, isSubmitting } = formState

  const submit = handleSubmit(async ({ email, password }) => {
    setFailure(null)
    try {
      await signIn(email, password)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : UNREACHABLE)
    }
  })

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="panel w-full max-w-[400px] p-8">
        {ended && (
          <p
            role="status"
            className="mb-6 rounded-control bg-cerulean-tint px-3 py-2.5 text-[13px] font-medium text-cerulean-ink"
          >
            Your session has ended. Sign in again.
          </p>
        )}
        <div className="flex items-center gap-2.5 text-[18px] font-bold">
          <Logo />
          Accountable
        </div>
        <h1 className="mt-6 text-[28px] leading-tight font-semibold">Sign in</h1>
        {mode === 'local' && <LocalModeNote />}
        <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-4">
          <Field label="Email" error={errors.email?.message}>
            {(props) => (
              <TextInput {...props} {...register('email')} type="email" autoComplete="username" />
            )}
          </Field>
          <Field label="Password" error={errors.password?.message}>
            {(props) => (
              <TextInput
                {...props}
                {...register('password')}
                type="password"
                autoComplete="current-password"
              />
            )}
          </Field>
          {failure && (
            <p role="alert" className="text-[13px] font-medium text-raspberry-ink">
              {failure}
            </p>
          )}
          <Button type="submit" variant="primary" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in' : 'Sign in'}
          </Button>
        </form>
        <p className="mt-4 text-[12px] text-ink-muted">
          No account yet? Ask whoever runs Accountable for your team to add you.
        </p>
      </div>
    </main>
  )
}
