import { parseAddr, type PlcRuntime } from './plc'
import type { DeviceState } from './types'

/** 触摸屏工程：控件只与 PLC 变量打交道，不直接接触设备状态。 */
export type HmiType = 'btn' | 'lamp' | 'estop' | 'input' | 'num' | 'gauge' | 'bar' | 'level' | 'motor' | 'cyl' | 'belt' | 'alarm' | 'trend' | 'text' | 'page' | 'login'
export type BtnMode = 'hold' | 'set' | 'reset' | 'toggle'
export interface HmiItem {
  id: string; t: HmiType; x: number; y: number; w: number; h: number
  label: string
  /** 绑定的 PLC 变量 */
  a: string
  mode?: BtnMode; color?: string; min?: number; max?: number; unit?: string
  alarms?: { a: string; msg: string }[]
  /** 所在画面的序号，缺省为第一个画面 */
  page?: number
  /** 翻页按钮的目标画面 */
  to?: number
  /** 操作所需的权限等级，缺省为任何人都能操作 */
  lv?: number
  /** 弹出窗口里的按钮：松开后关闭窗口 */
  shut?: boolean
}
export interface HmiUser { id: string; name: string; pin: string; lv: number }
/** pages 为各画面的名称；缺省表示只有一个画面 */
export interface HmiProject {
  items: HmiItem[]; pages?: string[]
  /** 以弹出窗口方式显示的画面序号，开机画面不能弹出 */
  pops?: number[]
  users?: HmiUser[]
  /** 无操作多少秒后自动注销，0 或缺省为不自动注销 */
  out?: number
}
export const PAGE_MAX = 12
export const pagesOf = (p?: HmiProject) => p?.pages?.length ? p.pages : ['主画面']
export const onPage = (p: HmiProject | undefined, n: number) => (p?.items ?? []).filter(i => (i.page ?? 0) === n)
/** 从开机画面出发，靠翻页按钮能到达的画面 */
export function reachable(p?: HmiProject): Set<number> {
  const seen = new Set([0]), todo = [0]
  while (todo.length) for (const i of onPage(p, todo.pop()!)) if (i.t === 'page' && i.to !== undefined && !seen.has(i.to) && !locked(p, i) && inside(p, i)) { seen.add(i.to); todo.push(i.to) }
  return seen
}
export const HMI_W = 800, HMI_H = 480
/* —— 弹出窗口 —— */
export const POP = { x: 140, y: 60, w: 520, h: 360, bar: 40 }
export const isPop = (p: HmiProject | undefined, n: number) => n > 0 && !!p?.pops?.includes(n)
/** 正在显示的弹出窗口序号；画面改回普通画面后视为没有窗口 */
export const popOf = (p: HmiProject | undefined, s?: DeviceState): number | undefined => s?.pop && isPop(p, s.pop) ? s.pop : undefined
/** 画面上可以放控件的范围：左、上、右、下 */
export const area = (p: HmiProject | undefined, n: number): [number, number, number, number] => isPop(p, n) ? [POP.x, POP.y + POP.bar, POP.x + POP.w, POP.y + POP.h] : [0, 0, HMI_W, HMI_H]
/** 控件是否至少有一部分落在画面里；弹出窗口以外的部分不显示，也按不到 */
export const inside = (p: HmiProject | undefined, i: HmiItem) => { const [a, b, c, d] = area(p, i.page ?? 0); return i.x < c && i.y < d && i.x + i.w > a && i.y + i.h > b }
/* —— 用户与权限 —— */
export const LEVEL_NAME = ['不限', '操作员', '工程师', '管理员']
export const USER_MAX = 8
export const userOf = (p: HmiProject | undefined, s?: DeviceState) => s?.user ? p?.users?.find(u => u.id === s.user) : undefined
export const allowed = (p: HmiProject | undefined, s: DeviceState | undefined, i: HmiItem) => (i.lv ?? 0) <= (userOf(p, s)?.lv ?? 0)
/** 没有任何用户的权限够得着这个控件 */
export const locked = (p: HmiProject | undefined, i: HmiItem) => !!i.lv && !p?.users?.some(u => u.lv >= i.lv!)
export function login(p: HmiProject | undefined, s: DeviceState, id: string, pin: string): boolean {
  const u = p?.users?.find(q => q.id === id)
  if (s.pw < 1 || !u || u.pin !== pin) return false
  s.user = u.id; s.idle = 0; return true
}
/** 点翻页按钮：目标是弹出窗口就叠在当前画面上，否则换画面并关掉窗口 */
export function turn(p: HmiProject | undefined, s: DeviceState, i: HmiItem) {
  if (s.pw < 1 || !allowed(p, s, i)) return
  const to = i.to ?? 0
  if (isPop(p, to)) s.pop = to; else { s.page = to; s.pop = 0 }
}
export const MODES: Record<BtnMode, string> = { hold: '按下为 1，松开为 0', set: '按下置 1', reset: '按下置 0', toggle: '每按一次取反' }
/** 面板元件：同一种控件可以有多个预置外观 */
export const PALETTE: { key: string; name: string; it: Omit<HmiItem, 'id' | 'x' | 'y'> }[] = [
  { key: 'start', name: '启动按钮', it: { t: 'btn', w: 120, h: 56, label: '启动', a: 'M10.0', mode: 'hold', color: 'green' } },
  { key: 'stop', name: '停止按钮', it: { t: 'btn', w: 120, h: 56, label: '停止', a: 'M10.1', mode: 'hold', color: 'red' } },
  { key: 'reset', name: '复位按钮', it: { t: 'btn', w: 120, h: 56, label: '复位', a: 'M10.2', mode: 'hold', color: 'blue' } },
  { key: 'btn', name: '自定义按钮', it: { t: 'btn', w: 120, h: 56, label: '按钮', a: 'M11.0', mode: 'toggle', color: 'grey' } },
  { key: 'estop', name: '急停状态', it: { t: 'estop', w: 150, h: 60, label: '急停回路', a: 'I0.0' } },
  { key: 'lamp', name: '指示灯', it: { t: 'lamp', w: 90, h: 80, label: '运行', a: 'Q0.0', color: 'green' } },
  { key: 'input', name: '数字输入框', it: { t: 'input', w: 170, h: 60, label: '设定值', a: 'MW40', min: 0, max: 1000, unit: '' } },
  { key: 'num', name: '数字显示框', it: { t: 'num', w: 170, h: 60, label: '当前值', a: 'MW20', unit: '' } },
  { key: 'gauge', name: '仪表盘', it: { t: 'gauge', w: 170, h: 150, label: '仪表', a: 'MW20', min: 0, max: 100, unit: '%' } },
  { key: 'bar', name: '进度条', it: { t: 'bar', w: 240, h: 56, label: '进度', a: 'MW20', min: 0, max: 100, unit: '%' } },
  { key: 'level', name: '液位显示', it: { t: 'level', w: 130, h: 200, label: '液位', a: 'MW20', min: 0, max: 100, unit: '%' } },
  { key: 'motor', name: '电机动画', it: { t: 'motor', w: 130, h: 100, label: '电机', a: 'Q0.0' } },
  { key: 'cyl', name: '气缸动画', it: { t: 'cyl', w: 200, h: 70, label: '气缸', a: 'Q0.0' } },
  { key: 'belt', name: '传送带动画', it: { t: 'belt', w: 260, h: 80, label: '传送带', a: 'Q0.0' } },
  { key: 'alarm', name: '报警列表', it: { t: 'alarm', w: 320, h: 140, label: '报警', a: '', alarms: [{ a: 'M13.2', msg: '设备故障' }] } },
  { key: 'trend', name: '实时趋势曲线', it: { t: 'trend', w: 340, h: 170, label: '趋势', a: 'MW20', min: 0, max: 100, unit: '%' } },
  { key: 'page', name: '翻页按钮', it: { t: 'page', w: 120, h: 48, label: '翻页', a: '', to: 0, color: 'grey' } },
  { key: 'login', name: '登录按钮', it: { t: 'login', w: 170, h: 48, label: '登录', a: '', color: 'blue' } },
  { key: 'text', name: '文字', it: { t: 'text', w: 220, h: 36, label: '画面标题', a: '' } },
]
export const usesBit = (t: HmiType) => ['btn', 'lamp', 'estop', 'motor', 'cyl', 'belt'].includes(t)
export const usesValue = (t: HmiType) => ['input', 'num', 'gauge', 'bar', 'level', 'trend'].includes(t)
/** 触摸屏只允许写 M 区，与多数现场规范一致：输入由现场决定，输出由程序决定 */
export const writable = (a: string) => parseAddr(a)?.area === 'M'

export const TREND_N = 150
/** 触摸屏的一个刷新周期：处理按键队列、采样曲线、更新报警与动画 */
export function hmiStep(p: HmiProject | undefined, s: DeviceState, rt: PlcRuntime, t: number, dt: number) {
  const w = s.q.shift() as { a: string; v: number | boolean } | undefined // 每步只写一次，保证很短的点按也能被扫描到
  if (w && writable(w.a)) { if (typeof w.v === 'boolean') rt.setBit(w.a, w.v); else rt.setValue(w.a, w.v) }
  for (const i of p?.items ?? []) {
    if (i.t === 'motor' || i.t === 'belt') s.an[i.id] = (s.an[i.id] ?? 0) + (rt.bit(i.a) ? dt : 0)
    if (i.t === 'cyl') { const q = s.an[i.id] ?? 0, g = rt.bit(i.a) ? 1 : 0; s.an[i.id] = q + Math.sign(g - q) * Math.min(Math.abs(g - q), dt / 0.8) }
    for (const al of i.alarms ?? []) {
      const on = rt.bit(al.a), k = i.id + al.a, cur = s.act[k]
      if (on && !cur) { s.act[k] = { msg: al.msg, t, on: true }; s.al.unshift(s.act[k]); s.al.length = Math.min(s.al.length, 30) }
      if (!on && cur) { cur.on = false; cur.off = t; delete s.act[k] }
    }
  }
  s.ts += dt
  if (s.ts >= 0.2) { s.ts = 0; for (const i of p?.items ?? []) if (i.t === 'trend') { const b = s.tr[i.id] ??= []; b.push(rt.value(i.a)); if (b.length > TREND_N) b.shift() } }
}
export function press(i: HmiItem, s: DeviceState, rt: PlcRuntime | undefined, down: boolean, p?: HmiProject) {
  if (!down && !s.dn[i.id]) return // 没按下去的按钮不会有松开动作；按住期间被注销，松开仍然有效
  delete s.dn[i.id]
  if (!s.ok || !rt || i.t !== 'btn' || (down && !allowed(p, s, i))) return
  if (down) s.dn[i.id] = true
  if (i.mode === 'hold') s.q.push({ a: i.a, v: down })
  else if (down) s.q.push({ a: i.a, v: i.mode === 'set' ? true : i.mode === 'reset' ? false : !rt.bit(i.a) })
}
export function checkHmi(i: HmiItem): string {
  const a = parseAddr(i.a), v = /^(T\d{1,3}\.ET|C\d{1,3}\.CV)$/.test(i.a)
  if (i.t === 'text' || i.t === 'page' || i.t === 'login') return ''
  if (i.t === 'alarm') return i.alarms?.every(q => parseAddr(q.a)?.bit !== undefined) ? '' : '报警变量应为位地址，例如 M13.2'
  if (usesBit(i.t)) { if (a?.bit === undefined) return '需要位地址，例如 M10.0'; if (i.t === 'btn' && a.area !== 'M') return '触摸屏按钮只能写 M 区，例如 M10.0' }
  else { if (!a?.size && !v) return '需要数值地址，例如 MW20'; if (i.t === 'input' && a?.area !== 'M') return '输入框只能写 MW 或 MD'; if (i.t !== 'num' && !(Number(i.max) > Number(i.min))) return '最大值必须大于最小值' }
  return ''
}
/** 连同所在画面和用户表一起检查 */
export function itemError(p: HmiProject | undefined, i: HmiItem): string {
  if (locked(p, i)) return `没有${LEVEL_NAME[i.lv!]}及以上权限的用户，谁都按不了。点画面空白处，在“用户与权限”里添加`
  if (i.t === 'login' && !p?.users?.length) return '还没有用户。点画面空白处，在“用户与权限”里添加'
  if (!inside(p, i)) return '控件在弹出窗口外面，运行时看不到'
  return checkHmi(i)
}
