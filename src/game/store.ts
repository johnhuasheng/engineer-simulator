import { nextGap, termName } from './coach'
import { create } from 'zustand'
import { ambient, distant, roomTone, setVolume, sfx, unlockAudio } from '../audio/sound'
import { CATALOG } from '../engine/catalog'
import { DT, Sim, type MeterMode, type Reading } from '../engine/sim'
import { BLOCK_MAX, checkProgram, elem, emptyProgram, OP_INFO, series, uid, VAR_MAX, type Block, type Program, type Series } from '../engine/plc'
import { HMI_H, HMI_W, MODES, PAGE_MAX, PALETTE, USER_MAX, type HmiProject } from '../engine/hmi'
import { splitRef, type CircuitDoc, type Comp, type TermRef, type Wire } from '../engine/types'
import { GEO, expandTriple, hasRail, pathOf, PATH_MAX, railBusy, SHEET, snapPlace, splitPath, type Pt } from '../library/geometry'
import { layoutParts } from '../library/schematic'
import type { CheckItem } from './bench'
import { customLevel, type CustomLevel } from './custom'
import { load, save } from './db'
import { autoColor, emptyDoc, makeComp, newWireId, nextId, nextWireNo, withRails } from './docs'
import { LEVELS, presetDoc, referenceDoc, verifyLevel, type Level } from './levels'
import { ACHS, award, buyPrice, canLearn, hasTool, jobLevels, jobOrder, makeJob, partLv, payFactor, rankOf, RANKS, rate, rushPrice, skill, SKILLS, TOOLS, type JobSpec } from './career'
import { ORDERS, orderDoc, orderSolved, scoreRepair, type FaultOrder } from './orders'

export type Screen = 'menu' | 'levels' | 'orders' | 'work' | 'tutorial' | 'career' | 'settings' | 'shop' | 'factory'
export type Mode = 'level' | 'sandbox' | 'order' | 'reference'
export interface Report { items: CheckItem[]; pass: boolean; stars: number; score: number; rows: { name: string; got: number; max: number }[]; reward?: { coin: number; exp: number; first: boolean; parts: number; review?: { star: number; text: string } } }
/** 一次项目结算 */
export interface Settle { at: number; title: string; score: number; stars: number; wage: number; parts: number; exp: number; star?: number; review?: string }
export interface Profile {
  coin: number; exp: number
  levels: Record<string, { stars: number; score: number; time: number }>
  orders: Record<string, { score: number; stars: number }>
  skills: Record<string, number>; stock: Record<string, number>; tools: string[]; ach: Record<string, number>
  /** 最近 20 次客户评价星级 */
  rep: number[]
  /** 最近 60 次结算 */
  log: Settle[]
  /** 当前可接的临时报修 */
  board: JobSpec[]
  n: { measure: number; accident: number; clean: number; nohint: number; rand: number; spent: number; earned: number }
}
export { RANKS, rankOf }

const zeroStats = () => ({ time: 0, trips: 0, live: 0, measures: 0, cost: 0, bill: 0, hints: 0, lock: false })

export type Quality = 'low' | 'mid' | 'high'
export interface Settings { volume: number; quality: Quality; fps: boolean }
/** 手机默认中等画质，免得发热掉帧；设置里可以改 */
const SETTINGS0: Settings = { volume: 0.6, quality: typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches ? 'mid' : 'high', fps: false }

interface Toast { id: number; text: string; kind: 'info' | 'warn' | 'bad' | 'ok' }

interface State {
  screen: Screen; mode: Mode; level?: Level; order?: FaultOrder
  doc: CircuitDoc; past: CircuitDoc[]; future: CircuitDoc[]
  sim: Sim; frame: number
  view: 'panel' | 'schem' | 'plc' | 'hmi' | 'site'
  sel: { kind: 'comp' | 'wire'; id: string } | null
  from: TermRef | null
  placing: string | null
  color: string; triple: boolean; showLive: boolean
  hint: { text: string; terms: TermRef[] } | null
  /** 边做边学进行到第几个操作，null 为没有开启 */
  coach: number | null
  /** 引导练习：这一关已有自己的接线，练习中的改动不存盘 */
  practice: boolean
  meter: { open: boolean; mode: MeterMode; red: TermRef | null; black: TermRef | null; next: 'red' | 'black'; reading: Reading | null; past: string[] }
  stats: ReturnType<typeof zeroStats>
  report: Report | null
  toasts: Toast[]
  profile: Profile
  settings: Settings
  /** 厂房里离开后仍在运行的工位（关卡编号） */
  running: string[]
  drawer: 'lib' | 'info' | null
  ready: boolean
  /** 从厂房进入工作台时，返回也回到厂房 */
  home: 'factory' | null
  /** 玩家自制的关卡 */
  customs: CustomLevel[]
}
const profile0 = (): Profile => ({ coin: 500, exp: 0, levels: {}, orders: {}, skills: {}, stock: {}, tools: [], ach: {}, rep: [], log: [], board: [], n: { measure: 0, accident: 0, clean: 0, nohint: 0, rand: 0, spent: 0, earned: 0 } })

export const useGame = create<State>(() => ({
  screen: 'menu', mode: 'sandbox', doc: emptyDoc(), past: [], future: [], sim: new Sim(emptyDoc()), frame: 0,
  view: 'panel', sel: null, from: null, placing: null, color: 'auto', triple: false, showLive: true, hint: null, coach: null, practice: false,
  meter: { open: false, mode: 'OFF', red: null, black: null, next: 'red', reading: null, past: [] },
  stats: zeroStats(), report: null, toasts: [], profile: profile0(), settings: SETTINGS0, running: [], drawer: null, ready: false, home: null, customs: [],
}))
const get = useGame.getState, set = useGame.setState

let tid = 0
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = ++tid
  set(s => ({ toasts: [...s.toasts.filter(t => t.text !== text).slice(narrow() ? -1 : -3), { id, text, kind }] }))
  setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), kind === 'info' ? 2600 : 4500)
}

/* —— 存档 —— */
export async function boot() {
  const [p, s, customs] = await Promise.all([load<Profile>('profile'), load<State['settings']>('settings'), load<CustomLevel[]>('customs')])
  const z = profile0(), q = { ...z, ...p, n: { ...z.n, ...p?.n } }
  set({ profile: award(q, Date.now())[0], settings: { ...SETTINGS0, ...s }, customs: customs ?? [], ready: true })
  setVolume(get().settings.volume)
}
export function saveSettings(p: Partial<Settings>) { const q = { ...get().settings, ...p }; set({ settings: q }); setVolume(q.volume); void save('settings', q) }
export function resetProfile() { set({ profile: profile0() }); void save('profile', profile0()) }
/** 所有职业数据的改动都从这里走：存盘、晋级提示、成就 */
function setProfile(p: Profile) {
  const old = get().profile, [q, got] = award(p, Date.now()), a = rankOf(old.exp), b = rankOf(q.exp)
  if (b.lv > a.lv) toast(`职级晋升：LV${b.lv} ${b.name}，获得技能点`, 'ok')
  if (got.length) toast(`达成成就：${got.map(g => g.name).join('、')}`, 'ok')
  set({ profile: q }); void save('profile', q)
}
export function buyPart(type: string) {
  const { profile: p } = get(), cost = buyPrice(p, type)
  if (rankOf(p.exp).lv < partLv(type)) return toast(`${CATALOG[type].name}在 LV${partLv(type)} 开放采购`, 'warn')
  if (p.coin < cost) return toast('积蓄不够', 'warn')
  setProfile({ ...p, coin: p.coin - cost, stock: { ...p.stock, [type]: (p.stock[type] ?? 0) + 1 }, n: { ...p.n, spent: p.n.spent + cost } })
}
/** 退回仓库，按原价六成回收 */
export function sellPart(type: string) { const { profile: p } = get(); if (!p.stock[type]) return; setProfile({ ...p, coin: p.coin + Math.floor(CATALOG[type].price * 0.6), stock: { ...p.stock, [type]: p.stock[type] - 1 } }) }
export function buyTool(id: string) {
  const { profile: p } = get(), t = TOOLS.find(q => q.id === id)!
  if (hasTool(p, id)) return
  if (rankOf(p.exp).lv < t.lv) return toast(`${t.name}在 LV${t.lv} 开放购买`, 'warn')
  if (p.coin < t.price) return toast('积蓄不够', 'warn')
  setProfile({ ...p, coin: p.coin - t.price, tools: [...p.tools, id], n: { ...p.n, spent: p.n.spent + t.price } }); toast(`已购入${t.name}`, 'ok')
}
export function learn(id: string) { const { profile: p } = get(), why = canLearn(p, SKILLS.find(q => q.id === id)!); if (why) return toast(why, 'warn'); setProfile({ ...p, skills: { ...p.skills, [id]: skill(p, id) + 1 } }) }
/** 补足临时报修。每次只生成一张，避免长时间占用界面 */
let filling = false
export function fillBoard() {
  if (filling) return
  const step = () => {
    const { profile: p, screen } = get(), pool = jobLevels(p)
    if (p.board.length >= 3 || !pool.length || (screen !== 'orders' && screen !== 'factory')) { filling = false; return }
    const free = pool.filter(l => !p.board.some(j => j.level === l)), from = free.length ? free : pool
    const j = makeJob(from[Math.floor(Math.random() * from.length)], rankOf(p.exp).lv >= 5 && Math.random() < 0.3, 'r' + Date.now().toString(36))
    if (j) { const q = get().profile; setProfile({ ...q, board: [...q.board, j] }) }
    setTimeout(step, 60)
  }
  filling = true; setTimeout(step, 200)
}
export function dropJob(id: string) { const { profile: p } = get(); setProfile({ ...p, board: p.board.filter(j => j.id !== id) }); fillBoard() }
/** 没修好就离开，已经用掉的材料费仍要付 */
function settleBill() { const { mode, stats, profile: p } = get(); if (mode !== 'order' || !stats.bill) return; const b = stats.bill; set({ stats: { ...stats, bill: 0 } }); setProfile({ ...p, coin: Math.max(0, p.coin - b), n: { ...p.n, spent: p.n.spent + b } }); toast(`未完成的订单，材料费 ¥${b} 已从积蓄扣除`, 'warn') }
let saveT = 0, unsaved: { key: string; doc: CircuitDoc } | null = null
/** 立即写入还没存盘的修改。离开工作台、切换工位之前都要调用 */
function flush() { clearTimeout(saveT); const u = unsaved; unsaved = null; return u ? save(u.key, u.doc) : undefined }
function autosave() {
  const { mode, level, doc, practice } = get(), key = practice ? '' : mode === 'sandbox' ? 'sandbox' : mode === 'level' && level ? 'level:' + level.id : ''; if (!key) return
  if (unsaved && unsaved.key !== key) void flush()
  unsaved = { key, doc }; clearTimeout(saveT); saveT = window.setTimeout(() => void flush(), 400)
}

/* —— 进入工作台 —— */
function enter(doc: CircuitDoc, extra: Partial<State>, keep?: Sim) {
  settleBill()
  const d = keep ? doc : layoutParts(doc), sim = keep ?? new Sim(d)
  sim.onEvent = e => {
    if ((e.kind === 'pull' || e.kind === 'drop') && /电磁阀|YV/.test(e.msg)) sfx.air()
    else if (e.kind === 'pull') { if (/KM/.test(e.comp ?? '')) sfx.contactorOn(); else sfx.relay() }
    if (e.kind === 'drop') { if (/KM/.test(e.comp ?? '')) sfx.contactorOff(); else sfx.relay() }
    if (e.kind === 'trip') sfx.trip()
    if (e.kind === 'crash') sfx.crash()
    if (e.kind === 'blow' || e.kind === 'burn') sfx.blow()
    if (e.kind === 'trip' || e.kind === 'blow' || e.kind === 'burn' || e.kind === 'crash') { set(s => ({ stats: { ...s.stats, trips: s.stats.trips + 1 } })); toast(e.msg, 'bad') }
    if (e.kind === 'warn') toast(e.msg, 'warn')
  }
  set({ screen: 'work', doc: d, sim, past: [], future: [], sel: null, from: null, placing: null, hint: null, coach: null, practice: false, report: null, stats: zeroStats(), view: 'panel', drawer: null, triple: false, color: 'auto', level: undefined, order: undefined, meter: { open: false, mode: 'OFF', red: null, black: null, next: 'red', reading: null, past: [] }, ...extra })
  if (get().screen === 'work' && matchMedia('(pointer:coarse)').matches && (innerWidth < 600 || innerHeight < 480)) toast('点端子会先放大，再点一次开始接线。双击空白处回到全图')
}
export async function openLevel(level: Level, restart = false) {
  await flush()
  const saved = restart ? undefined : await load<CircuitDoc>('level:' + level.id)
  enter(saved ?? presetDoc(level), { mode: 'level', level })
  if (restart) autosave()
  if (saved && saved.wires.length) toast('已恢复上次的接线进度')
}
/** 边做边学：从空柜开始，每一步都根据电路的真实状态给出。玩家在这一关已有的接线不受影响 */
export async function openLesson(level: Level) { await flush(); const saved = await load<CircuitDoc>('level:' + level.id); enter(presetDoc(level), { mode: 'level', level, coach: 0, practice: !!saved?.wires.length }) }
export function openReference(level: Level) { enter(referenceDoc(level), { mode: 'reference', level }); toast('这是参考方案之一，可以送电试运行。其他接法只要功能正确同样能通关。') }
export function openOrder(order: FaultOrder) { const d = orderDoc(order); enter(d, { mode: 'order', order, level: LEVELS.find(l => l.id === order.level) }); for (const c of d.comps) if (/^qf/.test(c.type)) get().sim.st[c.id].on = true }
export async function openSandbox() { await flush(); const d = await load<CircuitDoc>('sandbox'); enter(withRails(d ?? { ...emptyDoc(), comps: [makeComp('PS1', 'power3', 0, 50)] }), { mode: 'sandbox' }) }
export function goto(screen: Screen) { const { sim, screen: cur } = get(); void flush(); settleBill(); if (screen !== 'factory') stopFloor(); if (cur === 'work' || cur === 'factory') { sim.setPower(false); ambient(0, false, false, false) } set({ screen, report: null, ...(screen === 'factory' ? { level: undefined, order: undefined, mode: 'sandbox' as const, doc: emptyDoc(), sim: new Sim(emptyDoc()) } : { home: null }) }) }
export function exitWork() { const { mode: m, home, level } = get(); if (level?.testing) { void openSandbox(); return } goto(home ?? (m === 'order' ? 'orders' : m === 'sandbox' ? 'menu' : 'levels')) }
/* —— 厂房后台：离开时仍合着闸的工位继续仿真 —— */
export const FLOOR_MAX = 5
export const floor = new Map<string, Sim>()
const titleOf = (id: string) => LEVELS.find(l => l.id === id)?.title ?? ''
function keepRunning(level: Level, sim: Sim) {
  // 事件只提示设备事故，不再发声，也不计入当前工位的统计
  sim.onEvent = e => { if (e.kind === 'trip' || e.kind === 'blow' || e.kind === 'burn' || e.kind === 'crash') toast(`${titleOf(level.id)}：${e.msg}`, 'bad') }
  floor.set(level.id, sim)
  if (floor.size > FLOOR_MAX) { const [id, old] = floor.entries().next().value!; old.setPower(false); floor.delete(id); toast(`最多同时运行 ${FLOOR_MAX + 1} 个工位，${titleOf(id)}已断电`, 'warn') }
  set({ running: [...floor.keys()] })
}
/** 其他工位传来的声音：响度取自仿真转速，随距离衰减。dist 返回玩家到该工位的米数 */
export function floorMix(sims: Iterable<[string, Sim]>, dist: (id: string) => number) {
  let speed = 0, power = 0, buzzer = 0, top = 0
  for (const [id, sim] of sims) {
    const near = 1 / (1 + (dist(id) / 5) ** 2)
    for (const c of sim.doc.comps) {
      const s = sim.st[c.id]
      if (c.type === 'buzzer' && s.lum > 0.5) buzzer = Math.max(buzzer, near)
      if (s.w === undefined) continue
      const loud = Math.min(1.2, Math.abs(s.w)) * near; power += loud * loud // 多台电动机按能量相加
      if (loud > top) { top = loud; speed = Math.min(1.2, Math.abs(s.w)) }
    }
  }
  return { speed, gain: Math.min(1, Math.sqrt(power)), buzzer }
}
export function floorSound(dist: (id: string) => number) { if (get().screen !== 'factory') return; const m = floorMix(floor, dist); distant(m.speed, m.gain, m.buzzer) }
/** 停掉所有离开后仍在运行的工位 */
export function stopFloor() { distant(0, 0, 0); if (!floor.size) return; for (const s of floor.values()) s.setPower(false); floor.clear(); set({ running: [] }) }
/** 厂房里走近一台设备：把玩家自己的接线载入仿真。离开时合着闸的继续运行 */
export async function approach(level: Level | null) {
  const { sim, level: cur, screen } = get()
  if (screen !== 'factory' || cur?.id === level?.id) return
  if (cur && sim.powered) keepRunning(cur, sim); else sim.setPower(false)
  ambient(0, false, false, false)
  const back = level && floor.get(level.id)
  if (back) { floor.delete(level.id); enter(back.doc, { screen: 'factory', mode: 'level', level, running: [...floor.keys()] }, back); return }
  if (!level) { set({ level: undefined, doc: emptyDoc(), sim: new Sim(emptyDoc()), mode: 'sandbox' }); return }
  set({ level })
  const saved = await load<CircuitDoc>('level:' + level.id)
  if (get().screen === 'factory' && get().level?.id === level.id) enter(saved ?? presetDoc(level), { screen: 'factory', mode: 'level', level })
}
/** 从厂房进入工作台 */
export function openFromFactory(go: () => unknown) { set({ home: 'factory' }); go() }
/** 合上柜内断路器并送电 */
export function energize(on: boolean) { const { sim } = get(); if (on) for (const c of sim.doc.comps) if (/^qf/.test(c.type)) sim.st[c.id].on = true; if (sim.powered !== on) togglePower() }

/* —— 编辑 —— */
function canEdit() {
  const { sim, stats } = get()
  if (!sim.powered) return true
  if (get().mode === 'order' && hasTool(get().profile, 'loto') && !stats.lock) { set({ stats: { ...stats, lock: true } }); toast('开关上挂着你的锁：先断开总电源再动手。这次不计违章。', 'warn'); return false }
  set({ stats: { ...stats, live: stats.live + 1 } }); sfx.fail()
  toast('进线带电，禁止拆装和接线！请先断开“总电源”，再动手。', 'bad')
  return false
}
function commit(doc: CircuitDoc) { const { doc: old, past, sim } = get(); sim.setDoc(doc); set({ doc, past: [...past.slice(-99), old], future: [] }); autosave() }
/** 程序修改不涉及拆线，PLC 带电时也允许；在线修改下一个扫描周期生效 */
export function commitProgram(id: string, program: Program) { const { doc, past, sim } = get(), next = { ...doc, comps: doc.comps.map(c => c.id === id ? { ...c, program } : c) }; sim.setDoc(next); set({ doc: next, past: [...past.slice(-99), doc], future: [] }); autosave() }
/** 画面修改与程序一样可以在线下载 */
export function commitHmi(id: string, hmi: HmiProject) { const { doc, past, sim } = get(), next = { ...doc, comps: doc.comps.map(c => c.id === id ? { ...c, hmi } : c) }; sim.setDoc(next); set({ doc: next, past: [...past.slice(-99), doc], future: [] }); autosave() }
const sameWiring = (a: CircuitDoc, b: CircuitDoc) => a.wires === b.wires && a.comps.length === b.comps.length && a.comps.every((c, i) => c.id === b.comps[i].id && c.props === b.comps[i].props && c.fault === b.comps[i].fault)
export function undo() { const { past, doc, future, sim } = get(); if (!past.length || (!sameWiring(past[past.length - 1], doc) && !canEdit())) return; const d = past[past.length - 1]; sim.setDoc(d); set({ doc: d, past: past.slice(0, -1), future: [doc, ...future], sel: null, from: null }); autosave() }
export function redo() { const { past, doc, future, sim } = get(); if (!future.length || (!sameWiring(future[0], doc) && !canEdit())) return; sim.setDoc(future[0]); set({ doc: future[0], past: [...past, doc], future: future.slice(1), sel: null, from: null }); autosave() }

export function partsLeft(type: string) {
  const { mode, level, doc } = get()
  if (mode === 'sandbox') return Infinity
  const max = level?.parts[type] ?? 0
  return max - doc.comps.filter(c => c.type === type && !c.locked).length
}
/** 手机、平板等窄屏：左右两栏改为按需打开 */
export const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width:1000px)').matches
export function startPlacing(type: string | null) {
  if (type && !canEdit()) return
  if (type && partsLeft(type) <= 0) { toast(`本任务的${CATALOG[type].name}已领完`, 'warn'); return }
  set({ placing: type, from: null, sel: null })
}
export function placeComp(type: string, x: number, y: number) {
  const { doc } = get(), at = snapPlace(doc, type, x, y)
  if (!at) { toast(type === 'rail' ? '每排导轨都已经装好了' : CATALOG[type].mount === 'rail' && ![0, 1, 2].some(r => hasRail(doc, r)) ? '柜内还没有导轨，请先安装 DIN 导轨' : '安装位置已满，请先移走其他元件', 'warn'); return }
  const id = nextId(doc, type), props = { ...makeComp(id, type, 0, 0).props }
  if (type === 'thermal' && doc.comps.some(c => c.type === 'motor6')) props.Iset = 3.7 // 出厂默认值，需玩家自行整定
  commit(layoutParts({ ...doc, comps: [...doc.comps, makeComp(id, type, at.row, at.x, props)] }))
  sfx.place(); set({ placing: null, sel: { kind: 'comp', id } })
}
export function moveComp(id: string, x: number, y: number) {
  const { doc } = get(), c = doc.comps.find(q => q.id === id)!
  if (c.type === 'rail' && (c.locked || railBusy(doc, c.row))) { if (snapPlace(doc, 'rail', x, y, id)?.row !== c.row) toast(c.locked ? '这根导轨是现场装好的，不能移动' : '导轨上还有元件，要先移走', 'warn'); return }
  const at = snapPlace(doc, c.type, x, y, id)
  if (at && (at.row !== c.row || at.x !== c.x)) { commit({ ...doc, comps: doc.comps.map(q => q.id === id ? { ...q, ...at } : q) }); sfx.place() }
}
export function movePart(id: string, part: string, x: number, y: number) {
  const { doc } = get()
  commit({ ...doc, comps: doc.comps.map(q => q.id === id ? { ...q, parts: { ...q.parts, [part]: { x: Math.max(40, Math.round(x / 20) * 20), y: Math.max(40, Math.round(y / 20) * 20) } } } : q) })
}
export function relayout() { const { doc } = get(); commit(layoutParts({ ...doc, comps: doc.comps.map(c => ({ ...c, parts: {} })) })) }
export function beginWire(t: TermRef) { if (canEdit()) set({ from: t, sel: null }) }
export function finishWire(t: TermRef) {
  const { from, doc, triple, color } = get()
  set({ from: null })
  if (!from || from === t) return
  const pairs = triple ? expandTriple(doc, from, t) : [[from, t] as [string, string]]
  const wires = [...doc.wires]
  let added = 0
  for (const [a, b] of pairs) {
    if (wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) continue
    wires.push({ id: newWireId(), a, b, color: color === 'auto' ? autoColor(doc, a, b) : color, no: nextWireNo({ ...doc, wires }) }); added++
  }
  if (!added) { toast('这两个端子之间已经有导线了', 'warn'); return }
  commit({ ...doc, wires }); sfx.screw()
  const over = [from, t].find(r => wires.filter(w => w.a === r || w.b === r).length > 3)
  if (over) toast('一个端子压接超过 3 根线，实际工程中应改用接线端子分配', 'warn')
}
export function removeSel() {
  const { sel, doc, mode } = get()
  if (!sel || !canEdit()) return
  if (sel.kind === 'wire') { commit({ ...doc, wires: doc.wires.filter(w => w.id !== sel.id) }); sfx.screw(); set({ sel: null }); return }
  const c = doc.comps.find(q => q.id === sel.id)
  if (!c) return
  if (c.locked || mode === 'order') { toast(mode === 'order' ? '维修时不能拆走设备，可以“更换新件”' : '这是现场已装好的设备，不能拆除', 'warn'); return }
  if (c.type === 'rail' && railBusy(doc, c.row)) { toast('导轨上还有元件，要先拆走或移到别的导轨', 'warn'); return }
  commit({ ...doc, comps: doc.comps.filter(q => q.id !== c.id), wires: doc.wires.filter(w => splitRef(w.a)[0] !== c.id && splitRef(w.b)[0] !== c.id) }); set({ sel: null })
}
export function editComp(id: string, p: Partial<Comp>) { if (!canEdit()) return; const { doc, sim } = get(); commit({ ...doc, comps: doc.comps.map(c => c.id === id ? { ...c, ...p } : c) }); if ('fault' in p) sim.resetComp(id) }
/** 整定旋钮允许带电调节，与真实热继电器、时间继电器一致 */
export function tuneProp(id: string, key: string, v: number | string) {
  const live = key === 'Iset' || key === 'T' || key === 'load' || key === 'J' || ['use', 'f0', 'acc', 'dec', 'color'].includes(key)
  if (!live && !canEdit()) return
  const { doc, sim } = get(), c = doc.comps.find(q => q.id === id)!
  const next = { ...doc, comps: doc.comps.map(q => q.id === id ? { ...c, props: { ...c.props, [key]: v } } : q) }
  sim.setDoc(next); set({ doc: next, past: [...get().past.slice(-99), doc], future: [] }); autosave()
}
export function editWire(id: string, p: Partial<Wire>) { const { doc } = get(); if ('color' in p || 'no' in p || canEdit()) commit({ ...doc, wires: doc.wires.map(w => w.id === id ? { ...w, ...p } : w) }) }
/** 手工走线：只改变导线在柜内的位置，不影响连接关系。传 undefined 恢复自动走线 */
export function routeWire(id: string, path?: number[]) {
  if (get().sim.powered) return toast('带电时不要拨动导线，请先断开总电源', 'warn')
  // 拖平的折弯自动消失
  const p = path && [...path]
  if (p) for (let i = 0; i + 2 < p.length; i++) if (Math.abs(p[i] - p[i + 2]) < 5) { p.splice(i + 1, 2); i = -1 }
  const { doc } = get(); commit({ ...doc, wires: doc.wires.map(w => { if (w.id !== id) return w; const { path: _, ...r } = w; return p ? { ...r, path: p } : r }) })
}
/** 在指定的一段上增加折弯：不指定时选最长的一段 */
export function bendWire(id: string, pts: Pt[], seg?: number, at?: number) {
  const { doc, sim } = get(), path = pathOf(pts)
  if (sim.powered) return toast('带电时不要拨动导线，请先断开总电源', 'warn')
  if (path.length + 2 > PATH_MAX) return toast('这根导线的折弯已经够多了', 'warn')
  const len = (i: number) => Math.abs(pts[i + 2][0] - pts[i + 1][0]) + Math.abs(pts[i + 2][1] - pts[i + 1][1])
  const i = seg ?? path.map((_, k) => k).sort((a, b) => len(b) - len(a))[0], h = i % 2 ? 1 : 0, mid = at ?? (pts[i + 1][h] + pts[i + 2][h]) / 2
  // 断开后把后半段错开一点，玩家能看见新折弯并继续拖动
  const next = splitPath(path, i, mid), lim = i % 2 ? SHEET.w : SHEET.h; next[i + 2] = next[i + 2] + 14 > lim - 4 ? next[i + 2] - 14 : next[i + 2] + 14
  commit({ ...doc, wires: doc.wires.map(w => w.id === id ? { ...w, path: next } : w) })
}
/** 更换新件：清除故障与损坏，并计入维修费用 */
export function replaceComp(id: string) {
  if (!canEdit()) return
  const { doc, sim, stats } = get(), c = doc.comps.find(q => q.id === id)!
  const next = { ...doc, comps: doc.comps.map(q => q.id === id ? { ...q, fault: undefined, props: { ...q.props, preTripped: false } } : q) }
  commit(next); sim.resetComp(id); sfx.place()
  const p = get().profile, own = get().mode === 'order' && (p.stock[c.type] ?? 0) > 0, fee = get().mode !== 'order' || own ? 0 : rushPrice(p, c.type)
  if (own) setProfile({ ...p, stock: { ...p.stock, [c.type]: p.stock[c.type] - 1 } })
  set({ stats: { ...stats, cost: stats.cost + CATALOG[c.type].price, bill: stats.bill + fee } }); toast(get().mode !== 'order' ? `${c.tag} 已更换新件，由公司提供` : fee ? `${c.tag} 已更换，临时调货 ¥${fee}，结算时扣除` : `${c.tag} 已更换，使用库存备件一只`, 'ok')
}
export function repairWire(id: string) {
  if (!canEdit()) return
  const { doc, stats } = get()
  commit({ ...doc, wires: doc.wires.map(w => w.id === id ? { ...w, fault: undefined } : w) }); sfx.screw()
  set({ stats: { ...stats, cost: stats.cost + 5, bill: stats.bill + 5 } }); toast('导线已重新压接并紧固，费用 ¥5', 'ok')
}

/* —— 操作设备 —— */
export function togglePower() {
  const { sim } = get(); unlockAudio()
  const on = !sim.powered
  if (!sim.doc.comps.some(c => c.type.startsWith('power'))) { toast('还没有安装电源', 'warn'); return }
  set({ from: null, placing: null }); sfx.button(); sim.setPower(on); sim.step()
  if (on && sim.powered && sim.doc.comps.some(c => /^qf/.test(c.type) && !sim.st[c.id].on)) toast('总电源已送电。柜内断路器还未合闸，点击它的手柄合闸。')
  bump()
}
export const HOLD = new Set(['btnNO', 'btnNC', 'btnDual'])
export const OPERABLE = new Set(['btnNO', 'btnNC', 'btnDual', 'estop', 'selector', 'limit', 'prox', 'photo', 'qf1', 'qf3', 'power1', 'power3', 'thermal'])
export function operate(id: string, down: boolean, zone?: 'reset' | 'test') {
  const { sim, doc } = get(), c = doc.comps.find(q => q.id === id), s = sim.st[id]
  if (!c || !s) return
  unlockAudio()
  if (HOLD.has(c.type)) { if (s.on !== down) { s.on = down; sfx.button() } }
  else if (!down) return
  else if (c.type.startsWith('power')) return togglePower()
  else if (c.type === 'thermal') {
    if (zone === 'test') { s.tripped = true; sim.emit('info', `${c.tag} 手动测试脱扣`, id) }
    else if (s.tripped) { if (s.th > 1.05) { toast('双金属片还没冷却，稍等片刻再复位', 'warn'); return } s.tripped = false; sim.emit('info', `${c.tag} 已复位`, id) }
    sfx.button()
  } else if (c.type === 'qf1' || c.type === 'qf3') { s.on = !s.on; s.tripped = false; if (s.on) s.th = Math.min(s.th ?? 0, 1); sfx.contactorOff(); sim.emit('info', `${c.tag} ${s.on ? '合闸' : '分闸'}`, id) }
  else { s.on = !s.on; sfx.button() }
  bump()
}
export const bump = () => set(s => ({ frame: s.frame + 1 }))

/* —— 万用表 —— */
export function setMeter(p: Partial<State['meter']>) { set(s => ({ meter: { ...s.meter, ...p }, from: null })); measure() }
export function probe(which: 'red' | 'black', t: TermRef | null) {
  const { meter, stats } = get()
  const m = { ...meter, [which]: t, next: which === 'red' ? 'black' as const : 'red' as const }
  const both = m.red && m.black && t && m.mode !== 'OFF'
  if (both) set(s => ({ profile: { ...s.profile, n: { ...s.profile.n, measure: s.profile.n.measure + 1 } } }))
  set({ meter: m, ...(both ? { stats: { ...stats, measures: stats.measures + 1 } } : {}) })
  if (t && m.mode === 'OFF') toast('先把万用表旋钮转到需要的档位')
  measure()
  const r = get().meter.reading
  if (both && r && hasTool(get().profile, 'logger')) set(s => ({ meter: { ...s.meter, past: [`${m.red!.replace(':', '.')} 对 ${m.black!.replace(':', '.')}　${r.text} ${r.unit}`, ...s.meter.past].slice(0, 6) } }))
}
let warned = ''
export function measure() {
  const { meter: m, sim, stats } = get()
  if (!m.open) return
  const r = m.red && m.black && m.mode !== 'OFF' ? sim.measure(m.mode, m.red, m.black) : null
  if (r?.warn && warned !== m.red + m.black! + m.mode) { warned = m.red + m.black! + m.mode; toast(r.warn, 'bad'); set({ stats: { ...stats, live: stats.live + 1 } }) }
  if (!r?.warn) warned = ''
  if (r?.text !== m.reading?.text || r?.unit !== m.reading?.unit || r?.beep !== m.reading?.beep) set(s => ({ meter: { ...s.meter, reading: r } }))
}

/* —— 提示、验收 —— */
let tipAt = { id: '', i: 0 }
export function hintNext() {
  const { mode, level, order, doc, stats } = get()
  if (mode === 'order' && order) {
    const n = Math.min(3, stats.hints + 1)
    set({ stats: { ...stats, hints: n }, hint: { text: ['检查方向', '可疑回路', '详细原因'][n - 1] + '：' + order.hints[n - 1], terms: [] } }); return
  }
  if (!level) return
  if (level.repair || level.custom) {
    const i = tipAt.id === level.id ? Math.min(level.tips!.length - 1, tipAt.i + 1) : 0; tipAt = { id: level.id, i }
    set({ stats: { ...stats, hints: stats.hints + 1 }, hint: { text: level.tips!.length ? `提示 ${i + 1}/${level.tips!.length}：${level.tips![i]}` : '作者没有写提示。', terms: [] } }); return
  }
  set({ stats: { ...stats, hints: stats.hints + 1 } })
  const { part, wire, id } = nextGap(level, doc)
  if (part) { set({ hint: { text: `从元件柜领取“${CATALOG[part].name}”，拖到导轨上安装。`, terms: [] } }); return }
  if (wire) { set({ hint: { text: `参考接法的下一根线：${termName(doc, wire[0])} → ${termName(doc, wire[1])}（已高亮）。你也可以用自己的接法。`, terms: [...wire] } }); return }
  const bad = level.reference.comps.find(r => Object.entries(r.props).some(([k, v]) => k !== 'coil' && doc.comps.find(c => c.id === id(r.id))?.props[k] !== v && ['Iset', 'In'].includes(k) && doc.comps.some(c => c.type === 'motor6')))
  if (bad) { set({ hint: { text: `请核对 ${bad.tag} 的整定参数：参考值 ${bad.type === 'thermal' ? '15.4A' : 'D32'}。选中元件后在“属性”中调整。`, terms: [] } }); return }
  if (level.tips) {
    const all = doc.comps.filter(c => c.type === 'plc'), er = all.flatMap(c => checkProgram(c.program ?? emptyProgram()).filter(d => d.level === 'error').map(d => (all.length > 1 ? c.tag + ' ' : '') + d.msg))[0]
    if (er) { set({ hint: { text: '程序检查：' + er, terms: [] } }); return }
    const i = tipAt.id === level.id ? Math.min(level.tips.length - 1, tipAt.i + 1) : 0; tipAt = { id: level.id, i }
    set({ hint: { text: `接线已连通。编程思路 ${i + 1}/${level.tips.length}：${level.tips[i]}`, terms: [] } }); return
  }
  set({ hint: { text: '参考接法中的导线都已连通。合上总电源和断路器试运行，然后点“提交验收”。', terms: [] } })
}
export function submit() {
  const { mode, level, order, doc, stats, profile, sim } = get()
  if (mode === 'sandbox' || !level) return
  sim.setPower(false)
  if (mode === 'order' && order) {
    const items = orderSolved(order, doc), ratio = items.reduce((a, i) => a + (i.ok ? i.points : 0), 0) / items.reduce((a, i) => a + i.points, 0), pass = items.every(i => i.ok)
    const { rows, total } = scoreRepair(order, { time: stats.time, measures: stats.measures, cost: stats.cost, mistakes: stats.trips + stats.live, hints: Math.min(3, stats.hints) }, ratio, { hint: 1 - 0.2 * skill(profile, 'diag'), time: 1 + 0.1 * skill(profile, 'speed'), safe: 4 - skill(profile, 'safe') })
    finish(items, pass, total, rows, 'orders', order.id, order.pay, order.exp); return
  }
  const items = verifyLevel(level, doc), max = items.reduce((a, i) => a + i.points, 0), got = items.reduce((a, i) => a + (i.ok ? i.points : 0), 0), pass = items.every(i => i.ok)
  const rows = [
    { name: '功能与安全验收', got: Math.round(70 * got / max), max: 70 },
    { name: `用时 ${Math.floor(stats.time / 60)} 分 ${Math.round(stats.time % 60)} 秒`, got: Math.round(15 * Math.max(0, Math.min(1, 2 - stats.time / (level.parTime * (1 + 0.1 * skill(profile, 'speed')))))), max: 15 },
    { name: `安全操作（事故 ${stats.trips} 次，带电违章 ${stats.live} 次）`, got: Math.max(0, 15 - stats.trips * (4 - skill(profile, 'safe')) - stats.live * (3 - skill(profile, 'safe'))), max: 15 },
    { name: `接线提示 ${stats.hints} 次`, got: -Math.min(15, stats.hints), max: 0 },
  ]
  finish(items, pass, Math.max(0, rows.reduce((a, r) => a + r.got, 0)), rows, 'levels', level.id, level.reward.coin, level.reward.exp)
  function finish(items: CheckItem[], pass: boolean, score: number, rows: Report['rows'], bucket: 'levels' | 'orders', id: string, coin: number, exp: number) {
    const stars = !pass ? 0 : score >= 85 ? 3 : score >= 65 ? 2 : 1
    let reward: Report['reward']
    if (level?.custom) { if (pass && !level.testing) { const c = get().customs, old = c.find(q => q.id === level.id); if (old && score > (old.best ?? 0)) putCustom({ ...old, best: score }) } }
    else if (pass && get().mode !== 'reference') {
      const isOrder = bucket === 'orders', old = profile[bucket][id], first = order?.rand || !old?.stars
      const k = first ? 1 : 0.2 + 0.1 * skill(profile, 'teach'), clean = !stats.trips && !stats.live
      const wage = Math.round(coin * k * (0.7 + stars * 0.1) * (isOrder ? payFactor(profile) : 1)), gain = Math.round(exp * k * (isOrder ? 1 : 1 + 0.05 * skill(profile, 'prog')))
      const review = isOrder ? rate(score, rows) : undefined, parts = stats.bill
      reward = { coin: wage, exp: gain, first: !!first, parts, review }
      const rec = !old || score > old.score ? { score, stars, time: stats.time } : old, n = profile.n
      set({ stats: { ...stats, bill: 0 } })
      setProfile({
        ...profile, coin: Math.max(0, profile.coin + wage - parts), exp: profile.exp + gain,
        ...(order?.rand ? { board: profile.board.filter(j => j.id !== id) } : { [bucket]: { ...profile[bucket], [id]: rec } }),
        rep: review ? [...profile.rep, review.star].slice(-20) : profile.rep,
        log: [{ at: Date.now(), title: isOrder ? `维修 ${order!.client}` : `第 ${level!.no} 关 ${level!.title}`, score, stars, wage, parts, exp: gain, star: review?.star, review: review?.text }, ...profile.log].slice(0, 60),
        n: { ...n, accident: n.accident + stats.trips + stats.live, clean: clean ? n.clean + 1 : 0, nohint: n.nohint + (isOrder && !stats.hints ? 1 : 0), rand: n.rand + (order?.rand ? 1 : 0), spent: n.spent + parts, earned: n.earned + wage },
      } as Profile)
    }
    ;(pass ? sfx.win : sfx.fail)()
    set({ report: { items, pass, stars, score, rows, reward } })
  }
}
export const levelUnlocked = (i: number) => i === 0 || !!get().profile.levels[LEVELS[i - 1].id]?.stars
/** 几个代表性关卡一直开放，不必按顺序解锁 */
export const levelOpen = (i: number) => levelUnlocked(i) || ['latch', 'plclamp', 'count', 'arm'].includes(LEVELS[i].id)
export const orderUnlocked = (o: FaultOrder) => !!get().profile.levels[o.level]?.stars
export { ACHS, LEVELS, ORDERS, jobOrder }

/* —— 导入导出 —— */
export const exportJson = () => JSON.stringify({ app: 'engineer-simulator', ...get().doc }, null, 1)
/** 外部文件里的程序逐项重建，不直接信任其结构 */
function cleanProgram(p: any): Program {
  const str = (v: unknown, d = '') => typeof v === 'string' ? v.slice(0, 60) : d, arr = (v: unknown): any[] => Array.isArray(v) ? v.slice(0, 200) : []
  const el = (e: any) => { if (!Object.hasOwn(OP_INFO, e?.op)) throw new Error('PLC 指令无效'); return elem(e.op, { a: str(e.a), b: str(e.b), c: str(e.c), cmp: str(e.cmp), ...(e.op === 'CALL' && { args: Object.fromEntries(Object.entries(e.args ?? {}).slice(0, 40).map(([k, v]) => [str(k), str(v)])) }) }) }
  const ser = (s: any, n = 0): Series => { if (n > 12) throw new Error('PLC 程序嵌套过深'); return series(arr(s?.items).map(i => i?.t === 'P' ? { t: 'P' as const, id: uid(), items: arr(i.items).map(b => ser(b, n + 1)) } : el(i))) }
  const netsOf = (v: unknown) => arr(v).map(n => ({ id: uid(), comment: str(n?.comment), logic: ser(n?.logic), outs: arr(n?.outs).map(el) })), nets = netsOf(p?.networks)
  const blocks = arr(p?.blocks).slice(0, BLOCK_MAX).map((b): Block => { const q = netsOf(b?.networks); return { id: uid(), kind: b?.kind === 'SUB' ? 'SUB' : 'FB', name: str(b?.name), note: str(b?.note), vars: arr(b?.vars).slice(0, VAR_MAX).map(v => ({ name: str(v?.name), dir: v?.dir === 'in' || v?.dir === 'out' ? v.dir : 'var', type: v?.type === 'INT' ? 'INT' : 'BOOL' })), networks: q.length ? q : emptyProgram().networks } })
  return { ...(blocks.length && { blocks }), networks: nets.length ? nets : emptyProgram().networks, symbols: Object.fromEntries(Object.entries(p?.symbols ?? {}).slice(0, 400).map(([k, v]: [string, any]) => [k, { name: str(v?.name), note: str(v?.note) }])), watch: arr(p?.watch).map(w => str(w)).filter(Boolean) }
}
function cleanHmi(p: any): HmiProject {
  const n = (v: unknown, d: number, lo = -1e6, hi = 1e6) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v as number)) : d, str = (v: unknown, k = 24) => typeof v === 'string' ? v.slice(0, k) : ''
  const pages = (Array.isArray(p?.pages) ? p.pages.slice(0, PAGE_MAX) : []).map((q: unknown, i: number) => str(q, 12) || '画面 ' + (i + 1)), pg = (v: unknown) => Number.isInteger(v) && (v as number) > 0 && (v as number) < pages.length ? v as number : 0
  const pops = (Array.isArray(p?.pops) ? p.pops : []).filter((q: unknown, i: number, a: unknown[]) => pg(q) && a.indexOf(q) === i), lv = (v: unknown) => n(v, 0, 0, 3) | 0
  const seen = new Set<string>(), users = (Array.isArray(p?.users) ? p.users.slice(0, USER_MAX) : []).map((q: any, i: number) => { let id = str(q?.id, 40); if (!id || seen.has(id)) id = uid(); seen.add(id); return { id, name: str(q?.name, 10) || '用户 ' + (i + 1), pin: str(q?.pin, 8).replace(/\D/g, '') || '0', lv: Math.max(1, lv(q?.lv)) } })
  return { ...(pages.length ? { pages } : {}), ...(pops.length ? { pops } : {}), ...(users.length ? { users } : {}), ...(p?.out > 0 ? { out: n(p.out, 0, 0, 3600) } : {}), items: (Array.isArray(p?.items) ? p.items.slice(0, 120) : []).flatMap((i: any) => { const d = PALETTE.find(q => q.it.t === i?.t)?.it; return d ? [{ ...d, id: uid(), x: n(i.x, 0, 0, HMI_W), y: n(i.y, 0, 0, HMI_H), w: n(i.w, d.w, 20, HMI_W), h: n(i.h, d.h, 20, HMI_H), label: str(i.label), a: str(i.a, 12), mode: i.mode in MODES ? i.mode : d.mode, color: str(i.color, 8) || d.color, min: n(i.min, d.min ?? 0), max: n(i.max, d.max ?? 100), unit: str(i.unit, 8), ...(pg(i.page) ? { page: pg(i.page) } : {}), ...(lv(i.lv) && ['btn', 'input', 'page'].includes(d.t) ? { lv: lv(i.lv) } : {}), ...(i.shut === true && d.t === 'btn' ? { shut: true } : {}), ...(d.t === 'page' ? { to: pg(i.to) } : {}), ...(d.alarms ? { alarms: (Array.isArray(i.alarms) ? i.alarms.slice(0, 20) : []).map((q: any) => ({ a: str(q?.a, 12), msg: str(q?.msg) })) } : {}) }] : [] }) }
}
/** 外部工程数据逐项校验并重新摆放，不合法时抛出异常 */
export function cleanDoc(d: any): CircuitDoc {
    if (d?.version !== 1 || !Array.isArray(d.comps) || !Array.isArray(d.wires)) throw new Error('不是本游戏的工程文件')
    const ids = new Set<string>()
    const comps: Comp[] = d.comps.map((c: any) => {
      if (!CATALOG[c.type] || typeof c.id !== 'string' || c.id.includes(':') || ids.has(c.id)) throw new Error('元件数据无效')
      ids.add(c.id)
      const base = makeComp(c.id, c.type, 0, 0)
      const props = Object.fromEntries(CATALOG[c.type].props.map(p => { const v = c.props?.[p.key]; return [p.key, p.kind === 'number' ? (Number.isFinite(v) ? Math.min(p.max!, Math.max(p.min!, v)) : p.def) : p.options!.some(o => o.v === v) ? v : p.def] }))
      return { ...base, tag: String(c.tag ?? c.id).slice(0, 12), row: [0, 1, 2, 3].includes(c.row) ? c.row : 0, x: Number.isFinite(c.x) ? c.x : 60, props, fault: CATALOG[c.type].faults[c.fault] ? c.fault : undefined, ...(c.type === 'plc' ? { program: cleanProgram(c.program) } : {}), ...(c.type === 'hmi' ? { hmi: cleanHmi(c.hmi) } : {}) }
    })
    const placed: CircuitDoc = { version: 1, comps: [], wires: [], ...(d.bare === true ? { bare: true } : {}) }
    comps.sort((a, b) => Number(b.type === 'rail') - Number(a.type === 'rail')) // 先装导轨
    for (const c of comps) { const y = c.row * 212 + 126, w = GEO[c.type].w / 2; const at = snapPlace(placed, c.type, c.x + w, y) ?? { row: c.row, x: c.x }; const same = Math.abs(at.x - c.x) < 200 ? { row: c.row, x: c.x } : at; placed.comps.push({ ...c, ...same }) }
    const okRef = (r: unknown) => typeof r === 'string' && (() => { const [id, t] = splitRef(r); const c = comps.find(q => q.id === id); return !!c && CATALOG[c.type].terms.includes(t) })()
    const wires: Wire[] = d.wires.filter((w: any) => okRef(w.a) && okRef(w.b)).map((w: any, i: number) => ({ id: 'i' + i, a: w.a, b: w.b, color: String(w.color ?? 'black'), no: String(w.no ?? i + 1).slice(0, 8), ...(Array.isArray(w.path) && w.path.length % 2 === 1 && w.path.length <= PATH_MAX && w.path.every((v: unknown, k: number) => Number.isFinite(v) && (v as number) >= 0 && (v as number) <= (k % 2 ? SHEET.w : SHEET.h)) ? { path: w.path.map(Math.round) } : {}) }))
    return { ...placed, wires }
}
export function importJson(text: string): string | null {
  try {
    const d = JSON.parse(text)
    if (d.kind === 'level') return '这是自制关卡文件，请到“关卡任务”页面底部导入'
    enter(withRails(cleanDoc(d)), { mode: 'sandbox' }); autosave(); return null
  } catch (e) { return '无法读取：' + (e as Error).message }
}
/* —— 自制关卡 —— */
export function putCustom(c: CustomLevel) { const l = get().customs, next = l.some(q => q.id === c.id) ? l.map(q => q.id === c.id ? c : q) : [...l, c]; set({ customs: next }); void save('customs', next) }
export function removeCustom(id: string) { const next = get().customs.filter(q => q.id !== id); set({ customs: next }); void save('customs', next) }
export const openCustom = (c: CustomLevel, restart = false) => openLevel(customLevel(c), restart)
/** 作者试玩：不存进度，返回时回到自由接线台 */
export function tryCustom(c: CustomLevel) { const l = { ...customLevel(c), id: 'try', testing: true }; enter(presetDoc(l), { mode: 'level', level: l }) }
export function editCustom(c: CustomLevel) { enter(withRails(structuredClone(c.solution)), { mode: 'sandbox' }); autosave() }
export async function saveSlot(name: string) { const idx = (await load<string[]>('slots')) ?? []; await save('slot:' + name, get().doc); if (!idx.includes(name)) await save('slots', [...idx, name]) }
export const listSlots = async () => (await load<string[]>('slots')) ?? []
export async function openSlot(name: string) { const d = await load<CircuitDoc>('slot:' + name); if (d) { enter(withRails(d), { mode: 'sandbox' }); autosave() } }
export async function deleteSlot(name: string) { await save('slots', (await listSlots()).filter(n => n !== name)) }

/* —— 实时仿真循环 —— */
let roomOn = '', last = 0, acc = 0, lastBump = 0, lastVer = -1, lastMeter = 0
export function tick(now: number) {
  const { screen, sim, report } = get()
  const el = Math.min(0.1, (now - last) / 1000); last = now
  if (screen !== roomOn) { roomOn = screen; roomTone(screen === 'factory'); if (screen !== 'factory') distant(0, 0, 0) }
  if (screen !== 'work' && screen !== 'factory') return
  if (!report) {
    acc += el
    let n = 0
    while (acc >= DT && n++ < 10) { sim.step(DT); if (screen === 'factory') for (const s of floor.values()) s.step(DT); acc -= DT }
    if (n >= 10) acc = 0
    if (!document.hidden) get().stats.time += el
  }
  const plcOn = sim.doc.comps.some(c => (c.type === 'plc' && get().view === 'plc' || c.type === 'hmi') && sim.st[c.id].ok)
  let speed = 0, stall = false, buzzer = false, moving = sim.version !== lastVer || (plcOn && now - lastBump > 80)
  for (const c of sim.doc.comps) {
    const s = sim.st[c.id]
    if (s.w !== undefined) { if (Math.abs(s.w) > Math.abs(speed)) speed = s.w; if (s.w) moving = true; if (s.lossPhase && Math.abs(s.w) < 0.05) stall = true }
    if (c.type === 'buzzer' && s.lum > 0.5) buzzer = true
    if (s.weak) stall = true
    if (s.v || s.in || s.out || s.f > 0 && c.type === 'vfd' || s.turn || Array.isArray(s.Y) && s.Y.some(Boolean)) moving = true
    if (s.th > 0.01 || s.et > 0 || (s.pos > 0 && s.pos < 1) || (s.lum > 0 && s.lum < 0.98)) moving = true
  }
  ambient(speed, stall, !!get().meter.reading?.beep, buzzer)
  if (now - lastMeter > 250) { lastMeter = now; measure() }
  if (moving && now - lastBump > 33) { lastBump = now; lastVer = sim.version; bump() }
}
