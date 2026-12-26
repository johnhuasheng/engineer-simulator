import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.stubGlobal('window', { setTimeout }); vi.stubGlobal('innerWidth', 1920); vi.stubGlobal('innerHeight', 1080)
import { itemError, reachable, type HmiProject } from '../src/engine/hmi'
import { Sim } from '../src/engine/sim'
import { Bench } from '../src/game/bench'
import * as H from '../src/game/hmiEdit'
import { LEVELS, referenceDoc } from '../src/game/levels'
import { cleanDoc, useGame } from '../src/game/store'

const comp = () => useGame.getState().doc.comps.find(c => c.type === 'hmi')!, hmi = (): HmiProject => comp().hmi!
const st = () => useGame.getState().sim.st[comp().id], run = (t = 0.2) => useGame.getState().sim.run(t)
const last = () => hmi().items.at(-1)!, click = (i = last()) => { H.touch(comp().id, i, true); run(); H.touch(comp().id, i, false); run() }
const powerOn = () => { const { sim } = useGame.getState(); for (const q of sim.doc.comps) if (/^qf/.test(q.type)) sim.st[q.id].on = true; sim.setPower(true); sim.run(2) }
const btn = (label: string, a: string) => H.addItem({ t: 'btn', w: 120, h: 56, label, a, mode: 'set', color: 'red' })
beforeEach(() => {
  const doc = referenceDoc(LEVELS.find(l => l.id === 'free')!); useGame.setState({ doc, sim: new Sim(doc), past: [], future: [], mode: 'sandbox', screen: 'work', sel: null })
  H.useHmi.setState({ id: null, page: 0, sel: null, clip: null, run: false, login: null, pad: null })
})
describe('触摸屏登录权限', () => {
  it('没登录按不动并弹出登录；密码错误不放行；登录后有效；断电注销', () => {
    H.addUser(); const u = hmi().users![0]; H.patchUser(u.id, { pin: '2580', lv: 2 }); btn('配方', 'M90.0'); H.patch({ lv: 2 }); powerOn(); const bit = () => st().rt.bit('M90.0')
    click(); expect(bit()).toBe(false); expect(H.useHmi.getState().login?.need).toBe(2)
    expect(H.signIn(u.id, '1111')).toBe(false); expect(H.signIn(u.id, '2580')).toBe(true); click(); expect(bit()).toBe(true)
    useGame.getState().sim.setPower(false); run(1); expect(st().user).toBe('')
  })
  it('无操作到时间自动注销，按住的按钮仍能松开', () => {
    H.addUser(); H.setOut(1); btn('点动', 'M90.1'); H.patch({ lv: 1, mode: 'hold' }); powerOn(); H.useHmi.setState({ login: { comp: comp().id, need: 1 } }); H.signIn(hmi().users![0].id, '1111')
    const i = last(); H.touch(comp().id, i, true); run(1.5); expect(st().user).toBe(''); expect(st().rt.bit('M90.1')).toBe(true); H.touch(comp().id, i, false); run(); expect(st().rt.bit('M90.1')).toBe(false)
  })
  it('没有够权限的用户时报错，验收时也操作不了', () => {
    btn('锁住', 'M90.2'); H.patch({ lv: 3 }); expect(itemError(hmi(), last())).toContain('管理员')
    const press = () => { const b = new Bench(useGame.getState().doc); b.fresh(); b.run(1); b.tap('锁住'); return b.sim.st[b.sim.doc.comps.find(c => c.type === 'plc')!.id].rt.bit('M90.2') }
    expect(press()).toBe(false); H.addUser(); H.patchUser(hmi().users![0].id, { lv: 3 }); expect(press()).toBe(true)
  })
})
describe('触摸屏弹出窗口', () => {
  it('叠在当前画面上，确认后关闭；控件收在窗口里', () => {
    H.addPage(); H.togglePop(); btn('确认', 'M90.3'); H.patch({ shut: true }); const ok = last(); expect(ok.x).toBeGreaterThanOrEqual(140)
    H.goPage(0); H.addItem({ t: 'page', w: 120, h: 48, label: '停机', a: '', to: 1 }); expect(reachable(hmi()).has(1)).toBe(true); powerOn()
    click(); expect([st().page, st().pop]).toEqual([0, 1]); click(ok); expect(st().pop).toBe(0); expect(st().rt.bit('M90.3')).toBe(true)
    click(); H.closePop(comp().id); expect(st().pop).toBe(0)
  })
  it('删除画面后序号跟着变；存档往返不丢，坏数据被修正', () => {
    H.addPage(); H.addPage(); H.togglePop(); H.addUser(); H.goPage(1); H.removePage(); expect(hmi().pops).toEqual([1]); expect(hmi().users).toHaveLength(1)
    const d = JSON.parse(JSON.stringify(useGame.getState().doc)), h = d.comps.find((c: any) => c.type === 'hmi').hmi; h.pops = [0, 1, 1, 9]; h.users.push({ ...h.users[0], lv: 99, pin: 'x' }); h.items[0].lv = -4
    const r = cleanDoc(d).comps.find(c => c.type === 'hmi')!.hmi!; expect(r.pops).toEqual([1]); expect(r.users!.map(u => u.lv)).toEqual([1, 3]); expect(r.users![0].id).not.toBe(r.users![1].id); expect(r.items[0].lv).toBeUndefined()
  })
})
