import { describe, expect, it } from 'vitest'
import { checkProgram, parseLadder, PlcRuntime } from '../src/engine/plc'

const run = (text: string) => {
  const p = parseLadder(text), rt = new PlcRuntime(), on = new Set<string>()
  expect(checkProgram(p).filter(d => d.level === 'error')).toEqual([])
  return { rt, on, go: (ms = 10) => { for (let t = 0; t < ms; t += 10) rt.scan(p, a => on.has(a), 10) } }
}
describe('PLC 扫描引擎', () => {
  it('自锁与停止优先', () => {
    const { rt, on, go } = run('启停 | (I0.0 / Q0.0) !I0.1 = Q0.0')
    go(); expect(rt.bit('Q0.0')).toBe(false); on.add('I0.0'); go(); on.clear(); go(50); expect(rt.bit('Q0.0')).toBe(true)
    on.add('I0.0'); on.add('I0.1'); go(); expect(rt.bit('Q0.0')).toBe(false)
  })
  it('网络按顺序执行：后面的网络本周期即可看到前面的结果，反之要等下一周期', () => {
    const a = run('1 | I0.0 = M0.0\n2 | M0.0 = Q0.0'); a.go(); a.on.add('I0.0'); a.go(); expect(a.rt.bit('Q0.0')).toBe(true)
    const b = run('1 | M0.0 = Q0.0\n2 | I0.0 = M0.0'); b.go(); b.on.add('I0.0'); b.go(); expect(b.rt.bit('Q0.0')).toBe(false); b.go(); expect(b.rt.bit('Q0.0')).toBe(true)
  })
  it('边沿只接通一个周期', () => { const { rt, on, go } = run('加 | ^I0.0 [ADD MW0 1 MW0]\n减 | ~I0.0 [ADD MW2 1 MW2]'); go(30); for (let i = 0; i < 3; i++) { on.add('I0.0'); go(50); on.clear(); go(50) } expect([rt.value('MW0'), rt.value('MW2')]).toEqual([3, 3]) })
  it('TON、TOF、TP 时序', () => {
    const { rt, on, go } = run('a | I0.0 [TON T0 100ms] = Q0.0\nb | I0.0 [TOF T1 100ms] = Q0.1\nc | I0.0 [TP T2 100ms] = Q0.2'), q = () => ['Q0.0', 'Q0.1', 'Q0.2'].map(a => +rt.bit(a)).join('')
    go(20); expect(q()).toBe('000'); on.add('I0.0'); go(50); expect(q()).toBe('011'); go(70); expect(q()).toBe('110'); on.clear(); go(50); expect(q()).toBe('010'); go(80); expect(q()).toBe('000')
  })
  it('CTU、CTD、比较、置位复位、字地址重叠', () => {
    const { rt, on, go } = run('u | I0.0 [CTU C0 3 I0.7] = Q0.0\nd | I0.0 [CTD C1 2 I0.6] = Q0.1\nc | [C0.CV >= 2] = Q0.2\ns | I0.1 = S:M1.0\nr | I0.2 = R:M1.0\nm | I0.1 [MOVE 258 MW10] = Q0.3')
    on.add('I0.6'); go(); on.clear(); go()
    for (let i = 0; i < 2; i++) { on.add('I0.0'); go(20); on.clear(); go(20) }
    expect([rt.value('C0.CV'), rt.bit('Q0.0'), rt.bit('Q0.1'), rt.bit('Q0.2')]).toEqual([2, false, true, true])
    on.add('I0.1'); go(); on.clear(); go(); expect(rt.bit('M1.0')).toBe(true); expect(rt.bit('M10.0')).toBe(true); expect(rt.bit('M11.1')).toBe(true)
    on.add('I0.2'); on.add('I0.7'); go(); expect(rt.bit('M1.0')).toBe(false); expect(rt.value('C0.CV')).toBe(0)
  })
  it('除零中断能流，检查器报告错误地址与双线圈', () => {
    const { rt, go } = run('d | [DIV 5 0 MW0] = Q0.0'); go(); expect(rt.bit('Q0.0')).toBe(false)
    const d = checkProgram(parseLadder('x | I9.0 = Q0.0\ny | I0.0 = Q0.0\nz | I0.0 = I0.1')); expect(d.filter(q => q.level === 'error').length).toBe(2); expect(d.some(q => /双线圈/.test(q.msg))).toBe(true)
  })
})

import { LEVELS, referenceDoc, verifyLevel } from '../src/game/levels'
describe('PLC 关卡：不同程序写法也能通过', () => {
  const withProg = (id: string, text: string) => { const l = LEVELS.find(q => q.id === id)!, d = referenceDoc(l); d.comps.find(c => c.type === 'plc')!.program = parseLadder(text); return verifyLevel(l, d).filter(i => !i.ok).map(i => i.name + i.detail) }
  it('三台电机循环：单定时器加比较指令', () => expect(withProg('cycle', '启 | I0.0 = S:M0.0\n停 | I0.1 = R:M0.0\n钟 | M0.0 !T5 [TON T5 30s]\na | M0.0 [T5.ET < 10000] = Q0.0\nb | M0.0 [T5.ET >= 10000] = Q0.1 Q0.2')).toEqual([]))
  it('三地控制：计数翻转', () => expect(withProg('three', 'a | (^I0.0 / ^I0.1 / ^I0.2) [ADD MW10 1 MW10]\nb | M11.0 = Q0.0')).toEqual([]))
  it('时间写错会被发现', () => expect(withProg('cycle', '运行 | (I0.0 / M0.0) !I0.1 = M0.0\nx | M0.0 !T1 [TON T0 8s]\ny | T0 [TON T1 20s]\nz | M0.0 !T0 = Q0.0\nw | M0.0 T0 = Q0.1 Q0.2').join()).toContain('电机 1 先单独运行'))
})
