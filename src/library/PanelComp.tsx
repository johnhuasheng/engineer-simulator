import { memo } from 'react'
import { CATALOG, PLC_DI, PLC_DO } from '../engine/catalog'
import type { Comp, DeviceState } from '../engine/types'
import { MACHINES } from '../engine/catalog'
import { GEO } from './geometry'
import { HmiScreen } from './HmiScreen'
import { MachineArt } from './MachineArt'

/** 控制柜视图元件外形（原创设计，全部矢量绘制）。所有可动部分直接由仿真状态驱动。 */
export const BTN_COLOR: Record<string, [string, string]> = {
  red: ['#d6453c', '#8d1f1a'], green: ['#3aa55c', '#1c6335'], yellow: ['#e6b82e', '#94700c'], blue: ['#3f7fc4', '#1f4a7c'], black: ['#4a4e53', '#1c1e20'],
}
const LAMP: Record<string, [string, string]> = { red: ['#ff5340', '#5e1712'], green: ['#4fe07a', '#14482a'], yellow: ['#ffd23c', '#5f4a08'] }

export function PanelDefs() {
  return (
    <defs>
      <linearGradient id="plDark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#54595f" /><stop offset=".5" stopColor="#3c4045" /><stop offset="1" stopColor="#2a2d31" /></linearGradient>
      <linearGradient id="plLight" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f5f3" /><stop offset=".6" stopColor="#dfe1de" /><stop offset="1" stopColor="#bfc2c0" /></linearGradient>
      <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8f969c" /><stop offset=".18" stopColor="#e9ecee" /><stop offset=".5" stopColor="#c3c8cc" /><stop offset=".85" stopColor="#8b9298" /><stop offset="1" stopColor="#6c7378" /></linearGradient>
      <radialGradient id="screw" cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#f7f4ea" /><stop offset=".55" stopColor="#b9b4a4" /><stop offset="1" stopColor="#67624f" /></radialGradient>
      <radialGradient id="ring" cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#ffffff" /><stop offset=".6" stopColor="#aab0b5" /><stop offset="1" stopColor="#61676c" /></radialGradient>
      <linearGradient id="motorBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6f8fa3" /><stop offset=".25" stopColor="#4f7288" /><stop offset=".7" stopColor="#345063" /><stop offset="1" stopColor="#223744" /></linearGradient>
      <linearGradient id="back" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d9d7cf" /><stop offset="1" stopColor="#c6c4bb" /></linearGradient>
      <pattern id="slots" width="9" height="40" patternUnits="userSpaceOnUse"><rect width="9" height="40" fill="#a9adb0" /><rect x="6" width="2" height="40" fill="#8b9094" /></pattern>
      <pattern id="vslots" width="40" height="9" patternUnits="userSpaceOnUse"><rect width="40" height="9" fill="#a9adb0" /><rect y="6" width="40" height="2" fill="#8b9094" /></pattern>
      <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="1.5" dy="3" stdDeviation="2.2" floodOpacity=".38" /></filter>
      <filter id="glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="9" /></filter>
    </defs>
  )
}

const T = ({ x, y, s = 9, f = '#e8eaec', a = 'middle', w = 500, children }: { x: number; y: number; s?: number; f?: string; a?: 'start' | 'middle' | 'end'; w?: number; children: React.ReactNode }) =>
  <text x={x} y={y} fontSize={s} fill={f} textAnchor={a} fontWeight={w}>{children}</text>
const Body = ({ w, h, fill = 'url(#plDark)', y = 0, r = 4 }: { w: number; h: number; fill?: string; y?: number; r?: number }) =>
  <g><rect y={y} width={w} height={h} rx={r} fill={fill} stroke="#1c1e20" strokeOpacity=".55" /><path d={`M${r} ${y + 1}H${w - r}`} stroke="#fff" strokeOpacity=".35" /></g>

function Plate({ x, y, w, h, lines }: { x: number; y: number; w: number; h: number; lines: string[] }) {
  return <g><rect x={x} y={y} width={w} height={h} rx={1.5} fill="#e9ebe8" stroke="#9aa09f" strokeWidth=".6" />{lines.map((l, i) => <text key={i} x={x + 4} y={y + 9 + i * 9} fontSize={7.5} fill="#2a2d30">{l}</text>)}</g>
}
const Lcd = ({ x, y, w, text, on }: { x: number; y: number; w: number; text: string; on: boolean }) =>
  <g><rect x={x} y={y} width={w} height={18} rx={2} fill={on ? '#b9cda6' : '#7f8a79'} stroke="#23272a" />{on && <text x={x + w - 4} y={y + 13.5} fontSize={12} textAnchor="end" fill="#1b2616" fontFamily="Consolas, monospace">{text}</text>}</g>
const Led = ({ x, y, on, c = '#4fe07a' }: { x: number; y: number; on: boolean; c?: string }) =>
  <g>{on && <circle cx={x} cy={y} r={7} fill={c} opacity={.35} />}<circle cx={x} cy={y} r={2.8} fill={on ? c : '#3a4a3e'} stroke="#15181a" strokeWidth=".7" /></g>

function Breaker({ poles, s, c, pitch }: { poles: number; s: DeviceState; c: Comp; pitch: number }) {
  const w = GEO[c.type].w
  return <g>
    <Body w={w} h={150} fill="url(#plLight)" />
    <rect y={36} width={w} height={78} fill="#eceeec" stroke="#b1b5b3" />
    {Array.from({ length: poles - 1 }, (_, i) => <path key={i} d={`M${pitch * (i + 1) + 3} 2V148`} stroke="#8f9593" />)}
    <T x={w / 2} y={47} s={8} f="#33373a">{poles > 1 ? 'D' : 'C'}{String(c.props.In)}  400V~</T>
    <rect x={8} y={53} width={w - 16} height={36} rx={3} fill="#2a2d30" />
    <g transform={`translate(0 ${s.on ? 0 : 15})`} style={{ transition: 'transform .08s' }}>
      <rect x={10} y={55} width={w - 20} height={17} rx={2.5} fill={s.tripped ? '#d08a1c' : '#2f6fb0'} stroke="#12324f" />
      <path d={`M14 60H${w - 14}M14 64H${w - 14}`} stroke="#fff" strokeOpacity=".3" />
    </g>
    <rect x={w / 2 - 14} y={93} width={28} height={14} rx={2} fill={s.on ? '#c63a31' : '#2d8a4e'} />
    <T x={w / 2} y={103} s={9} f="#fff" w={700}>{s.on ? '合' : s.tripped ? '跳闸' : '分'}</T>
  </g>
}

function Motor({ c, s, w }: { c: Comp; s: DeviceState; w: number }) {
  const bx = 34, bw = w - 74
  const a = (s.ang ?? 0) % (Math.PI * 2)
  return <g>
    <rect x={bx + 10} y={136} width={26} height={16} fill="#2b3f4c" /><rect x={bx + bw - 36} y={136} width={26} height={16} fill="#2b3f4c" /><rect x={bx - 4} y={149} width={bw + 8} height={7} rx={2} fill="#5d666c" />
    <rect x={w - 40} y={84} width={34} height={16} fill="url(#steel)" stroke="#4d5357" strokeWidth=".6" />
    {/* 轴上键槽：位置由仿真转角决定 */}
    <rect x={w - 36} y={92 + Math.sin(a) * 6 - 1.6} width={26} height={3.2} fill={Math.cos(a) > 0 ? '#2f3437' : 'none'} />
    <rect x={bx - 26} y={50} width={30} height={84} rx={9} fill="#2f4552" />
    <g clipPath="none">{Array.from({ length: 5 }, (_, k) => { const q = a + k * Math.PI * 2 / 5; return Math.cos(q) > 0 ? <rect key={k} x={bx - 20} y={91 + Math.sin(q) * 34} width={16} height={Math.max(1.5, 7 * Math.cos(q))} fill="#8fa9b8" opacity={Math.abs(s.w) > .5 ? .45 : .9} /> : null })}</g>
    <rect x={bx} y={44} width={bw} height={96} rx={7} fill="url(#motorBody)" stroke="#182731" />
    {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${bx + 4} ${53 + i * 10}H${bx + bw - 4}`} stroke="#14232c" strokeOpacity=".5" strokeWidth="2.4" />)}
    <rect x={18} y={2} width={w - 40} height={42} rx={4} fill="url(#plDark)" stroke="#15181a" />
    <Plate x={bx + bw / 2 - 42} y={72} w={84} h={40} lines={c.type === 'motor3' ? ['三相异步电动机', '1.5kW 380V 3.7A', 'Y 接  1440 r/min'] : ['三相异步电动机', '7.5kW 380V 15.4A', '△ 接  1440 r/min']} />
    {s.dmg && <T x={bx + bw / 2} y={128} s={11} f="#ffb59a" w={700}>绕组已烧毁</T>}
  </g>
}

const DoorPlate = ({ w, label }: { w: number; label: string }) => <g><rect width={w} height={140} rx={6} fill="url(#plLight)" stroke="#9ca1a0" /><rect x={8} y={38} width={w - 16} height={12} rx={1.5} fill="#22282c" /><T x={w / 2} y={47} s={9}>{label}</T></g>

function Draw({ c, s }: { c: Comp; s: DeviceState }) {
  const g = GEO[c.type], w = g.w, p = c.props
  switch (c.type) {
    case 'power3': case 'power1': return <g>
      <Body w={w} h={150} fill="url(#plLight)" />
      <rect x={8} y={8} width={w - 16} height={18} rx={2} fill="#e0a81a" /><T x={w / 2} y={21} s={11} f="#26200a" w={700}>进线电源 {c.type === 'power3' ? '3~380V' : '1~220V'}</T><path d={`M${w / 2 - 66} 9.5l-7 8.5h5l-3 7 8-9h-5l4-6.5z`} fill="#26200a" />
      <rect x={w / 2 - 34} y={36} width={68} height={62} rx={5} fill="#2c3033" />
      <g transform={`rotate(${s.power ? 0 : 90} ${w / 2} 67)`} style={{ transition: 'transform .15s' }}><circle cx={w / 2} cy={67} r={23} fill="#b3271f" stroke="#6b130e" /><rect x={w / 2 - 7} y={42} width={14} height={50} rx={5} fill="#d8453b" stroke="#7d1914" /></g>
      <T x={w / 2 + 28} y={48} s={8}>I</T><T x={w / 2 + 28} y={92} s={8}>O</T>
      {c.type === 'power3' ? ['#ffce3a', '#4fe07a', '#ff5b49'].map((q, i) => <Led key={i} x={20} y={50 + i * 16} on={s.power && c.fault !== 'dead' && c.fault !== `l${i + 1}Open`} c={q} />) : <Led x={16} y={66} on={s.power && c.fault !== 'dead'} c="#ff5b49" />}
    </g>
    case 'psu24': return <g><Body w={w} h={150} fill="url(#steel)" /><rect x={6} y={32} width={w - 12} height={86} fill="#dfe3e5" stroke="#9aa1a6" />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M12 ${84 + i * 5}H${w - 12}`} stroke="#8c9499" strokeWidth="2" />)}
      <T x={w / 2} y={46} s={10} f="#22272a" w={700}>DC24V 5A</T><T x={w / 2} y={58} s={8} f="#444a4e">开关电源 120W</T><Led x={20} y={70} on={s.ok && c.fault !== 'noOut'} /><T x={44} y={73} s={8} f="#333">DC OK</T></g>
    case 'qf3': return <Breaker poles={3} s={s} c={c} pitch={34} />
    case 'qf1': return <Breaker poles={1} s={s} c={c} pitch={40} />
    case 'fuse': return <g><Body w={w} h={150} fill="url(#plLight)" /><rect x={5} y={36} width={30} height={78} rx={3} fill="#3a3f44" /><rect x={9} y={46} width={22} height={48} rx={3} fill="#f1efe6" stroke="#8c8875" /><T x={20} y={66} s={9} f="#333" w={700}>{String(p.In)}A</T><T x={20} y={78} s={7} f="#555">gG</T><circle cx={20} cy={87} r={3} fill={s.dmg ? '#d6453c' : '#cfd3cf'} stroke="#777" /><T x={20} y={106} s={7.5} f={s.dmg ? '#ff9b8f' : '#cfd4d8'}>{s.dmg ? '已熔断' : '500V'}</T></g>
    case 'contactor': return <g>
      <Body w={w} h={164} /><rect x={4} y={28} width={w - 8} height={108} rx={3} fill="#4a4f55" stroke="#23262a" />
      <rect x={12} y={56} width={w - 24} height={52} rx={3} fill="#2b2e32" />
      {/* 衔铁指示滑块随仿真位置移动 */}
      <rect x={44} y={61} width={52} height={32} rx={2} fill="#15171a" /><rect x={47} y={63 + s.pos * 10} width={46} height={17} rx={2} fill={s.pos > 0.7 ? '#d98d22' : '#8b9299'} stroke="#101214" />
      <path d={`M51 ${69 + s.pos * 10}h38M51 ${73 + s.pos * 10}h38`} stroke="#000" strokeOpacity=".35" />
      <T x={27} y={76} s={8}>12A</T><T x={27} y={87} s={7}>AC-3</T><T x={114} y={76} s={8}>{String(p.coil).slice(2)}V</T><T x={114} y={87} s={7}>{String(p.coil).slice(0, 2)}线圈</T>
      <T x={70} y={104} s={8} f={s.dmg ? '#ff9b8f' : s.pos > 0.7 ? '#ffc56b' : s.weak ? '#ffd9a0' : '#aeb5bb'}>{s.dmg ? '线圈已烧毁' : s.pos > 0.7 ? '已吸合' : s.jam ? '被联锁顶住' : s.weak ? '嗡嗡响，吸力不足' : '释放'}</T></g>
    case 'mlock': return <g><rect width={w} height={120} rx={3} fill="#8b2f22" stroke="#4c150d" /><circle cx={w / 2} cy={12} r={4} fill="url(#screw)" /><circle cx={w / 2} cy={108} r={4} fill="url(#screw)" />
      {/* 联锁杆：左右两侧都紧挨接触器时才搭上 */}
      <path d={`M${s.a ? -7 : 3} 78L${s.b ? w + 7 : w - 3} 92M${s.a ? -7 : 3} 92L${s.b ? w + 7 : w - 3} 78`} stroke={s.on ? '#f0d48a' : '#7d8287'} strokeWidth={4} strokeLinecap="round" /><circle cx={w / 2} cy={85} r={4.5} fill="#2b2e32" stroke="#d9dde0" /><path d={`M${w / 2 - 4} 30h8l-4 7z`} fill="#fff" /></g>
    case 'rail': return <g><rect width={w} height={32} fill="url(#steel)" stroke="#6d757b" /><rect y={10} width={w} height={12} fill="#9aa2a8" />{Array.from({ length: Math.floor((w - 12) / 30) }, (_, i) => <rect key={i} x={12 + i * 30} y={13} width={16} height={6} rx={3} fill="#5d656b" />)}</g>
    case 'relay': return <g><Body w={w} h={150} /><rect x={10} y={54} width={68} height={58} rx={3} fill="#cfe0ea" fillOpacity=".55" stroke="#8fa3b0" /><rect x={18} y={74} width={24} height={30} rx={2} fill="#b5652a" stroke="#6e3a12" />{[80, 86, 92, 98].map(y => <path key={y} d={`M18 ${y}h24`} stroke="#6e3a12" strokeWidth=".8" />)}
      <g transform={`rotate(${-9 * (1 - s.pos)} 48 104)`}><path d="M48 104V68" stroke="#dfe3e6" strokeWidth="4" /></g><path d="M60 104V72M68 104V72" stroke="#c9a04a" strokeWidth="2.4" /><Led x={70} y={63} on={s.pos > 0.7} /><T x={34} y={66} s={8} f="#1f2a31">{String(p.coil)}V</T></g>
    case 'timer': return <g><Body w={w} h={150} fill="url(#plLight)" /><rect x={8} y={32} width={72} height={84} rx={3} fill="#34393e" /><Lcd x={12} y={38} w={64} text={Number(s.et ?? 0).toFixed(1) + 's'} on={!!s.want} /><circle cx={44} cy={85} r={18} fill="url(#ring)" /><path d={`M44 85L${44 + 14 * Math.cos((Number(p.T) / 60) * 5 - 4)} ${85 + 14 * Math.sin((Number(p.T) / 60) * 5 - 4)}`} stroke="#b3271f" strokeWidth="3" /><T x={44} y={113} s={8}>设定 {Number(p.T)}s</T><Led x={74} y={66} on={s.q} c="#ffb43c" /></g>
    case 'thermal': return <g><Body w={w} h={150} /><rect x={6} y={32} width={w - 12} height={64} rx={3} fill="#4d5359" stroke="#23262a" /><circle cx={34} cy={62} r={17} fill="url(#ring)" /><path d={`M34 62L${34 + 14 * Math.cos((Number(p.Iset) / 20) * 5 - 4)} ${62 + 14 * Math.sin((Number(p.Iset) / 20) * 5 - 4)}`} stroke="#b3271f" strokeWidth="3" /><T x={34} y={90} s={8}>{Number(p.Iset).toFixed(1)}A</T>
      <rect x={62} y={42} width={26} height={20} rx={3} fill="#2f6fb0" stroke="#16334f" /><T x={75} y={56} s={8}>复位</T><rect x={95} y={42} width={24} height={20} rx={3} fill={s.tripped ? '#f0a11e' : '#8d2a22'} stroke="#3b0f0b" /><T x={107} y={56} s={8} f={s.tripped ? '#222' : '#fff'}>{s.tripped ? '脱扣' : '测试'}</T>
      <rect x={62} y={72} width={57} height={7} rx={2} fill="#202326" /><rect x={62} y={72} width={57 * Math.min(1, (s.th ?? 0) / 1.35)} height={7} rx={2} fill={(s.th ?? 0) > 1.05 ? '#e2542f' : '#d6a62a'} /><T x={90} y={90} s={7.5}>双金属片发热</T></g>
    case 'plc': return <g><Body w={w} h={168} fill="url(#plLight)" /><rect x={4} y={62} width={w - 8} height={68} rx={3} fill="#2f363b" stroke="#15181a" /><rect x={10} y={68} width={96} height={56} rx={2} fill="#1d5c7d" /><T x={58} y={90} s={15} w={700}>PLC</T><T x={58} y={106} s={8}>教学型 14DI/10DO</T><T x={58} y={118} s={7}>点击编程</T>
      <T x={128} y={82} s={8} a="start">I</T>{PLC_DI.map((t, i) => <g key={t}><Led x={146 + i * 13} y={79} on={!!(s.I >> i & 1)} /></g>)}<T x={128} y={104} s={8} a="start">Q</T>{PLC_DO.map((t, i) => <g key={t}><Led x={146 + i * 13} y={101} on={!!(s.Q >> i & 1)} c="#ffb43c" /></g>)}
      <Led x={346} y={76} on={s.ok} /><T x={356} y={79} s={8} a="start">电源</T><Led x={346} y={92} on={s.run} /><T x={356} y={95} s={8} a="start">运行</T><Led x={346} y={108} on={!!s.ok && (s.err || !s.run)} c="#ff5b49" /><T x={356} y={111} s={8} a="start">{s.err ? '错误' : '停止'}</T></g>
    case 'plcext': return <g><Body w={w} h={168} fill="url(#plLight)" /><rect x={4} y={36} width={w - 8} height={94} rx={3} fill="#2f363b" stroke="#15181a" /><T x={52} y={76} s={12} w={700}>扩展模块</T><T x={52} y={92} s={8}>I{String(p.byte)} / Q{String(p.byte)}</T>{[...Array(8)].map((_, i) => <g key={i}><Led x={130 + i * 16} y={72} on={!!(s.I >> i & 1)} /><Led x={130 + i * 16} y={94} on={!!(s.Q >> i & 1)} c="#ffb43c" /></g>)}<Led x={20} y={112} on={s.ok} /><T x={30} y={115} s={8} a="start">总线</T></g>
    case 'plcai': return <g><Body w={w} h={168} fill="url(#plLight)" /><rect x={4} y={36} width={w - 8} height={94} rx={3} fill="#2f363b" stroke="#15181a" /><T x={46} y={54} s={10} w={700}>模拟量模块</T><Led x={140} y={50} on={s.ok} />{(s.ai as number[]).map((v, i) => <g key={i}><T x={14} y={70 + i * 13} s={8} a="start">AI{i}</T><rect x={34} y={63 + i * 13} width={56} height={7} fill="#15181a" /><rect x={34} y={63 + i * 13} width={56 * v / 27648} height={7} fill="#3f9bd6" /><T x={w - 12} y={70 + i * 13} s={8} a="end">{(v / 2764.8).toFixed(2)}V</T></g>)}<T x={14} y={123} s={8} a="start">AQ {(s.aq as number[]).map(v => (v / 2764.8).toFixed(1) + 'V').join('  ')}</T></g>
    case 'vfd': { const hz = s.f * 50; return <g><Body w={w} h={168} /><rect x={6} y={36} width={w - 12} height={92} rx={3} fill="#39424a" stroke="#15181a" /><rect x={14} y={44} width={104} height={44} rx={3} fill="#0d1518" /><T x={108} y={74} s={23} a="end" f={s.trip ? '#ff6a55' : s.ok ? '#ff8b3d' : '#3a2a20'}>{!s.ok ? '' : s.trip ? 'ERR' : (s.f > 0 ? hz : s.ref * 50).toFixed(1)}</T><T x={66} y={104} s={8.5} f={s.trip ? '#ff9b8f' : '#c9d1d6'}>{s.dmg ? '模块烧毁' : s.trip || (s.ok ? (s.f > 0 ? '输出 Hz' : '给定 Hz') : '未得电')}</T><T x={66} y={119} s={8}>变频器 1.5kW</T>
      <Led x={136} y={54} on={s.f > 0} /><T x={144} y={57} s={8} a="start">{s.rev ? '反转' : '运行'}</T><Led x={136} y={72} on={!!s.trip} c="#ff5b49" /><T x={144} y={75} s={8} a="start">故障</T>{[0, 1, 2, 3, 4].map(i => <path key={i} d={`M132 ${92 + i * 7}h52`} stroke="#22282d" strokeWidth={3} />)}</g> }
    case 'encoder': return <g><rect x={6} y={2} width={108} height={30} rx={3} fill="url(#plDark)" /><circle cx={60} cy={76} r={36} fill="url(#steel)" stroke="#555" /><circle cx={60} cy={76} r={24} fill="#2c3237" /><path d="M60 54A22 22 0 0 1 60 98Z" fill="#9fb0bb" transform={`rotate(${s.a ? 0 : 180} 60 76)`} /><circle cx={60} cy={76} r={6} fill="#ddd" /><Led x={104} y={50} on={s.a} c="#ffb43c" /><T x={104} y={63} s={8} f="#26323a">A</T><Led x={104} y={78} on={s.b} c="#ffb43c" /><T x={104} y={91} s={8} f="#26323a">B</T></g>
    case 'hmi': return <g><Body w={w} h={170} /><rect x={12} y={8} width={226} height={136} rx={2} fill="#0b0e10" /><g transform="translate(13 9) scale(.28)"><HmiScreen p={c.hmi} rt={s.rt} s={s} /></g></g>
    case 'terminal': return <g><Body w={w} h={120} fill="url(#plLight)" /><path d="M36 4V116" stroke="#a2a7a5" /><rect x={8} y={42} width={56} height={34} rx={2} fill="#d9a531" stroke="#8c6812" /><T x={36} y={63} s={9} f="#33270a" w={700}>四点互通</T></g>
    case 'btnNO': case 'btnNC': case 'btnDual': {
      const [hi, lo] = BTN_COLOR[String(p.color)] ?? BTN_COLOR.black, k = s.on ? 0.9 : 1, cx = w / 2
      return <g><DoorPlate w={w} label={c.type === 'btnNO' ? '常开' : c.type === 'btnNC' ? '常闭' : '一常闭一常开'} /><circle cx={cx} cy={80} r={29} fill="url(#ring)" /><circle cx={cx} cy={80} r={23} fill="#23272a" /><g transform={`translate(${cx} ${80 + (s.on ? 1.5 : -1)}) scale(${k})`} style={{ transition: 'transform .06s' }}><circle r={22} fill={lo} /><circle r={20} cy={s.on ? 0 : -1.5} fill={hi} /><ellipse cx={-6} cy={-9} rx={9} ry={5} fill="#fff" opacity={s.on ? .12 : .3} /></g></g>
    }
    case 'estop': return <g><DoorPlate w={w} label="急停" /><circle cx={42} cy={82} r={33} fill="#edc21d" stroke="#a5850c" /><circle cx={42} cy={82} r={s.on ? 23 : 25} fill="#8d1f1a" /><circle cx={42} cy={s.on ? 82 : 79} r={s.on ? 22 : 24} fill="#d6352b" /><path d="M30 76a13 13 0 0 1 20-6M54 86a13 13 0 0 1-20 7" stroke="#fff" strokeWidth="2.4" fill="none" opacity=".85" /></g>
    case 'selector': return <g><DoorPlate w={w} label="0        1" /><circle cx={40} cy={82} r={29} fill="url(#ring)" /><circle cx={40} cy={82} r={23} fill="#2a2e32" /><g transform={`rotate(${s.on ? 40 : -40} 40 82)`} style={{ transition: 'transform .1s' }}><rect x={33} y={58} width={14} height={47} rx={5} fill="#4e545a" stroke="#111" /><rect x={38.5} y={61} width={3} height={14} fill="#fff" /></g></g>
    case 'lamp': { const [hi, lo] = LAMP[String(p.color)], l = Math.min(1, s.lum); return <g><DoorPlate w={w} label={String(p.U).replace('AC', 'AC ').replace('DC', 'DC ') + 'V'} />{l > 0 && <circle cx={36} cy={80} r={34} fill={hi} opacity={l * .75} filter="url(#glow)" />}<circle cx={36} cy={80} r={27} fill="url(#ring)" /><circle cx={36} cy={80} r={21} fill={lo} /><circle cx={36} cy={80} r={21} fill={hi} opacity={l} /><circle cx={36} cy={80} r={10} fill="#fff" opacity={l * .65} /><path d="M20 74a18 18 0 0 1 14-12" stroke="#fff" strokeWidth="3" opacity=".45" fill="none" strokeLinecap="round" />{s.dmg && <T x={36} y={84} s={9} f="#ffb59a" w={700}>已烧毁</T>}</g> }
    case 'buzzer': return <g><DoorPlate w={w} label={String(p.U) + 'V'} /><circle cx={36} cy={80} r={26} fill="#2a2e32" stroke="#111" />{[0, 8, 16].map(r => <circle key={r} cx={36} cy={80} r={r + 2} fill="none" stroke="#6b7278" strokeWidth="2" />)}{s.lum > .5 && <g stroke="#e2542f" strokeWidth="2.4" fill="none"><path d="M60 66a20 20 0 0 1 0 28M12 66a20 20 0 0 0 0 28" /></g>}</g>
    case 'limit': return <g><Body w={w} h={90} fill="url(#steel)" /><T x={60} y={62} s={9} f="#22272a">行程开关</T><g transform={`rotate(${s.on ? 28 : 0} 60 88)`}><rect x={56} y={84} width={8} height={36} rx={3} fill="#6f767b" /><circle cx={60} cy={122} r={9} fill="#d9a531" stroke="#7a5c12" /></g></g>
    case 'prox': return <g><rect x={8} y={2} width={94} height={30} rx={3} fill="url(#plDark)" /><rect x={40} y={32} width={30} height={56} fill="url(#steel)" stroke="#565c60" />{[40, 48, 56, 64, 72, 80].map(y => <path key={y} d={`M40 ${y}h30`} stroke="#7b8287" />)}<rect x={42} y={88} width={26} height={9} rx={2} fill="#2f6fb0" /><Led x={82} y={44} on={s.out} c="#ffb43c" />{s.on && <rect x={34} y={106} width={42} height={14} rx={2} fill="url(#steel)" stroke="#555" />}</g>
    case 'photo': return <g><rect x={8} y={2} width={94} height={30} rx={3} fill="url(#plDark)" /><rect x={34} y={32} width={42} height={52} rx={4} fill="#34393e" stroke="#111" /><circle cx={55} cy={66} r={11} fill="#5e1712" stroke="#111" /><circle cx={52} cy={63} r={4} fill="#ff8f80" opacity={s.powered ? .9 : .2} />{s.powered && <path d={`M55 78V${s.on ? 104 : 128}`} stroke="#ff4a36" strokeWidth="2" opacity=".6" />}<Led x={66} y={42} on={s.out} c="#ffb43c" />{s.on && <rect x={32} y={104} width={46} height={18} rx={2} fill="#b98a52" stroke="#6e4c22" />}</g>
    case 'motor3': case 'motor6': return <Motor c={c} s={s} w={w} />
    case 'dcmotor': return <g><rect x={26} y={2} width={78} height={30} rx={3} fill="url(#plDark)" /><rect x={20} y={36} width={74} height={62} rx={8} fill="url(#steel)" stroke="#555" /><rect x={94} y={60} width={26} height={12} fill="url(#steel)" stroke="#555" /><rect x={96} y={65 + Math.sin(s.ang) * 4} width={22} height={2.6} fill={Math.cos(s.ang) > 0 ? '#222' : 'none'} /><T x={57} y={64} s={9} f="#22272a" w={700}>DC24V</T><T x={57} y={78} s={8} f="#22272a">{(s.w * 3000).toFixed(0)} r/min</T></g>
    case 'valve': return <g><rect x={26} y={2} width={68} height={30} rx={3} fill="url(#plDark)" /><rect x={30} y={34} width={38} height={36} rx={3} fill="#2c3033" /><Led x={49} y={50} on={s.on} c="#ff5b49" /><rect x={10} y={72} width={100} height={34} rx={3} fill="url(#steel)" stroke="#555" /><rect x={20 + (s.open ? 24 : 0)} y={84} width={50} height={9} rx={3} fill="#d9a531" style={{ transition: 'x .08s' }} />{[30, 60, 90].map(x => <circle key={x} cx={x} cy={112} r={6} fill="#2f6fb0" stroke="#16334f" />)}</g>
    case 'cylinder': return <g><rect x={10} y={2} width={72} height={28} rx={3} fill="url(#plDark)" /><T x={46} y={29} s={7}>S1 缩回</T><rect x={160} y={2} width={72} height={28} rx={3} fill="url(#plDark)" /><T x={196} y={29} s={7}>S2 伸出</T><rect x={8 + s.pos * 86} y={72} width={150} height={9} fill="url(#steel)" /><rect x={10} y={48} width={150} height={56} rx={4} fill="#c9d6de" fillOpacity=".75" stroke="#5d676e" /><rect x={18 + s.pos * 86} y={52} width={14} height={48} rx={2} fill="#3a4046" /><rect x={32 + s.pos * 86} y={72} width={134} height={9} fill="url(#steel)" /><rect x={164 + s.pos * 86} y={62} width={9} height={29} rx={2} fill="#4a5157" /><T x={85} y={118} s={9} f="#2a2f33">行程 {(s.pos * 100).toFixed(0)} mm</T></g>
  }
  if (MACHINES.has(c.type)) return <MachineArt c={c} s={s} w={w} h={g.h} />
  return <Body w={w} h={g.h} />
}

/** 端子：螺钉 + 编号 */
export const Term = ({ x, y, t, side }: { x: number; y: number; t: string; side: string }) => <g data-t={t} transform={`translate(${x} ${y})`}>
  <rect x={-10} y={-9} width={20} height={18} rx={2.5} fill="#1d2023" /><circle data-pin="" r={6.6} fill="url(#screw)" stroke="#4a4636" strokeWidth=".6" /><path d="M-4-2.2L4 2.2" stroke="#3b3728" strokeWidth="1.7" />
  <text y={side === 'up' ? 18 : -11.5} fontSize={9} textAnchor="middle" fontWeight={700} fill="#fff" stroke="#24282b" strokeWidth={2.6} paintOrder="stroke">{t}</text></g>

export const PanelComp = memo(function PanelComp({ c, s }: { c: Comp; s: DeviceState; tick: number }) {
  const g = GEO[c.type]
  return <g filter="url(#sh)">
    <Draw c={c} s={s} />
    {Object.entries(g.terms).map(([t, q]) => <Term key={t} t={t} {...q} />)}
  </g>
})
export const compTitle = (c: Comp) => `${c.tag} ${CATALOG[c.type].name}`
