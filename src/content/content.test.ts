/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { exercises, getExercise, getWorkout, workouts } from './index'

describe('content', () => {
  it('has unique ids', () => {
    expect(new Set(exercises.map((e) => e.id)).size).toBe(exercises.length)
    expect(new Set(workouts.map((w) => w.id)).size).toBe(workouts.length)
  })

  it('never plans an archived workout by default', () => {
    const plans = readFileSync('src/lib/rotation.ts', 'utf8').matchAll(/: WeekPlan = \[([^\]]*)\]/g)
    const ids = [...plans].flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]))
    expect(ids.length).toBeGreaterThan(10)
    for (const id of ids) expect(getWorkout(id)?.archived, id).toBeUndefined()
  })

  it('references only known exercises', () => {
    for (const e of exercises) {
      for (const sub of e.substitutions) expect(getExercise(sub), `${e.id} → ${sub}`).toBeDefined()
      if (e.videoUrl !== null) {
        expect(e.videoUrl, e.id).toMatch(/^https:\/\/www\.youtube\.com\/(watch\?v=|shorts\/)[\w-]{11}$/)
        expect(e.videoTitle, e.id).toBeTruthy()
      }
    }
    for (const w of workouts) {
      for (const block of [...w.warmup, ...w.main]) {
        for (const item of block.items) expect(getExercise(item.exerciseId), `${w.id} → ${item.exerciseId}`).toBeDefined()
      }
    }
  })

  it('kid-safe workouts only use kid-safe exercises', () => {
    for (const w of workouts.filter((w) => w.kidSafe)) {
      for (const block of [...w.warmup, ...w.main]) {
        for (const item of block.items) expect(getExercise(item.exerciseId)?.kidSafe, `${w.id} → ${item.exerciseId}`).toBe(true)
      }
    }
  })

  it('every item has a target', () => {
    for (const w of workouts) {
      for (const block of [...w.warmup, ...w.main]) {
        for (const item of block.items) expect(item.reps ?? item.seconds, `${w.id} → ${item.exerciseId}`).toBeDefined()
        if (block.format === 'circuit') expect(block.rounds).toBeGreaterThan(0)
        if (block.format === 'emom') expect(block.minutes).toBeGreaterThan(0)
      }
    }
  })
})
