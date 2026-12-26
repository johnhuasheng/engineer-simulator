import { describe, expect, it } from 'vitest'
import { checkHmi } from '../src/engine/hmi'
import { checkProgram, parseLadder } from '../src/engine/plc'
import { LEVELS, presetDoc, referenceDoc, verifyLevel } from '../src/game/levels'

const ids = ['vfd', 'pid', 'line', 'store', 'mixed', 'free']
const lv = (id: string) => LEVELS.find(l => l.id === id)!
const fails = (id: string, d = referenceDoc(lv(id))) => verifyLevel(lv(id), d).filter(i => !i.ok).map(i => i.name + '：' + i.detail)
describe('第四章：参考方案通过', () => {
  for (const id of ids) it(id, () => {
    const d = referenceDoc(lv(id)), t = performance.now(), f = fails(id, d); console.log(id, (performance.now() - t).toFixed(0) + 'ms')
    expect(checkProgram(d.comps.find(c => c.type === 'plc')!.program!)).toEqual([])
    for (const c of d.comps) for (const i of c.hmi?.items ?? []) expect(checkHmi(i), i.label).toBe('')
    expect(f).toEqual([])
  })
})
describe('第四章：典型错误会被发现', () => {
  const prog = (id: string, from: string, to: string) => { const l = lv(id), t = l.reference.program!.replace(from, to); expect(t).not.toBe(l.reference.program); const d = referenceDoc(l); d.comps.find(c => c.type === 'plc')!.program = parseLadder(t); return fails(id, d).join() }
  it('空接线不通过，且不会抛异常', () => { for (const id of ids) expect(fails(id, presetDoc(lv(id))).length, id).toBeGreaterThan(2) }, 30000)
  it('变频器：没有处理故障触点会被发现', () => expect(prog('vfd', 'I0.3 = S:M0.2', 'I0.3 = S:M0.5')).toContain('HL1 没有亮'))
  it('PID：增益过大会振荡', () => expect(prog('pid', '1.5,4s', '60,0.2s')).toContain('偏差'))
  it('PID：没有超压保护', () => expect(prog('pid', 'I0.2 = S:M0.2', 'I0.2 = S:M0.5')).toContain('超压'))
  it('加工线：主轴没转就进给会断钻头', () => expect(prog('line', 'Q0.2 !M1.0 [TON T0 500ms] = Q0.1', '[MW30 == 1] !M1.0 = Q0.1 R:Q0.2')).toContain('钻头'))
  it('加工线：直接用检测信号开门会分错', () => expect(prog('line', 'I0.7 !M3.1 = S:M2.2', 'I0.7 !I0.6 = S:M2.2')).toContain('分错'))
  it('仓库：不保存目标会跑偏', () => expect(prog('store', '[MW30 == 3] I0.4 [MOVE MW44 MW24] [MOVE MW46 MW26]', '[MW30 == 3] I0.4 [MOVE MW40 MW24] [SUB MW42 1 MW26]').length).toBeGreaterThan(5))
  it('综合故障：只修一处不能通过，五处都修好才通过', () => {
    const l = lv('mixed'), good = referenceDoc(l), steps: ((d: typeof good) => void)[] = [
      d => { d.comps.find(c => c.id === 'QF1')!.fault = undefined }, d => { d.comps.find(c => c.id === 'ST1')!.fault = undefined }, d => { for (const w of d.wires) w.fault = undefined },
      d => { d.comps.find(c => c.id === 'PLC1')!.program = good.comps.find(c => c.id === 'PLC1')!.program }, d => { d.comps.find(c => c.id === 'HMI1')!.hmi = good.comps.find(c => c.id === 'HMI1')!.hmi }]
    for (let skip = 0; skip < 5; skip++) { const d = presetDoc(l); steps.forEach((f, i) => i !== skip && f(d)); expect(fails('mixed', d).length, '漏修第 ' + (skip + 1) + ' 处').toBeGreaterThan(0) }
    const d = presetDoc(l); steps.forEach(f => f(d)); expect(fails('mixed', d)).toEqual([])
  }, 60000)
  it('独立设计：急停只停一台、没有过载保护都不通过', () => {
    expect(prog('free', 'M0.0 M0.1 !I0.2', '(M0.0 / M0.3) M0.1 !I0.2').length).toBe(0)
    expect(prog('free', '!M10.1 I0.0 = M0.0', '!M10.1 = M0.0')).toContain('急停')
    const d = referenceDoc(lv('free')); for (const w of d.wires) { if (w.b === 'FR1:95') w.b = 'PLC1:0V' } expect(fails('free', d).join()).toContain('过载')
  }, 60000)
})
