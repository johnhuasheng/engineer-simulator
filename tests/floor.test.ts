import { describe, expect, it, vi } from 'vitest'
vi.stubGlobal('window', { setTimeout }); vi.stubGlobal('innerWidth', 1920); vi.stubGlobal('innerHeight', 1080)
import { Bench } from '../src/game/bench'
import { LEVELS, referenceDoc } from '../src/game/levels'
import { floorMix } from '../src/game/store'

describe('厂房里其他工位的声音', () => {
  const b = new Bench(referenceDoc(LEVELS.find(l => l.id === 'latch')!)); b.fresh()
  const mix = (d: number, n = 1) => floorMix(Array.from({ length: n }, (_, i) => ['s' + i, b.sim] as [string, typeof b.sim]), () => d)
  it('电动机没转时没有声音，转起来才有，越远越小', () => {
    expect(mix(3).gain).toBe(0); b.push('SB2').run(3)
    expect(b.running('M1')).toBe(true); expect(mix(3).gain).toBeGreaterThan(0.5); expect(mix(7).gain).toBeLessThan(mix(3).gain); expect(mix(30).gain).toBeLessThan(0.05)
  })
  it('多台同时运行更响，但不会超过上限', () => { expect(mix(7, 3).gain).toBeGreaterThan(mix(7).gain); expect(mix(0, 5).gain).toBeLessThanOrEqual(1) })
  it('停机后安静', () => { b.push('SB1').run(20); expect(mix(3).gain).toBeLessThan(0.02) })
})
