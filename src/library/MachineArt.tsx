import { ARM_Y, SORT } from '../engine/machines'
import type { Comp, DeviceState } from '../engine/types'

/** 机构的侧视示意（控制柜视图内）。所有位置都取自仿真状态。 */
const T = ({ x, y, s = 9, f = '#26323a', a = 'middle', children }: { x: number; y: number; s?: number; f?: string; a?: 'start' | 'middle' | 'end'; children: React.ReactNode }) => <text x={x} y={y} fontSize={s} fill={f} textAnchor={a} fontWeight={600}>{children}</text>
const Dot = ({ x, y, on, c = '#ffb43c' }: { x: number; y: number; on: boolean; c?: string }) => <g>{on && <circle cx={x} cy={y} r={6.5} fill={c} opacity={.4} />}<circle cx={x} cy={y} r={2.8} fill={on ? c : '#3a4a3e'} stroke="#15181a" strokeWidth=".7" /></g>
const Frame = ({ w, h }: { w: number; h: number }) => <g><rect width={w} height={h} rx={5} fill="#cfd6da" stroke="#6d777e" /><rect x={5} y={3} width={w - 10} height={33} rx={3} fill="url(#plDark)" /></g>
const Belt = ({ x, y, w, run }: { x: number; y: number; w: number; run: number }) => { const o = (run * 100) % 14; return <g><rect x={x} y={y} width={w} height={12} rx={6} fill="#2d3236" />{Array.from({ length: Math.ceil(w / 14) + 1 }, (_, i) => { const q = x + 4 + ((i * 14 + o) % (w - 8) + (w - 8)) % (w - 8); return <path key={i} d={`M${q} ${y + 1}v10`} stroke="#59636a" strokeWidth={1.6} /> })}<circle cx={x + 6} cy={y + 6} r={4} fill="#aeb6bb" /><circle cx={x + w - 6} cy={y + 6} r={4} fill="#aeb6bb" /><path d={`M${x + 24} ${y + 13}v26M${x + w - 24} ${y + 13}v26`} stroke="#8a6a14" strokeWidth={5} /></g> }
export const KIND_COLOR = ['#9fb0bb', '#f6f6f2', '#2b2e31']

export function MachineArt({ c, s, w, h }: { c: Comp; s: DeviceState; w: number; h: number }) {
  let b: React.ReactNode = null
  if (c.type === 'conveyor') {
    const X = (p: number) => 20 + p * 150
    b = <><Belt x={16} y={96} w={310} run={s.run * 1.5} />{s.items.map((i: any) => <rect key={i.id} x={X(i.p) - 11} y={74} width={22} height={22} rx={2} fill="#c0935a" stroke="#6e4c22" />)}
      <path d="M340 118V152H396V118" stroke="#5a6268" strokeWidth={4} fill="none" />{Array.from({ length: Math.min(6, s.box) }, (_, i) => <rect key={i} x={345 + i % 3 * 16} y={137 - Math.floor(i / 3) * 14} width={14} height={13} fill="#c0935a" stroke="#6e4c22" />)}
      <path d="M352 108H386" stroke={s.eye > 0 ? '#ff4a36' : '#a03b30'} strokeWidth={2} strokeDasharray="4 3" /><Dot x={390} y={106} on={s.eye > 0 && c.fault !== 'noSignal'} />
      <T x={24} y={58} a="start">皮带 {Math.abs(s.v).toFixed(2)} m/s</T><T x={396} y={58} a="end">累计 {s.n} 件，箱内 {s.box}</T></>
  } else if (c.type === 'sorter') {
    const X = (p: number) => 24 + p * 160
    b = <><Belt x={16} y={86} w={424} run={s.run * 1.6} />{[SORT.p1, SORT.p2].map((p, j) => <g key={j}><rect x={X(p) - 26} y={122} width={52} height={36} rx={3} fill="#eef1f2" stroke="#5a6268" strokeWidth={2} /><T x={X(p)} y={144}>{s.bins[j].reduce((a: number, q: number) => a + q, 0)} 件</T><rect x={X(p) - 5} y={42} width={10} height={16} fill="#7d878e" stroke="#444" /><rect x={X(p) - 2} y={56} width={4} height={4 + s.a[j] * 30} fill="#c9ced2" /><rect x={X(p) - 13} y={58 + s.a[j] * 30} width={26} height={6} rx={1} fill="#d9a21b" stroke="#7a5c12" /></g>)}
      <rect x={428} y={122} width={44} height={36} rx={3} fill="#eef1f2" stroke="#5a6268" strokeWidth={2} /><T x={450} y={144}>{s.bins[2].reduce((a: number, q: number) => a + q, 0)} 件</T>
      {s.items.map((i: any) => <rect key={i.id} x={X(i.p) - 9} y={68 + i.side * 50} width={18} height={18} rx={3} fill={KIND_COLOR[i.k]} stroke="#1f2528" opacity={1 - i.side * .5} />)}
      {[0.3, SORT.p1, SORT.p2, SORT.len - .1].map((p, i) => <Dot key={i} x={X(p) + 20} y={48} on={s.S[i]} />)}</>
  } else if (c.type === 'tank') {
    b = <><rect x={100} y={44} width={110} height={116} rx={4} fill="#eef3f5" stroke="#59646b" strokeWidth={3} /><rect x={102} y={158 - s.lv * 112} width={106} height={s.lv * 112} fill="#4a9bd1" /><path d={`M102 ${158 - s.lv * 112}h106`} stroke="#d4ecfa" strokeWidth={2} />
      {([['LL', .25], ['LH', .85], ['HH', .95]] as const).map(([t, q], i) => <g key={t}><path d={`M210 ${158 - q * 112}h12`} stroke="#444" strokeWidth={2} /><Dot x={228} y={158 - q * 112} on={s.lv > q && !(i === 1 && c.fault === 'lhDead')} /><T x={236} y={161 - q * 112 + (i === 2 ? -4 : 3)} a="start" s={8}>{t}</T></g>)}
      <path d={`M20 140H60V56H100`} stroke={s.in > 0.002 ? '#4a9bd1' : '#8d979d'} strokeWidth={8} fill="none" /><path d="M210 150H284" stroke={s.out > 0 ? '#4a9bd1' : '#8d979d'} strokeWidth={8} /><T x={155} y={108} s={16} f="#0d3d5c">{(s.lv * 100).toFixed(0)}%</T><T x={30} y={128}>进水</T><T x={268} y={138}>用水</T></>
  } else if (c.type === 'arm') {
    const X = 90 + s.x * 210, Y = 74 + s.y * 28
    b = <><rect x={50} y={44} width={300} height={8} rx={2} fill="#8b959b" stroke="#555" /><rect x={62} y={136} width={60} height={22} fill="#7a868d" /><rect x={270} y={136} width={60} height={22} fill="#7a868d" /><T x={92} y={151} f="#fff">取料位</T><T x={300} y={151} f="#fff">放料位</T>
      {s.a && <rect x={81} y={118} width={18} height={18} fill="#d9a21b" stroke="#6e4c22" />}{s.b && <rect x={291} y={118} width={18} height={18} fill="#d9a21b" stroke="#6e4c22" />}
      <rect x={X - 18} y={40} width={36} height={18} rx={3} fill="#2f6fb0" stroke="#16334f" /><rect x={X - 4} y={58} width={8} height={Y - 58} fill="#c9ced2" stroke="#666" /><rect x={X - 16} y={Y} width={32} height={9} rx={2} fill="#444b50" />{[-1, 1].map(d => <rect key={d} x={X + d * (17 - s.g * 5) - 3} y={Y + 8} width={6} height={20} fill="#d6451f" />)}{s.part && <rect x={X - 9} y={Y + 16} width={18} height={18} fill="#d9a21b" stroke="#6e4c22" />}
      {ARM_Y.map((n, i) => <g key={n}><Dot x={374} y={58 + i * 17} on={s.Y[i]} c="#ff5b49" /><T x={384} y={61 + i * 17} a="start">Y{i + 1} {n}</T></g>)}<T x={452} y={146} s={11}>{s.n} 件</T></>
  } else if (c.type === 'lift') {
    const Y = (p: number) => 130 - p * 29
    b = <><rect x={40} y={39} width={70} height={125} fill="#8a949a" stroke="#4b555b" />{[0, 1, 2, 3].map(n => <g key={n}><path d={`M110 ${Y(n) + 28}h70`} stroke="#4b555b" strokeWidth={2.5} /><T x={172} y={Y(n) + 20}>{n + 1} 层</T><Dot x={124} y={Y(n) + 14} on={Math.abs(s.pos - n) < .06 && !(n === 1 && c.fault === 's2Dead')} /></g>)}
      <path d={`M75 39V${Y(s.pos)}`} stroke="#2b3033" strokeWidth={2} /><rect x={48} y={Y(s.pos)} width={54} height={27} fill="#f3e7bd" stroke="#2b3033" strokeWidth={2} /><rect x={48} y={Y(s.pos)} width={27 * (1 - s.door) + 2} height={27} fill="#aab3b8" stroke="#444" /><rect x={100 - 27 * (1 - s.door)} y={Y(s.pos)} width={27 * (1 - s.door) + 2} height={27} fill="#aab3b8" stroke="#444" />
      <rect x={210} y={52} width={130} height={62} rx={4} fill="#1b2226" /><T x={246} y={94} s={34} f="#ffb43c">{Math.round(s.pos) + 1}</T><T x={300} y={78} s={11} f="#cfd8dd">{s.v > .02 ? '上行' : s.v < -.02 ? '下行' : '停止'}</T><T x={300} y={98} s={11} f="#cfd8dd">{s.door > .97 ? '门已开' : s.door < .03 ? '门已关' : '门动作中'}</T><Dot x={222} y={132} on={s.Y[0]} c="#ff5b49" /><T x={232} y={136} a="start">Y1 开门机</T></>
  } else if (c.type === 'water') {
    const a = Math.PI * (1 - Math.min(1, s.p))
    b = <><path d="M16 132H304" stroke={s.in > .05 ? '#4a9bd1' : '#8d979d'} strokeWidth={14} /><rect x={24} y={104} width={50} height={46} rx={23} fill="#2f6fb0" stroke="#16334f" /><T x={49} y={131} f="#fff">水泵</T><path d="M160 125V92" stroke="#6d777e" strokeWidth={6} /><circle cx={160} cy={76} r={36} fill="#fbfbf8" stroke="#4b555b" strokeWidth={3} />{[0, .2, .4, .6, .8, 1].map(q => { const t = Math.PI * (1 - q); return <path key={q} d={`M${160 + 26 * Math.cos(t)} ${80 - 26 * Math.sin(t)}L${160 + 31 * Math.cos(t)} ${80 - 31 * Math.sin(t)}`} stroke="#333" strokeWidth={1.6} /> })}<path d={`M160 80L${160 + 25 * Math.cos(a)} ${80 - 25 * Math.sin(a)}`} stroke="#b3271f" strokeWidth={2.4} /><T x={160} y={100} s={10}>{s.p.toFixed(2)} MPa</T>
      {Array.from({ length: 4 }, (_, i) => { const on = Number(c.props.use) > i * 25; return <g key={i}><path d={`M${222 + i * 24} 132V152`} stroke={on && s.q > .02 ? '#4a9bd1' : '#8d979d'} strokeWidth={5} /></g> })}<T x={258} y={116}>用水 {Number(c.props.use)}%</T><Dot x={280} y={60} on={s.p > .6} /><T x={280} y={75} s={8}>超压</T></>
  } else if (c.type === 'cell') {
    const r = 46, pos = (k: number) => { const t = ((k + (s.turn ? s.rot : 0)) * 90 + 180) * Math.PI / 180; return [130 + r * Math.cos(t), 101 + r * .92 * Math.sin(t)] }
    b = <><circle cx={130} cy={101} r={61} fill="#8a969d" stroke="#4b555b" strokeWidth={2} />{(s.tab as any[]).map((q, k) => { const [x, y] = pos(k); return <g key={k}><rect x={x - 14} y={y - 12} width={28} height={24} rx={3} fill="#5c676e" />{q && <><rect x={x - 10} y={y - 9} width={20} height={18} rx={2} fill="#c9a24a" stroke="#6e4c22" /><circle cx={x} cy={y} r={5 * q.d} fill="#2b2e31" /></>}</g> })}
      {[['上料', 42, 104], ['钻孔', 130, 46], ['检测', 218, 104], ['卸料', 130, 164]].map(([t, x, y]) => <T key={t} x={Number(x)} y={Number(y)}>{t}</T>)}
      <rect x={258} y={48} width={34} height={104} rx={3} fill="#e4e9ec" stroke="#6d777e" /><rect x={268} y={52 + s.d * 52} width={14} height={18} fill="#2f6fb0" /><path d={`M275 ${70 + s.d * 52}v24`} stroke={s.sp > .6 ? '#d6451f' : '#777'} strokeWidth={5} /><T x={275} y={163} s={8}>钻头</T>
      <rect x={304} y={74} width={52} height={14} rx={3} fill="#e4e9ec" stroke="#6d777e" /><rect x={306} y={77} width={10 + s.p * 36} height={8} fill="#d9a21b" /><T x={330} y={102} s={8}>推杆</T><rect x={304} y={116} width={52} height={14} rx={3} fill="#e4e9ec" stroke="#6d777e" /><rect x={306} y={119} width={6 + s.gate * 42} height={8} fill="#c9342a" /><T x={330} y={144} s={8}>废品门</T>
      <T x={410} y={72} s={11}>合格 {s.good}</T><T x={410} y={94} s={11}>废品 {s.bad}</T><T x={410} y={120} s={9} f={s.wrong ? '#b3271f' : '#26323a'}>分错 {s.wrong}</T></>
  } else if (c.type === 'stacker') {
    const X = (v: number) => 60 + v * 80, Y = (v: number) => 134 - v * 38
    b = <>{[1, 2, 3, 4].map(k => [0, 1, 2].map(l => <g key={k + '' + l}><rect x={X(k) - 26} y={Y(l) - 14} width={52} height={32} fill="#e4e9ec" stroke="#4b6d86" strokeWidth={2.5} />{s.slots[k - 1][l] && <rect x={X(k) - 14} y={Y(l) - 6} width={28} height={22} fill="#c0935a" stroke="#6e4c22" />}</g>))}<rect x={X(0) - 24} y={150} width={48} height={10} fill="#5c676e" />{s.inb && <rect x={X(0) - 20} y={132} width={18} height={18} fill="#c0935a" stroke="#6e4c22" />}{s.out > 0 && <rect x={X(0) + 2} y={132} width={18} height={18} fill="#8fbf6a" stroke="#3f6322" />}
      <path d={`M${X(s.x)} 40V162`} stroke="#d6451f" strokeWidth={4} /><rect x={X(s.x) - 18} y={Y(s.z) + 15 - s.f * 5} width={36} height={6} fill="#d9a21b" stroke="#6e4c22" />{s.load && <rect x={X(s.x) - 12} y={Y(s.z) - 5 - s.f * 5} width={24} height={20} fill="#c0935a" stroke="#6e4c22" />}<T x={434} y={62}>入库 {s.nIn}</T><T x={434} y={82}>出库 {s.nOut}</T><T x={434} y={106} s={8}>货叉 {(s.f * 100).toFixed(0)}%</T></>
  }
  return <g><Frame w={w} h={h} />{b}{s.dmg && <g><rect x={w / 2 - 74} y={h / 2 - 2} width={148} height={26} rx={3} fill="#a92b22" /><T x={w / 2} y={h / 2 + 15} s={12} f="#fff">{s.dmg === 'crash' ? '机械保护，已锁停' : '已烧毁'}</T></g>}</g>
}
