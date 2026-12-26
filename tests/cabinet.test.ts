import { describe, expect, it } from 'vitest'
import { CONTACTOR_W, MLOCK_W } from '../src/engine/catalog'
import { Sim } from '../src/engine/sim'
import type { CircuitDoc } from '../src/engine/types'
import { customLevel, startDoc, type CustomLevel } from '../src/game/custom'
import { emptyDoc, makeComp as mk, withRails, withWires } from '../src/game/docs'
import { LEVELS, presetDoc, referenceDoc, verifyLevel } from '../src/game/levels'
import { cleanDoc } from '../src/game/store'
import { GEO, movePath, pathOf, snapPlace, splitPath, wirePoints } from '../src/library/geometry'

/** 两只接触器各由一只旋钮直接控制，没有任何电气互锁 */
const pair = (withLock = true, gap = 6): CircuitDoc => {
  const x2 = 100 + CONTACTOR_W + 6 + MLOCK_W + gap
  return withWires({ version: 1, wires: [], comps: [mk('PS1', 'power3', 0, 50), mk('KM1', 'contactor', 1, 100), mk('KM2', 'contactor', 1, x2), mk('SA1', 'selector', 1, 960), mk('SA2', 'selector', 1, 1060), ...(withLock ? [mk('ML1', 'mlock', 1, 100 + CONTACTOR_W + 6)] : [])] },
    'PS1:L1-SA1:3 PS1:L1-SA2:3 SA1:4-KM1:A1 SA2:4-KM2:A1 KM1:A2-PS1:N KM2:A2-PS1:N')
}
const on = (s: Sim, id: string, v = true) => { s.st[id].on = v; s.run(0.3) }
const inn = (s: Sim, id: string) => s.st[id].pos > 0.7

describe('机械联锁', () => {
  it('先吸合的一侧顶住另一侧，释放后才让位', () => {
    const s = new Sim(pair()); s.setPower(true); s.run(0.2)
    on(s, 'SA1'); on(s, 'SA2'); expect([inn(s, 'KM1'), inn(s, 'KM2')]).toEqual([true, false]); expect(s.st.KM2.jam).toBe(true)
    on(s, 'SA1', false); expect([inn(s, 'KM1'), inn(s, 'KM2')]).toEqual([false, true])
  })
  it('两只线圈同一时刻得电，也只有一只吸合', () => {
    const s = new Sim(pair()); s.st.SA1.on = s.st.SA2.on = true; s.setPower(true); s.run(0.5)
    expect(Number(inn(s, 'KM1')) + Number(inn(s, 'KM2'))).toBe(1)
  })
  it('一侧主触点熔焊，另一侧吸不上', () => {
    const d = pair(); d.comps[1].fault = 'welded'; const s = new Sim(d); s.setPower(true); s.run(0.2); on(s, 'SA2'); expect(inn(s, 'KM2')).toBe(false)
  })
  it('没有联锁件、离得太远或联锁杆断裂时不起作用', () => {
    const broken = pair(); broken.comps.at(-1)!.fault = 'broken'
    for (const d of [pair(false), pair(true, 40), broken]) { const s = new Sim(d); s.setPower(true); s.run(0.2); on(s, 'SA1'); on(s, 'SA2'); expect([inn(s, 'KM1'), inn(s, 'KM2')]).toEqual([true, true]) }
  })
  it('交流线圈被长时间顶住会烧毁', () => {
    const s = new Sim(pair()); s.setPower(true); s.run(0.2); on(s, 'SA1'); on(s, 'SA2'); s.run(10); expect(s.st.KM2.dmg).toBeUndefined(); s.run(8); expect(s.st.KM2.dmg).toBe('burnt'); expect(inn(s, 'KM1')).toBe(true)
  })
  it('第 5 关：加装联锁件仍可通关，但不能代替电气互锁', () => {
    const lv = LEVELS.find(l => l.id === 'reverse')!, d = referenceDoc(lv)
    d.comps.find(c => c.id === 'KM2')!.x = 240 + CONTACTOR_W + MLOCK_W + 12; d.comps.push(mk('ML1', 'mlock', 1, 240 + CONTACTOR_W + 6))
    expect(verifyLevel(lv, d).filter(i => !i.ok)).toEqual([])
    const direct = structuredClone(d) // 去掉接触器常闭触点互锁
    for (const w of direct.wires) { if (w.a === 'SB3:2' && w.b === 'KM2:21') w.b = 'KM1:A1'; if (w.a === 'SB2:2' && w.b === 'KM1:21') w.b = 'KM2:A1' }
    expect(verifyLevel(lv, direct).filter(i => !i.ok).map(i => i.name)).toContain('电气互锁有效（触点粘连试验）')
  })
})
describe('导轨', () => {
  it('没有导轨的一排不能装柜内元件，柜门和现场不受影响', () => {
    const d: CircuitDoc = { ...emptyDoc(), bare: true }
    expect(snapPlace(d, 'qf3', 300, 120)).toBeNull(); expect(snapPlace(d, 'btnNO', 1000, 120)).not.toBeNull(); expect(snapPlace(d, 'motor3', 300, 760)).not.toBeNull()
    d.comps.push(mk('DR1', 'rail', 1, 44)); expect(snapPlace(d, 'qf3', 300, 120)?.row).toBe(1)
    expect(snapPlace(d, 'rail', 300, 330)?.row).not.toBe(1)
  })
  it('旧工程默认三排导轨齐全，转换后补成元件', () => {
    expect(snapPlace(emptyDoc(), 'qf3', 300, 120)?.row).toBe(0)
    const d = withRails(pair()); expect(d.comps.filter(c => c.type === 'rail').map(c => c.row)).toEqual([0, 1, 2]); expect(withRails(d)).toBe(d); expect(snapPlace(d, 'rail', 300, 120)).toBeNull()
  })
  it('第 24 关只给一根导轨，参考方案补齐', () => {
    const lv = LEVELS.find(l => l.id === 'free')!, p = presetDoc(lv)
    expect(p.bare).toBe(true); expect(snapPlace(p, 'contactor', 300, 330)?.row).toBe(0); expect(referenceDoc(lv).comps.filter(c => c.type === 'rail')).toHaveLength(3)
  })
  it('自制关卡：保留的元件连同导轨一起保留，其余导轨由玩家安装', () => {
    const c = { id: 'c', title: 't', background: '', tasks: [], tips: [], minutes: 5, solution: withRails(pair()), keep: ['PS1'], keepWires: false, keepProgram: false, steps: [] } as CustomLevel
    expect(startDoc(c).comps.map(q => q.id).sort()).toEqual(['DR1', 'PS1']); expect(customLevel(c).parts.rail).toBe(2)
  })
})
describe('手工走线', () => {
  const d = pair(), w = d.wires[2]
  it('换算、移动、折弯都保持直角，两端不离开端子', () => {
    const auto = wirePoints(d, w, 2), p = splitPath(movePath(pathOf(auto), 0, 260), 0, 700); p[2] = 300
    const pts = wirePoints({ ...d }, { ...w, path: p }, 2)
    for (let i = 1; i < pts.length; i++) expect(pts[i][0] === pts[i - 1][0] || pts[i][1] === pts[i - 1][1]).toBe(true)
    expect(Math.abs(pts[0][0] - auto[0][0])).toBeLessThan(2); expect(pts.at(-1)![1]).toBe(auto.at(-1)![1]); expect(pts).toContainEqual([700, 260]); expect(pts).toContainEqual([700, 300])
  })
  it('不能拖出图纸', () => { expect(movePath([100], 0, -50)[0]).toBeGreaterThan(0); expect(movePath([100, 50, 100], 1, 9999)[1]).toBeLessThan(1400) })
  it('导出再导入保留走线，非法数据被丢弃', () => {
    const e = structuredClone(d); e.wires[0].path = [200, 300, 210]; e.wires[1].path = [200, 300]; e.wires[2].path = [NaN]
    const c = cleanDoc(JSON.parse(JSON.stringify(e))); expect(c.wires.slice(0, 3).map(q => q.path)).toEqual([[200, 300, 210], undefined, undefined])
  })
})
it('联锁件的外形宽度与仿真判定一致', () => { expect(GEO.mlock.w).toBe(MLOCK_W); expect(GEO.contactor.w).toBe(CONTACTOR_W) })
