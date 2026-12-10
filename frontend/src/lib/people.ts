function words(name: string | null | undefined): string[] {
  return (name ?? '').trim().split(/\s+/).filter(Boolean)
}

/** A person's name, or their email when Supabase has no display name for them (AU7). */
export function personName(name: string | null | undefined, email: string): string {
  return words(name).join(' ') || email
}

/** The first letters of the first and last words of the name, in capitals ("Sam Rivera" is SR,
 * "Cher" is C), or the email's first letter when there's no name (AU7). */
export function initials(name: string | null | undefined, email: string): string {
  const parts = words(name)
  if (parts.length === 0) return email.trim().charAt(0).toUpperCase()
  const first = parts[0].charAt(0)
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : ''
  return (first + last).toUpperCase()
}
