import { lazy, Suspense, useRef } from 'react'
import { MACHINES } from '../engine/catalog'
import { hmis } from '../game/hmiEdit'
import { HOLD, operate, OPERABLE, useGame } from '../game/store'
import { GEO } from '../library/geometry'
import { PanelComp, PanelDefs } from '../library/PanelComp'
import { HmiRun } from './Hmi'
import { stateText } from './Work'

const SiteScene = lazy(() => import('../three/Machines').then(m => ({ default: m.SiteScene })))
/** 柜门操作件：与控制柜里的是同一组元件 */
export function DoorRow() {
  const { doc, sim, frame } = useGame(), held = useRef<string | null>(null)
  const door = doc.comps.filter(c => (GEO[c.type].h === 140 && c.type !== 'limit') || (OPERABLE.has(c.type) && /limit|prox|photo/.test(c.type)))
  const up = () => { if (held.current) { operate(held.current, false); held.current = null } }
  return <div className="doorrow">{door.map(c => <svg key={c.id} data-door={c.id} viewBox={`-3 -3 ${GEO[c.type].w + 6} ${GEO[c.type].h + 24}`} style={{ width: GEO[c.type].w }} className={OPERABLE.has(c.type) ? 'act' : ''} onPointerDown={e => { if (!OPERABLE.has(c.type)) return; e.currentTarget.setPointerCapture(e.pointerId); operate(c.id, true); if (HOLD.has(c.type)) held.current = c.id }} onPointerUp={up} onPointerCancel={up}><PanelDefs /><PanelComp c={c} s={sim.st[c.id]} tick={frame} /><text x={GEO[c.type].w / 2} y={GEO[c.type].h + 16} fontSize={14} fontWeight={700} textAnchor="middle" fill="#1d252b">{c.tag}</text></svg>)}</div>
}
/** 设备状态读数 */
export function Readout() { const { doc, sim } = useGame(); const l = doc.comps.filter(c => MACHINES.has(c.type) || /^motor/.test(c.type)); return l.length ? <ul className="obj">{l.map(c => <li key={c.id}><b>{c.tag}</b>{stateText(c.type, sim.st[c.id])}</li>)}</ul> : null }
/** 现场：三维设备、触摸屏和柜门操作件在同一画面 */
export function Site() {
  useGame()
  return <div className="site" data-testid="site">
    <div className="site3d"><Suspense fallback={<p className="empty">正在加载三维现场…</p>}><SiteScene /></Suspense><Readout /></div>
    <aside className="console">{hmis().map(c => <div className="bezel small" key={c.id}><HmiRun c={c} /></div>)}<DoorRow />
      <p className="note">拖动三维画面可以旋转，滚轮缩放。这里的按钮与柜门上的是同一个。</p></aside>
  </div>
}
