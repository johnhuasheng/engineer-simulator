import { describe, expect, it } from 'vitest'
import { checkHmi } from '../src/engine/hmi'
import { checkProgram, parseLadder } from '../src/engine/plc'
import { LEVELS, presetDoc, referenceDoc, verifyLevel } from '../src/game/levels'

const ids = ['count', 'cylinder', 'arm', 'tank', 'sort', 'lift']
const lv = (id: string) => LEVELS.find(l => l.id === id)!
const fails = (id: string, d = referenceDoc(lv(id))) => verifyLevel(lv(id), d).filter(i => !i.ok).map(i => i.name + '：' + i.detail)
describe('第三章：参考方案通过', () => {
  for (const id of ids) it(id, () => {
    const d = referenceDoc(lv(id)), t = performance.now(), f = fails(id, d); console.log(id, (performance.now() - t).toFixed(0) + 'ms')
    expect(checkProgram(d.comps.find(c => c.type === 'plc')!.program!)).toEqual([])
    for (const c of d.comps) for (const i of c.hmi?.items ?? []) expect(checkHmi(i), i.label).toBe('')
    expect(f).toEqual([])
  })
})
describe('第三章：典型错误会被发现', () => {
  const prog = (id: string, from: string, to: string) => { const l = lv(id), t = l.reference.program!.replace(from, to); expect(t).not.toBe(l.reference.program); const d = referenceDoc(l); d.comps.find(c => c.type === 'plc')!.program = parseLadder(t); return fails(id, d).join() }
  it('空接线、空程序不通过', () => { for (const id of ids) expect(fails(id, presetDoc(lv(id))).length, id).toBeGreaterThan(2) })
  it('计数用电平不用边沿', () => expect(prog('count', '^I0.2 [ADD', 'I0.2 [ADD')).toContain('数字显示框显示'))
  it('机械手：移动没有上限联锁且步序错误会撞机', () => expect(prog('arm', '[MW30 == 2] I0.4 [MOVE 3 MW30]', '[MW30 == 2] I0.4 [MOVE 4 MW30]').length).toBeGreaterThan(10))
  it('机械手：夹紧阀随运行断电会掉件', () => expect(prog('arm', '| M15.0 = Q0.4', '| M15.0 M13.0 = Q0.4')).toContain('掉落'))
  it('水箱：没有超高保护会溢流', () => expect(prog('tank', 'I0.2 = S:M0.2', 'I0.2 = S:M0.5').length).toBeGreaterThan(5))
  it('电梯：不等关门到位就走车', () => expect(prog('lift', 'M2.2 !M3.0 I1.1', 'M2.2 !Q0.2').length).toBeGreaterThan(5))
  it('相序接反时传送带不出料', () => { const d = referenceDoc(lv('count')); const a = d.wires.find(w => w.b === 'M1:U')!, b = d.wires.find(w => w.b === 'M1:V')!; [a.b, b.b] = [b.b, a.b]; expect(fails('count', d).length).toBeGreaterThan(2) })
})
