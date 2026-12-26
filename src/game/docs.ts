import { CATALOG } from '../engine/catalog'
import type { CircuitDoc, Comp, PropValue, Wire } from '../engine/types'

export const emptyDoc = (): CircuitDoc => ({ version: 1, comps: [], wires: [] })

export function defaultProps(type: string): Record<string, PropValue> {
  return Object.fromEntries(CATALOG[type].props.map(p => [p.key, p.def]))
}
export function makeComp(id: string, type: string, row: number, x: number, props: Record<string, PropValue> = {}, locked = false): Comp {
  return { id, type, tag: id, row, x, parts: {}, props: { ...defaultProps(type), ...props }, ...(locked ? { locked } : {}) }
}
/** 自由接线台的导轨也是元件：旧工程默认三排都装好，这里补成实际的导轨元件 */
export function withRails(d: CircuitDoc): CircuitDoc {
  if (d.bare) return d
  const rails: Comp[] = []
  for (const row of [0, 1, 2]) rails.push(makeComp(nextId({ ...d, comps: [...d.comps, ...rails] }, 'rail'), 'rail', row, 44))
  return { ...d, bare: true, comps: [...rails, ...d.comps] }
}
export function nextId(doc: CircuitDoc, type: string) {
  const p = CATALOG[type].prefix
  for (let n = 1; ; n++) if (!doc.comps.some(c => c.id === p + n || c.tag === p + n)) return p + n
}

const PHASE: Record<string, string> = { L1: 'yellow', U: 'yellow', U1: 'yellow', L: 'red', L2: 'green', V: 'green', V1: 'green', L3: 'red', W: 'red', W1: 'red', N: 'blue', PE: 'pe', '+V': 'red', '-V': 'blue' }
/** 自动配色：相线黄绿红、零线蓝、地线黄绿、控制线黑 */
export function autoColor(doc: CircuitDoc, a: string, b: string): string {
  for (const [r, o] of [[a, b], [b, a]]) {
    const [id, t] = r.split(':')
    const type = doc.comps.find(c => c.id === id)?.type ?? ''
    if (t === 'PE') return 'pe'
    if (t === '24V') return 'brown'; if (t === '0V') return 'white'
    if (type === 'plc') { if (t === '24V') return 'brown'; if (t === '0V' || t === '1M') return 'white'; if (/^I/.test(t)) return 'black' }
    if (/^(power|motor|psu|vfd)/.test(type) && PHASE[t]) return PHASE[t]
    if (/^(thermal|contactor)$/.test(type) && /^[LT][123]$/.test(t) && !/:(1[134]|A1|A2|2|3|4|95)$/.test(o.replace(/^QF.*:/, 'x:'))) return ['yellow', 'green', 'red'][Number(t[1]) - 1]
  }
  return 'black'
}
let seq = 0
export const newWireId = () => 'w' + Date.now().toString(36) + (seq++).toString(36)
export function nextWireNo(doc: CircuitDoc) {
  const used = new Set(doc.wires.map(w => w.no))
  for (let n = 1; ; n++) if (!used.has(String(n))) return String(n)
}
/** 解析参考接线文本："PS1:L1-QF1:1 ..." */
export function withWires(doc: CircuitDoc, text: string): CircuitDoc {
  const out: CircuitDoc = { ...doc, wires: [...doc.wires] }
  for (const w of text.trim().split(/\s+/).filter(Boolean)) {
    const m = /^([^:]+:[^-]+(?:-V)?|[^:]+:-V?)-(.+)$/.exec(w)!
    const wire: Wire = { id: 'r' + out.wires.length, a: m[1], b: m[2], color: autoColor(out, m[1], m[2]), no: String(out.wires.length + 1) }
    out.wires.push(wire)
  }
  return out
}
