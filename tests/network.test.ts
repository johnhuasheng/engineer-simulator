import { describe, expect, it } from 'vitest'
import { PlcRuntime, checkProgram, parseLadder, pidGain } from '../src/engine/plc'
import { Sim } from '../src/engine/sim'
import type { CircuitDoc } from '../src/engine/types'
import { checkCustom, cleanCustom, exportCustom, type CustomLevel } from '../src/game/custom'
import { makeComp } from '../src/game/docs'
import { LEVELS, referenceDoc } from '../src/game/levels'
import { cleanDoc } from '../src/game/store'

const lv = (id: string) => LEVELS.find(l => l.id === id)!
/** 在点灯关的柜子里再装一台 PLC，两台从同一路 220V 取电 */
function twin(p1: string, p2: string): CircuitDoc {
  const d = referenceDoc(lv('plclamp')), a = d.comps.find(c => c.type === 'plc')!
  a.program = parseLadder(p1)
  d.comps.push({ ...makeComp('PLC2', 'plc', 1, 900), program: parseLadder(p2) })
  for (const t of ['L', 'N']) d.wires.push({ id: 'n' + t, a: a.id + ':' + t, b: 'PLC2:' + t, color: 'black', no: '' })
  return d
}
function power(d: CircuitDoc) { const s = new Sim(d); for (const c of d.comps) if (/^qf/.test(c.type)) s.st[c.id].on = true; s.setPower(true); s.run(0.5); return s }

describe('多台 PLC', () => {
  it('GET 与 PUT 在两台之间传数据，对方断电时能流中断', () => {
    const s = power(twin('常通 | !M200.0 = M0.0\n计数 | M0.0 [MOVE 1234 MW20]\n读对方 | M0.0 [GET PLC2 MW30 MW40] = M1.0', '常通 | !M200.0 [MOVE 77 MW30]\n写对方 | !M200.0 [PUT PLC1 MW30 MW50] = M1.0'))
    const [a, b] = [s.st.PLC1.rt as PlcRuntime, s.st.PLC2.rt as PlcRuntime]
    expect(s.st.PLC1.err || s.st.PLC2.err).toBe(false)
    expect([a.value('MW40'), a.value('MW50'), a.bit('M1.0'), b.bit('M1.0')]).toEqual([77, 77, true, true])
    const d = structuredClone(s.doc); d.wires = d.wires.filter(w => w.b !== 'PLC2:L'); s.setDoc(d); s.run(0.2)
    expect(s.st.PLC2.ok).toBe(false); expect((s.st.PLC1.rt as PlcRuntime).bit('M1.0')).toBe(false)
  })
  it('扩展模块跟随指定的主机，缺省跟随第一台', () => {
    const d = twin('常通 | !M200.0 = Q2.0', '常通 | !M200.0 = Q2.1')
    d.comps.push(makeComp('EM1', 'plcext', 2, 60), makeComp('EM2', 'plcext', 2, 400, { byte: 2, host: 'PLC2' }), makeComp('EM3', 'plcext', 2, 700, { byte: 2, host: 'PLC4' }))
    const s = power(d); expect([s.st.EM1.Q, s.st.EM2.Q, s.st.EM3.ok]).toEqual([1, 2, false])
  })
  it('通信指令的地址检查，对方地址不算本机占用', () => {
    const errs = (t: string) => checkProgram(parseLadder(t)).filter(d => d.level === 'error').map(d => d.msg)
    expect(errs('| I0.0 [GET PLC9 MW0 MW2]')[0]).toContain('PLC9'); expect(errs('| I0.0 [PUT PLC2 MW0 AQW0]')[0]).toContain('PUT 只能写')
    expect(checkProgram(parseLadder('| I0.0 [GET PLC2 MW10 MW20] = M10.0'))).toEqual([])
  })
})
describe('PID 微分', () => {
  it('参数写法', () => { expect(pidGain('1.5,4s')).toEqual([1.5, 4000, 0]); expect(pidGain('2,4s,500ms')).toEqual([2, 4000, 500]); expect(pidGain('2,4s,')).toBeNull() })
  it('减小惯性对象的超调', () => {
    const peak = (k: string) => { // 二阶惯性对象
      const p = parseLadder(`| !M0.0 [PID AIW0 MW0 AQW0 ${k}]`), rt = new PlcRuntime(); rt.setValue('MW0', 12000); let x = 0, y = 0, m = 0
      for (let i = 0; i < 6000; i++) { rt.A.AI[0] = Math.round(y); rt.scan(p, () => false, 10); x += (rt.A.AQ[0] - x) * 0.01 / 2; y += (x - y) * 0.01 / 2; m = Math.max(m, y) }
      expect(Math.abs(y - 12000)).toBeLessThan(200); return m
    }
    expect(peak('6,6s,800ms') - 12000).toBeLessThan((peak('6,6s') - 12000) * 0.6)
  })
})
describe('自制关卡检查触摸屏', () => {
  const make = (lo: number, hi: number): CustomLevel => { const d = referenceDoc(lv('count')); return { id: 'c1', title: '计数', background: '', tasks: [], tips: [], minutes: 5, solution: d, keep: d.comps.filter(c => c.type !== 'contactor').map(c => c.id), keepWires: false, keepProgram: false, steps: [{ do: 'press', id: 'SB1' }, { do: 'wait', s: 20 }, { do: 'show', label: lv('count').reference.hmi!.items.find(i => i.t === 'num')!.label, lo, hi }] } }
  it('显示值正确才通过，并能导出再导入', () => {
    expect(checkCustom(make(1, 30)).why).toBeNull()
    const bad = checkCustom(make(900, 999)); expect(bad.why).toContain('没有通过'); expect(bad.items.find(i => !i.ok)!.detail).toContain('实际显示')
    expect(cleanCustom(JSON.parse(exportCustom(make(1, 30))), cleanDoc).steps[2]).toMatchObject({ do: 'show', lo: 1, hi: 30 })
  })
  it('找不到控件时说明原因', () => { const c = make(0, 1); c.steps.push({ do: 'show', label: '不存在', lo: 0, hi: 1 }); expect(checkCustom(c).items.some(i => i.detail.includes('没有找到'))).toBe(true) })
})
