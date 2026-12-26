import { allowed, area, isPop, itemError, onPage, pagesOf, POP, popOf, userOf, HMI_H, HMI_W, LEVEL_NAME, TREND_N, type HmiItem, type HmiProject } from '../engine/hmi'
import type { PlcRuntime } from '../engine/plc'
import type { DeviceState } from '../engine/types'

/** 触摸屏画面。编辑器、运行画面和柜门上的小屏共用同一套绘制。 */
export const HMI_COLOR: Record<string, [string, string]> = { green: ['#2f9a55', '#1b6236'], red: ['#c93a30', '#7f201a'], blue: ['#2f74b8', '#1a4672'], yellow: ['#d9a21b', '#8a6410'], grey: ['#66737c', '#3d474e'] }
const T = ({ x, y, s = 16, f = '#dfe7eb', a = 'middle', b, children }: { x: number; y: number; s?: number; f?: string; a?: 'start' | 'middle' | 'end'; b?: boolean; children: React.ReactNode }) => <text x={x} y={y} fontSize={s} fill={f} textAnchor={a} fontWeight={b ? 700 : 500}>{children}</text>
const fmt = (v: number, u?: string) => v + (u ? ' ' + u : '')

export function Widget({ i, rt, s, who }: { i: HmiItem; rt?: PlcRuntime; s?: DeviceState; who?: string }) {
  const { w, h } = i, live = !!rt && !!s?.ok, bit = live && rt.bit(i.a), v = live ? rt.value(i.a) : 0
  const lo = i.min ?? 0, hi = i.max ?? 100, k = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))), val = live ? fmt(v, i.unit) : '- - -'
  const box = <rect width={w} height={h} rx={5} fill="#2a363e" stroke="#4a5a64" />, title = <T x={8} y={18} s={14} f="#a9bac5" a="start">{i.label}</T>
  switch (i.t) {
    case 'text': return <T x={0} y={h * .72} s={Math.min(34, h * .7)} a="start" b>{i.label}</T>
    case 'btn': { const [a, b] = HMI_COLOR[i.color ?? 'grey'] ?? HMI_COLOR.grey, lit = bit; return <g><rect width={w} height={h} rx={6} fill={b} /><rect y={lit ? 3 : 0} width={w} height={h - 4} rx={6} fill={a} stroke={lit ? '#ffe08a' : '#000'} strokeOpacity={lit ? 1 : .3} strokeWidth={lit ? 3 : 1} /><T x={w / 2} y={h / 2 + 5 + (lit ? 3 : 0)} s={Math.min(22, h * .4, w / Math.max(2, i.label.length) * .95)} f="#fff" b>{i.label}</T></g> }
    case 'page': { const [a, b] = HMI_COLOR[i.color ?? 'grey'] ?? HMI_COLOR.grey; return <g><rect width={w} height={h} rx={3} fill={a} stroke={b} strokeWidth={2} /><T x={w / 2 - 6} y={h / 2 + 6} s={Math.min(20, h * .4, (w - 24) / Math.max(2, i.label.length) * .95)} f="#fff" b>{i.label}</T><path d={`M${w - 17} ${h / 2 - 7}l8 7l-8 7`} stroke="#fff" strokeWidth={2.5} fill="none" /></g> }
    case 'login': { const [a, b] = HMI_COLOR[who ? 'grey' : i.color ?? 'blue'] ?? HMI_COLOR.blue, t = who ? who + '　注销' : i.label; return <g><rect width={w} height={h} rx={h / 2} fill={a} stroke={b} strokeWidth={2} /><T x={w / 2} y={h / 2 + 6} s={Math.min(18, h * .4, (w - 16) / Math.max(2, t.length) * .95)} f="#fff" b>{t}</T></g> }
    case 'lamp': { const [a] = HMI_COLOR[i.color ?? 'green'] ?? HMI_COLOR.green, r = Math.min(w / 2, h / 2 - 12) - 3; return <g><circle cx={w / 2} cy={r + 4} r={r} fill={bit ? a : '#3c474e'} stroke="#cfd8dd" strokeWidth={2.5} />{bit && <circle cx={w / 2} cy={r + 4} r={r * .5} fill="#fff" opacity={.45} />}<T x={w / 2} y={h - 4}>{i.label}</T></g> }
    case 'estop': return <g><rect width={w} height={h} rx={5} fill={!live ? '#3c474e' : bit ? '#1f5c37' : '#a92b22'} stroke="#cfd8dd" /><T x={w / 2} y={h * .4} s={14}>{i.label}</T><T x={w / 2} y={h * .82} s={18} f="#fff" b>{!live ? '- - -' : bit ? '正常' : '急停已断开'}</T></g>
    case 'num': return <g>{box}{title}<T x={w - 10} y={h - 12} s={Math.min(h * .5, w * .24)} f="#8fe3a8" a="end" b>{val}</T></g>
    case 'input': return <g>{box}{title}<rect x={6} y={h * .4} width={w - 12} height={h * .54} rx={3} fill="#f4f7f8" stroke="#58a6e8" strokeWidth={2} /><T x={w - 14} y={h - 11} s={Math.min(h * .4, w * .2)} f="#12303f" a="end" b>{val}</T></g>
    case 'bar': return <g>{box}{title}<T x={w - 8} y={18} s={14} a="end">{val}</T><rect x={8} y={26} width={w - 16} height={h - 34} fill="#151c20" /><rect x={8} y={26} width={(w - 16) * k} height={h - 34} fill="#3f9bd6" /></g>
    case 'level': return <g>{box}{title}<rect x={14} y={28} width={w - 58} height={h - 60} fill="#151c20" stroke="#cfd8dd" strokeWidth={2} /><rect x={15} y={29 + (h - 62) * (1 - k)} width={w - 60} height={(h - 62) * k} fill="#3f9bd6" />{[0, .25, .5, .75, 1].map(q => <g key={q}><path d={`M${w - 42} ${h - 32 - (h - 60) * q}h6`} stroke="#cfd8dd" /><T x={w - 33} y={h - 28 - (h - 60) * q} s={12} a="start">{Math.round(lo + (hi - lo) * q)}</T></g>)}<T x={w / 2} y={h - 10} f="#8fe3a8" b>{val}</T></g>
    case 'gauge': { const r = Math.min(w / 2 - 12, h - 52), cx = w / 2, cy = h - 34, p = (q: number, l: number) => `${cx + l * Math.cos(Math.PI * (1 - q))} ${cy - l * Math.sin(Math.PI * (1 - q))}`; return <g>{box}{title}<path d={`M${p(0, r)}A${r} ${r} 0 0 1 ${p(1, r)}`} stroke="#151c20" strokeWidth={12} fill="none" />{k > 0 && <path d={`M${p(0, r)}A${r} ${r} 0 0 1 ${p(k, r)}`} stroke="#3f9bd6" strokeWidth={12} fill="none" />}<path d={`M${cx} ${cy}L${p(k, r - 12)}`} stroke="#ffd36b" strokeWidth={4} strokeLinecap="round" /><circle cx={cx} cy={cy} r={6} fill="#cfd8dd" /><T x={cx} y={h - 9} f="#8fe3a8" b>{val}</T></g> }
    case 'motor': { const a = (s?.an?.[i.id] ?? 0) * 420, r = Math.min(w / 2, h / 2 - 12) - 4; return <g><circle cx={w / 2} cy={r + 4} r={r} fill={bit ? '#1f5c37' : '#3c474e'} stroke="#cfd8dd" strokeWidth={3} /><g transform={`translate(${w / 2} ${r + 4}) rotate(${a})`}>{[0, 90, 180, 270].map(q => <path key={q} transform={`rotate(${q})`} d={`M0 0Q${r * .5} ${-r * .3} ${r * .2} ${-r * .78}Q${-r * .1} ${-r * .4} 0 0`} fill="#dfe7eb" />)}</g><T x={w / 2} y={h - 4}>{i.label}</T></g> }
    case 'cyl': { const q = (s?.an?.[i.id] ?? 0) * w * .3; return <g><rect x={w * .5 + q - 4} y={h * .24} width={w * .2} height={8} fill="#cfd8dd" /><rect x={w * .68 + q} y={h * .1} width={8} height={h * .4} fill="#cfd8dd" /><rect y={h * .06} width={w * .62} height={h * .48} rx={3} fill="#52616b" stroke="#cfd8dd" strokeWidth={2} /><rect x={6 + q} y={h * .1} width={12} height={h * .4} fill="#ffd36b" /><T x={w / 2} y={h - 4}>{i.label}</T></g> }
    case 'belt': { const o = ((s?.an?.[i.id] ?? 0) * 60) % 40, n = Math.max(1, Math.floor(w / 40)); return <g><rect y={h * .36} width={w} height={h * .26} rx={h * .13} fill="#151c20" stroke="#cfd8dd" strokeWidth={2} />{Array.from({ length: n }, (_, q) => <rect key={q} x={(q * 40 + o) % (n * 40)} y={h * .08} width={22} height={h * .26} fill="#c0935a" />)}<T x={w / 2} y={h - 4}>{i.label}</T></g> }
    case 'alarm': { const n = Math.max(1, Math.floor((h - 26) / 20)); const al = (s?.al ?? []) as { msg: string; t: number; on: boolean }[]; return <g>{box}{title}{live && al.slice(0, n).map((q, j) => <g key={j}><rect x={4} y={26 + j * 20} width={w - 8} height={19} fill={q.on ? '#8d251d' : '#34424b'} /><T x={10} y={40 + j * 20} s={14} a="start" f="#fff">{q.t.toFixed(1)}s　{q.msg}</T><T x={w - 10} y={40 + j * 20} s={13} a="end">{q.on ? '未恢复' : '已恢复'}</T></g>)}{live && !al.length && <T x={w / 2} y={h / 2 + 12} f="#a9bac5">没有报警</T>}</g> }
    case 'trend': { const b = (s?.tr?.[i.id] ?? []) as number[], X = (q: number) => 40 + (w - 48) * q / (TREND_N - 1), Y = (q: number) => 26 + (h - 38) * (1 - Math.max(0, Math.min(1, (q - lo) / (hi - lo || 1)))); return <g>{box}{title}<T x={w - 8} y={18} s={14} a="end" f="#8fe3a8">{val}</T><rect x={40} y={26} width={w - 48} height={h - 38} fill="#151c20" />{[0, .5, 1].map(q => <g key={q}><path d={`M40 ${26 + (h - 38) * (1 - q)}H${w - 8}`} stroke="#3a4850" /><T x={35} y={30 + (h - 38) * (1 - q)} s={12} a="end">{Math.round(lo + (hi - lo) * q)}</T></g>)}{b.length > 1 && <polyline points={b.map((q, j) => `${X(j)},${Y(q)}`).join(' ')} fill="none" stroke="#ffd36b" strokeWidth={2} />}</g> }
  }
}

/** 小锁：运行时表示当前用户权限不够，编辑时标出需要的等级 */
const Lock = ({ x, t }: { x: number; t?: string }) => <g transform={`translate(${x} 3)`} pointerEvents="none"><path d="M3 8V5a4 4 0 0 1 8 0v3" stroke="#ffe08a" strokeWidth={2} fill="none" /><rect y={8} width={14} height={10} rx={2} fill="#ffe08a" />{t && <T x={-4} y={16} s={12} f="#ffe08a" a="end">{t}</T>}</g>
const TOUCH = ['btn', 'input', 'page', 'login']

function Items({ p, rt, s, edit, sel, n }: { p?: HmiProject; rt?: PlcRuntime; s?: DeviceState; edit?: boolean; sel?: string | null; n: number }) {
  const u = edit ? undefined : userOf(p, s)
  return <>{onPage(p, n).map(i => <g key={i.id} data-hmi={i.id} data-hmit={i.t} transform={`translate(${i.x} ${i.y})`} style={{ cursor: edit ? 'move' : TOUCH.includes(i.t) ? 'pointer' : 'default' }}><rect width={i.w} height={i.h} fill="transparent" /><Widget i={i} rt={rt} s={s} who={u?.name} />
    {!!i.lv && (edit || !allowed(p, s, i)) && <Lock x={i.w - 18} t={edit ? LEVEL_NAME[i.lv] : undefined} />}
    {edit && itemError(p, i) && <rect width={i.w} height={i.h} fill="none" stroke="#ff7a66" strokeWidth={2} strokeDasharray="6 4" />}{sel === i.id && <><rect x={-3} y={-3} width={i.w + 6} height={i.h + 6} fill="none" stroke="#6ab8ff" strokeWidth={2.5} /><rect data-resize="" x={i.w - 7} y={i.h - 7} width={16} height={16} fill="#6ab8ff" stroke="#0b2942" style={{ cursor: 'nwse-resize' }} /></>}</g>)}</>
}

/** 弹出窗口的外框；底下的画面被遮住，按不到 */
const Frame = ({ title }: { title: string }) => <g data-pop=""><rect width={HMI_W} height={HMI_H} fill="#06090b" opacity={.6} /><rect x={POP.x - 2} y={POP.y - 2} width={POP.w + 4} height={POP.h + 4} rx={6} fill="#8fa3b0" /><rect x={POP.x} y={POP.y} width={POP.w} height={POP.h} rx={4} fill="#26333b" /><rect x={POP.x} y={POP.y} width={POP.w} height={POP.bar} rx={4} fill="#3d5564" /><T x={POP.x + 14} y={POP.y + 27} s={18} f="#fff" a="start" b>{title}</T>
  <g data-popclose="" style={{ cursor: 'pointer' }}><rect x={POP.x + POP.w - 70} y={POP.y - 34} width={104} height={POP.bar + 34} fill="transparent" /><rect x={POP.x + POP.w - 46} y={POP.y + 4} width={42} height={32} rx={3} fill="#a92b22" /><path d={`M${POP.x + POP.w - 32} ${POP.y + 13}l14 14m0 -14l-14 14`} stroke="#fff" strokeWidth={2.5} /></g></g>

export function HmiScreen({ p, rt, s, edit, sel, page }: { page?: number; p?: HmiProject; rt?: PlcRuntime; s?: DeviceState; edit?: boolean; sel?: string | null }) {
  const pw = edit || (s?.pw ?? 0) >= 1, pop = edit ? isPop(p, page ?? 0) ? page : undefined : popOf(p, s), [x0, y0, x1, y1] = area(p, pop ?? 0)
  return <g><rect width={HMI_W} height={HMI_H} fill={pw ? '#1d272d' : '#0b0e10'} />
    {pw && !(edit && pop) && <Items p={p} rt={rt} s={s} edit={edit} sel={sel} n={page ?? s?.page ?? 0} />}
    {pw && !p?.items.length && <text x={400} y={230} fontSize={22} fill="#8fa3b0" textAnchor="middle">还没有画面，请在“触摸屏”中设计</text>}
    {pw && pop && <><Frame title={pagesOf(p)[pop]} />{edit ? <Items p={p} edit sel={sel} n={pop} /> : <svg x={x0} y={y0} width={x1 - x0} height={y1 - y0} viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`}><Items p={p} rt={rt} s={s} n={pop} /></svg>}</>}
    {pw && !edit && !s?.ok && <g><rect x={200} y={200} width={400} height={64} rx={6} fill="#a92b22" /><text x={400} y={240} fontSize={22} fill="#fff" textAnchor="middle">与 PLC 没有通信</text></g>}</g>
}
