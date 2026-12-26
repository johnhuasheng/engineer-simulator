import { PLC_DI, PLC_DO } from './catalog'
import { hmiStep } from './hmi'
import { MACHINE_DEVICES } from './machines'
import { checkProgram, emptyProgram, PlcRuntime } from './plc'
import type { Branch, Comp, DeviceState, Phasor, SimEvent } from './types'

/** 每种元件的电气行为。只读写自身状态，通过 ctx 取得端子电压与支路电流。 */
export interface Ctx {
  t: number
  /** 两端子间相量差 */
  dv(a: string, b: string): Phasor
  /** 端子处的电源频率（以 50Hz 为 1），由变频器供电时小于 1 */
  hz(term: string): number
  /** 支路电流有效值 */
  i(key: string): number
  all(type: string): { comp: Comp; st: DeviceState }[]
  other(tag: string): { comp: Comp; st: DeviceState } | undefined
  /** 通过机械联锁件与本接触器相连的其他接触器 */
  rivals(): DeviceState[]
  /** 机械联锁件左右两侧紧挨的接触器 */
  sides(): (Comp | undefined)[]
  emit(kind: SimEvent['kind'], msg: string): void
}
/** 模块所属的主机：可以指定标签，缺省跟随第一台 */
const hostOf = (c: Comp, x: Ctx) => { const p = c.props.host ? x.other(String(c.props.host)) : x.all('plc')[0]; return p?.comp.type === 'plc' ? p : undefined }
export interface Device {
  init(c: Comp): DeviceState
  branches(c: Comp, s: DeviceState): Omit<Branch, never>[]
  step?(c: Comp, s: DeviceState, x: Ctx, dt: number): void
  /** 瞬时短路保护：返回 电流/瞬动阈值，>1 参与选择性竞争 */
  fast?(c: Comp, s: DeviceState, x: Ctx): number
  trip?(c: Comp, s: DeviceState, x: Ctx): void
}

const GC = 50 // 闭合触点电导（20mΩ）
export const br = (a: string, b: string, on: boolean, key = a + '-' + b, g = GC): Branch => ({ a, b, g: on ? g : 0, key })
export const acv = (p: Phasor) => Math.hypot(p.re, p.im)
const P120 = [0, -2 * Math.PI / 3, 2 * Math.PI / 3]

/** 线圈类负载：AC/DC 种类与电压等级都要匹配 */
const rating = (u: string) => ({ dc: u.startsWith('DC'), v: Number(u.slice(2)) })
function ratio(u: string, p: Phasor) {
  const r = rating(u)
  return { eff: (r.dc ? Math.abs(p.dc) : acv(p)) / r.v, stress: Math.hypot(acv(p), p.dc) / r.v }
}
export function burn(c: Comp, s: DeviceState, stress: number, x: Ctx, dt: number, what: string) {
  s.heat = Math.max(0, (s.heat ?? 0) + dt * (stress * stress - 1.8))
  if (!s.dmg && s.heat > 1) { s.dmg = 'burnt'; x.emit('burn', `${c.tag} ${what}因电压过高烧毁`) }
}

function coilStep(c: Comp, s: DeviceState, x: Ctx, dt: number, name: string, blocked = false) {
  const { eff, stress } = ratio(String(c.props.coil), x.dv('A1', 'A2'))
  burn(c, s, stress, x, dt, '线圈')
  const alive = !s.dmg && c.fault !== 'coilOpen'
  s.coil = alive ? eff : 0
  const was = s.want
  s.want = alive && !blocked && eff > (s.want ? 0.5 : 0.8)
  s.weak = alive && !s.want && eff > 0.25
  const target = s.want || c.fault === 'welded' && s.pos > 0.9 ? 1 : 0
  s.pos = Math.min(1, Math.max(0, s.pos + Math.sign(target - s.pos) * Math.min(Math.abs(target - s.pos), dt / 0.04)))
  if (s.want && !was) x.emit('pull', `${c.tag} ${name}吸合`)
  if (!s.want && was) x.emit('drop', `${c.tag} ${name}释放`)
}
const coilBranch = (c: Comp, s: DeviceState): Branch => {
  const r = rating(String(c.props.coil))
  const watt = r.dc ? 1.5 : 8
  return br('A1', 'A2', !s.dmg && c.fault !== 'coilOpen', 'coil', watt / (r.v * r.v))
}
const isOpen = (s: DeviceState) => s.pos > 0.35 // 常闭先断
const isMade = (s: DeviceState) => s.pos > 0.7 // 常开后合

/** 断路器/熔断器：热脱扣积分 + 瞬时脱扣 */
function thermalAcc(s: DeviceState, i: number, In: number, tau: number, dt: number) {
  s.th = (s.th ?? 0) + dt * ((i / In) ** 2 - (s.th ?? 0)) / tau
  return s.th
}
const breaker = (poles: [string, string][], mag: number): Device => ({
  init: () => ({ on: false, tripped: false, th: 0 }),
  branches: (c, s) => poles.map(([a, b], k) => br(a, b, s.on && !(c.fault === 'poleOpen' && k === (poles.length > 1 ? 1 : 0)))),
  fast: (c, _s, x) => Math.max(...poles.map(([a, b]) => x.i(a + '-' + b))) / (mag * Number(c.props.In)),
  trip(c, s, x) { s.on = false; s.tripped = true; x.emit('trip', `${c.tag} 短路保护跳闸`) },
  step(c, s, x, dt) {
    const i = Math.max(...poles.map(([a, b]) => x.i(a + '-' + b)))
    if (thermalAcc(s, i, Number(c.props.In), 60, dt) > 2 && s.on) { s.on = false; s.tripped = true; x.emit('trip', `${c.tag} 过载保护跳闸`) }
  },
})

const button = (no: boolean, nc: boolean): Device => ({
  init: () => ({ on: false }),
  branches: (c, s) => [
    ...(nc ? [br('1', '2', c.fault === 'stuckClosed' || !s.on && !(c.fault === 'stuckOpen' && !no))] : []),
    ...(no ? [br('3', '4', c.fault === 'stuckClosed' || s.on && c.fault !== 'stuckOpen')] : []),
  ],
})

const sensor: Device = {
  init: () => ({ on: false, out: false, powered: false }),
  branches: (_c, s) => [br('BN', 'BU', true, 'supply', 0.0004), br('BN', 'BK', s.out, 'out', 2)],
  step(c, s, x, dt) {
    const v = x.dv('BN', 'BU')
    burn(c, s, Math.hypot(acv(v), v.dc) / 24, x, dt, '')
    s.powered = v.dc > 10 && !s.dmg
    s.out = s.powered && c.fault !== 'noSignal' && (s.on || c.fault === 'alwaysOn')
  },
}

const lampLike = (watt: number): Device => ({
  init: () => ({ lum: 0 }),
  branches: (c, s) => { const r = rating(String(c.props.U)); return [br('X1', 'X2', !s.dmg && c.fault !== 'open', 'load', watt / (r.v * r.v))] },
  step(c, s, x, dt) {
    const { eff, stress } = ratio(String(c.props.U), x.dv('X1', 'X2'))
    burn(c, s, stress, x, dt, '')
    const target = s.dmg || c.fault === 'open' ? 0 : Math.min(1.3, eff > 0.3 ? eff : 0)
    s.lum += (target - s.lum) * Math.min(1, dt / 0.04)
    if (s.lum < 0.005) s.lum = 0
  },
})

/** 异步电动机：绕组电压分解为正序/负序，按转差率求转矩；方向由相序自然得出。 */
const torque = (s: number) => (Math.abs(s) < 1e-6 ? 0 : 4.8 / (s / 0.18 + 0.18 / s))
const motorCurrentFactor = (slip: number) => Math.max(0.3, 1 / Math.hypot(0.04 / Math.max(Math.abs(slip), 1e-3), 0.155))
const motor = (wind: [string, string][], vr: number, ir: number): Device => ({
  init: () => ({ w: 0, ang: 0, k: 6.2, f: 1, i: 0, lossPhase: false, v1: 0, v2: 0, vw: [0, 0, 0], T: 0 }),
  branches: (c, s) => wind.map(([a, b], k) => br(a, b, !s.dmg && !(c.fault === 'phaseOpen' && k === 1), 'w' + k, ir / vr * s.k)),
  step(c, s, x, dt) {
    const v = wind.map(([a, b]) => x.dv(a, b))
    const seq = (dir: 1 | -1) => {
      let re = 0, im = 0
      v.forEach((p, k) => { const q = -P120[k] * dir, cs = Math.cos(q), sn = Math.sin(q); re += p.re * cs - p.im * sn; im += p.re * sn + p.im * cs })
      return Math.hypot(re, im) / 3 / vr
    }
    s.v1 = seq(1); s.v2 = seq(-1)
    s.vw = v.map(acv)
    // 恒压频比：磁通不变时，转矩只取决于转差转速 f - w
    const f = s.f = x.hz(wind[0][0])
    const T = (s.v1 / f) ** 2 * torque(f - s.w) - (s.v2 / f) ** 2 * torque(f + s.w)
    const TL = (0.12 + 0.88 * s.w * s.w) * Number(c.props.load) + 0.06
    const dir = Math.abs(s.w) > 1e-3 ? Math.sign(s.w) : Math.abs(T) > TL ? Math.sign(T) : 0
    if (dir === 0) s.w = 0
    else { const nw = s.w + dt * (T - dir * TL) / Number(c.props.J ?? 1); s.w = Math.abs(T) < TL && Math.sign(nw) !== dir ? 0 : Math.max(-1.2, Math.min(1.2, nw)) }
    s.ang += s.w * dt * 157
    s.T = T
    const main = Math.max(s.v1, s.v2)
    const slip = f - Math.abs(s.w) * (s.v1 >= s.v2 ? Math.sign(s.w || 1) : -Math.sign(s.w || -1))
    const unb = main > 0.05 ? Math.min(s.v1, s.v2) / main : 0
    s.lossPhase = main > 0.1 && unb > 0.3
    const k = motorCurrentFactor(slip) / f
    s.k = Math.exp(Math.round(Math.log(k) / 0.06) * 0.06) // 量化，减少重复求解
    s.i = Math.max(...wind.map((_, q) => x.i('w' + q)))
    s.heat = (s.heat ?? 0) + dt * ((s.i / ir) ** 2 - (s.heat ?? 0)) / 90
    if (!s.dmg && s.heat > 5) { s.dmg = 'burnt'; x.emit('burn', `${c.tag} 绕组长时间过流烧毁`) }
  },
})

const supply = (phases: string[]): Device => ({
  init: () => ({ power: false, tripped: false }),
  branches: (c, s) => [
    ...phases.map((p, k) => ({ a: p, b: 'N', key: p, g: s.power && c.fault !== 'dead' && c.fault !== `l${k + 1}Open` ? 20 : 0, e: { re: 220 * Math.cos(P120[k]), im: 220 * Math.sin(P120[k]), dc: 0 } })),
    { a: 'N', b: '#', g: 1000, key: 'gnd' }, { a: 'PE', b: '#', g: 1000, key: 'pe' },
  ],
  fast: (_c, _s, x) => Math.max(...phases.map(p => x.i(p))) / 1000,
  trip(_c, s, x) { s.power = false; s.tripped = true; x.emit('trip', '进线侧发生短路，车间上级断路器跳闸，全线停电') },
})

/** 变频器：整流输入，按给定频率输出三相。反转由交换两相输出实现。 */
const VOFF = 0.004
const vfd: Device = {
  init: () => ({ f: 0, rev: false, ref: 0, ok: false, trip: '', lost: 0, oc: 0, rst: false, cmd: 0 }),
  branches(c, s) {
    const on = s.f > VOFF && !s.dmg && !s.trip && c.fault !== 'noOut', A = 220 * s.f
    return [
      ...[['L1', 'L2'], ['L2', 'L3'], ['L3', 'L1']].map(([a, b]) => br(a, b, !s.dmg, a + '-' + b, 2e-4)),
      ...['U', 'V', 'W'].map((t, k) => { const p = P120[s.rev && k ? 3 - k : k]; return { a: t, b: '#', key: t, g: on ? 5 : 0, vary: true, e: { re: Math.round(A * Math.cos(p) * 10) / 10, im: Math.round(A * Math.sin(p) * 10) / 10, dc: 0 } } }),
      ...['FWD', 'REV', 'RST'].map(t => br(t, 'COM', true, t, 1 / 3400)), br('AI', 'ACM', true, 'ai', 1e-5), br('FA', 'FB', !!s.trip, 'FA-FB'),
    ]
  },
  step(c, s, x, dt) {
    const line = [['L1', 'L2'], ['L2', 'L3'], ['L3', 'L1']].map(([a, b]) => acv(x.dv(a, b))), n = line.filter(v => v > 300).length
    if (s.f <= VOFF && acv(x.dv('U', 'V')) > 150 && !s.dmg) { s.dmg = 'burnt'; x.emit('burn', `${c.tag} 输出端 U、V、W 接入了电源，逆变模块烧毁`) }
    s.ok = n > 0 && !s.dmg
    const fail = (m: string) => { if (!s.trip) { s.trip = m; s.f = 0; x.emit('warn', `${c.tag} 故障停机：${m}`) } }
    if (!s.ok) { s.f = 0; s.trip = ''; s.lost = s.oc = 0; s.cmd = 0; return }
    s.lost = n < 3 ? s.lost + dt : 0; if (s.lost > 1) fail('输入缺相')
    const di = (t: string) => Math.abs(x.dv(t, 'COM').dc) > 15, fw = di('FWD'), rv = di('REV'), rst = di('RST')
    if (rst && !s.rst) { s.trip = ''; s.oc = 0 }
    s.rst = rst
    const i = Math.max(x.i('U'), x.i('V'), x.i('W')); s.i = i
    s.oc = i > 60 ? 1 : i > 12 ? s.oc + dt / 2 : Math.max(0, s.oc - dt); if (s.oc >= 1) fail('输出过电流')
    s.ref = c.props.src === 'panel' ? Number(c.props.f0) / 50 : c.fault === 'aiDead' ? 0 : Math.max(0, Math.min(1, x.dv('AI', 'ACM').dc / 10))
    const cmd = s.trip || fw === rv ? 0 : fw ? 1 : -1; s.cmd = cmd
    // 换向前必须先减速到零
    const want = cmd && (s.f <= VOFF || s.rev === cmd < 0) ? s.ref : 0
    if (cmd && s.f <= VOFF) s.rev = cmd < 0
    s.f = want > s.f ? Math.min(want, s.f + dt / Number(c.props.acc)) : Math.max(want, s.f - dt / Number(c.props.dec))
    if (s.f <= VOFF && !want) s.f = 0
  },
}
/** 教学型低速编码器：每转 1 个脉冲，A、B 相差四分之一转 */
const encoder: Device = {
  init: () => ({ a: false, b: false, ok: false }),
  branches: (_c, s) => [br('24V', '0V', true, 'supply', 0.001), br('24V', 'A', s.ok && s.a, 'A', 2), br('24V', 'B', s.ok && s.b, 'B', 2)],
  step(c, s, x) {
    s.ok = x.dv('24V', '0V').dc > 17
    const m = x.other(String(c.props.motor)), t = ((((m?.st.ang ?? 0) / (2 * Math.PI)) % 1) + 1) % 1
    const drop = c.fault === 'noise' && Math.floor(Math.abs(m?.st.ang ?? 0) / (2 * Math.PI)) % 3 === 0
    s.a = c.fault !== 'noSignal' && !drop && t < 0.5; s.b = c.fault !== 'noSignal' && !drop && t >= 0.25 && t < 0.75
  },
}

export const DEVICES: Record<string, Device> = {
  vfd,
  encoder,
  power3: supply(['L1', 'L2', 'L3']),
  power1: supply(['L']),
  psu24: {
    init: () => ({ ok: false, off: 0 }),
    branches: (c, s) => [br('L', 'N', !s.dmg, 'in', 1 / 2500), { a: '+V', b: '-V', key: 'out', g: s.ok && c.fault !== 'noOut' && !s.dmg ? 10 : 0, e: { re: 0, im: 0, dc: 24 } }],
    step(c, s, x, dt) {
      const v = acv(x.dv('L', 'N'))
      burn(c, s, v / 220, x, dt, '')
      if (s.off > 0) s.off -= dt
      else if (s.ok && x.i('out') > 7.5) { s.off = 1; s.ok = false; x.emit('warn', `${c.tag} 输出过流，进入打嗝保护`); return }
      s.ok = v > 85 && s.off <= 0 && !s.dmg
    },
  },
  qf3: breaker([['1', '2'], ['3', '4'], ['5', '6']], 12),
  qf1: breaker([['1', '2']], 8),
  fuse: {
    init: () => ({ th: 0 }),
    branches: (c, s) => [br('1', '2', !s.dmg && c.fault !== 'blown')],
    fast: (c, _s, x) => x.i('1-2') / (8 * Number(c.props.In)),
    trip(c, s, x) { s.dmg = 'blown'; x.emit('blow', `${c.tag} 熔体熔断`) },
    step(c, s, x, dt) { if (thermalAcc(s, x.i('1-2'), Number(c.props.In), 4, dt) > 2.5 && !s.dmg) this.trip!(c, s, x) },
  },
  contactor: {
    init: c => ({ pos: c.fault === 'welded' ? 1 : 0, want: false, coil: 0, heat: 0 }),
    branches(c, s) {
      const main = c.fault === 'welded' || isMade(s), no = isMade(s), nc = !isOpen(s)
      return [coilBranch(c, s), br('L1', 'T1', main), br('L2', 'T2', main && c.fault !== 'mainOpen'), br('L3', 'T3', main),
        br('13', '14', no && c.fault !== 'auxNO'), br('43', '44', no), br('21', '22', nc && c.fault !== 'auxNC'), br('31', '32', nc)]
    },
    step(c, s, x, dt) {
      // 对方衔铁先动，本侧就被联锁杆顶住；对方熔焊不释放时同样顶住
      const held = x.rivals().some(r => r.pos > 0.2 && r.pos >= s.pos)
      coilStep(c, s, x, dt, '', held)
      const jam = held && s.coil > 0.8
      if (jam && !s.jam) x.emit('info', `${c.tag} 线圈得电，但被机械联锁顶住，不能吸合`)
      s.jam = jam
      s.jamT = jam && String(c.props.coil).startsWith('AC') ? (s.jamT ?? 0) + dt : 0
      if (s.jamT > 15 && !s.dmg) { s.dmg = 'burnt'; x.emit('burn', `${c.tag} 线圈长时间被机械联锁顶住，过流烧毁`) }
    },
  },
  mlock: { init: () => ({}), branches: () => [], step(c, s, x) { const [a, b] = x.sides(); s.a = a?.tag; s.b = b?.tag; s.on = !!a && !!b && c.fault !== 'broken' } },
  rail: { init: () => ({}), branches: () => [] },
  relay: {
    init: () => ({ pos: 0, want: false, coil: 0, heat: 0 }),
    branches: (c, s) => [coilBranch(c, s), br('11', '12', !isOpen(s) && c.fault !== 'auxNC'), br('11', '14', isMade(s) && c.fault !== 'auxNO'), br('21', '22', !isOpen(s)), br('21', '24', isMade(s))],
    step: (c, s, x, dt) => coilStep(c, s, x, dt, ''),
  },
  timer: {
    init: () => ({ pos: 0, want: false, coil: 0, heat: 0, et: 0, q: false }),
    branches: (c, s) => [coilBranch(c, s), br('15', '16', !s.q), br('15', '18', s.q)],
    step(c, s, x, dt) {
      const { eff, stress } = ratio(String(c.props.coil), x.dv('A1', 'A2'))
      burn(c, s, stress, x, dt, '')
      s.want = !s.dmg && c.fault !== 'coilOpen' && eff > (s.want ? 0.5 : 0.8)
      s.et = s.want ? Math.min(Number(c.props.T), s.et + dt) : 0
      const q = s.want && s.et >= Number(c.props.T) - 1e-9 && c.fault !== 'stuck'
      if (q !== s.q) x.emit(q ? 'pull' : 'drop', `${c.tag} ${q ? '延时到，触点切换' : '复位'}`)
      s.q = q
    },
  },
  thermal: {
    init: c => ({ th: 0, tripped: !!c.props.preTripped }),
    branches: (c, s) => [br('L1', 'T1', true), br('L2', 'T2', true), br('L3', 'T3', true), br('95', '96', !s.tripped && c.fault !== 'ncOpen'), br('97', '98', s.tripped)],
    step(c, s, x, dt) {
      const i = Math.max(x.i('L1-T1'), x.i('L2-T2'), x.i('L3-T3'))
      s.i = i
      if (thermalAcc(s, i, Number(c.props.Iset), 60, dt) > 1.35 && !s.tripped) { s.tripped = true; x.emit('trip', `${c.tag} 过载动作，95-96 断开`) }
    },
  },
  btnNO: button(true, false),
  btnNC: button(false, true),
  btnDual: button(true, true),
  estop: button(false, true),
  selector: button(true, true),
  limit: {
    init: () => ({ on: false }),
    branches: (c, s) => [br('11', '12', !s.on), br('13', '14', c.fault === 'stuckClosed' || s.on && c.fault !== 'stuckOpen')],
  },
  prox: sensor,
  photo: sensor,
  lamp: lampLike(4),
  buzzer: lampLike(3),
  motor3: motor([['U', '*'], ['V', '*'], ['W', '*']], 220, 3.7),
  motor6: motor([['U1', 'U2'], ['V1', 'V2'], ['W1', 'W2']], 380, 8.9),
  dcmotor: {
    init: () => ({ w: 0, ang: 0, heat: 0 }),
    branches: (c, s) => [br('+', '-', !s.dmg && c.fault !== 'open', 'load', 2 / 24)],
    step(c, s, x, dt) {
      const v = x.dv('+', '-')
      burn(c, s, Math.hypot(acv(v), v.dc) / 24, x, dt, '')
      const target = s.dmg || c.fault === 'open' ? 0 : v.dc / 24
      s.w += (target - s.w) * Math.min(1, dt / 0.35)
      if (Math.abs(s.w) < 0.002) s.w = 0
      s.ang += s.w * dt * 314
    },
  },
  valve: {
    init: () => ({ on: false, heat: 0 }),
    branches: (c, s) => [br('1', '2', !s.dmg && c.fault !== 'coilOpen', 'coil', 4.8 / 576)],
    step(c, s, x, dt) {
      const v = x.dv('1', '2')
      burn(c, s, Math.hypot(acv(v), v.dc) / 24, x, dt, '线圈')
      const on = !s.dmg && c.fault !== 'coilOpen' && Math.abs(v.dc) / 24 > (s.on ? 0.4 : 0.8)
      if (on !== s.on) x.emit(on ? 'pull' : 'drop', `${c.tag} ${on ? '得电' : '失电'}`)
      s.on = on
      s.open = on && c.fault !== 'stuck'
    },
  },
  cylinder: {
    init: () => ({ pos: 0 }),
    branches: (_c, s) => [br('1', '2', s.pos < 0.03), br('3', '4', s.pos > 0.97)],
    step(c, s, x, dt) {
      const v = x.other(String(c.props.valve))
      const target = v?.comp.type === 'valve' && v.st.open ? 1 : 0
      const speed = c.fault === 'stuck' ? (s.pos < 0.4 ? 1 : 0) : 1
      s.pos = Math.min(1, Math.max(0, s.pos + Math.sign(target - s.pos) * Math.min(Math.abs(target - s.pos), speed * dt / 0.9)))
    },
  },
  plc: {
    init: () => ({ ok: false, off: 0, run: false, sw: 'run', err: false, I: 0, Q: 0, rt: new PlcRuntime(), step: 0, prog: null }),
    branches: (c, s) => [
      br('L', 'N', !s.dmg, 'in', 1 / 4000), { a: '24V', b: '0V', key: 'out', g: s.ok ? 10 : 0, e: { re: 0, im: 0, dc: 24 } },
      ...PLC_DI.map(t => br(t, '1M', true, t, 1 / 3400)),
      ...PLC_DO.map((t, i) => br(i < 8 ? '1L' : '2L', t, i === 0 && c.fault === 'doStuck' || !!(s.Q >> i & 1) && !(i === 0 && c.fault === 'doDead'), t)),
    ],
    step(c, s, x, dt) {
      const v = acv(x.dv('L', 'N')), rt: PlcRuntime = s.rt
      burn(c, s, v / 220, x, dt, '')
      if (s.off > 0) s.off -= dt
      else if (s.ok && x.i('out') > 1.5) { s.off = 1; s.ok = false; x.emit('warn', `${c.tag} 的 24V 传感器电源过流保护`); return }
      const was = s.ok
      s.ok = v > 85 && s.off <= 0 && !s.dmg
      const p = c.program ?? (s.empty ??= emptyProgram())
      if (s.prog !== p) { s.prog = p; s.err = checkProgram(p).some(d => d.level === 'error') }
      if (s.ok && !was) { const f = rt.force; s.rt = new PlcRuntime(); s.rt.force = f } // 上电：数据区清零
      const go = s.ok && !s.err && (s.sw === 'run' || s.step > 0)
      if (go) {
        const ems = x.all('plcext').filter(q => hostOf(q.comp, x)?.comp.id === c.id)
        const input = (a: string) => {
          const y = +a[1]
          if (y < 2) return PLC_DI.includes(a) && !(a === 'I0.0' && c.fault === 'diDead') && Math.abs(x.dv(a, '1M').dc) > 15
          const e = ems.find(q => Number(q.comp.props.byte) === y && q.comp.fault !== 'bus'); return !!e && !!(e.st.I >> +a[3] & 1)
        }
        s.rt.scan(p, input, s.sw === 'run' ? dt * 1000 : 100, (tag: string) => { const o = x.other(tag); return o?.comp.type === 'plc' && o.st.ok ? o.st.rt : undefined })
        if (s.step > 0) s.step--
      } else if (!s.ok || s.err || s.sw === 'stop') s.rt.stop()
      s.run = s.ok && !s.err && s.sw === 'run'
      s.I = s.ok ? s.rt.mem.I[0] | s.rt.mem.I[1] << 8 : 0 // 断电后输入指示灯也要灭
      s.Q = s.rt.mem.Q[0] | s.rt.mem.Q[1] << 8
    },
  },
  plcext: {
    init: () => ({ I: 0, Q: 0, ok: false }),
    branches: (_c, s) => [...Array(8)].flatMap((_, i) => [br('DI' + i, '2M', true, 'DI' + i, 1 / 3400), br('3L', 'DQ' + i, !!(s.Q >> i & 1), 'DQ' + i)]),
    step(c, s, x) {
      const p = hostOf(c, x)
      s.ok = !!p?.st.ok && c.fault !== 'bus'
      let v = 0
      if (s.ok) for (let i = 0; i < 8; i++) if (Math.abs(x.dv('DI' + i, '2M').dc) > 15) v |= 1 << i
      s.I = v; s.Q = s.ok ? p!.st.rt.mem.Q[Number(c.props.byte)] : 0
    },
  },
  plcai: {
    init: () => ({ ok: false, ai: [0, 0, 0, 0], aq: [0, 0] }),
    branches: (_c, s) => [...[0, 1, 2, 3].map(i => br('AI' + i, 'M', true, 'AI' + i, 1e-5)), ...[0, 1].map(i => ({ a: 'AQ' + i, b: 'MA', key: 'AQ' + i, g: s.ok ? 0.5 : 0, vary: true, e: { re: 0, im: 0, dc: s.aq[i] / 2764.8 } }))],
    step(c, s, x, dt) {
      for (let i = 0; i < 4; i++) { const v = x.dv('AI' + i, 'M'); burn(c, s, Math.hypot(acv(v), v.dc) / 30, x, dt, '输入通道'); s.ai[i] = s.dmg || (i === 0 && c.fault === 'ai0') ? 0 : Math.round(Math.max(0, Math.min(10, v.dc)) * 2764.8) }
      const p = hostOf(c, x), rt: PlcRuntime | undefined = p?.st.rt
      s.ok = !!p?.st.ok && c.fault !== 'bus' && !s.dmg
      for (let i = 0; i < 4 && rt; i++) rt.A.AI[i] = s.ok ? s.ai[i] : 0
      s.aq = [0, 1].map(i => (s.ok && rt ? rt.A.AQ[i] : 0))
    },
  },
  hmi: {
    init: () => ({ pw: 0, ok: false, page: 0, pop: 0, user: '', idle: 0, dn: {}, n: 0, q: [], al: [], act: {}, tr: {}, an: {}, ts: 0 }),
    branches: (_c, s) => [br('24V', '0V', !s.dmg, 'in', 0.3 / 24)],
    step(c, s, x, dt) {
      const v = x.dv('24V', '0V')
      burn(c, s, Math.hypot(acv(v), v.dc) / 24, x, dt, '电源板')
      s.pw = v.dc > 17 && !s.dmg && c.fault !== 'dead' ? Math.min(1, s.pw + dt / 0.2) : 0
      if (!s.pw) { s.page = s.pop = s.idle = 0; s.user = ''; s.dn = {} } // 断电重启后回到开机画面，并注销用户
      if (s.user && c.hmi?.out && (s.idle += dt) >= c.hmi.out) s.user = ''
      const p = x.other(String(c.props.plc))
      s.ok = s.pw >= 1 && p?.comp.type === 'plc' && p.st.ok && c.fault !== 'comm'
      s.rt = s.ok ? p!.st.rt : undefined
      if (!s.ok) { s.q.length = 0; return }
      hmiStep(c.hmi, s, p!.st.rt, x.t, dt)
      s.n = Math.floor(x.t * 10) // 画面每 0.1 秒刷新
    },
  },
  ...MACHINE_DEVICES,
  terminal: {
    init: () => ({}),
    branches: c => [br('1', '2', true), br('2', '3', c.fault !== 'open'), br('2', '4', true)],
  },
}
