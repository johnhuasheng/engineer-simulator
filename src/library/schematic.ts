import { PLC_DI, PLC_DO } from '../engine/catalog'
import type { CircuitDoc, Comp } from '../engine/types'
import { splitRef } from '../engine/types'
import { wireNets } from '../engine/sim'
import type { Pt } from './geometry'

/** 原理图视图：元件拆成线圈、主触点、辅助触点等独立符号，与控制柜共享同一份连接数据。 */
export type Dir = 'up' | 'down'
export interface Part {
  key: string
  kind: string
  /** 对应仿真支路 key，用来显示通断 */
  br: string[]
  terms: Record<string, [number, number, Dir]>
  box: [number, number, number, number]
  zone: 'src' | 'prot3' | 'km3' | 'fr3' | 'mot' | 'A' | 'B' | 'C' | 'E'
  sub?: string
}
export const G = 20
const v2 = (key: string, kind: string, a: string, b: string, zone: Part['zone'], br = a + '-' + b): Part => ({ key, kind, br: [br], terms: { [a]: [0, 0, 'up'], [b]: [0, 60, 'down'] }, box: [-20, 0, 20, 60], zone })
const v3 = (key: string, kind: string, a: string[], b: string[], zone: Part['zone']): Part => ({ key, kind, br: a.map((t, i) => t + '-' + b[i]), terms: Object.fromEntries([...a.map((t, i) => [t, [i * 40, 0, 'up']]), ...b.map((t, i) => [t, [i * 40, 60, 'down']])]), box: [-20, 0, 100, 60], zone })
const tops = (key: string, kind: string, ts: string[], h: number, zone: Part['zone'], dir: Dir = 'up'): Part => ({ key, kind, br: [], terms: Object.fromEntries(ts.map((t, i) => [t, [i * 40, dir === 'up' ? 0 : h, dir]])), box: [-20, 0, ts.length * 40 - 20, h], zone })
const change = (key: string, c: string, nc: string, no: string): Part => ({ key, kind: 'change', br: [c + '-' + nc, c + '-' + no], terms: { [c]: [0, 0, 'up'], [nc]: [-20, 60, 'down'], [no]: [20, 60, 'down'] }, box: [-40, 0, 40, 60], zone: 'C' })
/** 模块与机构：矩形框加端子 */
const box = (a: string[], b: string[], min = 0): Part => ({ key: 'm', kind: 'box', br: [], terms: { ...Object.fromEntries(a.map((t, i) => [t, [i * 40, 0, 'up']])), ...Object.fromEntries(b.map((t, i) => [t, [i * 40, 100, 'down']])) } as Part['terms'], box: [-20, 0, Math.max(min, a.length * 40, b.length * 40) - 20, 100], zone: 'A' })
const L = ['L1', 'L2', 'L3'], TT = ['T1', 'T2', 'T3']

export const PARTS: Record<string, Part[]> = {
  power3: [tops('m', 'source', ['L1', 'L2', 'L3', 'N', 'PE'], 40, 'src', 'down')],
  power1: [tops('m', 'source', ['L', 'N', 'PE'], 40, 'src', 'down')],
  psu24: [{ key: 'm', kind: 'psu', br: [], terms: { L: [0, 0, 'up'], N: [40, 0, 'up'], PE: [80, 0, 'up'], '+V': [0, 80, 'down'], '-V': [80, 80, 'down'] }, box: [-20, 0, 100, 80], zone: 'prot3' }],
  qf3: [v3('m', 'qf', ['1', '3', '5'], ['2', '4', '6'], 'prot3')],
  qf1: [v2('m', 'qf', '1', '2', 'A')],
  fuse: [v2('m', 'fuse', '1', '2', 'A')],
  contactor: [v3('main', 'main', L, TT, 'km3'), v2('coil', 'coil', 'A1', 'A2', 'E', 'coil'), v2('a13', 'no', '13', '14', 'C'), v2('a21', 'nc', '21', '22', 'C'), v2('a31', 'nc', '31', '32', 'C'), v2('a43', 'no', '43', '44', 'C')],
  mlock: [{ key: 'm', kind: 'mlock', br: [], terms: {}, box: [-20, 0, 100, 60], zone: 'E' }],
  rail: [], // 导轨不参与电路，原理图上不画
  relay: [v2('coil', 'coil', 'A1', 'A2', 'E', 'coil'), change('c1', '11', '12', '14'), change('c2', '21', '22', '24')],
  timer: [v2('coil', 'coilT', 'A1', 'A2', 'E', 'coil'), { ...change('c', '15', '16', '18'), sub: 'T' }],
  thermal: [v3('main', 'heat', L, TT, 'fr3'), v2('nc', 'ncF', '95', '96', 'A'), v2('no', 'noF', '97', '98', 'A')],
  plc: [{ key: 'm', kind: 'plc', br: [], terms: { ...Object.fromEntries(['L', 'N', 'PE', '24V', '0V', '1M', ...PLC_DI].map((t, i) => [t, [i * 40, 0, 'up']])), ...Object.fromEntries(['1L', ...PLC_DO.slice(0, 8), '2L', 'Q1.0', 'Q1.1'].map((t, i) => [t, [i * 40, 100, 'down']])) } as Part['terms'], box: [-20, 0, 780, 100], zone: 'A' }],
  plcext: [{ key: 'm', kind: 'plc', br: [], terms: { ...Object.fromEntries(['2M', ...[...Array(8)].map((_, i) => 'DI' + i)].map((t, i) => [t, [i * 40, 0, 'up']])), ...Object.fromEntries(['3L', ...[...Array(8)].map((_, i) => 'DQ' + i)].map((t, i) => [t, [i * 40, 100, 'down']])) } as Part['terms'], box: [-20, 0, 340, 100], zone: 'A' }],
  plcai: [box(['M', 'AI0', 'AI1', 'AI2', 'AI3'], ['MA', 'AQ0', 'AQ1'])],
  vfd: [box(['L1', 'L2', 'L3', 'PE', 'COM', 'FWD', 'REV', 'RST'], ['U', 'V', 'W', 'ACM', 'AI', 'FA', 'FB'])],
  encoder: [box(['24V', 'A', 'B'], ['0V'])],
  water: [box(['24V', 'PT', 'PH'], ['0V'])],
  cell: [box(['24V', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'], ['0V', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'])],
  stacker: [box(['24V', 'X0', 'XP', 'Z0', 'ZP', 'FI', 'FO', 'LD', 'IN'], ['0V', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'])],
  hmi: [box(['24V'], ['0V'], 140)],
  conveyor: [box(['24V', 'S1'], ['0V'], 140)],
  sorter: [box(['24V', 'S1', 'S2', 'S3', 'S4'], ['0V', 'Y1', 'Y2'])],
  tank: [box(['24V', 'LL', 'LH', 'HH', 'LT'], ['0V'])],
  arm: [box(['24V', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'], ['0V', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'])],
  lift: [box(['24V', 'S1', 'S2', 'S3', 'S4', 'DK', 'DG'], ['0V', 'Y1'])],
  terminal: [{ key: 'm', kind: 'xt', br: [], terms: { 1: [0, 0, 'up'], 2: [40, 0, 'up'], 3: [0, 40, 'down'], 4: [40, 40, 'down'] }, box: [-20, 0, 60, 40], zone: 'C' }],
  btnNO: [v2('m', 'noB', '3', '4', 'B')],
  btnNC: [v2('m', 'ncB', '1', '2', 'B')],
  btnDual: [v2('no', 'noB', '3', '4', 'B'), v2('nc', 'ncB', '1', '2', 'B')],
  estop: [v2('m', 'ncE', '1', '2', 'B')],
  selector: [v2('no', 'noS', '3', '4', 'B'), v2('nc', 'ncS', '1', '2', 'B')],
  limit: [v2('no', 'noL', '13', '14', 'B'), v2('nc', 'ncL', '11', '12', 'B')],
  prox: [{ key: 'm', kind: 'sensor', br: ['out'], terms: { BN: [0, 0, 'up'], BK: [40, 60, 'down'], BU: [0, 60, 'down'] }, box: [-20, 0, 60, 60], zone: 'B' }],
  photo: [{ key: 'm', kind: 'sensorP', br: ['out'], terms: { BN: [0, 0, 'up'], BK: [40, 60, 'down'], BU: [0, 60, 'down'] }, box: [-20, 0, 60, 60], zone: 'B' }],
  lamp: [v2('m', 'lamp', 'X1', 'X2', 'E', 'load')],
  buzzer: [v2('m', 'buzz', 'X1', 'X2', 'E', 'load')],
  motor3: [tops('m', 'motor', ['U', 'V', 'W', 'PE'], 120, 'mot')],
  motor6: [tops('m', 'motor6', ['U1', 'V1', 'W1', 'W2', 'U2', 'V2', 'PE'], 120, 'mot')],
  dcmotor: [v2('m', 'dcm', '+', '-', 'E', 'load')],
  valve: [v2('m', 'valve', '1', '2', 'E', 'coil')],
  cylinder: [v2('s1', 'noL', '1', '2', 'B'), v2('s2', 'noL', '3', '4', 'B')],
}
const ZONE: Record<Part['zone'], { x: number; y: number; max: number }> = {
  src: { x: 60, y: 40, max: 400 }, prot3: { x: 60, y: 160, max: 560 }, km3: { x: 60, y: 300, max: 560 }, fr3: { x: 60, y: 440, max: 560 }, mot: { x: 60, y: 580, max: 560 },
  A: { x: 660, y: 60, max: 1540 }, B: { x: 660, y: 180, max: 1540 }, C: { x: 660, y: 300, max: 1540 }, E: { x: 660, y: 580, max: 1540 },
}

export const partPos = (c: Comp, p: Part) => c.parts[p.key] ?? { x: 60, y: 40 }
export function partAt(doc: CircuitDoc, wx: number, wy: number) {
  for (const c of doc.comps) for (const p of PARTS[c.type]) {
    const q = partPos(c, p), [a, b, x, y] = p.box
    if (wx >= q.x + a - 4 && wx <= q.x + x + 4 && wy >= q.y + b - 4 && wy <= q.y + y + 4) return { c, p }
  }
  return null
}
/** 为缺少坐标的符号寻找空位 */
export function layoutParts(doc: CircuitDoc): CircuitDoc {
  const boxes: number[][] = []
  const out = { ...doc, comps: doc.comps.map(c => ({ ...c, parts: { ...c.parts } })) }
  for (const c of out.comps) for (const p of PARTS[c.type]) { const q = c.parts[p.key]; if (q) boxes.push([q.x + p.box[0], q.y + p.box[1], q.x + p.box[2], q.y + p.box[3]]) }
  for (const c of out.comps) for (const p of PARTS[c.type]) {
    if (c.parts[p.key]) continue
    const z = ZONE[p.zone]
    search: for (let dy = 0; dy < 1200; dy += p.zone === 'E' || p.zone === 'mot' ? 140 : 120) for (let x = z.x; x + p.box[2] <= z.max; x += G) {
      const y = z.y + dy, b = [x + p.box[0], y + p.box[1], x + p.box[2], y + p.box[3]]
      if (boxes.every(o => b[2] + 30 <= o[0] || b[0] >= o[2] + 30 || b[3] + 30 <= o[1] || b[1] >= o[3] + 30)) { c.parts[p.key] = { x, y }; boxes.push(b); break search }
    }
    c.parts[p.key] ??= { x: z.x, y: 1100 }
  }
  return out
}
export function schemTerm(c: Comp, t: string): { x: number; y: number; side: Dir } {
  for (const p of PARTS[c.type]) if (p.terms[t]) { const q = partPos(c, p), [x, y, side] = p.terms[t]; return { x: q.x + x, y: q.y + y, side } }
  return { x: 0, y: 0, side: 'up' }
}
export function schemSize(doc: CircuitDoc) {
  let w = 1600, h = 760
  for (const c of doc.comps) for (const p of PARTS[c.type]) { const q = partPos(c, p); w = Math.max(w, q.x + p.box[2] + 60); h = Math.max(h, q.y + p.box[3] + 80) }
  return { w, h }
}

/** 20px 网格上的 A* 直角布线：避开符号，不与其他节点的线重叠，允许垂直交叉；同一节点可共线。 */
export function routeSchematic(doc: CircuitDoc): { paths: Record<string, Pt[]>; dots: Pt[] } {
  const { w, h } = schemSize(doc), W = Math.ceil(w / G) + 1, H = Math.ceil(h / G) + 1, N = W * H
  const block = new Int8Array(N), soft = new Int8Array(N)
  const termNet = new Map<number, string>()
  const net = wireNets(doc)
  for (const c of doc.comps) for (const p of PARTS[c.type]) {
    const q = partPos(c, p), [a, b, x, y] = p.box
    for (let i = Math.round((q.x + a) / G); i <= Math.round((q.x + x) / G); i++) for (let j = Math.round((q.y + b) / G); j <= Math.round((q.y + y) / G); j++) {
      if (i < 0 || j < 0 || i >= W || j >= H) continue
      const k = j * W + i, edge = i === Math.round((q.x + a) / G) || i === Math.round((q.x + x) / G) || j === Math.round((q.y + b) / G) || j === Math.round((q.y + y) / G)
      if (edge) soft[k] = 1; else block[k] = 1
    }
    // 符号右侧留给位号文字，尽量不走线
    for (let j = Math.round((q.y + b) / G) + 1; j < Math.round((q.y + y) / G); j++) for (const i of [1, 2]) { const k = j * W + Math.round((q.x + x) / G) + i; if (k < N) soft[k] = 1 }
    for (const [t, [tx, ty]] of Object.entries(p.terms)) termNet.set(Math.round((q.y + ty) / G) * W + Math.round((q.x + tx) / G), net(c.id + ':' + t))
  }
  const own: (string | undefined)[][] = [new Array(N), new Array(N)] // [水平, 垂直] 占用
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  const paths: Record<string, Pt[]> = {}
  const byId = new Map(doc.comps.map(c => [c.id, c]))
  const items = doc.wires.map(wr => { const [ca, ta] = splitRef(wr.a), [cb, tb] = splitRef(wr.b), A = byId.get(ca), B = byId.get(cb); return A && B ? { wr, a: schemTerm(A, ta), b: schemTerm(B, tb) } : null }).filter(q => !!q)
  items.sort((p, q) => Math.abs(p.a.x - p.b.x) + Math.abs(p.a.y - p.b.y) - Math.abs(q.a.x - q.b.x) - Math.abs(q.a.y - q.b.y))
  for (const { wr, a, b } of items) {
    const id = net(wr.a)
    const step = (p: typeof a) => ({ x: Math.round(p.x / G), y: Math.round(p.y / G) + (p.side === 'up' ? -1 : 1) })
    const s = step(a), e = step(b), S = s.y * W + s.x, E = e.y * W + e.x
    const cost = new Float32Array(N * 4).fill(Infinity), from = new Int32Array(N * 4).fill(-1)
    const heap: [number, number][] = []
    const push = (f: number, k: number) => { let i = heap.length; heap.push([f, k]); while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q } }
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top }
    const hh = (k: number) => Math.abs(k % W - e.x) + Math.abs(Math.floor(k / W) - e.y)
    const d0 = a.side === 'up' ? 3 : 1
    cost[S * 4 + d0] = 0; push(hh(S), S * 4 + d0)
    let goal = -1
    while (heap.length) {
      const [, st] = pop(), k = st >> 2, d = st & 3, c = cost[st]
      if (k === E) { goal = st; break }
      const x = k % W, y = (k - x) / W
      for (let nd = 0; nd < 4; nd++) {
        if (nd === (d + 2) % 4) continue
        const nx = x + D[nd][0], ny = y + D[nd][1]
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
        const nk = ny * W + nx, ax = nd & 1
        const tn = termNet.get(nk)
        if (block[nk] || (tn !== undefined && tn !== id)) continue
        const o1 = own[ax][nk], o2 = own[1 - ax][nk], o0 = own[ax][k]
        const clash = (o1 && o1 !== id) || (o0 && o0 !== id) || (nd !== d && own[1 - ax][k] && own[1 - ax][k] !== id)
        const c2 = c + 1 + (nd !== d ? 2.5 : 0) + soft[nk] * 1.5 + (clash ? 40 : 0) + (o2 && o2 !== id ? 1.5 : 0) - (o1 === id ? 0.6 : 0)
        const ns = nk * 4 + nd
        if (c2 < cost[ns] - 1e-4) { cost[ns] = c2; from[ns] = st; push(c2 + hh(nk) * 0.4, ns) }
      }
    }
    const pts: Pt[] = []
    for (let st = goal; st >= 0; st = from[st]) { const k = st >> 2; pts.push([(k % W) * G, Math.floor(k / W) * G]) }
    pts.reverse()
    const raw: Pt[] = [[a.x, a.y], ...(goal < 0 ? [[a.x, s.y * G], [b.x, s.y * G]] as Pt[] : pts), [b.x, e.y * G], [b.x, b.y]]
    const full = raw.filter((p, i) => !i || p[0] !== raw[i - 1][0] || p[1] !== raw[i - 1][1])
    for (let i = 1; i < full.length; i++) {
      const ax = full[i][0] === full[i - 1][0] ? 1 : 0
      for (const q of [full[i], full[i - 1]]) own[ax][Math.round(q[1] / G) * W + Math.round(q[0] / G)] = id
    }
    paths[wr.id] = full.filter((p, i) => !i || i === full.length - 1 || !((full[i - 1][0] === p[0] && p[0] === full[i + 1][0]) || (full[i - 1][1] === p[1] && p[1] === full[i + 1][1])))
  }
  // 同一节点三条以上线段汇合处画节点圆点
  const seg = new Map<string, Set<string>>()
  for (const { wr } of items) { const p = paths[wr.id]; for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / G; for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) / (n || 1) * k, y = y0 + (y1 - y0) / (n || 1) * k, key = net(wr.a) + '|' + x + '|' + y; const set = seg.get(key) ?? new Set(); if (k) set.add(x1 === x0 ? (y1 > y0 ? 'u' : 'd') : x1 > x0 ? 'l' : 'r'); if (k < n) set.add(x1 === x0 ? (y1 > y0 ? 'd' : 'u') : x1 > x0 ? 'r' : 'l'); seg.set(key, set) } } }
  const dots: Pt[] = []
  for (const [k, v] of seg) if (v.size > 2) { const [, x, y] = k.split('|'); dots.push([+x, +y]) }
  return { paths, dots }
}
