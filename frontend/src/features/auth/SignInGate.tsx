import type { ReactNode } from 'react'
import { useSession } from '../../lib/auth'
import { SignInScreen } from './SignInScreen'

/** AU1, AU4: signed out, the sign-in screen stands in for whatever route is open, and the address
 * stays, so the page asked for opens once signed in. */
export function SignInGate({ children }: { children: ReactNode }) {
  const session = useSession()
  if (session.status === 'loading') return <div aria-busy="true" className="min-h-screen" />
  if (session.status === 'signed-out') {
    return <SignInScreen mode={session.mode} ended={session.reason === 'ended'} />
  }
  return children
}
