import { describe, expect, it } from 'vitest'
import { callSites, checkProgram, parseLadder, PlcRuntime, type Program } from '../src/engine/plc'
import { LEVELS, referenceDoc } from '../src/game/levels'
import { cleanDoc } from '../src/game/store'

const MOTOR = `@FB 电机 (启动 停止 延时:INT) (运行 次数:INT) (自锁)
自锁 | (#启动 / #自锁) !#停止 = #自锁
延时 | #自锁 [TON #T0 #延时] = #运行
计次 | ^#运行 [ADD #次数 1 #次数]
@MAIN
`
/** 直接驱动运行时，ins 是当前接通的输入 */
function rig(p: Program) { const rt = new PlcRuntime(), ins = new Set<string>(); return { rt, ins, go: (n = 1, ms = 10) => { for (let i = 0; i < n; i++) rt.scan(p, a => ins.has(a), ms) } } }
const errs = (p: Program) => checkProgram(p).filter(d => d.level === 'error').map(d => d.msg)
const warns = (p: Program) => checkProgram(p).filter(d => d.level === 'warn').map(d => d.msg)

describe('功能块', () => {
  it('两份背景数据各自计时、自锁、计数，互不影响', () => {
    const p = parseLadder(MOTOR + '一号 | [CALL 电机 M1 启动=I0.0 停止=I0.1 延时=100ms 运行=Q0.0 次数=MW10]\n二号 | [CALL 电机 M2 启动=I0.2 停止=I0.1 延时=300 运行=Q0.1]')
    expect(checkProgram(p)).toEqual([])
    const { rt, ins, go } = rig(p)
    go(); ins.add('I0.0'); ins.add('I0.2'); go(2); ins.clear(); go(12)
    expect([rt.bit('Q0.0'), rt.bit('Q0.1'), rt.value('MW10')]).toEqual([true, false, 1])
    go(20); expect(rt.bit('Q0.1')).toBe(true)
    expect(rt.at('M1/').value('#T0.ET')).toBe(100); expect(rt.at('M2/').value('#T0.ET')).toBe(300)
    expect(rt.at('M1/').bit('#自锁')).toBe(true); expect(rt.T).toEqual({})
    ins.add('I0.1'); go(2); expect([rt.bit('Q0.0'), rt.bit('Q0.1'), rt.at('M1/').bit('#自锁')]).toEqual([false, false, false])
    ins.clear(); go(); ins.add('I0.0'); go(20); expect(rt.value('MW10')).toBe(2)
  })
  it('能流断开时块不执行，输出保持，定时停住', () => {
    const p = parseLadder(MOTOR + '一号 | I0.7 [CALL 电机 M1 启动=I0.0 停止=I0.1 延时=100 运行=Q0.0] = Q0.5'), { rt, ins, go } = rig(p)
    ins.add('I0.7'); ins.add('I0.0'); go(5); const et = rt.at('M1/').value('#T0.ET'); expect(et).toBeGreaterThan(0); expect(rt.bit('Q0.5')).toBe(true)
    ins.delete('I0.7'); go(50); expect(rt.at('M1/').value('#T0.ET')).toBe(et); expect(rt.bit('Q0.5')).toBe(false)
    ins.add('I0.7'); go(12); expect(rt.bit('Q0.0')).toBe(true); ins.delete('I0.7'); ins.add('I0.1'); go(5); expect(rt.bit('Q0.0')).toBe(true)
  })
  it('功能块里可以再放功能块，数据按调用路径分开', () => {
    const p = parseLadder(MOTOR.replace('@MAIN\n', '') + `@FB 机组 (启动 停止) (甲 乙)
甲 | [CALL 电机 A 启动=#启动 停止=#停止 延时=50 运行=#甲]
乙 | [CALL 电机 B 启动=#甲 停止=#停止 延时=100 运行=#乙]
@MAIN
线一 | [CALL 机组 L1 启动=I0.0 停止=I0.1 甲=Q0.0 乙=Q0.1]
线二 | [CALL 机组 L2 启动=I0.2 停止=I0.1 甲=Q0.2 乙=Q0.3]`)
    expect(checkProgram(p)).toEqual([])
    expect(callSites(p, '电机').map(s => s.path)).toEqual(['L1/A/', 'L1/B/', 'L2/A/', 'L2/B/'])
    const { rt, ins, go } = rig(p); go(); ins.add('I0.0'); go(30)
    expect(['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3'].map(a => rt.bit(a))).toEqual([true, true, false, false])
  })
})

describe('子程序', () => {
  it('内部变量不保留，同一扫描内可多次调用，边沿按调用处分开', () => {
    const p = parseLadder(`@SUB 换算 (原值:INT 触发) (结果:INT 脉冲) (中间:INT)
累加 | [ADD #中间 #原值 #中间] [MUL #中间 100 #中间] [DIV #中间 27648 #结果]
边沿 | ^#触发 = #脉冲
@MAIN
一 | [CALL 换算 - 原值=MW0 触发=I0.0 结果=MW10 脉冲=M20.0] M20.0 [ADD MW30 1 MW30]
二 | [CALL 换算 - 原值=27648 触发=I0.1 结果=MW12 脉冲=M20.1] M20.1 [ADD MW32 1 MW32]`)
    expect(checkProgram(p)).toEqual([])
    const { rt, ins, go } = rig(p); rt.setValue('MW0', 13824); go(5); ins.add('I0.0'); go(5); ins.add('I0.1'); go(5)
    expect(['MW10', 'MW12', 'MW30', 'MW32'].map(a => rt.value(a))).toEqual([50, 100, 1, 1])
  })
  it('没有记忆，不允许使用 #T0', () => expect(errs(parseLadder('@SUB 错 (a)\n一 | #a [TON #T0 1s]\n@MAIN\n主 | [CALL 错 - a=I0.0]'))[0]).toContain('子程序没有记忆'))
})

describe('程序检查', () => {
  it('指出调用和变量的错误', () => {
    expect(errs(parseLadder('主 | [CALL 没有 X]'))[0]).toContain('没有名为“没有”的程序块')
    expect(errs(parseLadder(MOTOR + '主 | [CALL 电机 M1 启动=MW0 停止=I0.1 延时=I0.2 运行=I0.3]')).length).toBe(3)
    expect(errs(parseLadder('@FB 甲 (a)\n一 | [CALL 乙 Y a=#a]\n@FB 乙 (a)\n一 | [CALL 甲 X a=#a]\n@MAIN\n主 | [CALL 甲 X a=I0.0]')).some(m => m.includes('调用了自己'))).toBe(true)
    expect(errs(parseLadder('@FB 甲 (a) (b)\n一 | #b = #a\n二 | #丢 = #b\n@MAIN\n主 | [CALL 甲 X a=I0.0]'))).toEqual(['甲 网络 1：#a 是块的输入，不能写值', '甲 网络 2：常开触点地址“#丢”无效'])
    expect(errs(parseLadder('主 | #a = Q0.0'))).toHaveLength(1)
    expect(errs(parseLadder('主 | I0.0 [TON T0 MW10] = Q0.0'))).toEqual([]); expect(errs(parseLadder('主 | I0.0 [TON T0 500] = Q0.0'))).toHaveLength(1)
  })
  it('提醒未调用、漏填输入、共用背景数据和重复改写的全局地址', () => {
    const w = warns(parseLadder('@FB 灯 (a)\n一 | #a = Q0.0\n@SUB 闲 (a)\n一 | #a = M0.0\n@MAIN\n一 | [CALL 灯 X a=I0.0]\n二 | [CALL 灯 X]'))
    for (const m of ['闲：还没有被调用', 'a 没有填', '用了两次', '建议改用块内变量']) expect(w.some(q => q.includes(m)), m).toBe(true)
  })
  it('自己调用自己时即使强行运行也不会卡死', () => { const p = parseLadder('@FB 甲 (a)\n一 | [CALL 甲 X a=#a]\n@MAIN\n主 | [CALL 甲 X a=I0.0]'); rig(p).go(3) })
})

it('导出的工程带着程序块，导入后结果一致', () => {
  const d = referenceDoc(LEVELS.find(l => l.id === 'plclamp')!), p = parseLadder(MOTOR + '一号 | [CALL 电机 M1 启动=I0.0 停止=I0.1 延时=50 运行=Q0.0]')
  d.comps.find(c => c.type === 'plc')!.program = p
  const q = cleanDoc(JSON.parse(JSON.stringify(d))).comps.find(c => c.type === 'plc')!.program!
  expect(checkProgram(q)).toEqual([]); expect(q.blocks![0].vars).toEqual(p.blocks![0].vars)
  const { rt, ins, go } = rig(q); ins.add('I0.0'); go(20); expect(rt.bit('Q0.0')).toBe(true)
})
