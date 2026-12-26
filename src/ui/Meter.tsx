import { useRef, useState } from 'react'
import type { MeterMode } from '../engine/sim'
import { probe, setMeter, useGame } from '../game/store'
import { sfx } from '../audio/sound'

const POS: { m: MeterMode; a: number; t: string }[] = [{ m: 'OFF', a: -90, t: 'OFF' }, { m: 'ACV', a: -40, t: 'V~' }, { m: 'DCV', a: 10, t: 'V⎓' }, { m: 'OHM', a: 60, t: 'Ω' }, { m: 'BEEP', a: 110, t: '•)))' }]
const NAME: Record<MeterMode, string> = { OFF: '关机', ACV: '交流电压', DCV: '直流电压', OHM: '电阻', BEEP: '通断' }
/** 虚拟数字万用表：读数全部来自仿真引擎 Sim.measure */
export function Meter() {
  const { meter: m, doc } = useGame(), r = m.reading
  const dial = useRef<SVGSVGElement>(null), [drag, setDrag] = useState(false)
  const turn = (mode: MeterMode) => { if (mode !== m.mode) { sfx.button(); setMeter({ mode }) } }
  const at = (e: React.PointerEvent) => { const b = dial.current!.getBoundingClientRect(); const a = Math.atan2(e.clientY - b.top - b.height * .53, e.clientX - b.left - b.width / 2) * 180 / Math.PI + 90; const n = a > 180 ? a - 360 : a; turn([...POS].sort((p, q) => Math.abs(p.a - n) - Math.abs(q.a - n))[0].m) }
  const name = (t: string | null) => t ? t.replace(/^[^:]+/, id => doc.comps.find(c => c.id === id)?.tag ?? id) : '未接触'
  return <div className="meter" data-testid="meter-panel">
    <div className="lcd"><small>{NAME[m.mode]}{r?.beep ? '  蜂鸣' : ''}</small><strong data-testid="reading">{m.mode === 'OFF' ? '' : r ? r.text : '- - -'}</strong><em>{r?.unit}</em></div>
    <svg ref={dial} viewBox="0 0 200 170" onPointerDown={e => { (e.currentTarget as Element).setPointerCapture(e.pointerId); setDrag(true); at(e) }} onPointerMove={e => drag && at(e)} onPointerUp={() => setDrag(false)}>
      <circle cx={100} cy={90} r={50} fill="#24282b" stroke="#111" strokeWidth={2} />
      {POS.map(p => { const a = (p.a - 90) * Math.PI / 180; return <text key={p.m} data-mode={p.m} x={100 + 72 * Math.cos(a)} y={95 + 68 * Math.sin(a)} textAnchor="middle" fontSize={15} fontWeight={700} fill={m.mode === p.m ? '#fff' : '#3b2a05'}>{p.t}</text> })}
      <g transform={`rotate(${POS.find(p => p.m === m.mode)!.a} 100 90)`} style={{ transition: 'transform .12s' }}><rect x={88} y={44} width={24} height={92} rx={10} fill="#4a5056" stroke="#111" /><rect x={97} y={47} width={6} height={22} rx={2} fill="#fff" /></g>
    </svg>
    <div className="probes"><button className={'pr' + (m.next === 'red' ? ' on' : '')} onClick={() => setMeter({ next: 'red' })}>红表笔：{name(m.red)}</button><button className={'pb' + (m.next === 'black' ? ' on' : '')} onClick={() => setMeter({ next: 'black' })}>黑表笔：{name(m.black)}</button></div>
    {m.past.length > 0 && <ol className="past" aria-label="读数记录">{m.past.map((t, i) => <li key={i}>{t}</li>)}</ol>}
    <p className={r?.warn ? 'warn' : ''}>{r?.warn ?? '拖动表笔到端子，或依次点两个端子。量程内无法计算的数值显示 OL。'}</p>
    <div className="row"><button className="btn" onClick={() => { probe('red', null); probe('black', null); setMeter({ next: 'red' }) }}>收回表笔</button><button className="btn" onClick={() => setMeter({ open: false, red: null, black: null, mode: 'OFF', reading: null })}>收起</button></div>
  </div>
}
