/** Exercises that have no 3D demo. Every other exercise needs one in public/demo3d/moves.js. */
export const NO_DEMO: ReadonlySet<string> = new Set(['walk'])

export const hasDemo = (exerciseId: string): boolean => !NO_DEMO.has(exerciseId)

/** Page for one exercise's 3D demo, relative to the app so it works from any sub-path. */
export const demoUrl = (exerciseId: string): string => `./demo3d/index.html?embed#${exerciseId.replace(/_/g, '-')}`
