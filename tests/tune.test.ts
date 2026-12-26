import { describe, expect, it } from 'vitest'
import { parseLadder, PlcRuntime, walk, watchable, watchRef, type Elem } from '../src/engine/plc'
import { Bench } from '../src/game/bench'
import { LEVELS, referenceDoc, verifyLevel } from '../src/game/levels'

/** 带惯性和纯滞后的对象：输出经过两级惯性，再晚 lag 毫秒才被看到 */
const plant = (k: number, t1: number, t2: number, lag: number) => {
  let x = 0, y = 0; const q: number[] = Array(Math.round(lag / 10)).fill(0)
  return (u: number) => { x += (u * k - x) * 10 / t1; y += (x - y) * 10 / t2; q.push(y); return Math.round(Math.max(0, Math.min(27648, q.shift()!))) }
}
const setup = (cmp: string, f: (u: number) => number, sp = 12000) => {
  const p = parseLadder(`| !M0.0 [PID AIW0 MW0 AQW0 ${cmp}]`), rt = new PlcRuntime(), e = p.networks[0].logic.items[1] as Elem; rt.setValue('MW0', sp)
  const run = (s: number, see?: (y: number, t: number) => void) => { for (let i = 0; i < s * 100; i++) { rt.A.AI[0] = f(rt.A.AQ[0]); rt.scan(p, () => false, 10); see?.(rt.A.AI[0], i / 100) } }
  return { p, rt, e, run }
}
const plants: [string, () => (u: number) => number][] = [['较快', () => plant(1, 800, 300, 100)], ['较慢', () => plant(0.8, 6000, 2000, 500)], ['滞后明显', () => plant(1.3, 2000, 500, 1000)]]
describe('PID 自整定', () => {
  for (const [name, mk] of plants) it(`${name}的对象：从停止状态整定，得到的参数能稳定控制`, () => {
    const s = setup('0.1,60s', mk()); s.run(1); s.rt.tune(s.e.id, s.rt.A.AQ[0]); s.run(300)
    const u = s.rt.tunes.get(s.e.id)!; expect(u.msg).toBe(''); expect(u.state).toBe('ok')
    for (const cmp of [u.pi!, u.pid!]) {
      const c = setup(cmp, mk()); let peak = 0, late = 0; c.run(u.Tu! / 1000 * 25, (y, t) => { peak = Math.max(peak, y); if (t > u.Tu! / 1000 * 15) late = Math.max(late, Math.abs(y - 12000)) })
      console.log(name, Math.round(u.Tu!), Math.round(u.amp!), cmp, '峰值', peak, '后段误差', late)
      expect(late).toBeLessThan(400); expect(peak).toBeLessThan(12000 * 1.35)
    }
  })
  it('反作用：输出越大反馈越低的对象，增益取负数', () => {
    const cool = () => { const f = plant(0.8, 1500, 500, 200); return (u: number) => 24000 - f(u) }, s = setup('-0.1,60s', cool()); s.run(1); s.rt.tune(s.e.id, 0); s.run(120)
    const u = s.rt.tunes.get(s.e.id)!; expect(u.state).toBe('ok'); expect(u.pi![0]).toBe('-')
    for (const cmp of [u.pi!, u.pid!]) { const c = setup(cmp, cool()); let late = 0; c.run(60, (y, t) => { if (t > 40) late = Math.max(late, Math.abs(y - 12000)) }); expect(late, cmp).toBeLessThan(200) }
    let end = 0; const w = setup('1.5,4s', cool()); w.run(60, y => { end = y }); expect(Math.abs(end - 12000)).toBeGreaterThan(3000) // 方向写反就失控
  })
  it('没有反馈时报告失败，不给参数', () => { const s = setup('1,5s', () => 0); s.run(1); s.rt.tune(s.e.id, 0); s.run(310); const u = s.rt.tunes.get(s.e.id)!; expect(u.state).toBe('fail'); expect(u.msg).toContain('反馈'); expect(u.pi).toBeUndefined() })
  it('能流断开或停机时中断，输出不再跳变', () => {
    const s = setup('1,5s', plants[0][1]()); s.run(1); s.rt.tune(s.e.id, 0); s.run(3); s.rt.setBit('M0.0', true); s.run(0.1); expect(s.rt.tunes.get(s.e.id)!.msg).toContain('能流断开')
    s.rt.setBit('M0.0', false); s.run(0.1); s.rt.tune(s.e.id, 0); s.run(1); s.rt.stop(); expect(s.rt.tunes.get(s.e.id)!.msg).toContain('停止'); expect(s.rt.A.AQ[0]).toBe(0)
  })
})
describe('第 20 关管网上自整定', () => {
  it('在仿真里整定出的两组参数都能通过验收', () => {
    const l = LEVELS.find(q => q.id === 'pid')!, d = referenceDoc(l), b = new Bench(d).powerOn(); let trip = false, s = 0
    const plc = b.sim.doc.comps.find(c => c.type === 'plc')!, e = plc.program!.networks.flatMap(n => [...walk(n.logic)]).find(q => q.op === 'PID')!, rt = b.sim.st[plc.id].rt as PlcRuntime
    b.run(1.5); b.push('SB1', 0.3).run(3); rt.tune(e.id, rt.A.AQ[0]); while (rt.tunes.get(e.id)!.state === 'run' && s < 310) { b.run(1); s++; trip ||= rt.bit('M0.2') }
    const u = rt.tunes.get(e.id)!; console.log('管网', s + 's', u); expect(u.state).toBe('ok'); expect(trip).toBe(false)
    for (const cmp of [u.pi!, u.pid!]) { const q = referenceDoc(l); q.comps.find(c => c.type === 'plc')!.program = parseLadder(l.reference.program!.replace('1.5,4s', cmp)); expect(verifyLevel(l, q).filter(i => !i.ok).map(i => i.detail), cmp).toEqual([]) }
  }, 60000)
})
describe('监视功能块数据', () => {
  const p = parseLadder(`@FB 泵 (启 延:INT) (转) (求 次:INT)
| (#启 / #求) = #求
| #求 [TON #T0 #延] = #转
@FB 线 (启) () ()
| [CALL 泵 A 启=#启 延=1s]
@SUB 换算 (入:INT) (出:INT)
| [MOVE #入 #出]
@MAIN
| [CALL 线 线1 启=I0.0]
| [CALL 泵 二号 启=I0.1 延=2s]
| [CALL 换算 - 入=1 出=MW2]`)
  it('解析名称，嵌套和定时器都能读，输入不能写', () => {
    expect(watchRef(p, '二号.转')).toEqual({ path: '二号/', ref: '#转', bit: true, write: true }); expect(watchRef(p, '二号.延')).toMatchObject({ bit: false, write: false }); expect(watchRef(p, '线1/A.T0.ET')).toMatchObject({ path: '线1/A/', ref: '#T0.ET', write: false })
    for (const s of ['A.转', '二号.没有', '三号.转', '二号', 'M0.0', 'T0.ET', '.转', '二号.']) expect(watchRef(p, s), s).toBeNull()
  })
  it('列出全部可选项，值随各自的数据变化', () => {
    expect(watchable(p).map(g => g.label)).toEqual(['线1 / A（泵）', '二号（泵）', '线1（线）']); expect(watchable(p)[1].items).toEqual(['二号.启', '二号.延', '二号.转', '二号.求', '二号.次', '二号.T0.ET'])
    const rt = new PlcRuntime(); for (let i = 0; i < 50; i++) rt.scan(p, a => a === 'I0.0', 10)
    const val = (s: string) => { const r = watchRef(p, s)!, v = rt.at(r.path); return r.bit ? v.bit(r.ref) : v.value(r.ref) }
    expect([val('线1/A.求'), val('线1/A.T0.ET'), val('二号.求'), val('二号.延')]).toEqual([true, 490, false, 2000])
    const r = watchRef(p, '二号.求')!; rt.at(r.path).setBit(r.ref, true); rt.at('二号/').setValue('#次', 7); rt.scan(p, () => false, 10); expect([val('二号.求'), val('二号.次')]).toEqual([true, 7])
  })
})
