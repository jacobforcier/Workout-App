import { describe, expect, it } from 'vitest'
import { parseTcx, timeInZones, validZones } from './heartRate'

const at = (sec: number) => new Date(Date.UTC(2026, 11, 21, 17, 0, sec)).toISOString()
const point = (sec: number, bpm?: number, p = '') =>
  `<${p}Trackpoint><${p}Time>${at(sec)}</${p}Time>${bpm ? `<${p}HeartRateBpm xsi:type="x"><${p}Value>${bpm}</${p}Value></${p}HeartRateBpm>` : ''}</${p}Trackpoint>`

describe('parseTcx', () => {
  it('uses trackpoints, not the summary', () => {
    const hr = parseTcx(`<Lap><TotalTimeSeconds>3</TotalTimeSeconds><Calories>120</Calories>${point(0, 100)}${point(10, 110)}${point(20, 150)}${point(30, 150)}</Lap>`)
    expect(hr.samples).toEqual([[0, 105], [15, 150], [30, 150]])
    expect(hr.peak).toBe(150)
    expect(hr.avg).toBe(120)
    expect(hr.calories).toBe(120)
    expect(hr.date).toBe('2026-12-21')
  })
  it('handles namespaces, missing readings and points out of order', () => {
    const hr = parseTcx(point(30, 120, 'ns:') + point(15, undefined, 'ns:') + point(0, 100, 'ns:'))
    expect(hr.samples).toEqual([[0, 100], [30, 120]])
  })
  it('explains a file without heart rate', () => {
    expect(() => parseTcx('<html></html>')).toThrow(/no heart rate/)
  })
})

describe('zones', () => {
  const z = [134, 147, 159, 172]
  it('adds up time by zone and caps pauses', () => {
    expect(timeInZones([[0, 133], [15, 134], [30, 158], [45, 172], [600, 100]], z)).toEqual([75, 15, 15, 0, 60])
  })
  it('checks order', () => {
    expect(validZones(z)).toBe(true)
    expect(validZones([134, 134, 159, 172])).toBe(false)
    expect(validZones([0, 0, 0, 0])).toBe(false)
  })
})
