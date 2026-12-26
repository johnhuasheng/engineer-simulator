import { describe, expect, it } from 'vitest'
import { checkProgram, parseLadder } from '../src/engine/plc'
import { Bench } from '../src/game/bench'
import { LEVELS, presetDoc, referenceDoc, verifyLevel } from '../src/game/levels'

const lv = (id: string) => LEVELS.find(l => l.id === id)!
const fails = (d: ReturnType<typeof referenceDoc>, id: string) => verifyLevel(lv(id), d).filter(i => !i.ok).map(i => i.name + '：' + i.detail).join('\n')
/** 只改一台 PLC 的程序，再跑验收 */
const change = (id: string, plc: string, from: string, to: string) => {
  const r = lv(id).reference, t = plc === 'PLC1' ? r.program! : r.programs![plc].program; expect(t).toContain(from)
  const d = referenceDoc(lv(id)); d.comps.find(c => c.id === plc)!.program = parseLadder(t.replace(from, to)); return fails(d, id)
}
describe('第五章：PLC 联网', () => {
  for (const id of ['remote', 'relaybelt']) it(id + '：参考方案通过，两台程序都没有错误，空电路不通过', () => {
    const d = referenceDoc(lv(id)); for (const c of d.comps.filter(c => c.type === 'plc')) expect(checkProgram(c.program!)).toEqual([])
    expect(fails(d, id)).toBe(''); expect(fails(presetDoc(lv(id)), id).split('\n').length).toBeGreaterThan(4)
  })
  it('字与位占用同一字节：通信收发不误报，真冲突仍警告', () => {
    const warn = (t: string) => checkProgram(parseLadder(t)).filter(d => d.level === 'warn').map(d => d.msg).join()
    expect(warn('| !M200.0 [GET PLC2 MW20 MW30]\n| M30.0 = M10.0\n| !M200.0 [PUT PLC2 MW10 MW50]')).toBe('')
    expect(warn('| !M200.0 [GET PLC2 MW20 MW30]\n| I0.0 = M30.0')).toContain('读回的数据会改掉它')
    expect(warn('| I0.0 [MOVE 1 MW30]\n| M30.0 = Q0.0')).toContain('同一个字节')
  })
  it('PLC 断电后输入输出指示灯全灭', () => {
    const b = new Bench(referenceDoc(lv('remote'))); b.fresh().run(0.5); b.push('SB1').run(1); expect(b.sim.st.PLC2.I).toBe(1)
    b.set('QF3', false).run(0.5); expect([b.sim.st.PLC2.I, b.sim.st.PLC2.Q]).toEqual([0, 0])
  })
  it('远程启停：不看通信状态，PLC1 断电后风机不停', () => expect(change('remote', 'PLC2', 'M1.0 M40.0', 'M40.0')).toContain('已经无法停机'))
  it('远程启停：运行灯接命令而不是反馈', () => expect(change('remote', 'PLC1', 'M0.1 M30.0', 'M10.0')).toContain('线圈断路'))
  it('远程启停：运行灯显示过期数据', () => expect(change('remote', 'PLC1', 'M0.1 M30.0', 'M30.0')).toContain('过期数据'))
  it('远程启停：命令不撤销，恢复后自启动', () => expect(change('remote', 'PLC1', '!I0.1 M0.1', '!I0.1')).toContain('自己转了'))
  it('远程启停：改用 PUT 的另一种写法也能通过', () => {
    const d = referenceDoc(lv('remote')), p = (id: string, t: string) => { d.comps.find(c => c.id === id)!.program = parseLadder(t) }
    p('PLC1', '看对方是否在线 | !M200.0 [GET PLC2 MW60 MW62] = M0.1\n命令 | (I0.0 / M10.0) !I0.1 M0.1 = M10.0\n灯 | M0.1 M30.0 = Q0.0\n断线 | !M0.1 = Q0.1')
    p('PLC2', '反馈 | I0.0 = M20.0\n送出反馈 | !M200.0 [PUT PLC1 MW20 MW30] = M1.0\n取命令 | M1.0 [GET PLC1 MW10 MW40] M40.0 = Q0.0')
    expect(fails(d, 'remote')).toBe('')
  })
  it('输送机：上段不等反馈', () => expect(change('relaybelt', 'PLC1', 'M10.0 M0.1 M30.0', 'M10.0 M0.1')).toContain('上段却启动了'))
  it('输送机：上段不看通信状态和命令撤销', () => expect(change('relaybelt', 'PLC1', '!I0.1 M0.1 = M10.0\n下段真的在转，上段才能转 | M10.0 M0.1 M30.0', '!I0.1 = M10.0\n下段真的在转，上段才能转 | M10.0 M30.0')).toContain('PLC2 断电后 1 秒'))
  it('输送机：下段没有延时', () => expect(change('relaybelt', 'PLC2', ' [TOF T1 5s]', '')).toContain('要求 5 秒'))
})
