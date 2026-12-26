import { create } from 'zustand'
import { sfx } from '../audio/sound'
import { allowed, area, isPop, login, onPage, PAGE_MAX, pagesOf, popOf, press, turn, USER_MAX, writable, type HmiItem, type HmiProject, type HmiUser } from '../engine/hmi'
import { uid } from '../engine/plc'
import { bump, commitHmi, useGame } from './store'

/** 触摸屏编辑与运行操作。画面数据存放在触摸屏元件上，与接线、程序共用撤销和存档。 */
export const useHmi = create<{ id: string | null; run: boolean; sel: string | null; pad: { comp: string; item: HmiItem } | null; login: { comp: string; need: number } | null; page: number; clip: HmiItem | null }>(() => ({ id: null, run: false, sel: null, pad: null, login: null, page: 0, clip: null }))
export const hmis = () => useGame.getState().doc.comps.filter(c => c.type === 'hmi')
export const current = () => { const a = hmis(); return a.find(c => c.id === useHmi.getState().id) ?? a[0] }
export const project = (): HmiProject => current()?.hmi ?? { items: [] }
const put = (items: HmiItem[]) => { const c = current(); if (c) commitHmi(c.id, { ...project(), items }) }
/** 正在编辑的画面序号，撤销掉画面后自动退回 */
export const pageNo = () => Math.min(useHmi.getState().page, pagesOf(project()).length - 1)
const here = () => onPage(project(), pageNo()), tagPage = (n = pageNo()) => n ? { page: n } : {}
const snap = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v / 10) * 10))
/** 把控件收进它所在画面的范围：普通画面是整屏，弹出窗口只有中间一块 */
export function fit<T extends { x: number; y: number; w: number; h: number }>(i: T, n = pageNo(), p = project()): T {
  const [a, b, c, d] = area(p, n), w = Math.min(i.w, c - a), h = Math.min(i.h, d - b)
  return { ...i, w, h, x: snap(i.x, a, c - w), y: snap(i.y, b, d - h) }
}

export function addItem(it: Omit<HmiItem, 'id' | 'x' | 'y'>, at?: [number, number]) {
  const items = here()
  const [x0, y0, x1, y1] = area(project(), pageNo())
  let x = x0 + 20, y = y0 + 20
  if (at) { x = at[0] - it.w / 2; y = at[1] - it.h / 2 }
  else { // 点选时找第一个不重叠的空位
    outer: for (y = y0 + 20; y + it.h <= y1; y += 20) for (x = x0 + 20; x + it.w <= x1; x += 20) if (items.every(q => x + it.w <= q.x || x >= q.x + q.w || y + it.h <= q.y || y >= q.y + q.h)) break outer
    if (y + it.h > y1) { x = x0 + 20; y = y0 + 20 }
  }
  const id = uid()
  put([...project().items, fit({ ...structuredClone(it), id, x, y, ...tagPage() })]); useHmi.setState({ sel: id }); sfx.place()
}
export const patch = (p: Partial<HmiItem>) => { const id = useHmi.getState().sel; put(project().items.map(i => i.id === id ? { ...i, ...p } : i)) }
export function place(id: string, r: { x: number; y: number; w: number; h: number }) { put(project().items.map(i => i.id === id ? fit({ ...i, x: r.x, y: r.y, w: Math.max(30, Math.round(r.w / 10) * 10), h: Math.max(20, Math.round(r.h / 10) * 10) }) : i)) }
export function removeItem() { const id = useHmi.getState().sel; if (!id || useHmi.getState().run) return; put(project().items.filter(i => i.id !== id)); useHmi.setState({ sel: null }) }
export function copyItem() { const i = project().items.find(q => q.id === useHmi.getState().sel); if (i) { const id = uid(); put([...project().items, fit({ ...structuredClone(i), id, x: i.x + 20, y: i.y + 20 })]); useHmi.setState({ sel: id }) } }
export function copyClip() { const i = project().items.find(q => q.id === useHmi.getState().sel); if (i) useHmi.setState({ clip: structuredClone(i) }) }
export function pasteClip() {
  const { clip: i, run } = useHmi.getState(); if (!i || run) return
  const id = uid(), { page: _, ...r } = structuredClone(i), same = here().some(q => q.x === i.x && q.y === i.y), d = same ? 20 : 0
  put([...project().items, fit({ ...r, id, x: i.x + d, y: i.y + d, ...tagPage(), ...(i.t === 'page' ? { to: Math.min(i.to ?? 0, pagesOf(project()).length - 1) } : {}) })]); useHmi.setState({ sel: id })
}
export function toFront() { const id = useHmi.getState().sel, a = project().items, i = a.find(q => q.id === id); if (i) put([...a.filter(q => q !== i), i]) }

/* —— 画面管理 —— */
export function goPage(n: number) { useHmi.setState({ page: n, sel: null }) }
export function addPage() {
  const c = current(), p = project(), names = pagesOf(p); if (!c || names.length >= PAGE_MAX) return
  let k = names.length + 1; while (names.includes('画面 ' + k)) k++
  commitHmi(c.id, { ...p, pages: [...names, '画面 ' + k] }); goPage(names.length)
}
export function renamePage(name: string) { const c = current(), p = project(), n = pageNo(); if (c) commitHmi(c.id, { ...p, pages: pagesOf(p).map((q, i) => i === n ? name : q) }) }
/** 删除当前画面及其控件；指向它的翻页按钮改为回到开机画面 */
export function removePage() {
  const c = current(), p = project(), n = pageNo(), names = pagesOf(p); if (!c || names.length < 2) return
  const sh = (v: number) => v === n ? 0 : v > n ? v - 1 : v
  commitHmi(c.id, { ...p, pages: names.filter((_, i) => i !== n), pops: p.pops?.filter(q => q !== n).map(sh), items: p.items.filter(i => (i.page ?? 0) !== n).map(({ page, ...i }) => ({ ...i, ...tagPage(sh(page ?? 0)), ...(i.t === 'page' ? { to: sh(i.to ?? 0) } : {}) })) })
  goPage(Math.max(0, n - 1))
}

/** 把控件移到另一个画面 */
export function sendTo(n: number) { const id = useHmi.getState().sel; put(project().items.map(i => i.id === id ? fit({ ...i, page: n || undefined }, n) : i)); useHmi.setState({ page: n }) }
/** 当前画面在普通画面和弹出窗口之间切换；改成窗口时把控件收进窗口 */
export function togglePop() {
  const c = current(), p = project(), n = pageNo(); if (!c || !n) return
  const next = { ...p, pops: isPop(p, n) ? p.pops!.filter(q => q !== n) : [...p.pops ?? [], n] }
  commitHmi(c.id, { ...next, items: p.items.map(i => i.page === n ? fit(i, n, next) : i) })
}
/* —— 用户与权限 —— */
const setUsers = (users: HmiUser[]) => { const c = current(); if (c) commitHmi(c.id, { ...project(), users }) }
export function addUser() { const a = project().users ?? []; if (a.length >= USER_MAX) return; let k = a.length + 1; while (a.some(u => u.name === '用户 ' + k)) k++; setUsers([...a, { id: uid(), name: '用户 ' + k, pin: '1111', lv: 1 }]) }
export const patchUser = (id: string, p: Partial<HmiUser>) => setUsers((project().users ?? []).map(u => u.id === id ? { ...u, ...p } : u))
export const removeUser = (id: string) => setUsers((project().users ?? []).filter(u => u.id !== id))
export function setOut(out: number) { const c = current(); if (c) commitHmi(c.id, { ...project(), out: Math.max(0, Math.min(3600, Math.round(out) || 0)) }) }

const hmiOf = (id: string) => useGame.getState().doc.comps.find(c => c.id === id)?.hmi
export function signIn(user: string, pin: string): boolean {
  const l = useHmi.getState().login, s = l && useGame.getState().sim.st[l.comp]; if (!l || !s) return false
  const ok = login(hmiOf(l.comp), s, user, pin); if (ok) { useHmi.setState({ login: null }); sfx.button(); bump() } return ok
}
export function closePop(comp: string) { const s = useGame.getState().sim.st[comp]; if (s) { s.pop = 0; s.idle = 0; sfx.button(); bump() } }

/** 运行画面上的触摸 */
export function touch(comp: string, item: HmiItem, down: boolean) {
  const { sim } = useGame.getState(), s = sim.st[comp], p = hmiOf(comp)
  if (!s || s.pw < 1) return
  s.idle = 0
  const ask = ['btn', 'input', 'page'].includes(item.t) && !allowed(p, s, item)
  if (item.t === 'btn' && !down) { const was = s.dn[item.id]; press(item, s, s.rt, false, p); if (was && item.shut && popOf(p, s) === item.page) s.pop = 0; bump(); if (was) return }
  if (ask) { if (!down) useHmi.setState({ login: { comp, need: item.lv! } }); return } // 权限不够：先登录
  if (item.t === 'login') { if (down) sfx.button(); else if (s.user) s.user = ''; else useHmi.setState({ login: { comp, need: 0 } }); bump(); return }
  if (item.t === 'page') { if (!down) turn(p, s, item); else sfx.button(); bump(); return }
  if (!s.ok) return
  if (item.t === 'btn' && down) { press(item, s, s.rt, true, p); sfx.button() }
  if (item.t === 'input' && !down) useHmi.setState({ pad: { comp, item } })
  bump()
}
export function enterValue(v: number) {
  const pad = useHmi.getState().pad; if (!pad) return
  const s = useGame.getState().sim.st[pad.comp], { a, min = -32768, max = 32767 } = pad.item
  if (s) s.idle = 0
  if (s?.ok && writable(a) && allowed(hmiOf(pad.comp), s, pad.item)) s.q.push({ a, v: Math.round(Math.max(min, Math.min(max, v))) })
  useHmi.setState({ pad: null }); sfx.button()
}
