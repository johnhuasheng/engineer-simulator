import { describe, expect, it } from 'vitest'
import { ACHS, award, canLearn, jobOrder, makeJob, payFactor, pointsLeft, rate, rushPrice, buyPrice, SKILLS } from '../src/game/career'
import { LEVELS } from '../src/game/levels'
import { orderDoc, orderSolved, ORDERS, scoreRepair } from '../src/game/orders'
import type { Profile } from '../src/game/store'

const blank = (p: Partial<Profile> = {}): Profile => ({ coin: 500, exp: 0, levels: {}, orders: {}, skills: {}, stock: {}, tools: [], ach: {}, rep: [], log: [], board: [], n: { measure: 0, accident: 0, clean: 0, nohint: 0, rand: 0, spent: 0, earned: 0 }, ...p })
const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647
describe('随机报修', () => {
  for (const [k, l] of LEVELS.filter(l => l.no <= 22).entries()) it(`${l.no} ${l.title}：故障真实存在，修好后通过`, () => {
    const rnd = seeded(31 + k * 7); let j = null
    for (let n = 0; n < 25 && !j; n++) j = makeJob(l.id, false, 'x', rnd)
    expect(j).not.toBeNull()
    const o = jobOrder(j!), d = orderDoc(o)
    expect(orderSolved(o, d).every(i => i.ok)).toBe(false)
    for (const c of d.comps) delete c.fault
    for (const w of d.wires) delete w.fault
    expect(orderSolved(o, d).filter(i => !i.ok)).toEqual([])
  }, 60000)
})
describe('新增固定订单', () => { for (const o of ORDERS.slice(20)) it(o.name, () => { expect(orderSolved(o, orderDoc(o)).every(i => i.ok)).toBe(false) }) })
describe('成长与经济', () => {
  it('技能点、前置条件与上限', () => {
    const s = (id: string) => SKILLS.find(q => q.id === id)!
    expect(canLearn(blank(), s('diag'))).toBe('技能点不足')
    const p = blank({ exp: 460 }); expect(pointsLeft(p)).toBe(2)
    expect(canLearn(p, s('speed'))).toContain('故障诊断'); expect(canLearn({ ...p, skills: { diag: 1 } }, s('speed'))).toBeNull()
    expect(canLearn({ ...p, skills: { diag: 3 } }, s('diag'))).toBe('已学满')
  })
  it('议价与备件管理影响价格，评价影响工钱', () => {
    expect(buyPrice(blank(), 'contactor')).toBe(120); expect(buyPrice(blank({ skills: { bargain: 2 } }), 'contactor')).toBe(108)
    expect(rushPrice(blank(), 'contactor')).toBe(156); expect(rushPrice(blank({ skills: { spare: 2 } }), 'contactor')).toBe(132)
    expect(payFactor(blank({ rep: [5, 5] }))).toBeGreaterThan(payFactor(blank())); expect(payFactor(blank({ rep: [2] }))).toBeLessThan(1)
  })
  it('诊断技能减少提示扣分，评价指出最大短板', () => {
    const st = { time: 100, measures: 3, cost: 0, mistakes: 0, hints: 3 }
    expect(scoreRepair(ORDERS[0], st, 1, { hint: .4, time: 1, safe: 4 }).total).toBeGreaterThan(scoreRepair(ORDERS[0], st, 1).total)
    const bad = scoreRepair(ORDERS[0], { ...st, hints: 0, mistakes: 3 }, 1); expect(rate(bad.total, bad.rows).text).toContain('跳了几次闸')
  })
  it('成就只颁发一次', () => {
    const [p, got] = award(blank({ levels: { latch: { stars: 2, score: 70, time: 1 } } }), 5)
    expect(got.map(a => a.id)).toEqual(['first', 'latch']); expect(award(p, 6)[1]).toEqual([]); expect(new Set(ACHS.map(a => a.id)).size).toBe(ACHS.length)
  })
})
