import { describe, expect, it } from 'vitest'
import { CATALOG } from '../src/engine/catalog'
import { DEVICES } from '../src/engine/devices'
import { Sim } from '../src/engine/sim'
import { makeComp as mk, withWires } from '../src/game/docs'
import { LEVELS, presetDoc, referenceDoc, verifyLevel } from '../src/game/levels'

const lv = (id: string) => LEVELS.find(l => l.id === id)!
const circuit = (comps: ReturnType<typeof mk>[], wires: string) => new Sim(withWires({ version: 1, comps, wires: [] }, wires))
const P3 = () => mk('PS1', 'power3', 0, 0)
const fails = (id: string, doc = referenceDoc(lv(id))) => verifyLevel(lv(id), doc).filter(i => !i.ok).map(i => i.name + '：' + i.detail)

describe('元件目录', () => {
  it('每种元件都有电气模型，支路端子均已声明', () => {
    for (const d of Object.values(CATALOG)) {
      const dev = DEVICES[d.type]
      expect(dev, d.type).toBeTruthy()
      const c = mk('X', d.type, 0, 0)
      for (const b of dev.branches(c, dev.init(c))) for (const t of [b.a, b.b]) expect(['*', '#', ...d.terms], d.type + ':' + t).toContain(t)
    }
  })
})

describe('电源与测量', () => {
  it('线电压 380V、相电压 220V', () => {
    const s = circuit([P3()], 'PS1:PE-PS1:PE'); s.setPower(true); s.run(0.05)
    expect(s.measure('ACV', 'PS1:L1', 'PS1:L2').value).toBeCloseTo(381, 0)
    expect(s.measure('ACV', 'PS1:L3', 'PS1:N').value).toBeCloseTo(220, 0)
    expect(s.measure('DCV', 'PS1:L3', 'PS1:N').value).toBe(0)
  })
  it('开关电源输出 24V；带电测电阻报错；停电后通断正确', () => {
    const s = circuit([P3(), mk('GS1', 'psu24', 0, 0), mk('SB1', 'btnNC', 0, 0)], 'PS1:L1-GS1:L GS1:N-PS1:N GS1:+V-SB1:1')
    s.setPower(true); s.run(0.2)
    expect(s.measure('DCV', 'GS1:+V', 'GS1:-V').value).toBeCloseTo(24, 0)
    expect(s.measure('DCV', 'GS1:-V', 'GS1:+V').value).toBeCloseTo(-24, 0)
    expect(s.measure('OHM', 'SB1:1', 'PS1:L1').text).toBe('Err')
    s.setPower(false); s.run(0.2)
    expect(s.measure('BEEP', 'SB1:1', 'SB1:2').beep).toBe(true)
    s.st.SB1.on = true
    expect(s.measure('BEEP', 'SB1:1', 'SB1:2').text).toBe('OL')
  })
  it('线圈电阻符合模型，断线线圈显示 OL', () => {
    const s = circuit([mk('KM1', 'contactor', 0, 0)], 'KM1:13-KM1:13')
    expect(s.measure('OHM', 'KM1:A1', 'KM1:A2').value).toBeCloseTo(6050, -2)
    s.doc.comps[0].fault = 'coilOpen'
    expect(s.measure('OHM', 'KM1:A1', 'KM1:A2').text).toBe('OL')
  })
})

describe('接触器与线圈', () => {
  const km = (coil: string, w: string) => { const s = circuit([P3(), mk('KM1', 'contactor', 0, 0, { coil })], w); s.setPower(true); return s }
  it('吸合后主触点、常开、常闭联动', () => {
    const s = km('AC220', 'PS1:L1-KM1:A1 KM1:A2-PS1:N'); s.run(0.2)
    const g = Object.fromEntries(DEVICES.contactor.branches(s.doc.comps[1], s.st.KM1).map(b => [b.key, b.g > 0]))
    expect(g).toMatchObject({ 'L1-T1': true, '13-14': true, '43-44': true, '21-22': false, '31-32': false })
  })
  it('380V 线圈接 220V 欠压不吸合', () => { const s = km('AC380', 'PS1:L1-KM1:A1 KM1:A2-PS1:N'); s.run(1); expect(s.st.KM1.want).toBe(false); expect(s.st.KM1.weak).toBe(true) })
  it('220V 线圈接 380V 烧毁', () => { const s = km('AC220', 'PS1:L1-KM1:A1 KM1:A2-PS1:L2'); s.run(3); expect(s.st.KM1.dmg).toBe('burnt') })
  it('直流线圈接交流不吸合并烧毁', () => { const s = km('DC24', 'PS1:L1-KM1:A1 KM1:A2-PS1:N'); s.run(1); expect(s.st.KM1.want).toBe(false); expect(s.st.KM1.dmg).toBe('burnt') })
})

describe('电动机', () => {
  const m = (w: string, load = 0.8) => { const s = circuit([P3(), mk('M1', 'motor3', 0, 0, { load })], w); s.setPower(true); return s }
  it('方向由相序决定', () => {
    const a = m('PS1:L1-M1:U PS1:L2-M1:V PS1:L3-M1:W'); a.run(4)
    const b = m('PS1:L2-M1:U PS1:L1-M1:V PS1:L3-M1:W'); b.run(4)
    const c = m('PS1:L2-M1:U PS1:L3-M1:V PS1:L1-M1:W'); c.run(4)
    expect(a.st.M1.w).toBeGreaterThan(0.9); expect(b.st.M1.w).toBeLessThan(-0.9); expect(c.st.M1.w).toBeGreaterThan(0.9)
    expect(a.st.M1.i).toBeGreaterThan(2); expect(a.st.M1.i).toBeLessThan(4.5)
  })
  it('缺相不能启动且电流大', () => { const s = m('PS1:L1-M1:U PS1:L2-M1:V'); s.run(1); expect(s.st.M1.w).toBe(0); expect(s.st.M1.lossPhase).toBe(true); expect(s.st.M1.i).toBeGreaterThan(10) })
  it('断电后惯性减速而非瞬停', () => { const s = m('PS1:L1-M1:U PS1:L2-M1:V PS1:L3-M1:W'); s.run(3); s.setPower(false); s.run(0.3); expect(s.st.M1.w).toBeGreaterThan(0.4); s.run(8); expect(s.st.M1.w).toBe(0) })
})

describe('保护', () => {
  it('短路时熔断器先于断路器动作', () => {
    const s = circuit([P3(), mk('QF1', 'qf3', 0, 0), mk('FU1', 'fuse', 0, 0)], 'PS1:L1-QF1:1 QF1:2-FU1:1 FU1:2-PS1:N'); s.st.QF1.on = true; s.setPower(true); s.run(0.2)
    expect(s.st.FU1.dmg).toBe('blown'); expect(s.st.QF1.on).toBe(true); expect(s.st.PS1.power).toBe(true)
  })
  it('没有保护时上级跳闸', () => { const s = circuit([P3()], 'PS1:L1-PS1:L2'); s.setPower(true); s.run(0.1); expect(s.st.PS1.tripped).toBe(true); expect(s.powered).toBe(false) })
  it('过压烧灯、三线传感器输出', () => {
    const s = circuit([P3(), mk('GS1', 'psu24', 0, 0), mk('SQ1', 'prox', 0, 0), mk('HL1', 'lamp', 0, 0, { U: 'DC24' }), mk('HL2', 'lamp', 0, 0, { U: 'DC24' })], 'PS1:L1-GS1:L GS1:N-PS1:N GS1:+V-SQ1:BN SQ1:BU-GS1:-V SQ1:BK-HL1:X1 HL1:X2-GS1:-V PS1:L2-HL2:X1 HL2:X2-PS1:N')
    s.setPower(true); s.run(1); expect(s.st.HL2.dmg).toBe('burnt'); expect(s.st.HL1.lum).toBe(0)
    s.st.SQ1.on = true; s.run(0.5); expect(s.st.HL1.lum).toBeGreaterThan(0.9)
  })
  it('电磁阀驱动气缸，磁性开关反馈', () => {
    const s = circuit([P3(), mk('GS1', 'psu24', 0, 0), mk('YV1', 'valve', 0, 0), mk('CY1', 'cylinder', 0, 0), mk('SA1', 'selector', 0, 0)], 'PS1:L1-GS1:L GS1:N-PS1:N GS1:+V-SA1:3 SA1:4-YV1:1 YV1:2-GS1:-V')
    s.setPower(true); s.st.SA1.on = true; s.run(2); expect(s.st.CY1.pos).toBe(1); s.st.SA1.on = false; s.run(2); expect(s.st.CY1.pos).toBe(0)
  })
})

describe('关卡：参考方案通过，空电路不通过', () => {
  for (const l of LEVELS) it(l.no + ' ' + l.title, () => { expect(fails(l.id)).toEqual([]); expect(fails(l.id, presetDoc(l)).length).toBeGreaterThan(1) })
})

describe('关卡：不同的合理接法也能通过', () => {
  const swap = (id: string, edit: (w: string) => string, comps?: (c: any[]) => void) => {
    const l = lv(id), cs = structuredClone([...l.preset, ...l.reference.comps]); comps?.(cs)
    return withWires({ version: 1, comps: cs, wires: [] }, edit(l.reference.wires))
  }
  it('自锁：380V 线圈接相间、自锁用 43-44、停止按钮在最前', () => {
    const d = swap('latch', w => w.replace('KM1:A2-PS1:N', 'KM1:A2-QF1:4').replace('KM1:13-', 'KM1:43-').replace('KM1:14-', 'KM1:44-').replace('FU1:2-FR1:95 FR1:96-SB1:1 SB1:2-SB2:3', 'FU1:2-SB1:1 SB1:2-FR1:95 FR1:96-SB2:3'), cs => { cs.find(c => c.id === 'KM1').props.coil = 'AC380' })
    expect(fails('latch', d)).toEqual([])
  })
  it('自锁：热继电器放在 N 侧、任意相序', () => {
    const d = swap('latch', w => w.replace('FU1:2-FR1:95 FR1:96-SB1:1', 'FU1:2-SB1:1').replace('KM1:A2-PS1:N', 'KM1:A2-FR1:95 FR1:96-PS1:N').replace('FR1:T1-M1:U FR1:T2-M1:V', 'FR1:T1-M1:V FR1:T2-M1:U'))
    expect(fails('latch', d)).toEqual([])
  })
  it('正反转：只有电气互锁、不用按钮互锁', () => {
    const d = swap('reverse', w => w.replace('SB2:4-SB3:1 SB3:2-KM2:21', 'SB2:4-KM2:21').replace('SB3:4-SB2:1 SB2:2-KM1:21', 'SB3:4-KM1:21'))
    expect(fails('reverse', d)).toEqual([])
  })
})

describe('关卡：典型错误会被行为测试发现', () => {
  const mutate = (id: string, from: string, to: string) => { const l = lv(id); const w = l.reference.wires.replace(from, to); expect(w).not.toBe(l.reference.wires); return withWires({ version: 1, comps: structuredClone([...l.preset, ...l.reference.comps]), wires: [] }, w) }
  it('没有自锁', () => expect(fails('latch', mutate('latch', ' KM1:14-SB2:4', '')).join()).toContain('自锁触点 13-14'))
  it('自锁误用常闭触点会自行启动', () => expect(fails('latch', mutate('latch', 'KM1:13-SB2:3 KM1:14-SB2:4', 'KM1:21-SB2:3 KM1:22-SB2:4')).length).toBeGreaterThan(1))
  it('热继电器常闭未接入', () => expect(fails('latch', mutate('latch', 'FU1:2-FR1:95 FR1:96-SB1:1', 'FU1:2-SB1:1')).join()).toContain('过载'))
  it('只有按钮互锁，触点粘连会短路', () => expect(fails('reverse', mutate('reverse', 'SB3:2-KM2:21 KM2:22-KM1:A1', 'SB3:2-KM1:A1')).join()).toContain('粘连'))
  it('反转支路忘记换相', () => expect(fails('reverse', mutate('reverse', 'KM2:T1-FR1:L3 KM2:T2-FR1:L2 KM2:T3-FR1:L1', 'KM2:T1-FR1:L1 KM2:T2-FR1:L2 KM2:T3-FR1:L3')).join()).toContain('转向相同'))
  it('灯：开关装在零线', () => expect(fails('lamp', mutate('lamp', 'QF1:2-SA1:3 SA1:4-HL1:X1 HL1:X2-PS1:N', 'QF1:2-HL1:X1 HL1:X2-SA1:3 SA1:4-PS1:N')).join()).toContain('零线侧'))
})

import { ORDERS, orderDoc, orderSolved } from '../src/game/orders'
import { layoutParts, routeSchematic, PARTS } from '../src/library/schematic'
import { GEO, expandTriple } from '../src/library/geometry'
describe('维修订单', () => {
  for (const o of ORDERS) it(o.no + ' ' + o.name + '：故障真实影响运行，排除后恢复', () => {
    const d = orderDoc(o)
    expect(orderSolved(o, d).some(i => !i.ok)).toBe(true)
    const fixed = referenceDoc(lv(o.level))
    expect(orderSolved(o, fixed).every(i => i.ok)).toBe(true)
  })
})
describe('视图数据', () => {
  it('两种视图都覆盖全部端子', () => { for (const d of Object.values(CATALOG)) { expect(Object.keys(GEO[d.type].terms).sort(), d.type).toEqual([...d.terms].sort()); expect(PARTS[d.type].flatMap(p => Object.keys(p.terms)).sort(), d.type).toEqual([...d.terms].sort()) } })
  it('原理图自动布线覆盖全部导线', () => { for (const l of LEVELS) { const d = layoutParts(referenceDoc(l)), t = performance.now(), r = routeSchematic(d); expect(Object.keys(r.paths).length).toBe(d.wires.length); console.log(l.id, d.wires.length + '线', (performance.now() - t).toFixed(0) + 'ms') } })
  it('三相并接：同序号正序，不同序号对调两相', () => {
    const d = referenceDoc(lv('reverse'))
    expect(expandTriple(d, 'PS1:L1', 'QF1:1')).toEqual([['PS1:L1', 'QF1:1'], ['PS1:L2', 'QF1:3'], ['PS1:L3', 'QF1:5']])
    expect(expandTriple(d, 'KM2:T1', 'FR1:L3')).toEqual([['KM2:T1', 'FR1:L3'], ['KM2:T2', 'FR1:L2'], ['KM2:T3', 'FR1:L1']])
  })
})
