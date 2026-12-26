import { CATALOG } from '../engine/catalog'
import { wireNets, type Sim } from '../engine/sim'
import { splitRef, type CircuitDoc, type TermRef } from '../engine/types'
import { LEVELS, referenceDoc, type Level } from './levels'

export const termName = (doc: CircuitDoc, r: TermRef) => { const [id, t] = splitRef(r); return `${doc.comps.find(c => c.id === id)?.tag ?? id} 的 ${t}` }
export interface Gap { part?: string; wire?: [TermRef, TermRef]; /** 参考方案里的元件对应到玩家电路里的哪一只 */ id: (ref: string) => string; done: number; total: number }
/** 对照参考方案找出还缺的第一样东西。只看是否已经连通，不管导线怎么走 */
export function nextGap(level: Level, doc: CircuitDoc): Gap {
  const map = new Map<string, string>(), seen: Record<string, number> = {}, id = (r: string) => map.get(r) ?? r, wires = referenceDoc(level).wires, total = level.reference.comps.length + wires.length
  let part: string | undefined, done = 0
  for (const r of [...level.preset, ...level.reference.comps]) {
    const same = doc.comps.filter(c => c.type === r.type), i = seen[r.type] = (seen[r.type] ?? -1) + 1, mine = same.find(c => c.id === r.id) ?? same[i]
    if (mine) { map.set(r.id, mine.id); if (level.reference.comps.includes(r)) done++ } else part ??= r.type
  }
  if (part) return { part, id, done, total }
  const net = wireNets(doc), tr = (r: string) => { const [c, t] = splitRef(r); return id(c) + ':' + t }
  let wire: Gap['wire']
  for (const w of wires) { const a = tr(w.a), b = tr(w.b); if (net(a) === net(b)) done++; else wire ??= [a, b] }
  return { wire, id, done, total }
}

/** 接好线以后要亲手做的操作：看到设备真的动作了才进入下一步 */
interface Drill { text: string; comp: string; ok: (s: Sim) => boolean }
const DRILLS: Record<string, Drill[]> = {
  lamp: [
    { text: '点一下旋钮 SA1，转到 1 位，看绿灯 HL1 是否亮起。', comp: 'SA1', ok: s => s.st.HL1.lum > 0.7 },
    { text: '灯亮了：电流从 L 经过断路器、旋钮和灯，回到 N。再点一下旋钮，把灯关掉。', comp: 'SA1', ok: s => s.st.HL1.lum < 0.1 },
  ],
  latch: [
    { text: '按一下启动按钮 SB2 再松手，看电动机会不会一直转。', comp: 'SB2', ok: s => s.st.M1.w > 0.8 && !s.st.SB2.on },
    { text: '松手后还在转，这就是自锁：接触器自己的 13-14 触点接替了按钮。现在按一下停止按钮 SB1。', comp: 'SB1', ok: s => (s.st.M1.i ?? 0) < 0.1 },
  ],
}
export const LESSONS = LEVELS.filter(l => l.id in DRILLS)
export interface CoachStep { text: string; terms: TermRef[]; comp?: string; /** 要高亮的界面按钮 */ ui?: 'lib' | 'power' | 'submit' | `part-${string}`; done: number; total: number; /** 当前操作已经完成 */ next?: boolean }
/** 下一步该做什么，全部由电路和仿真的真实状态推出，玩家跳着做或做错了也接得上 */
export function coachStep(level: Level, doc: CircuitDoc, sim: Sim, ui: { from: TermRef | null; placing: string | null; triple: boolean; lib: boolean; phone: boolean }, phase: number): CoachStep {
  const g = nextGap(level, doc), drills = DRILLS[level.id] ?? [], total = g.total + 2 + drills.length + 1, at = (done: number, s: Omit<CoachStep, 'done' | 'total' | 'terms'> & { terms?: TermRef[] }): CoachStep => ({ terms: [], ...s, done, total })
  if (g.part || g.wire) {
    if (sim.powered) return at(g.done, { text: '接线前必须先断电。点“总电源”断开。', ui: 'power' })
    if (g.part) {
      const n = CATALOG[g.part].name, where = CATALOG[g.part].mount === 'rail' ? '柜内的导轨' : '安装位'
      return ui.placing === g.part ? at(g.done, { text: `在${where}上点一个空位，把${n}装上去。` })
        : at(g.done, ui.lib ? { text: `在元件柜里点“${n}”，再到${where}上点一下安装。`, ui: `part-${g.part}` } : { text: `点左边的“元件柜”，领取一只${n}。`, ui: 'lib' })
    }
    const [a, b] = g.wire!, other = ui.from === a ? b : ui.from === b ? a : null
    if (other) return at(g.done, { text: `再点 ${termName(doc, other)}，这根线就接好了。${ui.phone ? '看不到就先点“全图”。' : ''}`, terms: [other] })
    if (ui.from) return at(g.done, { text: `现在是从 ${termName(doc, ui.from)} 引出的。点空白处取消，再从 ${termName(doc, a)} 开始。`, terms: [a] })
    const tri = !ui.triple && /:(L1|T1|[12])$/.test(a) && /:(L1|T1|[12U])$/.test(b) && level.id === 'latch'
    return at(g.done, { text: `接线：先点 ${termName(doc, a)}，再点 ${termName(doc, b)}。${tri ? '打开下方的“三相并接”，三根主线可以一次接好。' : ''}${ui.phone ? '端子太小时，第一下会先放大。' : ''}`, terms: [a, b] })
  }
  if (!sim.powered) return at(g.total, phase >= drills.length ? { text: '断电状态也可以交工。点“提交验收”，验收台会自己送电、操作，并制造短路和停电来检查。', ui: 'submit' } : { text: '线都接好了。点“总电源”送电。', ui: 'power' })
  const off = doc.comps.find(c => /^qf[13]$/.test(c.type) && !sim.st[c.id].on)
  if (off) return at(g.total + 1, { text: sim.st[off.id].tripped ? `${off.tag} 跳闸了，说明电流过大。先断开总电源，检查有没有多接的线，再合闸。` : `点断路器 ${off.tag} 的手柄合闸。`, comp: off.id })
  const d = drills[phase]
  if (d) return at(g.total + 2 + phase, { text: d.text, comp: g.id(d.comp), next: d.ok(sim) })
  return at(total - 1, { text: '功能都对了。点“提交验收”，验收台会自己送电、操作，并制造短路和停电来检查。', ui: 'submit' })
}
