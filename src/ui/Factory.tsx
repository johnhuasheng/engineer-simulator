import { useEffect, useState } from 'react'
import { rankOf } from '../game/career'
import { hmis } from '../game/hmiEdit'
import { LEVELS } from '../game/levels'
import * as G from '../game/store'
import { useGame } from '../game/store'
import { FactoryScene, nearest, repairsAt, standAt, STATIONS } from '../three/Factory'
import { HmiRun, Keypad } from './Hmi'
import { DoorRow, Readout } from './Site'

/** 厂房：走近工位后，右侧面板与三维画面操作同一份仿真 */
export function Factory() {
  const { level, profile: p, sim, doc, mode, running } = useGame(), r = rankOf(p.exp), [at, setAt] = useState(-1)
  useEffect(() => { G.fillBoard(); const t = setInterval(() => setAt(nearest()), 250); return () => clearInterval(t) }, [])
  const open = (view: 'panel' | 'plc' | 'hmi') => level && G.openFromFactory(() => void G.openLevel(level).then(() => useGame.setState({ view })))
  useEffect(() => { const f = () => open('panel'); addEventListener('station-open', f); return () => removeEventListener('station-open', f) })
  const ready = level && mode === 'level', lv = LEVELS[at], jobs = level ? repairsAt(p, level.id) : []
  return <div className="factory"><header className="bar"><button className="btn" onClick={() => G.goto('menu')}>主菜单</button><h1>厂房</h1>
    <select aria-label="前往工位" value="" onChange={e => { standAt(Number(e.target.value)); e.target.blur() }}><option value="" disabled>前往工位</option>{LEVELS.slice(0, STATIONS).map((l, i) => <option key={l.id} value={i} disabled={!G.levelOpen(i)}>{l.no} {l.title}</option>)}</select><span className="who">LV{r.lv} {r.name}　¥{p.coin}</span>{running.length > 0 && <button className="btn" data-testid="stop-floor" title={running.map(id => LEVELS.find(l => l.id === id)?.title).join('、')} onClick={G.stopFloor}>其他工位运行中 {running.length} 个，全部断电</button>}</header>
    <div className="floor" data-testid="floor"><FactoryScene />
      <p className="walkhelp">{matchMedia('(pointer:coarse)').matches ? '点地面走过去，拖动画面转头。也可以在右上角直接选工位。' : 'W A S D 或方向键行走，拖动画面转头，Shift 加快。也可以点地面走过去。'}</p>
      {ready && <aside className="nearby" data-testid="nearby"><h2>{level.no} {level.title}</h2><p className="note">{p.levels[level.id]?.stars ? `已验收，最高 ${p.levels[level.id].score} 分` : doc.wires.length > (level.presetWires?.split(' ').length ?? 0) ? '接线进行中' : '等待接线'}</p>
        <button className={'power' + (sim.powered ? ' on' : '')} data-testid="energize" onClick={() => G.energize(!sim.powered)}><i />{sim.powered ? '已合闸送电，点击断开' : '合闸送电'}</button>
        {hmis().map(c => <div className="bezel small" key={c.id}><HmiRun c={c} /></div>)}<DoorRow /><Readout />
        <div className="row"><button className="btn primary" data-testid="open-cabinet" onClick={() => open('panel')}>打开控制柜</button>{doc.comps.some(c => c.type === 'plc') && <button className="btn" onClick={() => open('plc')}>PLC 编程</button>}{doc.comps.some(c => c.type === 'hmi') && <button className="btn" onClick={() => open('hmi')}>设计触摸屏</button>}</div>
        {jobs.length > 0 && <details open={jobs.length < 3 || jobs[0].rand}><summary>报修 {jobs.length} 张</summary>{jobs.map(o => <div className="repair" key={o.id}><b>{o.client} 报修</b><p>{o.symptom}</p><button className="btn primary" data-order={o.id} onClick={() => G.openFromFactory(() => G.openOrder(o))}>开始维修</button></div>)}</details>}</aside>}
      {at >= 0 && !level && <aside className="nearby"><h2>{lv ? `${lv.no} ${lv.title}` : '筹建中'}</h2><p className="note">{lv ? '完成上一关后开放。' : '这个工位对应的关卡还没有开发完成。'}</p></aside>}
    </div><Keypad /></div>
}
