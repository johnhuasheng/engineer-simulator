import type { Ctx, Device } from './devices'
import type { Branch, Comp, DeviceState } from './types'

/**
 * 机构模型：位置、物料由电动机转速和电磁阀状态逐步积分得到，传感器再由位置算出。
 * 传感器与线圈都是真实支路，接线错误就没有信号或不动作。
 */
const on = (a: string, b: string, closed: boolean, g: number, key = a + '-' + b): Branch => ({ a, b, key, g: closed ? g : 0 })
const outs = (o: Record<string, boolean>) => [on('24V', '0V', true, 0.002, 'supply'), ...Object.entries(o).map(([t, v]) => on('24V', t, v, 2))]
const coils = (n: number) => Array.from({ length: n }, (_, i) => on('Y' + (i + 1), '0V', true, 4.8 / 576))
const lag = (v: number, to: number, d: number) => v + Math.sign(to - v) * Math.min(Math.abs(to - v), d)
function readCoils(c: Comp, s: DeviceState, x: Ctx, names: string[]) {
  names.forEach((n, i) => {
    const v = Math.abs(x.dv('Y' + (i + 1), '0V').dc), q = v > (s.Y[i] ? 10 : 18)
    if (q !== s.Y[i]) { s.Y[i] = q; x.emit(q ? 'pull' : 'drop', `${c.tag} ${n}电磁阀${q ? '得电' : '失电'}`) }
  })
}
function crash(c: Comp, s: DeviceState, x: Ctx, msg: string) { if (!s.dmg) { s.dmg = 'crash'; x.emit('crash', `${c.tag} ${msg}`) } }
/** 被拖动设备的转速；机械负载使停机更快 */
function drive(c: Comp, x: Ctx, dt: number, brake: number) {
  const m = x.other(String(c.props.motor))
  if (!m || !m.comp.type.startsWith('motor') || c.fault === 'slip') return 0
  if (m.st.i < 0.3 && m.st.w) { m.st.w *= Math.max(0, 1 - dt * brake); if (Math.abs(m.st.w) < 0.01) m.st.w = 0 }
  return m.st.w as number
}
/** 可复现的伪随机序列，使同一工程每次运行一致 */
const rnd = (s: DeviceState) => (s.seed = (s.seed * 1103515245 + 12345) % 2147483648) / 2147483648

export const ARM_Y = ['下降', '上升', '右移', '左移', '夹紧']
export const KINDS = ['金属', '白色', '黑色']
export const SORT = { len: 2.6, p1: 1, p2: 1.8 }
export const MACHINE_DEVICES: Record<string, Device> = {
  conveyor: {
    init: () => ({ items: [], gap: 0.3, seed: 7, id: 0, eye: 0, n: 0, box: 0, idle: 0, cartons: [], run: 0, v: 0 }),
    branches: (c, s) => outs({ S1: s.eye > 0 && c.fault !== 'noSignal' }),
    step(c, s, x, dt) {
      s.v = 0.4 * drive(c, x, dt, 5)
      const d = s.v * dt
      s.run += d; s.eye = Math.max(0, s.eye - dt)
      if (d > 0) { s.gap -= d; if (s.gap <= 0) { s.items.push({ id: ++s.id, p: 0 }); s.gap = 0.5 + rnd(s) * 0.25 } }
      for (const i of s.items) i.p = Math.max(0, i.p + d)
      if (s.items[0]?.p >= 2) { s.items.shift(); s.eye = 0.2; s.n++; s.box++ }
      // 停带 2.5 秒以上视为工人换走一只料箱
      s.idle = Math.abs(s.v) < 0.01 && s.box > 0 ? s.idle + dt : 0
      if (s.idle > 2.5) { s.cartons.push(s.box); s.box = 0; s.idle = 0 }
    },
  },
  sorter: {
    init: () => ({ items: [], gap: 0.1, seed: 42, id: 0, Y: [false, false], a: [0, 0], bins: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], n: 0, run: 0, v: 0, S: [false, false, false, false] }),
    branches: (c, s) => [...outs({ S1: s.S[0], S2: s.S[1] && c.fault !== 'noSignal', S3: s.S[2], S4: s.S[3] }), ...coils(2)],
    step(c, s, x, dt) {
      readCoils(c, s, x, ['推杆 1 ', '推杆 2 '])
      s.v = 0.3 * drive(c, x, dt, 5)
      const d = s.v * dt
      s.run += d
      if (d > 0) { s.gap -= d; if (s.gap <= 0) { const k = Math.floor(rnd(s) * 3); s.items.push({ id: ++s.id, p: 0, k, side: 0, bin: -1 }); s.gap = 0.65 + rnd(s) * 0.3 } }
      for (const j of [0, 1]) {
        const at = j ? SORT.p2 : SORT.p1, old = s.a[j]
        s.a[j] = lag(old, s.Y[j] && !(j === 0 && c.fault === 'stuck') ? 1 : 0, dt / 0.25)
        for (const i of s.items) if (i.bin < 0 && Math.abs(i.p - at) < 0.13 && s.a[j] > 0.25 && s.a[j] > old) { i.bin = j; s.bins[j][i.k]++; s.n++ }
      }
      for (const i of s.items) {
        if (i.bin >= 0) { i.side = Math.min(1, i.side + dt / 0.3); continue }
        const next = i.p + d, wall = [SORT.p1, SORT.p2].find((q, j) => s.a[j] > 0.3 && i.p < q - 0.13 && next >= q - 0.13)
        if (wall === undefined) i.p = Math.max(0, next) // 推杆伸出时挡住后面的工件
        if (i.p >= SORT.len) { i.bin = 2; s.bins[2][i.k]++; s.n++ }
      }
      s.items = s.items.filter((i: any) => i.bin < 0 || i.side < 1)
      const see = (at: number, k?: number) => s.items.some((i: any) => i.bin < 0 && Math.abs(i.p - at) < 0.06 && (k === undefined || i.k === k))
      s.S = [see(0.3), see(SORT.p1, 0), see(SORT.p2, 1), see(SORT.len - 0.1)]
    },
  },
  tank: {
    init: () => ({ lv: 0.12, in: 0, out: 0, over: false }),
    branches: (c, s) => [...outs({ LL: s.lv > 0.25, LH: s.lv > 0.85 && c.fault !== 'lhDead', HH: s.lv > 0.95 }),
      { a: 'LT', b: '0V', key: 'LT', vary: true, g: s.pw && c.fault !== 'ltDead' ? 0.02 : 0, e: { re: 0, im: 0, dc: Math.round(s.lv * 500) / 50 } }],
    step(c, s, x, dt) {
      s.pw = x.dv('24V', '0V').dc > 17
      s.in = Math.max(0, drive(c, x, dt, 2)) * 0.07
      s.out = s.lv > 0.001 ? 0.05 * Number(c.props.use) / 100 * Math.sqrt(Math.max(0.05, s.lv)) : 0
      s.lv = Math.max(0, Math.min(1, s.lv + (s.in - s.out) * dt))
      if (s.lv >= 1 && !s.over) { s.over = true; x.emit('crash', `${c.tag} 水箱溢流`) }
      if (s.lv < 0.97) s.over = false
    },
  },
  arm: {
    init: () => ({ x: 0, y: 0, g: 0, part: false, a: true, b: false, ta: 0, tb: 0, n: 0, Y: [false, false, false, false, false] }),
    branches: (c, s) => [...outs({ S1: s.y < 0.02, S2: s.y > 0.98, S3: s.x < 0.02, S4: s.x > 0.98, S5: s.part && s.g > 0.9 && c.fault !== 'noGrip', S6: s.a }), ...coils(5)],
    step(c, s, x, dt) {
      readCoils(c, s, x, ARM_Y)
      const [dn, up, rt, lf, cl] = s.Y as boolean[]
      if (!s.dmg) {
        const vy = (dn ? 1 : 0) - (up ? 1 : 0), vx = (rt ? 1 : 0) - (lf ? 1 : 0)
        if (!(c.fault === 'stuckY' && s.y > 0.4 && vy > 0)) s.y = Math.min(1, Math.max(0, s.y + vy * dt / 1))
        const nx = Math.min(1, Math.max(0, s.x + vx * dt / 1.6))
        if (nx !== s.x && s.y > 0.25) crash(c, s, x, '手臂未升起就左右移动，撞上工装')
        else if (!(c.fault === 'stuckX' && s.x > 0.45 && s.x < 0.6 && vx > 0)) s.x = nx
      }
      s.g = lag(s.g, cl ? 1 : 0, dt / 0.35)
      const low = s.y > 0.95, L = s.x < 0.03, R = s.x > 0.97
      if (!s.part && cl && s.g > 0.85 && low) { if (L && s.a) { s.part = true; s.a = false } else if (R && s.b) { s.part = true; s.b = false } }
      if (s.part && s.g < 0.6) {
        s.part = false
        if (low && L) s.a = true
        else if (low && R && !s.b) { s.b = true; s.n++ }
        else x.emit('crash', `${c.tag} ${low && R ? '放料位已有工件，发生碰撞' : '气爪在空中松开，工件掉落'}`)
      }
      // 上料：取料位空、手爪也空，2 秒后补一个；放料位工件在手臂离开 1.5 秒后运走
      s.ta = !s.a && !s.part && s.y < 0.3 ? s.ta + dt : 0; if (s.ta > 2) { s.a = true; s.ta = 0 }
      s.tb = s.b && (s.y < 0.3 || s.x < 0.9) ? s.tb + dt : 0; if (s.tb > 1.5) { s.b = false; s.tb = 0 }
    },
  },
  lift: {
    init: () => ({ pos: 0, door: 0, v: 0, Y: [false] }),
    branches: (c, s) => { const f = (n: number) => Math.abs(s.pos - n) < 0.06; return [...outs({ S1: f(0), S2: f(1) && c.fault !== 's2Dead', S3: f(2), S4: f(3), DK: s.door > 0.97, DG: s.door < 0.03 }), ...coils(1)] },
    step(c, s, x, dt) {
      readCoils(c, s, x, ['开门'])
      const w = drive(c, x, dt, 14)
      s.v = s.dmg ? 0 : 0.5 * w
      s.pos = Math.max(-0.2, Math.min(3.2, s.pos + s.v * dt))
      if (c.fault !== 'doorStuck') s.door = lag(s.door, s.Y[0] ? 1 : 0, dt / 1.2)
      if (s.door > 0.1 && Math.abs(w) > 0.15) crash(c, s, x, '没有关好门就走车，安全钳动作')
      if (s.door > 0.1 && Math.abs(s.pos - Math.round(s.pos)) > 0.12) crash(c, s, x, '轿厢不在平层位置就开门，安全钳动作')
      if (s.pos > 3.15 || s.pos < -0.15) crash(c, s, x, s.pos > 0 ? '冲顶，安全钳动作' : '蹲底，安全钳动作')
    },
  },
  water: {
    init: () => ({ p: 0, q: 0, pw: false }),
    branches: (c, s) => [...outs({ PH: s.p > 0.6 }), { a: 'PT', b: '0V', key: 'PT', vary: true, g: s.pw && c.fault !== 'ptDead' ? 0.02 : 0, e: { re: 0, im: 0, dc: Math.round(s.p * 1000) / 100 } }],
    step(c, s, x, dt) {
      s.pw = x.dv('24V', '0V').dc > 17
      // 离心泵：扬程与转速平方成正比；用水阀按开度泄压
      const w = Math.max(0, drive(c, x, dt, 3)), head = 0.8 * w * w, use = 0.05 + 0.85 * Number(c.props.use) / 100
      s.in = head > s.p ? Math.sqrt(head - s.p) : 0; s.q = use * Math.sqrt(Math.max(0, s.p))
      s.p = Math.max(0, s.p + (s.in - s.q) * dt * 0.6); if (s.p < 0.0005) s.p = 0
    },
  },
  cell: {
    init: () => ({ tab: [{ d: 0, f: false }, null, null, null], rot: 0, turn: false, load: 0, d: 0, sp: 0, p: 0, gate: 0, seed: 11, good: 0, bad: 0, wrong: 0, angle: 0, Y: [false, false, false, false, false] }),
    branches: (c, s) => { const at = !s.turn; return [...outs({ S1: at && !!s.tab[0], S2: at, S3: s.d < 0.02, S4: s.d > 0.98, S5: at && !!s.tab[2] && s.tab[2].d > 0.97 && !s.tab[2].f && c.fault !== 's5Dead', S6: at && !!s.tab[3], S7: s.p > 0.97, S8: s.p < 0.03 }), ...coils(5)] },
    step(c, s, x, dt) {
      const old = s.Y[0]; readCoils(c, s, x, ['转盘', '进给', '主轴', '卸料', '废品门'])
      if (s.dmg) return
      if (s.Y[0] && !old && !s.turn) { s.turn = true; s.rot = 0 }
      if (s.turn) {
        if (s.d > 0.05 || s.p > 0.05) return crash(c, s, x, s.d > 0.05 ? '钻头没有升起就转动转盘' : '推杆没有缩回就转动转盘')
        s.rot += dt / 1.2
        if (s.rot >= 1) { s.tab = [s.tab[3], s.tab[0], s.tab[1], s.tab[2]]; s.turn = false; s.rot = 0; s.angle++; s.load = 0 }
      } else if (!s.tab[0]) { s.load += dt; if (s.load > 0.8) s.tab[0] = { d: 0, f: rnd(s) < 0.25 } }
      s.sp = lag(s.sp, s.Y[2] ? 1 : 0, dt / 0.4)
      s.d = c.fault === 'drillStuck' && s.d > 0.5 && s.Y[1] ? s.d : lag(s.d, s.Y[1] ? 1 : 0, dt / (s.Y[1] ? 1.5 : 0.7))
      const w = s.tab[1]; if (w && !s.turn && s.d > 0.3) { if (s.sp < 0.6 && s.d > w.d) crash(c, s, x, '主轴没有转动就进给，钻头折断'); w.d = Math.max(w.d, s.d) }
      s.gate = lag(s.gate, s.Y[4] ? 1 : 0, dt / 0.25)
      s.p = lag(s.p, s.Y[3] ? 1 : 0, dt / 0.6)
      const u = s.tab[3]; if (u && !s.turn && s.p > 0.9) { const ok = u.d > 0.97 && !u.f, rej = s.gate > 0.6; s.tab[3] = null; if (rej) s.bad++; else s.good++; if (ok === rej) s.wrong++ }
    },
  },
  stacker: {
    init: () => ({ x: 0, z: 0, f: 0, load: false, slots: Array.from({ length: 4 }, () => [false, false, false]), inb: true, out: 0, wait: 0, done: false, nIn: 0, nOut: 0, Y: [false, false, false, false, false] }),
    branches: (c, s) => { const al = (v: number) => Math.abs(v - Math.round(v)) < 0.06; return [...outs({ X0: s.x < 0.06, XP: al(s.x) && c.fault !== 'xpDead', Z0: s.z < 0.06, ZP: al(s.z), FI: s.f < 0.03, FO: s.f > 0.97, LD: s.load, IN: s.inb }), ...coils(5)] },
    step(c, s, x, dt) {
      readCoils(c, s, x, ['右行', '左行', '上升', '下降', '伸叉'])
      if (s.dmg) return
      const vx = (s.Y[0] ? 1 : 0) - (s.Y[1] ? 1 : 0), vz = (s.Y[2] ? 1 : 0) - (s.Y[3] ? 1 : 0), nx = Math.max(0, Math.min(4.1, s.x + vx * dt * 0.8)), nz = Math.max(0, Math.min(2.1, s.z + vz * dt * 0.8))
      if ((nx !== s.x || nz !== s.z) && s.f > 0.05) return crash(c, s, x, '货叉没有收回就行走')
      s.x = nx; s.z = nz
      s.f = c.fault === 'forkStuck' && s.f > 0.5 && s.Y[4] ? s.f : lag(s.f, s.Y[4] ? 1 : 0, dt / 0.8)
      if (s.f < 0.1) s.done = false
      const col = Math.round(s.x), lv = Math.round(s.z)
      if (s.f > 0.1 && (Math.abs(s.x - col) > 0.1 || Math.abs(s.z - lv) > 0.1)) return crash(c, s, x, '没有对准货位就伸叉')
      if (s.f > 0.97 && !s.done) {
        s.done = true
        if (!col) { if (lv) x.emit('warn', `${c.tag} 出入库台只在最低层`); else if (s.load) { if (s.out > 0) return crash(c, s, x, '出库台上还有货'); s.load = false; s.out = 2; s.nOut++ } else if (s.inb) { s.load = true; s.inb = false } }
        else if (s.load) { if (s.slots[col - 1][lv]) return crash(c, s, x, `第 ${col} 列第 ${lv + 1} 层已有货`); s.slots[col - 1][lv] = true; s.load = false; s.nIn++ }
        else if (s.slots[col - 1][lv]) { s.slots[col - 1][lv] = false; s.load = true } else x.emit('warn', `${c.tag} 第 ${col} 列第 ${lv + 1} 层是空的`)
      }
      if (s.out > 0) s.out = Math.max(0, s.out - dt)
      s.wait = s.inb ? 0 : s.wait + dt; if (s.wait > 3) s.inb = true
    },
  },
}
