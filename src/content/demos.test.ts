/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import exercises from './exercises.json'
import { NO_DEMO, demoUrl, hasDemo } from './demos'

const moves = readFileSync(new URL('../../public/demo3d/moves.js', import.meta.url), 'utf8')
const demoIds = new Set([...moves.matchAll(/^MOVES\.(\w+)=/gm)].map((m) => m[1]))

describe('3D demos', () => {
  it('has a demo for every exercise that offers one', () => {
    expect(exercises.map((e) => e.id).filter((id) => hasDemo(id) && !demoIds.has(id))).toEqual([])
  })

  it('has no demo for an exercise the app does not know', () => {
    const known = new Set(exercises.map((e) => e.id))
    expect([...demoIds].filter((id) => !known.has(id))).toEqual([])
    expect([...NO_DEMO].filter((id) => !known.has(id))).toEqual([])
  })

  it('links with the page’s own hash format', () => {
    expect(demoUrl('goblet_squat')).toBe('./demo3d/index.html?embed#goblet-squat')
  })
})
