import { CATALOG, CONTACTOR_W, MLOCK_W } from '../engine/catalog'
import type { CircuitDoc, Comp, Wire } from '../engine/types'
import { splitRef } from '../engine/types'

/** 控制柜视图的几何：安装行、线槽、端子位置与走线。不含任何电气逻辑。 */
export interface TermGeo { x: number; y: number; side: 'up' | 'down' }
export interface CompGeo { w: number; h: number; terms: Record<string, TermGeo> }

export const SHEET = { w: 1400, h: 888, pitch: 212, duct: 40, zoneH: 172, railX: [40, 900], doorX: [940, 1360] }
export const ROWS = [0, 1, 2, 3]
export const zoneTop = (r: number) => r * SHEET.pitch + SHEET.duct
export const ductY = (k: number) => k * SHEET.pitch + SHEET.duct / 2
const VDUCT = [20, 920, 1380]

const up = (y: number, o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, { x, y, side: 'up' as const }]))
const dn = (y: number, o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, { x, y, side: 'down' as const }]))

export const GEO: Record<string, CompGeo> = {
  vfd: { w: 200, h: 168, terms: { ...up(14, Object.fromEntries(['L1', 'L2', 'L3', 'PE', 'COM', 'FWD', 'REV', 'RST'].map((t, i) => [t, 16 + i * 24]))), ...dn(152, Object.fromEntries(['U', 'V', 'W', 'ACM', 'AI', 'FA', 'FB'].map((t, i) => [t, 18 + i * 27]))) } },
  encoder: { w: 120, h: 130, terms: up(16, { '24V': 18, '0V': 46, A: 74, B: 102 }) },
  water: { w: 320, h: 168, terms: up(16, { '24V': 24, '0V': 62, PT: 230, PH: 280 }) },
  cell: { w: 470, h: 168, terms: up(16, Object.fromEntries(['24V', '0V', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'].map((t, i) => [t, 18 + i * 31]))) },
  stacker: { w: 470, h: 168, terms: up(16, Object.fromEntries(['24V', '0V', 'X0', 'XP', 'Z0', 'ZP', 'FI', 'FO', 'LD', 'IN', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'].map((t, i) => [t, 18 + i * 31]))) },
  power3: { w: 190, h: 150, terms: dn(134, { L1: 25, L2: 60, L3: 95, N: 130, PE: 165 }) },
  power1: { w: 130, h: 150, terms: dn(134, { L: 28, N: 65, PE: 102 }) },
  psu24: { w: 110, h: 150, terms: { ...up(16, { L: 20, N: 52, PE: 84 }), ...dn(134, { '+V': 32, '-V': 74 }) } },
  qf3: { w: 108, h: 150, terms: { ...up(16, { 1: 20, 3: 54, 5: 88 }), ...dn(134, { 2: 20, 4: 54, 6: 88 }) } },
  qf1: { w: 40, h: 150, terms: { ...up(16, { 1: 20 }), ...dn(134, { 2: 20 }) } },
  fuse: { w: 40, h: 150, terms: { ...up(16, { 1: 20 }), ...dn(134, { 2: 20 }) } },
  mlock: { w: MLOCK_W, h: 120, terms: {} },
  rail: { w: 852, h: 32, terms: {} },
  contactor: { w: CONTACTOR_W, h: 164, terms: { ...up(14, { A1: 16, L1: 48, L2: 80, L3: 112 }), ...up(40, { 13: 32, 21: 64, 31: 96, 43: 126 }), ...dn(124, { 14: 32, 22: 64, 32: 96, 44: 126 }), ...dn(150, { A2: 16, T1: 48, T2: 80, T3: 112 }) } },
  relay: { w: 88, h: 150, terms: { ...up(14, { 11: 24, 21: 62 }), ...up(40, { 12: 14, 14: 34, 22: 54, 24: 74 }), ...dn(134, { A1: 24, A2: 62 }) } },
  timer: { w: 88, h: 150, terms: { ...up(16, { A1: 24, 15: 62 }), ...dn(134, { 16: 14, 18: 42, A2: 72 }) } },
  thermal: { w: 130, h: 150, terms: { ...up(16, { L1: 25, L2: 60, L3: 95 }), ...dn(110, { 95: 16, 96: 46, 97: 78, 98: 108 }), ...dn(136, { T1: 30, T2: 62, T3: 94 }) } },
  plc: { w: 400, h: 168, terms: { ...up(14, Object.fromEntries(['L', 'N', 'PE', '24V', '0V', '1M', 'I0.0', 'I0.1', 'I0.2', 'I0.3'].map((t, i) => [t, 20 + i * 39]))), ...up(42, Object.fromEntries(['I0.4', 'I0.5', 'I0.6', 'I0.7', 'I1.0', 'I1.1', 'I1.2', 'I1.3', 'I1.4', 'I1.5'].map((t, i) => [t, 39 + i * 38]))), ...dn(152, Object.fromEntries(['1L', 'Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5', 'Q0.6', 'Q0.7', '2L', 'Q1.0', 'Q1.1'].map((t, i) => [t, 20 + i * 32]))) } },
  plcext: { w: 290, h: 168, terms: { ...up(14, Object.fromEntries(['2M', ...[...Array(8)].map((_, i) => 'DI' + i)].map((t, i) => [t, 17 + i * 32]))), ...dn(152, Object.fromEntries(['3L', ...[...Array(8)].map((_, i) => 'DQ' + i)].map((t, i) => [t, 17 + i * 32]))) } },
  terminal: { w: 72, h: 120, terms: { ...up(18, { 1: 20, 2: 52 }), ...dn(102, { 3: 20, 4: 52 }) } },
  btnNO: { w: 72, h: 140, terms: { ...up(18, { 3: 36 }), ...dn(124, { 4: 36 }) } },
  btnNC: { w: 72, h: 140, terms: { ...up(18, { 1: 36 }), ...dn(124, { 2: 36 }) } },
  btnDual: { w: 80, h: 140, terms: { ...up(18, { 1: 22, 3: 58 }), ...dn(124, { 2: 22, 4: 58 }) } },
  estop: { w: 84, h: 140, terms: { ...up(18, { 1: 42 }), ...dn(124, { 2: 42 }) } },
  selector: { w: 80, h: 140, terms: { ...up(18, { 1: 22, 3: 58 }), ...dn(124, { 2: 22, 4: 58 }) } },
  lamp: { w: 72, h: 140, terms: { ...up(18, { X1: 36 }), ...dn(124, { X2: 36 }) } },
  buzzer: { w: 72, h: 140, terms: { ...up(18, { X1: 36 }), ...dn(124, { X2: 36 }) } },
  limit: { w: 120, h: 140, terms: up(16, { 11: 18, 12: 46, 13: 74, 14: 102 }) },
  prox: { w: 110, h: 130, terms: up(16, { BN: 22, BK: 55, BU: 88 }) },
  photo: { w: 110, h: 130, terms: up(16, { BN: 22, BK: 55, BU: 88 }) },
  motor3: { w: 210, h: 160, terms: up(16, { U: 50, V: 82, W: 114, PE: 150 }) },
  motor6: { w: 250, h: 160, terms: up(16, { U1: 30, V1: 60, W1: 90, W2: 124, U2: 154, V2: 184, PE: 220 }) },
  dcmotor: { w: 130, h: 130, terms: up(16, { '+': 45, '-': 85 }) },
  valve: { w: 120, h: 130, terms: up(16, { 1: 40, 2: 80 }) },
  plcai: { w: 170, h: 168, terms: { ...up(14, { M: 20, AI0: 52, AI1: 84, AI2: 116, AI3: 148 }), ...dn(152, { MA: 40, AQ0: 84, AQ1: 128 }) } },
  hmi: { w: 250, h: 170, terms: dn(156, { '24V': 90, '0V': 160 }) },
  conveyor: { w: 420, h: 168, terms: up(16, { '24V': 30, '0V': 66, S1: 390 }) },
  sorter: { w: 480, h: 168, terms: up(16, { '24V': 24, '0V': 58, S1: 104, S2: 180, Y1: 226, S3: 300, Y2: 346, S4: 440 }) },
  tank: { w: 300, h: 168, terms: up(16, { '24V': 24, '0V': 62, LL: 120, LH: 160, HH: 200, LT: 250 }) },
  arm: { w: 480, h: 168, terms: up(16, { '24V': 20, '0V': 54, S1: 92, S2: 126, S3: 160, S4: 194, S5: 228, S6: 262, Y1: 304, Y2: 338, Y3: 372, Y4: 406, Y5: 440 }) },
  lift: { w: 360, h: 168, terms: up(16, { '24V': 22, '0V': 58, S1: 100, S2: 136, S3: 172, S4: 208, DK: 250, DG: 288, Y1: 330 }) },
  cylinder: { w: 260, h: 130, terms: up(16, { 1: 30, 2: 62, 3: 180, 4: 212 }) },
}

/** 可一次并接三相的端子组 */
export const TRIPLES: Record<string, string[][]> = {
  power3: [['L1', 'L2', 'L3']], qf3: [['1', '3', '5'], ['2', '4', '6']], contactor: [['L1', 'L2', 'L3'], ['T1', 'T2', 'T3']],
  vfd: [['L1', 'L2', 'L3'], ['U', 'V', 'W']],
  thermal: [['L1', 'L2', 'L3'], ['T1', 'T2', 'T3']], motor3: [['U', 'V', 'W']], motor6: [['U1', 'V1', 'W1'], ['W2', 'U2', 'V2']],
}
/** 展开“三相并接”：以点击的两极为首对，其余两极按顺序配对 */
export function expandTriple(doc: CircuitDoc, a: string, b: string): [string, string][] {
  const g = (r: string) => { const [id, t] = splitRef(r); const type = doc.comps.find(c => c.id === id)?.type ?? ''; const grp = TRIPLES[type]?.find(q => q.includes(t)); return grp && { id, grp, i: grp.indexOf(t) } }
  const p = g(a), q = g(b)
  if (!p || !q || (p.id === q.id && p.grp === q.grp)) return [[a, b]]
  // 序号相同按正序，不同则对调这两极（即交换两相）
  const map = [0, 1, 2]
  map[p.i] = q.i; map[q.i] = p.i
  return [0, 1, 2].map(k => [p.id + ':' + p.grp[k], q.id + ':' + q.grp[map[k]]])
}

export const compY = (c: { type: string; row: number }) => zoneTop(c.row) + (SHEET.zoneH - GEO[c.type].h) / 2
export function termPos(c: Comp, t: string): TermGeo {
  const g = GEO[c.type].terms[t]
  return { x: c.x + g.x, y: compY(c) + g.y, side: g.side }
}

export function allowedRow(type: string, row: number, x: number) {
  const m = CATALOG[type].mount
  if (m === 'plate') return row < 3
  return m === 'field' ? row === 3 : row < 3 && (m === 'door') === x > 905
}
/** 某一排是否装有导轨 */
export const hasRail = (doc: CircuitDoc, row: number) => !doc.bare || doc.comps.some(c => c.type === 'rail' && c.row === row)
/** 导轨上是否还有元件 */
export const railBusy = (doc: CircuitDoc, row: number) => doc.comps.some(c => c.row === row && CATALOG[c.type].mount === 'rail')
/** 找到最接近目标位置、不与其他元件重叠的安装位 */
export function snapPlace(doc: CircuitDoc, type: string, wx: number, wy: number, ignore?: string): { row: number; x: number } | null {
  const g = GEO[type], m = CATALOG[type].mount
  if (m === 'plate') { // 导轨整根固定，每排一根
    const free = [0, 1, 2].filter(r => !doc.comps.some(c => c.type === 'rail' && c.row === r && c.id !== ignore)).sort((a, b) => Math.abs(zoneTop(a) + 86 - wy) - Math.abs(zoneTop(b) + 86 - wy))
    return doc.bare && free.length ? { row: free[0], x: 44 } : null
  }
  const rows = m === 'field' ? [3] : [0, 1, 2].filter(r => m === 'door' || hasRail(doc, r))
  const [lo, hi] = m === 'field' ? [44, 1356] : m === 'door' ? SHEET.doorX : [SHEET.railX[0] + 8, SHEET.railX[1] - 4]
  let best: { row: number; x: number; d: number } | null = null
  for (const row of rows) {
    const occ = doc.comps.filter(c => c.row === row && c.id !== ignore && c.type !== 'rail').map(c => [c.x - 6, c.x + GEO[c.type].w + 6])
    const free = (x: number) => x >= lo && x + g.w <= hi && occ.every(([a, b]) => x + g.w <= a || x >= b)
    const cand = [Math.round((wx - g.w / 2) / 10) * 10, lo, hi - g.w, ...occ.flatMap(([a, b]) => [a - g.w, b])]
    for (const c of cand) {
      const x = Math.max(lo, Math.min(hi - g.w, c))
      if (!free(x)) continue
      const d = Math.abs(x + g.w / 2 - wx) + Math.abs(zoneTop(row) + 86 - wy) * 1.5
      if (!best || d < best.d) best = { row, x, d }
    }
  }
  return best && { row: best.row, x: best.x }
}

export type Pt = [number, number]
/** 圆角折线 */
export function roundPath(p: Pt[], r = 6): string {
  const q = p.filter((v, i) => !i || Math.abs(v[0] - p[i - 1][0]) + Math.abs(v[1] - p[i - 1][1]) > 0.5)
  let s = `M${q[0][0]} ${q[0][1]}`
  for (let i = 1; i < q.length - 1; i++) {
    const [a, b, c] = [q[i - 1], q[i], q[i + 1]]
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, la / 2, lc / 2)
    s += `L${b[0] - (b[0] - a[0]) / la * k} ${b[1] - (b[1] - a[1]) / la * k}Q${b[0]} ${b[1]} ${b[0] + (c[0] - b[0]) / lc * k} ${b[1] + (c[1] - b[1]) / lc * k}`
  }
  const e = q[q.length - 1]
  return s + `L${e[0]} ${e[1]}`
}
/** 沿线槽自动布线：端子 → 就近水平线槽 → （需要时经竖直线槽）→ 目标端子 */
export function routePanel(a: TermGeo, b: TermGeo, lane: number): Pt[] {
  const rowOf = (t: TermGeo) => Math.min(3, Math.floor(t.y / SHEET.pitch))
  const da = rowOf(a) + (a.side === 'up' ? 0 : 1), db = rowOf(b) + (b.side === 'up' ? 0 : 1)
  const l = (((lane * 5) % 11) - 5) * 3
  const j = ((lane % 3) - 1) * 1.6
  const ya = ductY(da) + l, yb = ductY(db) + l
  if (da === db) return [[a.x + j, a.y], [a.x + j, ya], [b.x + j, ya], [b.x + j, b.y]]
  let vx = VDUCT[0]
  for (const v of VDUCT) if (Math.abs(a.x - v) + Math.abs(b.x - v) < Math.abs(a.x - vx) + Math.abs(b.x - vx)) vx = v
  return [[a.x + j, a.y], [a.x + j, ya], [vx + l, ya], [vx + l, yb], [b.x + j, yb], [b.x + j, b.y]]
}
/** 手工走线：在两端子之间按给定的横段、竖段坐标折线 */
export function pathPoints(a: TermGeo, b: TermGeo, path: number[]): Pt[] {
  const pts: Pt[] = [[a.x, a.y]]
  let x = a.x, y = a.y
  path.forEach((v, i) => { if (i % 2) x = v; else y = v; pts.push([x, y]) })
  pts.push([b.x, y], [b.x, b.y])
  return pts
}
/** 自动走线换算成可以手工调整的坐标 */
export const pathOf = (p: Pt[]) => p.slice(1, -2).map((q, i) => Math.round(i % 2 ? q[0] : q[1]))
export const PATH_MAX = 15
/** 第 i 段（0 为第一条横段）改到新位置，不超出图纸 */
export const movePath = (path: number[], i: number, v: number) => path.map((q, k) => k === i ? Math.max(4, Math.min((i % 2 ? SHEET.w : SHEET.h) - 4, Math.round(v))) : q)
/** 在第 i 段中点断开，得到可以分别移动的两段 */
export function splitPath(path: number[], i: number, at: number): number[] { return path.length + 2 > PATH_MAX ? path : [...path.slice(0, i + 1), Math.round(at), path[i], ...path.slice(i + 1)] }
export function wirePoints(doc: CircuitDoc, w: Wire, i: number): Pt[] {
  const [ca, ta] = splitRef(w.a), [cb, tb] = splitRef(w.b)
  const A = doc.comps.find(c => c.id === ca), B = doc.comps.find(c => c.id === cb)
  if (!A || !B) return []
  const a = termPos(A, ta), b = termPos(B, tb)
  return w.path ? pathPoints(a, b, w.path) : routePanel(a, b, i)
}
export const WIRE_COLORS: Record<string, { name: string; hex: string }> = {
  yellow: { name: '黄（L1）', hex: '#e0b000' }, green: { name: '绿（L2）', hex: '#1f9a4a' }, red: { name: '红（L3）', hex: '#cf2f2a' },
  blue: { name: '蓝（N）', hex: '#2f78c8' }, pe: { name: '黄绿（PE）', hex: '#b9cf2a' }, black: { name: '黑（控制）', hex: '#2b2d30' },
  white: { name: '白', hex: '#d9dcdf' }, brown: { name: '棕', hex: '#7b4a26' },
}
