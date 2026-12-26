import { CATALOG } from '../engine/catalog'
import { emptyProgram } from '../engine/plc'
import type { CircuitDoc, DeviceState } from '../engine/types'
import { splitRef } from '../engine/types'
import { Bench, type CheckItem } from './bench'
import type { Level } from './levels'

/** 自制关卡的验收步骤：先操作，再观察。只描述设备行为，不涉及接线 */
export type Step =
  | { do: 'press' | 'on' | 'off' | 'break'; id: string }
  | { do: 'wait'; s: number }
  | { do: 'tap'; label: string }
  | { do: 'enter'; label: string; v: number }
  | { do: 'show'; label: string; lo: number; hi: number }
  | { do: 'is'; id: string; what: What }
  | { do: 'range'; id: string; key: Reading; lo: number; hi: number }
export type What = '正转' | '反转' | '停止' | '亮' | '灭' | '伸出' | '缩回' | '吸合' | '释放'
export type Reading = 'rpm' | 'count' | 'level' | 'kpa' | 'hz' | 'moved' | 'good'
export interface CustomLevel { id: string; title: string; background: string; tasks: string[]; tips: string[]; minutes: number; solution: CircuitDoc; keep: string[]; keepWires: boolean; keepProgram: boolean; steps: Step[]; best?: number }

const motor = /^motor/, press = /^btn/, sw = /^(estop|selector|limit|prox|photo)$/
export const READ: Record<Reading, { name: string; unit: string; type: RegExp; get: (s: DeviceState) => number }> = {
  rpm: { name: '转速', unit: 'r/min', type: motor, get: s => Math.abs(s.w) * 1500 },
  count: { name: '落料件数', unit: '件', type: /^(conveyor|sorter)$/, get: s => s.n },
  level: { name: '液位', unit: '%', type: /^tank$/, get: s => s.lv * 100 },
  kpa: { name: '压力', unit: 'kPa', type: /^water$/, get: s => s.p * 1000 },
  hz: { name: '输出频率', unit: 'Hz', type: /^vfd$/, get: s => s.f * 50 },
  moved: { name: '搬运件数', unit: '件', type: /^arm$/, get: s => s.n },
  good: { name: '合格品', unit: '件', type: /^cell$/, get: s => s.good },
}
export const WHATS: [RegExp, What[]][] = [[motor, ['正转', '反转', '停止']], [/^lamp$|^buzzer$/, ['亮', '灭']], [/^cylinder$/, ['伸出', '缩回']], [/^(contactor|relay)$/, ['吸合', '释放']]]
export const whatsOf = (type: string) => WHATS.find(w => w[0].test(type))?.[1] ?? []
export const readsOf = (type: string) => (Object.keys(READ) as Reading[]).filter(k => READ[k].type.test(type))
export const canPress = (type: string) => press.test(type), canSwitch = (type: string) => sw.test(type)

export function describe(s: Step, tag: (id: string) => string): string {
  switch (s.do) {
    case 'press': return `按一下 ${tag(s.id)}`
    case 'on': return `让 ${tag(s.id)} 动作并保持`
    case 'off': return `让 ${tag(s.id)} 恢复原状`
    case 'break': return `让 ${tag(s.id)} 过载到 3 倍`
    case 'wait': return `等待 ${s.s} 秒`
    case 'tap': return `点触摸屏“${s.label}”按钮`
    case 'enter': return `在触摸屏“${s.label}”输入 ${s.v}`
    case 'show': return `触摸屏“${s.label}”应显示 ${s.lo === s.hi ? s.lo : `${s.lo} 至 ${s.hi}`}`
    case 'is': return `${tag(s.id)} 应当${s.what}`
    case 'range': return `${tag(s.id)} 的${READ[s.key].name}应在 ${s.lo} 至 ${s.hi}${READ[s.key].unit} 之间`
  }
}
const now = (s: DeviceState, w: What): What => /转|停止/.test(w) ? Math.abs(s.w) < 0.05 ? '停止' : s.w > 0 ? '正转' : '反转' : /亮|灭/.test(w) ? s.lum > 0.7 ? '亮' : '灭' : /伸|缩/.test(w) ? s.pos > 0.97 ? '伸出' : s.pos < 0.03 ? '缩回' : '停止' : s.pos > 0.7 ? '吸合' : '释放'

/** 属于检查的步骤，其余是操作 */
export const isCheck = (s: Step) => s.do === 'is' || s.do === 'range' || s.do === 'show'
export function runSteps(b: Bench, steps: Step[], tag: (id: string) => string) {
  b.fresh().run(0.5)
  const items = steps.filter(isCheck).length
  steps.forEach((s, i) => {
    if (s.do === 'press') b.push(s.id, 0.3).run(0.2)
    else if (s.do === 'on' || s.do === 'off') b.set(s.id, s.do === 'on').run(0.2)
    else if (s.do === 'break') { const c = b.sim.doc.comps.find(q => q.id === s.id); if (c) c.props.load = 3 }
    else if (s.do === 'wait') b.run(s.s)
    else if (s.do === 'tap') b.tap(s.label)
    else if (s.do === 'enter') { b.enter(s.label, s.v); b.run(0.2) }
    else if (s.do === 'show') { const v = b.read(s.label); b.check(`第 ${i + 1} 步：${describe(s, tag)}`, typeof v === 'number' && v >= s.lo && v <= s.hi, v === undefined ? `没有找到标注含“${s.label}”的显示控件，或者它所在的画面翻不到。${b.hmiInfo}` : v === null ? `控件没有数据。${b.hmiInfo}` : `实际显示 ${v}。${b.tripText}`, Math.round(90 / items)) }
    else {
      const st: DeviceState | undefined = b.sim.st[s.id], name = `第 ${i + 1} 步：${describe(s, tag)}`, pts = Math.round(90 / items)
      if (!st) b.check(name, false, `找不到 ${tag(s.id)}。`, pts)
      else if (s.do === 'is') { const v = now(st, s.what); b.check(name, v === s.what, `实际${v === '停止' && s.what === '伸出' ? '停在中途' : v}。${motor.test(b.sim.doc.comps.find(q => q.id === s.id)!.type) && s.what !== '停止' && v === '停止' ? b.motorInfo(s.id) + '。' : ''}${b.tripText}`, pts) }
      else if (s.do === 'range') { const v = READ[s.key].get(st); b.check(name, v >= s.lo && v <= s.hi, `实际为 ${v.toFixed(s.key === 'hz' ? 1 : 0)}${READ[s.key].unit}。${b.tripText}`, pts) }
    }
  })
  const over = steps.some(s => s.do === 'break'), bad = over ? b.shorts : b.tripped
  b.check('全过程没有短路或设备损坏', !bad.length, bad.map(e => e.msg).join('；'), 10)
}

/** 玩家开局看到的电路：只保留作者指定的元件 */
export function startDoc(c: CustomLevel): CircuitDoc {
  const d = structuredClone(c.solution), keep = new Set(c.keep)
  // 保留的元件不能悬空，它所在的导轨也一起保留
  for (const q of d.comps) if (q.type === 'rail' && d.comps.some(o => keep.has(o.id) && o.row === q.row && CATALOG[o.type].mount === 'rail')) keep.add(q.id)
  return { version: 1, ...(d.bare ? { bare: true } : {}), comps: d.comps.filter(q => keep.has(q.id)).map(q => ({ ...q, locked: true, ...(c.keepProgram ? {} : { ...(q.program ? { program: { ...emptyProgram(), symbols: q.program.symbols } } : {}), ...(q.hmi ? { hmi: { items: [] } } : {}) }) })), wires: c.keepWires ? d.wires.filter(w => keep.has(splitRef(w.a)[0]) && keep.has(splitRef(w.b)[0])) : [] }
}
export function customLevel(c: CustomLevel): Level {
  const parts: Record<string, number> = {}
  const start = startDoc(c), have = new Set(start.comps.map(q => q.id))
  for (const q of c.solution.comps) if (!have.has(q.id)) parts[q.type] = (parts[q.type] ?? 0) + 1
  const tag = (id: string) => c.solution.comps.find(q => q.id === id)?.tag ?? id
  return { id: c.id, no: 0, title: c.title, background: c.background, tasks: c.tasks.length ? c.tasks : c.steps.map(s => describe(s, tag)), principle: [], mistakes: [], tips: c.tips, preset: [], parts, reference: { comps: [], wires: '' }, reward: { coin: 0, exp: 0 }, parTime: c.minutes * 60, plc: c.solution.comps.some(q => q.type === 'plc'), custom: start, verify: b => runSteps(b, c.steps, tag) }
}
const bench = (c: CustomLevel, d: CircuitDoc): CheckItem[] => { const b = new Bench(d); customLevel(c).verify(b); return b.items }
/** 保存前的检查：作者的电路要能通过，开局状态不能直接通过 */
export function checkCustom(c: CustomLevel): { why: string | null; items: CheckItem[] } {
  if (!c.title.trim()) return { why: '请填写关卡名称。', items: [] }
  if (!c.keep.some(id => c.solution.comps.find(q => q.id === id)?.type.startsWith('power'))) return { why: '至少保留一个电源，否则无法送电。', items: [] }
  if (!c.steps.some(isCheck)) return { why: '验收步骤里至少要有一条检查。', items: [] }
  const lost = c.steps.find(s => 'id' in s && !c.keep.includes(s.id)); if (lost && 'id' in lost) return { why: `验收用到了 ${c.solution.comps.find(q => q.id === lost.id)?.tag ?? lost.id}，它必须保留在现场。否则玩家装的元件编号可能不同，无法检查。`, items: [] }
  const items = bench(c, c.solution)
  if (items.some(i => !i.ok)) return { why: '你自己的电路没有通过下面的检查，请修改电路或步骤。', items }
  if (bench(c, startDoc(c)).every(i => i.ok)) return { why: '玩家什么都不做就能通过。请少保留一些元件或导线，或增加检查。', items }
  return { why: null, items }
}
const str = (v: unknown, n: number) => typeof v === 'string' ? v.slice(0, n) : '', list = (v: unknown): string[] => (Array.isArray(v) ? v : []).slice(0, 12).map(q => str(q, 120)).filter(Boolean)
const num = (v: unknown, lo: number, hi: number, d: number) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v as number)) : d
/** 外部关卡文件逐项重建 */
export function cleanCustom(d: any, cleanDoc: (d: any) => CircuitDoc): CustomLevel {
  if (d?.kind !== 'level') throw new Error('不是自制关卡文件')
  const solution = cleanDoc(d.solution), type = (id: unknown) => solution.comps.find(c => c.id === id)?.type
  const steps = (Array.isArray(d.steps) ? d.steps.slice(0, 60) : []).map((s: any): Step => {
    const t = type(s?.id)
    if (['press', 'on', 'off', 'break'].includes(s?.do) && t) return { do: s.do, id: s.id }
    if (s?.do === 'wait') return { do: 'wait', s: num(s.s, 0.1, 120, 1) }
    if (s?.do === 'tap') return { do: 'tap', label: str(s.label, 24) }
    if (s?.do === 'enter') return { do: 'enter', label: str(s.label, 24), v: num(s.v, -32768, 32767, 0) }
    if (s?.do === 'show') return { do: 'show', label: str(s.label, 24), lo: num(s.lo, -1e6, 1e6, 0), hi: num(s.hi, -1e6, 1e6, 0) }
    if (s?.do === 'is' && t && whatsOf(t).includes(s.what)) return { do: 'is', id: s.id, what: s.what }
    if (s?.do === 'range' && t && readsOf(t).includes(s.key)) return { do: 'range', id: s.id, key: s.key, lo: num(s.lo, -1e6, 1e6, 0), hi: num(s.hi, -1e6, 1e6, 0) }
    throw new Error('验收步骤无效')
  })
  return { id: 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), title: str(d.title, 24) || '未命名关卡', background: str(d.background, 300), tasks: list(d.tasks), tips: list(d.tips), minutes: num(d.minutes, 1, 120, 15), solution, keep: (Array.isArray(d.keep) ? d.keep : []).filter((id: unknown) => type(id)), keepWires: !!d.keepWires, keepProgram: !!d.keepProgram, steps }
}
export const exportCustom = (c: CustomLevel) => { const { id, best, ...r } = c; void id; void best; return JSON.stringify({ app: 'engineer-simulator', kind: 'level', ...r }, null, 1) }
export const nameOf = (type: string) => CATALOG[type].name
