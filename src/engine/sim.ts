import { CONTACTOR_W, MLOCK_GAP, MLOCK_W } from './catalog'
import { DEVICES, type Ctx } from './devices'
import { solveNodal, type NumBranch } from './solver'
import { splitRef, type Branch, type CircuitDoc, type Comp, type DeviceState, type Phasor, type SimEvent, type TermRef } from './types'

const GW = 200 // 导线电导（5mΩ）
const ZERO: Phasor = { re: 0, im: 0, dc: 0 }
export const DT = 0.01

interface Net {
  index: Map<string, number>
  branches: { full: string; b: Branch; owner?: string; wire?: string; a: number; c: number }[]
}

export type MeterMode = 'OFF' | 'ACV' | 'DCV' | 'OHM' | 'BEEP'
export interface Reading { text: string; unit: string; beep?: boolean; warn?: string; value?: number }

/** 电路仿真器：与画面、关卡完全无关，可在 Node 中独立运行。 */
export class Sim {
  doc: CircuitDoc
  t = 0
  st: Record<string, DeviceState> = {}
  events: SimEvent[] = []
  /** 每次重新求解时加一，供画面判断是否需要刷新 */
  version = 0
  private eid = 0
  private sig = ''
  private net!: Net
  private v: { re: Float64Array; im: Float64Array; dc: Float64Array } = { re: new Float64Array(), im: new Float64Array(), dc: new Float64Array() }
  private cur = new Map<string, number>()
  private byTag = new Map<string, Comp>()
  private rivals = new Map<string, string[]>()
  private sides = new Map<string, (Comp | undefined)[]>()
  onEvent?: (e: SimEvent) => void

  constructor(doc: CircuitDoc) { this.doc = doc; this.setDoc(doc) }

  setDoc(doc: CircuitDoc) {
    this.doc = doc
    const next: Record<string, DeviceState> = {}
    for (const c of doc.comps) next[c.id] = this.st[c.id] ?? DEVICES[c.type].init(c)
    this.st = next
    this.byTag = new Map(doc.comps.map(c => [c.tag, c]))
    this.interlocks()
    this.sig = ''
    this.solve()
  }

  /** 机械联锁由安装位置决定：联锁件左右都紧挨接触器才起作用 */
  private interlocks() {
    this.rivals.clear(); this.sides.clear()
    for (const m of this.doc.comps) {
      if (m.type !== 'mlock') continue
      const near = (gap: (c: Comp) => number) => this.doc.comps.find(c => c.type === 'contactor' && c.row === m.row && gap(c) > -4 && gap(c) <= MLOCK_GAP)
      const l = near(c => m.x - c.x - CONTACTOR_W), r = near(c => c.x - m.x - MLOCK_W)
      this.sides.set(m.id, [l, r])
      if (l && r && m.fault !== 'broken') for (const [a, b] of [[l, r], [r, l]]) this.rivals.set(a.id, [...this.rivals.get(a.id) ?? [], b.id])
    }
  }

  resetComp(id: string) {
    const c = this.doc.comps.find(q => q.id === id)
    if (c) { this.st[id] = DEVICES[c.type].init(c); this.sig = ''; this.solve() }
  }

  /** 送电/停电：总进线 */
  setPower(on: boolean) {
    for (const c of this.doc.comps) if (c.type.startsWith('power')) { this.st[c.id].power = on; if (on) this.st[c.id].tripped = false }
    this.solve()
  }
  get powered() { return this.doc.comps.some(c => c.type.startsWith('power') && this.st[c.id].power) }

  private looseOn() { return this.t % 2.2 < 1.6 }

  private build(): Net {
    const index = new Map<string, number>()
    const id = (s: string) => { if (s.endsWith(':#')) return -1; let i = index.get(s); if (i === undefined) index.set(s, (i = index.size)); return i }
    const branches: Net['branches'] = []
    for (const c of this.doc.comps) for (const b of DEVICES[c.type].branches(c, this.st[c.id]))
      branches.push({ full: c.id + '/' + b.key, b, owner: c.id, a: id(c.id + ':' + b.a), c: id(c.id + ':' + b.b) })
    for (const w of this.doc.wires) {
      const g = w.fault === 'open' || (w.fault === 'loose' && !this.looseOn()) ? 0 : GW
      branches.push({ full: 'w/' + w.id, wire: w.id, b: { a: '', b: '', g, key: '' }, a: id(w.a), c: id(w.b) })
    }
    return { index, branches }
  }

  private static nums(net: Net, noSources = false): NumBranch[] {
    return net.branches.map(({ b, a, c }) => ({ a, b: c, g: noSources && b.e ? 0 : b.g, re: noSources ? 0 : b.e?.re ?? 0, im: noSources ? 0 : b.e?.im ?? 0, dc: noSources ? 0 : b.e?.dc ?? 0 }))
  }

  private solve() {
    const net = this.build()
    let sig = ''
    for (const q of net.branches) sig += q.b.g.toPrecision(4) + (q.b.vary ? '@' + q.b.e!.dc.toFixed(2) + '/' + q.b.e!.re.toFixed(1) + '/' + q.b.e!.im.toFixed(1) : '') + ','
    if (sig === this.sig) return
    this.sig = sig
    this.net = net
    this.v = solveNodal(net.index.size, Sim.nums(net))
    this.islands()
    this.cur.clear()
    for (const q of net.branches) {
      if (!q.b.g) continue
      const p = this.pd(q.a, q.c), e = q.b.e ?? ZERO
      this.cur.set(q.full, q.b.g * Math.hypot(e.re - p.re, e.im - p.im, e.dc - p.dc))
    }
    this.version++
  }

  private pd(a: number, b: number): Phasor {
    const g = (x: Float64Array, i: number) => (i < 0 ? 0 : x[i])
    return { re: g(this.v.re, a) - g(this.v.re, b), im: g(this.v.im, a) - g(this.v.im, b), dc: g(this.v.dc, a) - g(this.v.dc, b) }
  }

  /** 两端子间电压相量；未接入网络的端子视为 0 */
  dv(a: TermRef, b: TermRef): Phasor {
    const i = this.net.index.get(a), j = this.net.index.get(b)
    return i === undefined && j === undefined ? ZERO : this.pd(i ?? -1, j ?? -1)
  }
  /** 端子对地电压（有效值与直流取大者） */
  potential(a: TermRef) {
    const i = this.net.index.get(a)
    if (i === undefined) return 0
    const p = this.pd(i, -1)
    return Math.max(Math.hypot(p.re, p.im), Math.abs(p.dc))
  }
  current(key: string) { return this.cur.get(key) ?? 0 }
  wireCurrent(id: string) { return this.current('w/' + id) }

  /** 变频器输出所在的导通区域；区域内的电动机按变频器频率运行 */
  private island = new Map<string, Set<number>>()
  private islands() {
    this.island.clear()
    const vs = this.doc.comps.filter(c => c.type === 'vfd' && this.st[c.id].f > 0)
    if (!vs.length) return
    const adj = new Map<number, number[]>(), link = (a: number, b: number) => { const l = adj.get(a); if (l) l.push(b); else adj.set(a, [b]) }
    for (const q of this.net.branches) if (q.b.g > 1e-3 && q.a >= 0 && q.c >= 0) { link(q.a, q.c); link(q.c, q.a) }
    for (const c of vs) { const seen = new Set<number>(), todo = [this.net.index.get(c.id + ':U') ?? -1]; while (todo.length) { const n = todo.pop()!; if (n < 0 || seen.has(n)) continue; seen.add(n); todo.push(...adj.get(n) ?? []) } this.island.set(c.id, seen) }
  }
  private hz(t: TermRef) { const i = this.net.index.get(t); if (i === undefined) return 1; for (const [id, s] of this.island) if (s.has(i)) return Math.max(0.02, this.st[id].f as number); return 1 }

  private ctx(c: Comp): Ctx {
    return {
      t: this.t,
      dv: (a, b) => this.dv(c.id + ':' + a, c.id + ':' + b),
      hz: t => this.hz(c.id + ':' + t),
      i: k => this.current(c.id + '/' + k),
      all: type => this.doc.comps.filter(q => q.type === type).map(q => ({ comp: q, st: this.st[q.id] })),
      other: tag => { const o = this.byTag.get(tag); return o && { comp: o, st: this.st[o.id] } },
      rivals: () => (this.rivals.get(c.id) ?? []).map(id => this.st[id]),
      sides: () => this.sides.get(c.id) ?? [],
      emit: (kind, msg) => this.emit(kind, msg, c.id),
    }
  }
  emit(kind: SimEvent['kind'], msg: string, comp?: string) {
    const e: SimEvent = { id: ++this.eid, t: this.t, kind, comp, msg }
    this.events.push(e)
    if (this.events.length > 200) this.events.shift()
    this.onEvent?.(e)
  }

  step(dt = DT) {
    this.t += dt
    this.solve()
    // 瞬时保护：本步只让裕度最大的一台动作，从而体现保护选择性
    let worst: { c: Comp; r: number } | undefined
    for (const c of this.doc.comps) {
      const d = DEVICES[c.type]
      if (!d.fast) continue
      const r = d.fast(c, this.st[c.id], this.ctx(c))
      if (r > 1 && (!worst || r > worst.r)) worst = { c, r }
    }
    if (worst) { DEVICES[worst.c.type].trip!(worst.c, this.st[worst.c.id], this.ctx(worst.c)); this.solve(); return }
    for (const c of this.doc.comps) DEVICES[c.type].step?.(c, this.st[c.id], this.ctx(c), dt)
  }
  run(seconds: number, dt = DT) { for (let n = Math.round(seconds / dt); n > 0; n--) this.step(dt) }

  /** 万用表：电压档并入 10MΩ 内阻重新求解；电阻档在电源停电时注入测试电流求解。 */
  measure(mode: MeterMode, a: TermRef, b: TermRef): Reading {
    if (mode === 'OFF') return { text: '', unit: '' }
    this.solve()
    const net = this.build()
    const extra = new Map(net.index)
    const id = (s: string) => { let i = extra.get(s); if (i === undefined) extra.set(s, (i = extra.size)); return i }
    const i = id(a), j = id(b)
    if (mode === 'ACV' || mode === 'DCV') {
      const x = solveNodal(extra.size, [...Sim.nums(net), { a: i, b: j, g: 1e-7, re: 0, im: 0, dc: 0 }])
      const val = mode === 'ACV' ? Math.hypot(x.re[i] - x.re[j], x.im[i] - x.im[j]) : x.dc[i] - x.dc[j]
      const v = Math.abs(val) < 0.05 ? 0 : val
      return { text: Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1), unit: mode === 'ACV' ? 'V~' : 'V⎓', value: v }
    }
    const live = this.dv(a, b)
    if (Math.hypot(live.re, live.im, live.dc) > 1 || this.potential(a) > 30 || this.potential(b) > 30)
      return { text: 'Err', unit: 'Ω', warn: '被测点带电！电阻档和通断档必须先停电再测量' }
    if (i === j) return { text: '0.0', unit: 'Ω', beep: mode === 'BEEP', value: 0 }
    const I = 1e-3, gs = 1e-9
    const x = solveNodal(extra.size, [...Sim.nums(net, true), { a: i, b: j, g: gs, re: 0, im: 0, dc: I / gs }])
    const r = Math.abs(x.dc[i] - x.dc[j]) / I
    if (r > 2e6) return { text: 'OL', unit: 'Ω', value: Infinity }
    if (mode === 'BEEP') return r < 50 ? { text: r.toFixed(1), unit: 'Ω', beep: true, value: r } : { text: 'OL', unit: 'Ω', value: r }
    return { text: r < 1000 ? r.toFixed(1) : r < 1e6 ? (r / 1000).toFixed(2) : (r / 1e6).toFixed(2), unit: r < 1000 ? 'Ω' : r < 1e6 ? 'kΩ' : 'MΩ', value: r }
  }
}

/** 按导线求等电位分组（不经过元件），用于节点显示与接线提示。 */
export function wireNets(doc: CircuitDoc) {
  const p = new Map<string, string>()
  const find = (x: string): string => { const q = p.get(x); if (q === undefined || q === x) return x; const r = find(q); p.set(x, r); return r }
  for (const w of doc.wires) { const a = find(w.a), b = find(w.b); if (a !== b) p.set(a, b) }
  return find
}
export const docHas = (doc: CircuitDoc, ref: TermRef) => doc.comps.some(c => c.id === splitRef(ref)[0])
