import { describe, expect, it } from 'vitest'
import { checkCustom, cleanCustom, customLevel, exportCustom, startDoc, type CustomLevel } from '../src/game/custom'
import { LEVELS, presetDoc, referenceDoc, verifyLevel } from '../src/game/levels'
import { cleanDoc } from '../src/game/store'

const latch = LEVELS.find(l => l.id === 'latch')!, d = referenceDoc(latch)
const start = d.comps.find(c => c.type === 'btnNO')!.id, stop = d.comps.find(c => c.type === 'btnNC')!.id
const mk = (p: Partial<CustomLevel> = {}): CustomLevel => ({ id: 'c1', title: '我的自锁', background: '', tasks: [], tips: ['先接主电路'], minutes: 10, solution: d, keep: ['PS1', 'M1', start, stop], keepWires: false, keepProgram: false, steps: [{ do: 'is', id: 'M1', what: '停止' }, { do: 'press', id: start }, { do: 'wait', s: 3 }, { do: 'is', id: 'M1', what: '正转' }, { do: 'range', id: 'M1', key: 'rpm', lo: 1300, hi: 1500 }, { do: 'press', id: stop }, { do: 'wait', s: 5 }, { do: 'is', id: 'M1', what: '停止' }], ...p })
describe('自制关卡', () => {
  it('作者电路通过，开局状态不通过，缺少的元件进元件柜', () => {
    expect(checkCustom(mk()).why).toBeNull(); const l = customLevel(mk())
    expect(verifyLevel(l, d).every(i => i.ok)).toBe(true); expect(verifyLevel(l, presetDoc(l)).some(i => !i.ok)).toBe(true)
    expect(l.parts.contactor).toBe(1); expect(startDoc(mk()).wires).toEqual([]); expect(l.tasks).toHaveLength(8)
  })
  it('保存前指出问题', () => {
    expect(checkCustom(mk({ keep: ['M1', start, stop] })).why).toContain('电源'); expect(checkCustom(mk({ steps: [{ do: 'press', id: start }] })).why).toContain('检查')
    expect(checkCustom(mk({ keep: ['PS1', start, stop] })).why).toContain('M1'); expect(checkCustom(mk({ steps: [{ do: 'is', id: 'M1', what: '停止' }] })).why).toContain('什么都不做')
    expect(checkCustom(mk({ steps: [{ do: 'press', id: start }, { do: 'is', id: 'M1', what: '反转' }] })).items.some(i => !i.ok)).toBe(true)
  })
  it('导出再导入后仍然成立，坏文件被拒绝', () => {
    const c = cleanCustom(JSON.parse(exportCustom(mk())), cleanDoc); expect(checkCustom(c).why).toBeNull(); expect(c.id).not.toBe('c1')
    expect(() => cleanCustom({ kind: 'x' }, cleanDoc)).toThrow(); expect(() => cleanCustom({ ...JSON.parse(exportCustom(mk())), steps: [{ do: 'is', id: 'M1', what: '亮' }] }, cleanDoc)).toThrow('步骤'); expect(() => cleanCustom({ kind: 'level', solution: { version: 1, comps: [{ id: 'A', type: 'nope' }], wires: [] } }, cleanDoc)).toThrow()
  })
})
