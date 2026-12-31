import type { Athlete } from '../../lib/types'
import { useApp } from '../../state/AppContext'

/** Food logs are private: always the signed-in person's own profile, whatever the switcher shows. */
export function useOwnAthlete(): Athlete | null {
  const { session, athletes } = useApp()
  const userId = session?.user.id ?? null
  return athletes.find((a) => userId !== null && a.user_id === userId) ?? null
}
