import { inside, itemError, locked, press, reachable, usesBit, usesValue, type HmiItem, type HmiProject, type HmiType } from '../engine/hmi'
import type { PlcRuntime } from '../engine/plc'
import { Sim } from '../engine/sim'
import type { CircuitDoc, DeviceState } from '../engine/types'

export interface CheckItem { name: string; ok: boolean; detail: string; points: number }

/**
 * 自动验收台：在玩家电路的副本上像真人一样送电、按按钮、制造异常，
 * 只观察设备行为，从不比对接线方式。
 */
export class Bench {
  sim: Sim
  items: CheckItem[] = []
  private base: CircuitDoc
  constructor(doc: CircuitDoc) {
    this.base = structuredClone(doc)
    this.sim = new Sim(structuredClone(doc))
  }
  /** 用全新电路副本重新开始，可附加修改（焊死触点、增加短路线、改负载） */
  fresh(edit?: (d: CircuitDoc) => void) {
    const d = structuredClone(this.base)
    edit?.(d)
    this.sim = new Sim(d)
    return this.powerOn()
  }
  powerOn() {
    for (const c of this.sim.doc.comps) if (c.type === 'qf1' || c.type === 'qf3') this.sim.st[c.id].on = true
    this.sim.setPower(true)
    this.sim.run(0.3)
    return this
  }
  has(id: string) { return !!this.sim.st[id] }
  set(id: string, on: boolean) { if (this.sim.st[id]) this.sim.st[id].on = on; return this }
  run(s: number) { this.sim.run(s); return this }
  push(id: string, s = 0.4) { return this.set(id, true).run(s).set(id, false) }
  speed(id: string) { return this.sim.st[id]?.w ?? 0 }
  running(id: string, min = 0.7) { return Math.abs(this.speed(id)) > min }
  /** 停电测量两点电阻 */
  probe(a: string, b: string) { return new Sim(structuredClone(this.sim.doc)).measure('OHM', a, b).value }
  energized(id: string) { return (this.sim.st[id]?.i ?? 0) > 0.3 }
  lit(id: string) { return (this.sim.st[id]?.lum ?? 0) > 0.7 }
  get tripped() { return this.sim.events.filter(e => e.kind === 'trip' || e.kind === 'blow' || e.kind === 'burn' || e.kind === 'crash') }
  /** 短路类动作（换向时热继电器发热动作不算短路） */
  get shorts() { return this.tripped.filter(e => /短路|熔断/.test(e.msg)) }
  /** 仅进线上级断路器跳闸才算“越级” */
  get upstreamTripped() { return this.sim.doc.comps.some(c => c.type.startsWith('power') && this.sim.st[c.id].tripped) }
  get tripText() { return this.tripped.map(e => e.msg).join('；') }
  /* —— 触摸屏：像操作员一样按屏幕上的字找按钮、读数字 —— */
  private screens() { return this.sim.doc.comps.filter(c => c.type === 'hmi').map(c => ({ c, s: this.sim.st[c.id], rt: this.sim.doc.comps.filter(p => p.tag === c.props.plc).map(p => this.sim.st[p.id].rt as PlcRuntime)[0] })) }
  /** 操作员能翻到的画面上的控件 */
  private widgets(c: { hmi?: HmiProject }) { const ok = reachable(c.hmi); return (c.hmi?.items ?? []).filter(i => ok.has(i.page ?? 0) && inside(c.hmi, i)) }
  /** 操作前用权限够的用户登录；没有这样的用户就操作不了 */
  private sign(p: HmiProject | undefined, i: HmiItem, s: DeviceState) { if (i.lv && !locked(p, i)) { s.user = p!.users!.find(u => u.lv >= i.lv!)!.id; s.idle = 0 } }
  private find(label: string) { for (const q of this.screens()) { const i = this.widgets(q.c).find(i => i.t === 'btn' && i.label.includes(label)); if (i) return { ...q, i } } }
  hasBtn(label: string) { return !!this.find(label) }
  touch(label: string, down: boolean) { const q = this.find(label); if (q) { if (down) this.sign(q.c.hmi, q.i, q.s); press(q.i, q.s, q.rt, down, q.c.hmi) } return this }
  tap(label: string, s = 0.3) { return this.touch(label, true).run(s).touch(label, false).run(0.05) }
  /** 在标签含有指定文字的数字输入框里输入数值，超出控件范围时按范围截断 */
  enter(label: string, v: number) {
    for (const q of this.screens()) { const i = this.widgets(q.c).find(i => i.t === 'input' && i.label.includes(label)); if (i) { if (q.s.ok && !locked(q.c.hmi, i)) q.s.q.push({ a: i.a, v: Math.round(Math.max(i.min ?? -32768, Math.min(i.max ?? 32767, v))) }); return true } }
    return false
  }
  /** 保持型按钮：切换到指定状态 */
  mode(label: string, on: boolean) { const q = this.find(label); if (q?.rt && q.rt.bit(q.i.a) !== on) this.tap(label, 0.1); return this }
  /** 某类控件当前显示的数值；没有通信时为空 */
  shown(...types: HmiType[]) { return this.screens().flatMap(q => q.s.ok ? this.widgets(q.c).filter(i => types.includes(i.t)).map(i => q.rt.value(i.a)) : []) }
  /** 某个标注的控件当前显示的值；位控件亮为 1、灭为 0。找不到为 undefined，没有通信为 null */
  read(label: string): number | null | undefined {
    for (const q of this.screens()) { const i = this.widgets(q.c).find(i => (usesValue(i.t) || (usesBit(i.t) && i.t !== 'btn')) && i.label.includes(label)); if (i) return q.s.ok && !itemError(q.c.hmi, i) ? usesBit(i.t) ? Number(q.rt.bit(i.a)) : q.rt.value(i.a) : null }
  }
  get hmiInfo() { const q = this.screens()[0]; return !q ? '没有触摸屏。' : q.s.ok ? '' : q.s.pw < 1 ? '触摸屏没有得到 24V 电源。' : '触摸屏与 PLC 没有通信。' }
  check(name: string, ok: boolean, detail: string, points = 10) { this.items.push({ name, ok, detail: ok ? '' : detail, points }); return ok }

  /** 电压诊断：给失败项附上真实仿真读数 */
  volts(a: string, b: string) { const p = this.sim.dv(a, b); return Math.max(Math.hypot(p.re, p.im), Math.abs(p.dc)).toFixed(0) + 'V' }
  coilInfo() {
    return this.sim.doc.comps.filter(c => c.type === 'contactor').map(c => `${c.tag} 线圈 ${this.volts(c.id + ':A1', c.id + ':A2')}（额定 ${String(c.props.coil).slice(2)}V）`).join('，') || '电路中没有接触器'
  }
  motorInfo(id: string) {
    const s = this.sim.st[id]
    if (!s) return '没有电动机'
    const v = (s.vw as number[]).map(x => x.toFixed(0) + 'V').join(' / ')
    return `${id} 三相绕组电压 ${v}${s.lossPhase ? '，缺相' : ''}`
  }
}
