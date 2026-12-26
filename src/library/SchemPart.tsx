import type { Comp, DeviceState } from '../engine/types'
import { CATALOG } from '../engine/catalog'
import type { Part } from './schematic'

/** GB/T 4728 风格电气符号。触点通断取自仿真支路，不另存状态。 */
export function SchemPart({ c, p, s, on, sel }: { c: Comp; p: Part; s: DeviceState; on: Record<string, boolean>; sel: boolean }) {
  const st = { stroke: sel ? '#0b62b8' : '#1c2227', strokeWidth: 2, fill: 'none' } as const
  const [x0, y0, x1, y1] = p.box
  const closed = on[p.br[0]]
  const contact = (x: number, k: string, isOn: boolean, nc: boolean) => <g key={k}>
    <path d={`M${x} 0V18M${x} 60V42`} {...st} />
    {nc ? <><path d={isOn ? `M${x} 42L${x + 9} 15` : `M${x} 42L${x + 18} 20`} {...st} /><path d={`M${x} 18H${x + 11}`} {...st} /></> : <path d={isOn ? `M${x} 42V18` : `M${x} 42L${x - 13} 19`} {...st} />}
  </g>
  const kind = p.kind
  let body: React.ReactNode = null
  const act = (sym: string) => <g>
    <path d="M-26 30H-7" {...st} strokeDasharray="3 3" strokeWidth={1.4} />
    {sym === 'B' && <path d="M-26 23V37M-26 23H-21M-26 37H-21" {...st} />}
    {sym === 'S' && <path d="M-30 23H-22M-26 23V37M-30 37H-26" {...st} />}
    {sym === 'E' && <path d="M-24 22A9 9 0 0 0 -24 38Z" {...st} />}
    {sym === 'L' && <path d="M-30 36L-26 26L-22 36Z" {...st} />}
    {sym === 'F' && <path d="M-32 24H-20V36H-32ZM-29 27H-26V33H-23" {...st} strokeWidth={1.4} />}
  </g>
  if (/^n[oc]/.test(kind)) body = <>{contact(0, 'c', closed, kind.startsWith('nc'))}{kind.length > 2 && act(kind[2])}</>
  else if (kind === 'main') body = <>{p.br.map((b, i) => <g key={b}>{contact(i * 40, b, on[b], false)}<path d={`M${i * 40 - 4} 18A4 4 0 0 0 ${i * 40 + 4} 18`} {...st} /></g>)}<path d="M-8 31H72" {...st} strokeDasharray="4 3" strokeWidth={1.2} /></>
  else if (kind === 'qf') body = <>{p.br.map((b, i) => <g key={b}>{contact(i * 40, b, on[b], false)}<path d={`M${i * 40 - 4} 14L${i * 40 + 4} 22M${i * 40 + 4} 14L${i * 40 - 4} 22`} {...st} /></g>)}{p.br.length > 1 && <path d="M-8 31H72" {...st} strokeDasharray="4 3" strokeWidth={1.2} />}</>
  else if (kind === 'fuse') body = <><path d="M0 0V60" {...st} /><rect x={-7} y={14} width={14} height={32} {...st} />{s.dmg && <path d="M-10 24L10 36" stroke="#cf2f2a" strokeWidth={2.5} />}</>
  else if (kind === 'coil' || kind === 'coilT') body = <><path d="M0 0V18M0 42V60" {...st} /><rect x={-17} y={18} width={34} height={24} {...st} fill={s.want ? '#ffd98a' : '#fff'} />{kind === 'coilT' && <path d="M-17 18H-27V42H-17M-27 18L-17 42M-17 18L-27 42" {...st} strokeWidth={1.4} />}{s.dmg && <path d="M-17 18L17 42" stroke="#cf2f2a" strokeWidth={3} />}</>
  else if (kind === 'change') body = <><path d="M0 0V18" {...st} /><path d={on[p.br[1]] ? 'M0 18L16 42' : 'M0 18L-16 42'} {...st} /><path d="M-20 60V40H-12M20 60V40H12" {...st} /></>
  else if (kind === 'heat') body = <>{[0, 40, 80].map(x => <path key={x} d={`M${x} 0V20H${x + 10}V40H${x}V60`} {...st} />)}<rect x={-14} y={12} width={112} height={36} {...st} strokeWidth={1.4} fill={(s.th ?? 0) > 1.05 ? 'rgba(226,84,47,.25)' : 'none'} /></>
  else if (kind === 'lamp') body = <><path d="M0 0V16M0 44V60" {...st} />{s.lum > 0 && <circle cy={30} r={22} fill={{ red: '#ff5340', green: '#35d36a', yellow: '#ffd23c' }[String(c.props.color)]} opacity={s.lum * .5} />}<circle cy={30} r={14} {...st} fill="#fff" fillOpacity={.5} /><path d="M-10 20L10 40M10 20L-10 40" {...st} /></>
  else if (kind === 'buzz') body = <><path d="M0 0V18M0 42V60" {...st} /><path d="M-15 42V30A15 14 0 0 1 15 30V42Z" {...st} fill={s.lum > .5 ? '#ffc7b8' : '#fff'} /></>
  else if (kind === 'valve') body = <><path d="M0 0V18M0 42V60" {...st} /><rect x={-17} y={18} width={34} height={24} {...st} fill={s.on ? '#ffd98a' : '#fff'} /><path d="M-17 42L17 18" {...st} strokeWidth={1.4} /></>
  else if (kind === 'dcm') body = <><path d="M0 0V12M0 48V60" {...st} /><circle cy={30} r={18} {...st} fill="#fff" /><text y={35} fontSize={14} textAnchor="middle" fill="#1c2227">M⎓</text></>
  else if (kind === 'source') body = <><rect x={x0} y={0} width={x1 - x0} height={24} {...st} fill={s.power ? '#ffe9b0' : '#eef0f1'} />{Object.entries(p.terms).map(([t, [x]]) => <g key={t}><path d={`M${x} 24V40`} {...st} /><text x={x} y={17} fontSize={12} fontWeight={700} textAnchor="middle" fill="#1c2227">{t}</text></g>)}</>
  else if (kind === 'psu') body = <><path d="M0 0V16M40 0V16M80 0V16M0 80V64M80 80V64" {...st} /><rect x={x0} y={16} width={120} height={48} {...st} fill={s.ok ? '#ffe9b0' : '#fff'} /><path d="M-20 64L100 16" {...st} strokeWidth={1.2} /><text x={8} y={34} fontSize={13} fill="#1c2227">~</text><text x={66} y={56} fontSize={12} fill="#1c2227">24V⎓</text></>
  else if (kind === 'plc') body = <><rect x={x0} y={16} width={x1 - x0} height={68} {...st} fill={s.ok ? '#e4f0f8' : '#fff'} /><text x={(x0 + x1) / 2} y={56} fontSize={18} fontWeight={700} textAnchor="middle" fill="#1c2227">{c.type === 'plc' ? 'PLC 主机' : '扩展模块'}</text>{Object.entries(p.terms).map(([t, [x, y]]) => { const m = /[IQ](\d)\.?(\d)?$/.exec(t); const i = m ? (m[2] !== undefined ? +m[1] * 8 + +m[2] : +m[1]) : -1; const lit = i >= 0 && !!((y ? s.Q : s.I) >> i & 1); return <path key={t} d={y ? `M${x} 84V100` : `M${x} 0V16`} {...st} stroke={lit ? '#d0452b' : '#1c2227'} /> })}</>
  else if (kind === 'box') body = <><rect x={x0} y={16} width={x1 - x0} height={68} {...st} fill="#fff" /><text x={(x0 + x1) / 2} y={62} fontSize={15} fontWeight={700} textAnchor="middle" fill="#1c2227">{CATALOG[c.type].name}</text>{Object.entries(p.terms).map(([t, [x, y]]) => <path key={t} d={y ? `M${x} 84V100` : `M${x} 0V16`} {...st} />)}</>
  else if (kind === 'mlock') body = <><rect x={-16} y={20} width={24} height={20} {...st} strokeWidth={1.4} /><rect x={72} y={20} width={24} height={20} {...st} strokeWidth={1.4} /><path d="M8 30H72" {...st} strokeDasharray="5 4" strokeWidth={1.6} stroke={s.on ? st.stroke : '#c2352b'} /><path d="M33 22H47L40 34Z" {...st} fill="#fff" /><text x={-4} y={54} fontSize={12} textAnchor="middle" fill="#1c2227">{s.a ?? '缺'}</text><text x={84} y={54} fontSize={12} textAnchor="middle" fill="#1c2227">{s.b ?? '缺'}</text></>
  else if (kind === 'xt') body = <><path d="M0 0V40M40 0V40M0 20H40" {...st} /><circle cx={0} cy={20} r={4} fill="#1c2227" /><circle cx={40} cy={20} r={4} fill="#1c2227" /></>
  else if (kind === 'sensor' || kind === 'sensorP') body = <><rect x={-14} y={10} width={68} height={40} {...st} fill={closed ? '#ffd98a' : '#fff'} /><path d="M0 0V10M0 60V50M40 60V50" {...st} /><text x={20} y={35} fontSize={12} textAnchor="middle" fill="#1c2227">{kind === 'sensor' ? '接近' : '光电'}</text></>
  else if (kind === 'motor') { const run = Math.abs(s.w) > .02; body = <><path d="M0 0V38L18 50M40 0V34M80 0V38L62 50M120 0V74H76" {...st} /><circle cx={40} cy={74} r={40} {...st} fill={run ? '#d8efdf' : '#fff'} /><text x={40} y={72} fontSize={18} textAnchor="middle" fontWeight={700} fill="#1c2227">M</text><text x={40} y={92} fontSize={13} textAnchor="middle" fill="#1c2227">3~</text>{run && <g transform={`translate(40 74) scale(${s.w > 0 ? 1 : -1} 1)`}><path d="M-22-22A31 31 0 0 1 22-22" stroke="#1d7a3d" strokeWidth={3} fill="none" /><path d="M26-30V-15L12-20Z" fill="#1d7a3d" /></g>}</> }
  else if (kind === 'motor6') { const run = Math.abs(s.w) > .02; body = <><rect x={-14} y={24} width={228} height={90} rx={45} {...st} fill={run ? '#d8efdf' : '#fff'} />{[0, 40, 80, 120, 160, 200].map(x => <path key={x} d={`M${x} 0V${x === 0 || x === 200 ? 42 : 26}`} {...st} />)}<path d="M240 0V70H214" {...st} /><text x={100} y={74} fontSize={20} textAnchor="middle" fontWeight={700} fill="#1c2227">M 3~</text><text x={100} y={96} fontSize={12} textAnchor="middle" fill="#1c2227">{run ? (s.w > 0 ? '正转' : '反转') : 'U1-U2 V1-V2 W1-W2'}</text></> }
  const lx = kind === 'mlock' ? x1 + 8 : kind.startsWith('motor') ? x1 - 26 : x1 - 2
  const small = /^n[oc]|coil|lamp|fuse|valve|buzz|dcm|change/.test(kind) || (kind === 'qf' && p.br.length === 1)
  return <g>
    <rect x={x0 - 4} y={y0} width={x1 - x0 + 8} height={y1 - y0} fill="transparent" stroke={sel ? '#0b62b8' : 'none'} strokeDasharray="4 3" />
    {body}
    <text x={small ? 14 + (kind.startsWith('nc') || kind === 'change' ? 6 : 6) : lx} y={kind === 'box' ? 97 : kind.startsWith('motor') ? 112 : small ? 35 : kind === 'source' ? -6 : 35} fontSize={13} fontWeight={700} fill={sel ? '#0b62b8' : '#143a5a'} textAnchor={kind === 'source' || kind === 'box' ? 'end' : 'start'}>{c.tag}</text>
    {Object.entries(p.terms).map(([t, [x, y, d]]) => <g key={t} data-t={t}><circle data-pin="" cx={x} cy={y} r={3.4} fill="#fff" stroke="#1c2227" strokeWidth={1.5} />{kind !== 'source' && <text x={x + 5} y={d === 'up' ? y + 12 : y - 5} fontSize={9.5} fill="#5a6670">{t}</text>}</g>)}
    <title>{c.tag + ' ' + CATALOG[c.type].name}</title>
  </g>
}
