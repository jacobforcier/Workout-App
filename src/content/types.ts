export type Equipment = 'kettlebell' | 'pullup_bar' | 'dip_bars' | 'bench'

export type Muscle = 'back' | 'shoulders' | 'chest' | 'quads' | 'glutes_hams' | 'core'

export interface Exercise {
  id: string
  name: string
  category: string
  /** Main muscle worked, for the sets-by-muscle map. Absent for calves, mobility, grip and cardio. */
  muscle?: Muscle
  equipment: Equipment[]
  kidSafe: boolean
  steps: string[]
  formCues: string[]
  commonMistakes: string[]
  videoUrl: string | null
  /** Title of the linked video, shown next to the link. */
  videoTitle: string | null
  substitutions: string[]
  /** Reps needed on every set (3 sets) before moving to the next bell. Defaults to 8. */
  bellUpReps?: number
  /** Uses two bells at once (one per hand). Logged as their combined weight. */
  twoBells?: boolean
}

export interface RestGuidance {
  /** Default rest in seconds. */
  seconds: number
  /** Shortest rest the progression logic will suggest. Absent = rest is not a progression lever. */
  minSeconds?: number
  guidance: string
}

export interface WorkoutItem {
  exerciseId: string
  /** Target sets (for `sets` blocks). Circuits use the block's rounds instead. */
  sets?: number
  /** Most sets the progression logic will suggest. Defaults to `sets`. */
  maxSets?: number
  reps?: number
  /** Top of the rep range. Reps pre-filled from last time never go above it. */
  maxReps?: number
  seconds?: number
  /** What `reps` counts. Defaults to reps. */
  unit?: 'reps' | 'steps'
  /** Do the target on each side (left, then right). */
  perSide: boolean
  /** Alternate sides set to set (set 1 left, set 2 right, …). */
  alternateSides?: boolean
  /** Display names for the two sides, e.g. ["Clockwise", "Counter-clockwise"]. */
  sideNames?: [string, string]
  rest?: RestGuidance
  note?: string
  /** Equipment this item needs; left out of circuits for athletes without it. */
  requires?: Equipment
}

export type BlockFormat = 'sets' | 'circuit' | 'emom' | 'timed'

export interface WorkoutBlock {
  title: string
  format: BlockFormat
  /** Circuit rounds. */
  rounds?: number
  /** Most rounds the progression logic will suggest. Defaults to `rounds`. */
  maxRounds?: number
  restBetweenRounds?: RestGuidance
  /** EMOM duration. */
  minutes?: number
  /** Equipment the whole block needs; the block is left out for athletes without it. */
  requires?: Equipment
  items: WorkoutItem[]
}

export interface Workout {
  id: string
  name: string
  summary: string
  level: 'beginner' | 'intermediate'
  estimatedMinutes: number
  recommendedFrequency: string
  kidSafe: boolean
  /** Replaced or retired: out of the pickers and folded away in the Library, but history and links still work. */
  archived?: boolean
  /** Lots of swings/hinging: the scheduler avoids putting two of these on consecutive days. */
  hingeHeavy?: boolean
  notes: string[]
  warmup: WorkoutBlock[]
  main: WorkoutBlock[]
}
