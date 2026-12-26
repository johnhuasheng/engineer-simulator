import { create } from 'zustand'
import { BLOCK_MAX, callSites, COILS, elem, emptyProgram, goodName, network, parseLadder, series, uid, units, VAR_MAX, walk, watchRef, type Block, type BlockVar, type Elem, type Network, type Op, type Par, type Program, type Series } from '../engine/plc'
import { sfx } from '../audio/sound'
import { load, save } from './db'
import { bump, commitProgram, narrow, toast, useGame } from './store'

/** 梯形图编辑：光标与纯函数式修改。程序存放在 PLC 元件上，与接线共用撤销、存档。 */
export type Cursor = { net: number } & ({ k: 'slot'; series: string; i: number } | { k: 'elem'; series: string; from: number; to: number } | { k: 'out'; i: number } | { k: 'net' })
/** 剪贴板：整段网络、一串触点（含并联块）或一个输出 */
export type Clip = { k: 'net'; net: Network } | { k: 'items'; items: Series['items'] } | { k: 'out'; e: Elem }
export const usePlc = create<{ /** 正在编辑的程序块，null 为主程序 */ blk: string | null; /** 监控哪一处调用 */ site: string; id: string | null; cur: Cursor; drag: Op | null; tab: 'inst' | 'vars' | 'watch'; clip: Clip | null }>(() => ({ blk: null, site: '', clip: null, id: null, cur: { net: 0, k: 'net' }, drag: null, tab: 'inst' }))

export const plcs = () => useGame.getState().doc.comps.filter(c => c.type === 'plc')
export const current = () => { const all = plcs(); return all.find(c => c.id === usePlc.getState().id) ?? all[0] }
export const program = (): Program => current()?.program ?? emptyProgram()

export const blockOf = (p: Program) => p.blocks?.find(b => b.id === usePlc.getState().blk)
/** 正在编辑的网络所在的容器：某个块，或主程序 */
export const scopeOf = (p: Program): { networks: Network[] } => blockOf(p) ?? p
export const openBlock = (blk: string | null, net = 0) => usePlc.setState({ blk, cur: { net, k: 'net' } })

export function findSeries(root: Series, id: string, parent?: Par): { s: Series; parent?: Par } | null {
  if (root.id === id) return { s: root, parent }
  for (const i of root.items) if (i.t === 'P') for (const b of i.items) { const r = findSeries(b, id, i); if (r) return r }
  return null
}
function edit(f: (p: Program) => Cursor | void) {
  const c = current(); if (!c) return
  const p = structuredClone(c.program ?? emptyProgram()), cur = f(p)
  commitProgram(c.id, p); if (cur) usePlc.setState({ cur })
}
const clean = (s: Series) => { // 去掉只剩一条支路的并联
  for (let i = 0; i < s.items.length; i++) { const q = s.items[i]; if (q.t !== 'P') continue; q.items.forEach(clean); if (q.items.length === 0) s.items.splice(i--, 1); else if (q.items.length === 1) { s.items.splice(i, 1, ...q.items[0].items); i-- } }
}
export function insertOp(op: Op, at?: Cursor) {
  if (at) usePlc.setState({ cur: at })
  const cur = usePlc.getState().cur
  sfx.button()
  edit(p => {
    const nw = scopeOf(p).networks[cur.net]; if (!nw) return
    const e = elem(op)
    if (op === 'CALL') { const me = blockOf(p), b = p.blocks?.find(q => q !== me); Object.assign(e, callTo(p, b)) }
    if (COILS.includes(op)) { const i = cur.k === 'out' ? cur.i + 1 : nw.outs.length; nw.outs.splice(i, 0, e); return { net: cur.net, k: 'out', i } }
    let sid = nw.logic.id, i = nw.logic.items.length
    if (cur.k === 'slot') { sid = cur.series; i = cur.i } else if (cur.k === 'elem') { sid = cur.series; i = cur.to + 1 }
    const f = findSeries(nw.logic, sid); if (!f) return
    f.s.items.splice(i, 0, e)
    return { net: cur.net, k: 'elem', series: sid, from: i, to: i }
  })
  usePlc.setState({ tab: 'inst' })
  if (narrow()) useGame.setState({ drawer: 'info' })
}
export function branch() {
  const cur = usePlc.getState().cur
  if (cur.k !== 'elem' && cur.k !== 'slot') { toast('先选中要并联的触点（按住 Shift 再点可以选中一段）', 'warn'); return }
  edit(p => {
    const nw = scopeOf(p).networks[cur.net], f = nw && findSeries(nw.logic, cur.series), nb = series(); if (!f) return
    if (f.parent && (cur.k === 'slot' || (cur.from === 0 && cur.to === f.s.items.length - 1))) { f.parent.items.splice(f.parent.items.indexOf(f.s) + 1, 0, nb); return { net: cur.net, k: 'slot', series: nb.id, i: 0 } }
    if (cur.k === 'slot') { toast('先选中要并联的触点', 'warn'); return }
    const cut = f.s.items.splice(cur.from, cur.to - cur.from + 1)
    if (cut.length === 1 && cut[0].t === 'P') { cut[0].items.push(nb); f.s.items.splice(cur.from, 0, cut[0]) } else f.s.items.splice(cur.from, 0, { t: 'P', id: uid(), items: [series(cut), nb] })
    return { net: cur.net, k: 'slot', series: nb.id, i: 0 }
  })
}
export function remove() {
  const cur = usePlc.getState().cur
  edit(p => {
    const nw = scopeOf(p).networks[cur.net]; if (!nw) return
    if (cur.k === 'out') { nw.outs.splice(cur.i, 1); return { net: cur.net, k: 'net' } }
    if (cur.k === 'elem' || cur.k === 'slot') {
      const f = findSeries(nw.logic, cur.series); if (!f) return
      if (cur.k === 'elem') f.s.items.splice(cur.from, cur.to - cur.from + 1)
      if (f.parent && !f.s.items.length) f.parent.items.splice(f.parent.items.indexOf(f.s), 1)
      clean(nw.logic); return { net: cur.net, k: 'net' }
    }
    if (scopeOf(p).networks.length > 1) { scopeOf(p).networks.splice(cur.net, 1); return { net: Math.max(0, cur.net - 1), k: 'net' } }
    scopeOf(p).networks[0] = network(); return { net: 0, k: 'net' }
  })
}
/* —— 复制与粘贴：可以跨网络、跨 PLC、跨关卡 —— */
const freshS = (s: Series): Series => ({ ...s, id: uid(), items: s.items.map(freshI) })
const freshI = (i: Series['items'][number]): Series['items'][number] => i.t === 'P' ? { ...i, id: uid(), items: i.items.map(freshS) } : { ...i, id: uid() }
const freshN = (n: Network): Network => ({ ...n, id: uid(), logic: freshS(n.logic), outs: n.outs.map(o => ({ ...o, id: uid() })) })
export function copy(): boolean {
  const cur = usePlc.getState().cur, nw = scopeOf(program()).networks[cur.net]; if (!nw) return false
  let clip: Clip | null = null
  if (cur.k === 'net') clip = { k: 'net', net: nw }
  else if (cur.k === 'out') { const e = nw.outs[cur.i]; if (e) clip = { k: 'out', e } }
  else if (cur.k === 'elem') { const s = findSeries(nw.logic, cur.series)?.s; if (s) clip = { k: 'items', items: s.items.slice(cur.from, cur.to + 1) } }
  if (!clip) { toast('先选中触点、线圈，或点网络标题选中整个网络', 'warn'); return false }
  usePlc.setState({ clip: structuredClone(clip) }); sfx.button(); return true
}
export const cut = () => { if (copy()) remove() }
export function paste() {
  const { clip, cur } = usePlc.getState(); if (!clip) { toast('还没有复制任何内容', 'warn'); return }
  edit(p => {
    if (clip.k === 'net') { const i = Math.min(cur.net + 1, scopeOf(p).networks.length); scopeOf(p).networks.splice(i, 0, freshN(structuredClone(clip.net))); return { net: i, k: 'net' } }
    const nw = scopeOf(p).networks[cur.net]; if (!nw) return
    if (clip.k === 'out') { const i = cur.k === 'out' ? cur.i + 1 : nw.outs.length; nw.outs.splice(i, 0, { ...clip.e, id: uid() }); return { net: cur.net, k: 'out', i } }
    let s = nw.logic, i = s.items.length
    if (cur.k === 'slot' || cur.k === 'elem') { const f = findSeries(nw.logic, cur.series); if (f) { s = f.s; i = cur.k === 'slot' ? cur.i : cur.to + 1 } }
    s.items.splice(i, 0, ...structuredClone(clip.items).map(freshI)); return { net: cur.net, k: 'elem', series: s.id, from: i, to: i + clip.items.length - 1 }
  })
  sfx.button()
}
export const addNetwork = () => edit(p => { const i = usePlc.getState().cur.net + 1; scopeOf(p).networks.splice(i, 0, network()); return { net: i, k: 'net' } })
export const moveNetwork = (d: -1 | 1) => edit(p => { const i = usePlc.getState().cur.net, j = i + d; if (j < 0 || j >= scopeOf(p).networks.length) return; [scopeOf(p).networks[i], scopeOf(p).networks[j]] = [scopeOf(p).networks[j], scopeOf(p).networks[i]]; return { net: j, k: 'net' } })
export const setComment = (i: number, t: string) => edit(p => { scopeOf(p).networks[i].comment = t })
export function selected(): Elem | null {
  const cur = usePlc.getState().cur, nw: Network | undefined = scopeOf(program()).networks[cur.net]
  if (!nw) return null
  if (cur.k === 'out') return nw.outs[cur.i] ?? null
  if (cur.k === 'elem' && cur.from === cur.to) { const e = findSeries(nw.logic, cur.series)?.s.items[cur.from]; return e?.t === 'E' ? e : null }
  return null
}
const pick = (p: Program): Elem | null => {
  const cur = usePlc.getState().cur, nw = scopeOf(p).networks[cur.net]
  const e = !nw ? null : cur.k === 'out' ? nw.outs[cur.i] : cur.k === 'elem' ? findSeries(nw.logic, cur.series)?.s.items[cur.from] : null
  return e?.t === 'E' ? e : null
}
export const setParam = (patch: Partial<Elem>) => edit(p => { const e = pick(p); if (e) Object.assign(e, patch) })
/* —— 程序块 —— */
/** 指向某个块的调用参数；功能块自动取一个没用过的背景数据名 */
function callTo(p: Program, b?: Block): Pick<Elem, 'a' | 'b' | 'args'> {
  const used = new Set(scopeOf(p).networks.flatMap(n => [...walk(n.logic)]).filter(e => e.op === 'CALL').map(e => e.b))
  let k = 1; while (used.has('DB' + k)) k++
  return { a: b?.name ?? '', b: b?.kind === 'SUB' ? '' : 'DB' + k, args: {} }
}
export const setCall = (name: string) => edit(p => { const e = pick(p); if (e) Object.assign(e, callTo(p, p.blocks?.find(b => b.name === name))) })
export const setArg = (name: string, v: string) => edit(p => { const e = pick(p); if (!e) return; const a = { ...e.args }; if (v) a[name] = v; else delete a[name]; e.args = a })
const freeName = (base: string, taken: (s: string) => boolean) => { let k = 1; while (taken(base + k)) k++; return base + k }
export function addBlock(kind: Block['kind']) {
  if ((program().blocks?.length ?? 0) >= BLOCK_MAX) { toast(`最多 ${BLOCK_MAX} 个程序块`, 'warn'); return }
  const b: Block = { id: uid(), kind, name: '', note: '', vars: [], networks: [network()] }
  edit(p => { b.name = freeName(kind === 'FB' ? '功能块' : '子程序', s => !!p.blocks?.some(q => q.name === s)); (p.blocks ??= []).push(b) })
  openBlock(b.id); sfx.button()
}
/** 可直接运行的示例：带延时和自锁的电动机启停 */
export function addExample() {
  const b = parseLadder(`@FB 电机启停 (启动 停止 延时:INT) (运行) (请求)
按启动后自锁，停止优先 | (#启动 / #请求) !#停止 = #请求
到延时后才输出运行 | #请求 [TON #T0 #延时] = #运行`).blocks![0]
  b.note = '延时填 2s 这样的时间；每次调用换一个背景数据名'
  let id = b.id
  edit(p => { const o = p.blocks?.find(q => q.name === b.name); if (o) id = o.id; else (p.blocks ??= []).push(b) })
  openBlock(id); sfx.button()
}
export function removeBlock(id: string) { edit(p => { p.blocks = p.blocks?.filter(b => b.id !== id); if (!p.blocks?.length) delete p.blocks }); openBlock(null); toast('程序块已删除，可以撤销', 'ok') }
export function renameBlock(id: string, name: string): boolean {
  const o = program().blocks?.find(b => b.id === id); if (!o || o.name === name) return true
  if (!goodName(name) || program().blocks!.some(b => b.name === name)) { toast('块名要以汉字或字母开头，不超过 12 个字，且不能重名', 'warn'); return false }
  edit(p => { for (const e of units(p).flatMap(u => u.networks).flatMap(n => [...walk(n.logic)])) if (e.op === 'CALL' && e.a === o.name) e.a = name; p.blocks!.find(b => b.id === id)!.name = name }); return true
}
export const setNote = (id: string, note: string) => edit(p => { const b = p.blocks?.find(q => q.id === id); if (b) b.note = note })
export const addVar = (dir: BlockVar['dir']) => edit(p => { const b = blockOf(p); if (!b) return; if (b.vars.length >= VAR_MAX) { toast(`每个块最多 ${VAR_MAX} 个变量`, 'warn'); return } b.vars.push({ name: freeName({ in: '输入', out: '输出', var: '变量' }[dir], s => b.vars.some(v => v.name === s)), dir, type: 'BOOL' }) })
export const removeVar = (i: number) => edit(p => { blockOf(p)?.vars.splice(i, 1) })
/** 改变量；改名时块内的引用和各处调用的参数一起改 */
export function setVar(i: number, patch: Partial<BlockVar>): boolean {
  const o = blockOf(program()), old = o?.vars[i]; if (!o || !old) return false
  if (patch.name !== undefined && patch.name !== old.name && (!goodName(patch.name) || o.vars.some(v => v.name === patch.name))) { toast('变量名要以汉字或字母开头，不超过 12 个字，不能重名，也不能是 T0、C0 这类写法', 'warn'); return false }
  edit(p => {
    const b = blockOf(p)!, v = b.vars[i], was = v.name, seen = p.watch.map(s => { const r = watchRef(p, s); return r?.ref === '#' + was && callSites(p, b.name).some(c => c.path === r.path) }); Object.assign(v, patch); if (v.name === was) return
    p.watch = p.watch.map((s, k) => seen[k] ? s.slice(0, -was.length) + v.name : s)
    const ren = (s?: string) => s === '#' + was ? '#' + v.name : s
    for (const e of b.networks.flatMap(n => [...walk(n.logic), ...n.outs])) { e.a = ren(e.a)!; if (e.b !== undefined) e.b = ren(e.b); if (e.c !== undefined) e.c = ren(e.c); if (e.args) e.args = Object.fromEntries(Object.entries(e.args).map(([k, s]) => [k, ren(s)!])) }
    for (const e of units(p).flatMap(u => u.networks).flatMap(n => [...walk(n.logic)])) if (e.op === 'CALL' && e.a === b.name && e.args) e.args = Object.fromEntries(Object.entries(e.args).map(([k, s]) => [k === was ? v.name : k, s]))
  }); return true
}
export const setSymbol = (addr: string, s: { name?: string; note?: string }) => edit(p => { const o = p.symbols[addr] ?? { name: '', note: '' }, q = { ...o, ...s }; if (!q.name && !q.note) delete p.symbols[addr]; else p.symbols[addr] = q })
export const setWatch = (w: string[]) => edit(p => { p.watch = w })
export const st = () => { const c = current(); return c && useGame.getState().sim.st[c.id] }
export function setSwitch(sw: 'run' | 'stop' | 'step') { const s = st(); if (s) { s.sw = sw; s.step = 0; sfx.button(); bump() } }
export function stepOnce() { const s = st(); if (s) { s.sw = 'step'; s.step = 1; bump() } }
/** 虚拟输入：未强制 → 强制 1 → 强制 0 → 未强制 */
export function cycleForce(a: string) { const f = st()?.rt.force; if (!f) return; if (!(a in f)) f[a] = true; else if (f[a]) f[a] = false; else delete f[a]; bump() }
export const clearForce = () => { const s = st(); if (s) { for (const k in s.rt.force) delete s.rt.force[k]; bump() } }
export async function saveProgram(name: string) { await save('prog:' + name, program()); const l = await listPrograms(); if (!l.includes(name)) await save('progs', [...l, name]); toast('程序已保存', 'ok') }
export const listPrograms = async () => (await load<string[]>('progs')) ?? []
export async function loadProgram(name: string) { const p = await load<Program>('prog:' + name); if (p) { usePlc.setState({ blk: null }); edit(q => { delete q.blocks; Object.assign(q, p); return { net: 0, k: 'net' } }); toast('程序已加载，可以撤销', 'ok') } }
