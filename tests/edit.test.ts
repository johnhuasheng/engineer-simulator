import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.stubGlobal('window', { setTimeout }); vi.stubGlobal('innerWidth', 1920); vi.stubGlobal('innerHeight', 1080)
import { reachable, type HmiProject } from '../src/engine/hmi'
import { parseLadder, walk, type Network } from '../src/engine/plc'
import * as H from '../src/game/hmiEdit'
import * as E from '../src/game/plcEdit'
import { LEVELS, referenceDoc, verifyLevel } from '../src/game/levels'
import { cleanDoc, routeWire, undo, bendWire, useGame } from '../src/game/store'
import { Sim } from '../src/engine/sim'
import { pathOf, wirePoints } from '../src/library/geometry'

const lv = (id: string) => LEVELS.find(l => l.id === id)!
const load = (id: string) => { const doc = referenceDoc(lv(id)); useGame.setState({ doc, sim: new Sim(doc), past: [], future: [], mode: 'sandbox', screen: 'work', sel: null }) }
const prog = () => useGame.getState().doc.comps.find(c => c.type === 'plc')!.program!
const idsOf = (n: Network) => [...walk(n.logic)].map(e => e.id).concat(n.outs.map(o => o.id))

describe('梯形图复制粘贴', () => {
  beforeEach(() => { load('free'); E.usePlc.setState({ clip: null, cur: { net: 0, k: 'net' } }) })
  it('复制整个网络，编号全部重新生成，可以撤销', () => {
    const n = prog().networks.length; expect(E.copy()).toBe(true); E.paste()
    const p = prog(); expect(p.networks).toHaveLength(n + 1); expect(p.networks[1].comment).toBe(p.networks[0].comment)
    const all = p.networks.flatMap(idsOf); expect(new Set(all).size).toBe(all.length)
    undo(); expect(prog().networks).toHaveLength(n)
  })
  it('剪切一段触点粘贴到另一个网络，含并联块', () => {
    const s = prog().networks[0].logic, before = s.items.length; E.usePlc.setState({ cur: { net: 0, k: 'elem', series: s.id, from: 0, to: 1 } }); E.cut()
    expect(prog().networks[0].logic.items).toHaveLength(before - 2)
    E.usePlc.setState({ cur: { net: 2, k: 'slot', series: prog().networks[2].logic.id, i: 0 } }); const m = prog().networks[2].logic.items.length; E.paste(); expect(prog().networks[2].logic.items).toHaveLength(m + 2); expect(prog().networks[2].logic.items[0].t).toBe('P')
  })
  it('复制线圈；没有选中内容时不破坏剪贴板', () => {
    E.usePlc.setState({ cur: { net: 0, k: 'out', i: 0 } }); E.copy(); E.usePlc.setState({ cur: { net: 1, k: 'net' } }); const n = prog().networks[1].outs.length; E.paste(); expect(prog().networks[1].outs).toHaveLength(n + 1)
    E.usePlc.setState({ cur: { net: 0, k: 'slot', series: 'x', i: 0 } }); expect(E.copy()).toBe(false); expect(E.usePlc.getState().clip?.k).toBe('out')
  })
})
describe('触摸屏多画面', () => {
  const hmi = (): HmiProject => useGame.getState().doc.comps.find(c => c.type === 'hmi')!.hmi!
  beforeEach(() => { load('free'); H.useHmi.setState({ id: null, page: 0, sel: null, clip: null, run: false }) })
  it('新增、移动、删除画面，控件归属正确', () => {
    H.addPage(); H.addItem({ t: 'lamp', w: 90, h: 80, label: '二', a: 'Q0.0' }); H.addPage(); H.addItem({ t: 'page', w: 120, h: 48, label: '回', a: '', to: 1 })
    expect(hmi().pages).toEqual(['主画面', '画面 2', '画面 3']); expect(hmi().items.find(i => i.label === '二')!.page).toBe(1)
    H.goPage(1); H.removePage(); expect(hmi().pages).toHaveLength(2); expect(hmi().items.some(i => i.label === '二')).toBe(false)
    const b = hmi().items.find(i => i.label === '回')!; expect([b.page, b.to]).toEqual([1, 0])
  })
  it('第 24 关把显示放到第二画面：能翻到就合格，翻不到就不合格', () => {
    const d = referenceDoc(lv('free')), h = d.comps.find(c => c.type === 'hmi')!.hmi!
    h.pages = ['操作', '数据']; for (const i of h.items) if (i.t === 'num' || i.t === 'level') i.page = 1
    expect(verifyLevel(lv('free'), d).filter(i => !i.ok).map(i => i.name)).toEqual(['触摸屏显示件数和液位'])
    h.items.push({ id: 'go', t: 'page', x: 600, y: 400, w: 120, h: 48, label: '数据', a: '', to: 1 }); expect([...reachable(h)]).toEqual([0, 1])
    expect(verifyLevel(lv('free'), d).filter(i => !i.ok)).toEqual([])
  }, 60000)
  it('运行时翻页，断电后回到开机画面', () => {
    H.addPage(); H.goPage(0); H.addItem({ t: 'page', w: 120, h: 48, label: '下页', a: '', to: 1 }); const c = useGame.getState().doc.comps.find(q => q.type === 'hmi')!, i = hmi().items.at(-1)!, { sim } = useGame.getState()
    H.touch(c.id, i, false); expect(sim.st[c.id].page).toBe(0) // 没电时按不动
    for (const q of sim.doc.comps) if (/^qf/.test(q.type)) sim.st[q.id].on = true; sim.setPower(true); sim.run(2)
    H.touch(c.id, i, true); H.touch(c.id, i, false); expect(sim.st[c.id].page).toBe(1); sim.setPower(false); sim.run(1); expect(sim.st[c.id].page).toBe(0)
  })
  it('控件跨画面复制；导入时修正无效的画面序号', () => {
    H.useHmi.setState({ sel: hmi().items[1].id }); H.copyClip(); H.addPage(); H.pasteClip(); expect(hmi().items.at(-1)).toMatchObject({ page: 1, label: hmi().items[1].label })
    const d = structuredClone(useGame.getState().doc), h = d.comps.find(c => c.type === 'hmi')!.hmi!; h.items.at(-1)!.page = 9
    const c = cleanDoc(JSON.parse(JSON.stringify(d))).comps.find(q => q.type === 'hmi')!.hmi!; expect(c.pages).toHaveLength(2); expect(c.items.at(-1)!.page).toBeUndefined()
  })
})
describe('手工走线操作', () => {
  it('增加折弯、拖平消失、恢复自动，带电时拒绝', () => {
    load('free'); const w = useGame.getState().doc.wires[0], doc = () => useGame.getState().doc, cur = () => doc().wires[0], n = pathOf(wirePoints(doc(), w, 0)).length
    bendWire(w.id, wirePoints(doc(), w, 0)); expect(cur().path).toHaveLength(n + 2)
    const p = [...cur().path!], k = p.findIndex((v, i) => i + 2 < p.length && Math.abs(v - p[i + 2]) === 14); p[k + 2] = p[k] + 2; routeWire(w.id, p); expect(cur().path!.length).toBeLessThanOrEqual(n)
    routeWire(w.id); expect(cur().path).toBeUndefined()
    useGame.getState().sim.setPower(true); routeWire(w.id, [100]); expect(cur().path).toBeUndefined()
  })
})
