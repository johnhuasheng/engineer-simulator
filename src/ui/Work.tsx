import { lazy, Suspense, useRef, useState } from 'react'
import { CATALOG, CATEGORIES, COMP_LIST, MACHINES } from '../engine/catalog'
import { DEVICES } from '../engine/devices'
import { hasTool, rushPrice } from '../game/career'
import { useHmi } from '../game/hmiEdit'
import * as G from '../game/store'
import { useGame } from '../game/store'
import { GEO, WIRE_COLORS, wirePoints } from '../library/geometry'
import { PanelComp } from '../library/PanelComp'
import { Builder, saveFile } from './Builder'
import { HmiEditor, Keypad } from './Hmi'
import { Meter } from './Meter'
import { PlcEditor } from './Plc'
import { ReportDialog } from './Report'
import { Site } from './Site'
import { Coach } from './Coach'
import { Workspace } from './Workspace'

const DeviceView = lazy(() => import('../three/Scene').then(m => ({ default: m.DeviceView })))
const Thumb = ({ type }: { type: string }) => { const g = type === 'rail' ? { w: 132, h: 32 } : GEO[type]; const c = { id: 't', type, tag: '', row: 0, x: 0, parts: {}, props: Object.fromEntries(CATALOG[type].props.map(p => [p.key, p.def])) }; return <svg viewBox={`-4 -4 ${g.w + 8} ${g.h + 8}`} className="thumb"><PanelComp c={c} s={DEVICES[type].init(c)} tick={0} /></svg> }

function Library() {
  const { mode, level, doc, placing, sim } = useGame()
  void doc
  // 触摸：上下滑动是滚动列表，点一下或横向拖出才领取元件
  const touch = useRef<{ x: number; type: string } | null>(null)
  const take = (t: string) => { G.startPlacing(placing === t ? null : t); if (G.narrow()) useGame.setState({ drawer: null }) } // 小屏上装完要能看到结果，不再弹回元件柜
  const list = COMP_LIST.filter(d => mode === 'sandbox' || level?.parts[d.type])
  return <aside className="lib"><h2>元件柜</h2>
    <p className="note">{sim.powered ? '带电中，断开总电源后才能安装。' : placing ? placing === 'mlock' ? '放在两只接触器中间，左右都要紧挨。' : `在柜内点击安装位，放置${CATALOG[placing].name}。` : '拖到导轨上安装，也可以点选后再点安装位。'}</p>
    <div className="liblist">{CATEGORIES.map(cat => { const items = list.filter(d => d.cat === cat); return items.length ? <section key={cat}><h3>{cat}</h3>{items.map(d => { const n = G.partsLeft(d.type); return <button key={d.type} data-lib={d.type} className={'part' + (placing === d.type ? ' on' : '')} disabled={n <= 0} title={d.desc} onPointerDown={e => { (e.target as Element).releasePointerCapture?.(e.pointerId); touch.current = e.pointerType === 'touch' ? { x: e.clientX, type: d.type } : null; if (!touch.current) take(d.type) }} onPointerMove={e => { const q = touch.current; if (q && Math.abs(e.clientX - q.x) > 14) { touch.current = null; take(q.type) } }} onPointerCancel={() => { touch.current = null }} onClick={e => { if (touch.current || e.detail === 0) { touch.current = null; take(d.type) } }}><Thumb type={d.type} /><span><b>{d.name}</b><small>{n === Infinity ? '¥' + d.price : `剩 ${n} 只`}</small></span></button> })}</section> : null })}</div>
  </aside>
}

function Props() {
  const { sel, doc, mode, sim, profile, level, view } = useGame()
  if (!sel) return <p className="empty">点选一个元件或一根导线，在这里查看额定参数、状态并修改属性。</p>
  if (sel.kind === 'wire') {
    const w = doc.wires.find(q => q.id === sel.id)
    if (!w) return null
    const n = (r: string) => { const [id, t] = r.split(':'); return doc.comps.find(c => c.id === id)?.tag + ':' + t }
    return <div className="props"><h3>导线 {w.no}</h3><p className="mono">{n(w.a)} ↔ {n(w.b)}</p>
      <label>线号<input id="wire-no" value={w.no} maxLength={8} onChange={e => G.editWire(w.id, { no: e.target.value })} /></label>
      <div className="swatches">{Object.entries(WIRE_COLORS).map(([k, c]) => <button key={k} title={c.name} aria-label={c.name} className={w.color === k ? 'on' : ''} style={{ background: c.hex }} onClick={() => G.editWire(w.id, { color: k })} />)}</div>
      {sim.powered && mode === 'order' && !hasTool(profile, 'clamp') && <p className="note">购买钳形电流表后，可以在这里直接看到导线电流。</p>}
      {sim.powered && mode === 'order' && hasTool(profile, 'thermo') && <p>热像：{w.fault === 'loose' && sim.wireCurrent(w.id) > 0.001 ? <b className="bad">端子处明显发热</b> : sim.wireCurrent(w.id) > 0.001 ? '温度均匀' : '没有电流，无法判断'}</p>}
      {sim.powered && (mode !== 'order' || hasTool(profile, 'clamp')) && <p>当前电流约 {sim.wireCurrent(w.id) < 0.001 ? '0 A' : sim.wireCurrent(w.id) < 1 ? (sim.wireCurrent(w.id) * 1000).toFixed(0) + ' mA' : sim.wireCurrent(w.id).toFixed(1) + ' A'}<small>（电阻性模型估算）</small></p>}
      {(mode === 'order' || level?.repair) && <button className="btn" onClick={() => G.repairWire(w.id)}>更换并紧固导线{mode === 'order' ? ' ¥5' : ''}</button>}
      {view === 'panel' && <div className="route"><p className="note">{sim.powered ? '断电后可以调整走线。' : '拖动导线上的白色手柄可以移动这一段。拖到与相邻段平齐，折弯就会消失。'}</p><button className="btn" data-testid="bend" disabled={sim.powered} onClick={() => G.bendWire(w.id, wirePoints(doc, w, doc.wires.indexOf(w)))}>增加折弯</button><button className="btn" data-testid="auto-route" disabled={sim.powered || !w.path} onClick={() => G.routeWire(w.id)}>恢复自动走线</button></div>}
      <button className="btn danger" onClick={G.removeSel}>拆除导线</button></div>
  }
  const c = doc.comps.find(q => q.id === sel.id)
  if (!c) return null
  const d = CATALOG[c.type], s = sim.st[c.id]
  const contacts = DEVICES[c.type].branches(c, s).filter(b => /^\d+-\d+$/.test(b.key))
  return <div className="props"><h3>{c.tag} {d.name}</h3><p className="rated">{d.rated}</p><p>{d.desc}</p>
    {mode === 'sandbox' && <label>元件编号<input id="comp-tag" value={c.tag} maxLength={10} onChange={e => G.editComp(c.id, { tag: e.target.value })} /></label>}
    {d.props.map(p => <label key={p.key}>{p.label}{p.kind === 'select'
      ? <select id={'prop-' + p.key} value={String(c.props[p.key])} disabled={mode === 'order' && p.key !== 'Iset'} onChange={e => G.tuneProp(c.id, p.key, p.options!.find(o => String(o.v) === e.target.value)!.v as any)}>{p.options!.map(o => <option key={String(o.v)} value={String(o.v)}>{o.label}</option>)}</select>
      : <span className="num"><input id={'prop-' + p.key} type="range" min={p.min} max={p.max} step={p.step} value={Number(c.props[p.key] ?? p.def)} disabled={['load', 'J', 'use'].includes(p.key) && mode !== 'sandbox'} onChange={e => G.tuneProp(c.id, p.key, Number(e.target.value))} /><output>{Number(c.props[p.key] ?? p.def)}{p.unit}</output></span>}</label>)}
    <dl><dt>工作状态</dt><dd>{stateText(c.type, s)}</dd>{contacts.length > 0 && mode !== 'order' && <><dt>触点状态</dt><dd className="contacts">{contacts.map(b => <span key={b.key} className={b.g > 0 ? 'c1' : 'c0'}>{b.key} {b.g > 0 ? '通' : '断'}</span>)}</dd></>}</dl>
    {c.type === 'plc' && <button className="btn primary" onClick={() => useGame.setState({ view: 'plc' })}>打开 PLC 编程</button>}
    {c.type === 'hmi' && <button className="btn primary" onClick={() => { useHmi.setState({ id: c.id }); useGame.setState({ view: 'hmi' }) }}>设计触摸屏画面</button>}
    {MACHINES.has(c.type) && <button className="btn primary" onClick={() => useGame.setState({ view: 'site' })}>到现场查看</button>}
    {mode === 'sandbox' && <label>注入故障<select id="comp-fault" value={c.fault ?? ''} onChange={e => G.editComp(c.id, { fault: e.target.value || undefined })}><option value="">正常</option>{Object.entries(d.faults).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
    {(mode === 'order' || level?.repair || s?.dmg) && !c.type.startsWith('power') && <button className="btn" onClick={() => G.replaceComp(c.id)}>{mode !== 'order' ? '更换新件' : profile.stock[c.type] ? `更换新件（库存 ${profile.stock[c.type]}）` : `临时调货更换 ¥${rushPrice(profile, c.type)}`}</button>}
    {mode !== 'order' && !c.locked && <button className="btn danger" onClick={G.removeSel}>拆除元件</button>}
  </div>
}
export function stateText(type: string, s: any): string {
  if (!s) return ''
  if (s.dmg) return s.dmg === 'blown' ? '熔体已熔断' : s.dmg === 'crash' ? '发生碰撞，已锁停，需断电更换或修复' : '已烧毁'
  if (type.startsWith('power')) return s.power ? '已送电' : s.tripped ? '上级跳闸' : '已停电'
  if (/^qf/.test(type)) return s.on ? '合闸' : s.tripped ? '保护跳闸' : '分闸'
  if (/contactor|relay/.test(type)) return s.pos > .7 ? '吸合' : s.jam ? '线圈得电，被机械联锁顶住' : s.weak ? '欠压，吸力不足' : '释放'
  if (type === 'rail') return '已固定，可以安装元件'
  if (type === 'mlock') return s.on ? `联锁有效：${s.a} 与 ${s.b}` : s.a && s.b ? '联锁杆断裂，不起作用' : `${s.a ? '' : '左侧'}${s.a || s.b ? '' : '和'}${s.b ? '' : '右侧'}没有紧挨的接触器，不起作用`
  if (type === 'timer') return s.q ? '延时已到' : s.want ? `计时 ${s.et.toFixed(1)}s` : '未得电'
  if (type === 'thermal') return s.tripped ? '已脱扣，需复位' : `正常，电流 ${(s.i ?? 0).toFixed(1)}A`
  if (/^motor/.test(type)) return (Math.abs(s.w) < .01 ? '静止' : `${s.w > 0 ? '正转' : '反转'} ${Math.abs(s.w * 1500).toFixed(0)} r/min`) + `，电流 ${(s.i ?? 0).toFixed(1)}A${s.lossPhase ? '，缺相' : ''}`
  if (type === 'dcmotor') return `${(s.w * 3000).toFixed(0)} r/min`
  if (/lamp|buzzer/.test(type)) return s.lum > .7 ? '工作' : s.lum > 0 ? '电压不足' : '未得电'
  if (type === 'cylinder') return `行程 ${(s.pos * 100).toFixed(0)}mm`
  if (type === 'valve') return s.on ? '得电换向' : '失电'
  if (type === 'plc') return !s.ok ? '未得电' : s.err ? '程序错误' : s.run ? '运行' : '停止'
  if (type === 'plcai') return s.ok ? `总线正常，${s.ai.map((v: number, i: number) => `AI${i} ${(v / 2764.8).toFixed(1)}V`).join('，')}` : '无通信'
  if (type === 'hmi') return s.ok ? '已连接 PLC' : s.pw >= 1 ? '已得电，与 PLC 没有通信' : '未得电'
  if (type === 'conveyor') return `皮带 ${s.v.toFixed(2)} m/s，累计 ${s.n} 件，箱内 ${s.box} 件`
  if (type === 'sorter') return `皮带 ${s.v.toFixed(2)} m/s，已分拣 ${s.n} 件`
  if (type === 'tank') return `液位 ${(s.lv * 100).toFixed(0)}%`
  if (type === 'arm') return `左右 ${(s.x * 600).toFixed(0)}mm，升降 ${(s.y * 200).toFixed(0)}mm，${s.part ? '夹有工件' : s.g > .5 ? '气爪闭合' : '气爪松开'}，已搬运 ${s.n} 件`
  if (type === 'lift') return `${Math.round(s.pos) + 1} 层，${s.v > .02 ? '上行' : s.v < -.02 ? '下行' : '停止'}，${s.door > .97 ? '门已开' : s.door < .03 ? '门已关' : '门动作中'}`
  if (type === 'vfd') return s.trip ? `故障：${s.trip}` : !s.ok ? '未得电' : `${s.f > 0 ? (s.rev ? '反转' : '正转') + ` ${(s.f * 50).toFixed(1)}Hz，输出电流 ${(s.i ?? 0).toFixed(1)}A` : '停止'}，给定 ${(s.ref * 50).toFixed(1)}Hz`
  if (type === 'encoder') return s.ok ? `已供电，A ${s.a ? '通' : '断'}，B ${s.b ? '通' : '断'}` : '未供电'
  if (type === 'water') return `管网压力 ${s.p.toFixed(2)}MPa`
  if (type === 'cell') return `${s.turn ? '转盘转动中' : '转盘到位'}，合格 ${s.good}，废品 ${s.bad}${s.wrong ? `，分错 ${s.wrong}` : ''}`
  if (type === 'stacker') return `第 ${Math.round(s.x)} 列第 ${Math.round(s.z) + 1} 层，${s.load ? '叉上有货' : '空叉'}，入库 ${s.nIn}，出库 ${s.nOut}`
  if (type === 'plcext') return s.ok ? '总线正常' : '无通信'
  if (type === 'psu24') return s.ok ? '输出正常' : '无输出'
  if (/prox|photo/.test(type)) return `${s.powered ? '已供电' : '未供电'}，${s.out ? '有输出' : '无输出'}`
  return s.on ? '动作' : '未动作'
}

function Info() {
  const { level, order, mode, hint, sim, stats } = useGame()
  const [tab, setTab] = useState<'task' | 'props' | 'log'>(mode === 'sandbox' ? 'props' : 'task')
  const sel = useGame(s => s.sel?.id)
  const [seen, setSeen] = useState(sel)
  if (sel !== seen) { setSeen(sel); if (sel) setTab('props') }
  return <aside className="info"><nav className="tabs">{mode !== 'sandbox' && <button className={tab === 'task' ? 'on' : ''} onClick={() => setTab('task')}>任务</button>}<button className={tab === 'props' ? 'on' : ''} onClick={() => setTab('props')}>属性</button><button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>运行记录</button></nav>
    <div className="infobody">
      {tab === 'task' && mode === 'order' && order && <div className="task"><h3>报修：{order.client}</h3><blockquote>{order.symptom}</blockquote><ol><li>送电操作，观察现象</li><li>用万用表逐段测量，缩小范围</li><li>断开总电源，更换元件或导线</li><li>送电复查，提交验收</li></ol><p className="note">设备原本的功能：{level!.tasks.join('；')}。</p><p className="note">已测量 {stats.measures} 次，更换材料价值 ¥{stats.cost}，提示 {Math.min(3, stats.hints)}/3 级</p></div>}
      {tab === 'task' && mode !== 'order' && level && <div className="task"><p>{level.background}</p><h3>任务要求</h3><ul>{level.tasks.map(t => <li key={t}>{t}</li>)}</ul>{level.principle.length > 0 && <><h3>原理</h3><ul>{level.principle.map(t => <li key={t}>{t}</li>)}</ul></>}{level.mistakes.length > 0 && <><h3>常见错误</h3><ul>{level.mistakes.map(t => <li key={t}>{t}</li>)}</ul></>}{mode === 'level' && !level.custom && <button className="btn" onClick={() => G.openReference(level)}>打开参考方案（不影响当前进度）</button>}</div>}
      {tab === 'props' && <Props />}
      {tab === 'log' && <ul className="log">{[...sim.events].reverse().map(e => <li key={e.id} className={e.kind}><time>{e.t.toFixed(1)}s</time>{e.msg}</li>)}{!sim.events.length && <li>还没有动作记录。</li>}</ul>}
    </div>
    {hint && <div className="hint" role="status"><p>{hint.text}</p><button aria-label="关闭提示" onClick={() => useGame.setState({ hint: null })}>×</button></div>}
  </aside>
}

function DevicePane() {
  const [open, setOpen] = useState(window.innerWidth > 900)
  const { doc, sim } = useGame()
  const [pick, setPick] = useState('')
  const ms = doc.comps.filter(c => c.type === 'motor3' || c.type === 'motor6'), m = ms.find(c => c.id === pick) ?? ms[0]
  if (!m) return null
  const s = sim.st[m.id]
  return <div className={'device' + (open ? '' : ' shut')} data-testid="device"><button className="devhead" onClick={() => setOpen(!open)}><b>{m.tag} 现场观察</b><span data-testid="motor-state">{Math.abs(s.w) < 0.01 ? '静止' : (s.w > 0 ? '正转 ' : '反转 ') + Math.abs(s.w * 1500).toFixed(0) + ' r/min'}</span><i>{open ? '收起' : '展开'}</i></button>{open && ms.length > 1 && <div className="mpick">{ms.map(q => <button key={q.id} className={q.id === m.id ? 'on' : ''} onClick={() => setPick(q.id)}>{q.tag}{Math.abs(sim.st[q.id].w) > 0.05 ? ' 转' : ' 停'}</button>)}</div>}{open && <div className="dev3d"><Suspense fallback={<p className="empty">正在加载三维视图…</p>}><DeviceView id={m.id} /></Suspense></div>}</div>
}

export function Work() {
  const { doc, hint, mode, level, order, view, past, future, sim, color, triple, showLive, sel, meter, report, drawer, from, placing } = useGame()
  const power = sim.powered
  const title = mode === 'sandbox' ? '自由接线台' : mode === 'order' ? `${order!.rand ? '临时报修' : `维修订单 ${order!.no}`}：${order!.client}` : `${level!.custom ? '自制关卡' : `第 ${level!.no} 关`} ${level!.title}${mode === 'reference' ? '（参考方案）' : ''}`
  const [io, setIo] = useState(false), [make, setMake] = useState(false)
  return <div className="work">
    <header className="bar">
      <button className="btn" onClick={() => mode === 'reference' ? void G.openLevel(level!) : G.exitWork()}>返回</button>
      <h1>{title}</h1>
      <div className="seg" role="group" aria-label="视图"><button className={view === 'panel' ? 'on' : ''} onClick={() => useGame.setState({ view: 'panel', placing: null, from: null, drawer: null })}>控制柜</button><button className={view === 'schem' ? 'on' : ''} onClick={() => useGame.setState({ view: 'schem', placing: null, from: null, drawer: null })}>原理图</button>{([['plc', 'PLC 编程', doc.comps.some(c => c.type === 'plc')], ['hmi', '触摸屏', doc.comps.some(c => c.type === 'hmi')], ['site', '现场', doc.comps.some(c => MACHINES.has(c.type) || c.type === 'hmi')]] as const).map(([k, n, has]) => has && <button key={k} data-testid={k + '-tab'} className={view === k ? 'on' : ''} onClick={() => { if (meter.open) G.setMeter({ open: false, red: null, black: null }); useGame.setState({ view: k, placing: null, from: null, drawer: null }) }}>{n}</button>)}</div>
      <button className={'power' + (power ? ' on' : '')} data-testid="power" onClick={G.togglePower}><i /><span><span className="long">总电源：</span>{power ? '已送电' : '已断开'}</span></button>
      {mode === 'sandbox' && <><button className="btn" onClick={() => setIo(true)}>保存与导入</button><button className="btn" data-testid="build" onClick={() => setMake(true)}>制作关卡</button></>}
      {(mode === 'level' || mode === 'order') && <button className="btn" data-testid="hint" onClick={G.hintNext}>{mode === 'order' ? '请求提示' : '提示下一步'}</button>}
      {(mode === 'level' || mode === 'order') && <button className="btn primary" data-testid="submit" onClick={G.submit}>提交验收</button>}
    </header>
    {view === 'plc' || view === 'hmi' || view === 'site' ? <>{view === 'plc' ? <PlcEditor /> : view === 'hmi' ? <HmiEditor /> : <Site />}<Keypad />{hint && <div className="hint plchint" role="status"><p>{hint.text}</p><button aria-label="关闭提示" onClick={() => useGame.setState({ hint: null })}>×</button></div>}</> : <>
    {mode !== 'order' && <button className="drawer l" onClick={() => useGame.setState({ drawer: drawer === 'lib' ? null : 'lib' })}>元件柜</button>}
    <button className="drawer r" onClick={() => useGame.setState({ drawer: drawer === 'info' ? null : 'info' })}>任务与属性</button>
    <div className={'main ' + (mode === 'order' ? 'nolib ' : '') + (drawer && !placing ? 'show-' + drawer : '')}>
      {mode !== 'order' && <Library />}
      <div className="stage"><Workspace /><Coach /><DevicePane />{meter.open && <Meter />}
        <div className="tools">
          <button onClick={G.undo} disabled={!past.length} title="Ctrl+Z">撤销</button><button onClick={G.redo} disabled={!future.length} title="Ctrl+Y">重做</button><button onClick={G.removeSel} disabled={!sel} title="Delete">删除</button>
          <span className="sep" />
          <label className="pick">线色<select id="wire-color" value={color} onChange={e => useGame.setState({ color: e.target.value })}><option value="auto">自动</option>{Object.entries(WIRE_COLORS).map(([k, c]) => <option key={k} value={k}>{c.name}</option>)}</select></label>
          <button className={triple ? 'on' : ''} data-testid="triple" aria-pressed={triple} title="点一极，三相同时接好。起止极不同时自动对调两相" onClick={() => useGame.setState({ triple: !triple })}>三相并接</button>
          <button className={showLive ? 'on' : ''} aria-pressed={showLive} onClick={() => useGame.setState({ showLive: !showLive })}>带电显示</button>
          <button className={meter.open ? 'on' : ''} data-testid="meter" aria-pressed={meter.open} onClick={() => G.setMeter({ open: !meter.open, red: null, black: null })}>万用表</button>
          {view === 'schem' && <button onClick={() => { if (!sim.powered) G.relayout() }} disabled={sim.powered}>重新排图</button>}
        </div>
        {from && <div className="tip">从 {from.replace(':', ' 的 ')} 引出导线，点击目标端子完成；点空白处或按 Esc 取消。</div>}
      </div>
      <Info />
    </div></>}
    {report && <ReportDialog />}{io && <IoDialog close={() => setIo(false)} />}{make && <Builder close={() => setMake(false)} />}
  </div>
}

function IoDialog({ close }: { close: () => void }) {
  const [slots, setSlots] = useState<string[] | null>(null), [name, setName] = useState('我的工程'), [text, setText] = useState(''), [err, setErr] = useState('')
  if (!slots) { void G.listSlots().then(setSlots); return null }
  const imp = (t: string) => { const e = G.importJson(t); if (e) setErr(e); else { G.toast('工程已导入', 'ok'); close() } }
  return <div className="modal"><div className="dialog" role="dialog" aria-label="保存与导入"><h2>工程保存与导入</h2>
    <h3>本机存档</h3><div className="row"><input id="slot-name" value={name} maxLength={20} onChange={e => setName(e.target.value)} /><button className="btn primary" disabled={!name.trim()} onClick={async () => { await G.saveSlot(name.trim()); setSlots(await G.listSlots()); G.toast('已保存', 'ok') }}>保存当前工程</button></div>
    <ul className="slots">{slots.map(n => <li key={n}><span>{n}</span><button className="btn" onClick={() => { void G.openSlot(n); close() }}>打开</button><button className="btn danger" onClick={async () => { await G.deleteSlot(n); setSlots(await G.listSlots()) }}>删除</button></li>)}{!slots.length && <li className="note">还没有存档。</li>}</ul>
    <h3>JSON 工程文件</h3><div className="row"><button className="btn" onClick={async () => { const j = G.exportJson(); setText(j); try { await navigator.clipboard.writeText(j); G.toast('JSON 已复制到剪贴板', 'ok') } catch { G.toast('已显示在下方，请手动复制') } }}>导出并复制</button><button className="btn" onClick={() => saveFile((name.trim() || '工程') + '.json', G.exportJson())}>下载 JSON 文件</button>
      <label className="btn">选择文件导入<input type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) imp(await f.text()) }} /></label><button className="btn" disabled={!text.trim()} onClick={() => imp(text)}>导入下方内容</button></div>
    <textarea id="json-text" value={text} onChange={e => setText(e.target.value)} placeholder="把导出的 JSON 粘贴到这里也可以导入" />{err && <p className="bad">{err}</p>}
    <button className="btn" onClick={close}>关闭</button></div></div>
}
