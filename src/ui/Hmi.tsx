import { useEffect, useRef, useState } from 'react'
import { MobileBar, noGhostClick } from './MobileBar'
import { area, HMI_H, HMI_W, isPop, itemError, LEVEL_NAME, MODES, onPage, PAGE_MAX, pagesOf, PALETTE, reachable, USER_MAX, usesValue, type BtnMode, type HmiItem } from '../engine/hmi'
import type { Comp } from '../engine/types'
import * as H from '../game/hmiEdit'
import { useHmi } from '../game/hmiEdit'
import * as G from '../game/store'
import { useGame } from '../game/store'
import { HmiScreen, HMI_COLOR } from '../library/HmiScreen'

const COLOR_NAME: Record<string, string> = { green: '绿', red: '红', blue: '蓝', yellow: '黄', grey: '灰' }
type Pt = [number, number]
const toScr = (el: SVGSVGElement, e: { clientX: number; clientY: number }): Pt => { const r = el.getBoundingClientRect(), k = Math.min(r.width / HMI_W, r.height / HMI_H); return [(e.clientX - r.left - (r.width - HMI_W * k) / 2) / k, (e.clientY - r.top - (r.height - HMI_H * k) / 2) / k] }

/** 可操作的运行画面，现场视图与编辑器共用 */
export function HmiRun({ c }: { c: Comp }) {
  const { sim, frame } = useGame(), held = useRef<HmiItem | null>(null), s = sim.st[c.id]
  void frame
  const up = () => { if (held.current) { H.touch(c.id, held.current, false); held.current = null } }
  return <svg className="hmisvg" data-testid="hmi-run" onTouchEnd={noGhostClick} viewBox={`0 0 ${HMI_W} ${HMI_H}`} onPointerDown={e => { if ((e.target as Element).closest('[data-popclose]')) return H.closePop(c.id); const id = (e.target as Element).closest('[data-hmi]')?.getAttribute('data-hmi'), i = c.hmi?.items.find(q => q.id === id); if (!i) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = i; H.touch(c.id, i, true) }} onPointerUp={up} onPointerCancel={up}>
    <HmiScreen p={c.hmi} rt={s?.rt} s={s} /></svg>
}

/** 触屏上用画面里的数字键，不弹出系统键盘 */
const touch = () => matchMedia('(pointer:coarse)').matches
/** 触摸屏上的登录窗口。练习用的数字密码只在本游戏里有效。 */
function Login({ comp, need }: { comp: string; need: number }) {
  const users = (useGame(s => s.doc).comps.find(c => c.id === comp)?.hmi?.users ?? []).filter(u => u.lv >= need), [id, setId] = useState(users[0]?.id ?? ''), [pin, setPin] = useState(''), [bad, setBad] = useState(false)
  const close = () => useHmi.setState({ login: null }), put = (v: string) => { setPin(v.replace(/\D/g, '').slice(0, 8)); setBad(false) }
  if (!users.length) return <div className="modal"><div className="dialog pad" role="dialog" aria-label="登录"><h2>登录</h2><p>{need ? `这个操作需要${LEVEL_NAME[need]}权限，但触摸屏里没有这样的用户。` : '触摸屏里还没有用户。'}请在编辑模式的“用户与权限”里添加。</p><button className="btn" onClick={close}>关闭</button></div></div>
  return <div className="modal"><form className="dialog pad" role="dialog" aria-label="登录" autoComplete="off" onSubmit={e => { e.preventDefault(); if (!H.signIn(id, pin)) { setBad(true); setPin('') } }}><h2>登录</h2>{need > 0 && <p className="note">这个操作需要{LEVEL_NAME[need]}及以上权限。登录后请再按一次。</p>}
    <select id="login-user" aria-label="用户" value={id} onChange={e => { setId(e.target.value); put('') }}>{users.map(u => <option key={u.id} value={u.id}>{u.name}（{LEVEL_NAME[u.lv]}）</option>)}</select>
    <input id="login-pin" aria-label="密码" autoFocus={!touch()} inputMode={touch() ? 'none' : 'numeric'} autoComplete="off" className="pin" value={pin} onChange={e => put(e.target.value)} />{bad && <p className="bad" role="alert">密码不对，或者触摸屏已经断电</p>}
    <div className="keys">{[...'789456123', '清除', '0', '←'].map(k => <button type="button" key={k} className="btn" onClick={() => put(k === '←' ? pin.slice(0, -1) : k === '清除' ? '' : pin + k)}>{k}</button>)}</div>
    <div className="row"><button className="btn primary" disabled={!pin}>登录</button><button type="button" className="btn" onClick={close}>取消</button></div></form></div>
}

export function Keypad() { const l = useHmi(s => s.login); return l ? <Login {...l} /> : <NumPad /> }
function NumPad() {
  const pad = useHmi(s => s.pad), [v, setV] = useState('')
  const [seen, setSeen] = useState(pad); if (pad !== seen) { setSeen(pad); setV('') }
  if (!pad) return null
  const { label, min, max, unit } = pad.item, n = Number(v), ok = v !== '' && v !== '-' && n >= (min ?? -32768) && n <= (max ?? 32767)
  return <div className="modal"><form className="dialog pad" role="dialog" aria-label="数字输入" onSubmit={e => { e.preventDefault(); if (ok) H.enterValue(n) }}><h2>{label}</h2><p className="note">允许范围 {min} 至 {max} {unit}</p><input id="pad-value" autoFocus={!touch()} inputMode={touch() ? 'none' : 'numeric'} value={v} onChange={e => setV(e.target.value.replace(/[^\d-]/g, '').slice(0, 9))} />
    <div className="keys">{[...'789456123', '-', '0', '←'].map(k => <button type="button" key={k} className="btn" onClick={() => setV(k === '←' ? v.slice(0, -1) : (v + k).slice(0, 9))}>{k}</button>)}</div>
    <div className="row"><button className="btn primary" disabled={!ok}>确定</button><button type="button" className="btn" onClick={() => useHmi.setState({ pad: null })}>取消</button></div></form></div>
}

function Users() {
  const p = H.project(), a = p.users ?? []
  return <div className="props users" data-testid="hmi-users"><h3>用户与权限</h3><p className="note">按钮、输入框和翻页按钮可以设置所需权限，权限不够时会先弹出登录窗口。密码只用于本游戏的练习，会原样存进工程文件，不要填你真正在用的密码。</p>
    {a.map((u, k) => <div className="user" key={u.id}><input aria-label={`用户 ${k + 1} 名称`} value={u.name} maxLength={10} onChange={e => H.patchUser(u.id, { name: e.target.value })} /><select aria-label={`用户 ${k + 1} 权限`} value={u.lv} onChange={e => H.patchUser(u.id, { lv: Number(e.target.value) })}>{[1, 2, 3].map(n => <option key={n} value={n}>{LEVEL_NAME[n]}</option>)}</select><input aria-label={`用户 ${k + 1} 密码`} inputMode="numeric" autoComplete="off" value={u.pin} maxLength={8} aria-invalid={!u.pin} onChange={e => H.patchUser(u.id, { pin: e.target.value.replace(/\D/g, '') })} /><button className="btn" aria-label={`删除${u.name}`} onClick={() => H.removeUser(u.id)}>×</button></div>)}
    {a.some(u => !u.pin) && <p className="bad">密码不能为空，否则无法登录</p>}
    <button className="btn" data-testid="add-user" disabled={a.length >= USER_MAX} onClick={H.addUser}>增加用户</button>
    {a.length > 0 && <label>无操作自动注销（秒，0 为不注销）<input id="h-out" type="number" min={0} max={3600} value={p.out ?? 0} onChange={e => H.setOut(Number(e.target.value))} /></label>}</div>
}

function Inspector({ i, run }: { i?: HmiItem; run: boolean }) {
  if (run) return <p className="empty">正在运行。直接点画面上的按钮操作，切换到“编辑”可以修改画面。</p>
  if (!i) return <><p className="empty">从左侧点选或拖入控件，再在这里绑定 PLC 变量。选中后可以拖动位置，拖右下角方块改变大小。</p><Users /></>
  const names = pagesOf(H.project()), err = itemError(H.project(), i), num = (k: 'min' | 'max' | 'x' | 'y' | 'w' | 'h', l: string) => <label key={k}>{l}<input id={'h-' + k} type="number" value={i[k] ?? 0} onChange={e => H.patch({ [k]: Number(e.target.value) })} /></label>
  return <div className="props"><h3>{PALETTE.find(p => p.it.t === i.t)!.name.replace('启动按钮', '按钮')}</h3>
    <label>{i.t === 'text' ? '内容' : '标注'}<input id="h-label" value={i.label} maxLength={24} onChange={e => H.patch({ label: e.target.value })} /></label>
    {i.t === 'page' && <label>点按后转到<select id="h-to" value={i.to ?? 0} onChange={e => H.patch({ to: Number(e.target.value) })}>{names.map((q, k) => <option key={k} value={k}>{q || '未命名'}{isPop(H.project(), k) ? '（弹出窗口）' : ''}</option>)}</select></label>}
    {!['text', 'alarm', 'page', 'login'].includes(i.t) && <label>绑定变量<input id="h-a" value={i.a} maxLength={12} aria-invalid={!!err} list="hmi-addrs" onChange={e => H.patch({ a: e.target.value.trim().toUpperCase() })} /></label>}
    {i.t === 'alarm' && <><p className="note">变量变为 1 时记录报警，恢复为 0 时标记“已恢复”。</p>{i.alarms!.map((q, k) => <div className="row nowrap" key={k}><input aria-label={`报警 ${k + 1} 变量`} value={q.a} onChange={e => H.patch({ alarms: i.alarms!.map((o, j) => j === k ? { ...o, a: e.target.value.trim().toUpperCase() } : o) })} /><input aria-label={`报警 ${k + 1} 文字`} value={q.msg} maxLength={20} onChange={e => H.patch({ alarms: i.alarms!.map((o, j) => j === k ? { ...o, msg: e.target.value } : o) })} /><button className="btn" aria-label="删除这条报警" onClick={() => H.patch({ alarms: i.alarms!.filter((_, j) => j !== k) })}>×</button></div>)}<button className="btn" onClick={() => H.patch({ alarms: [...i.alarms!, { a: 'M0.0', msg: '新报警' }] })}>增加一条报警</button></>}
    {err && <p className="bad">{err}</p>}
    {i.t === 'btn' && <label>按钮动作<select id="h-mode" value={i.mode} onChange={e => H.patch({ mode: e.target.value as BtnMode })}>{Object.entries(MODES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
    {(i.t === 'btn' || i.t === 'lamp' || i.t === 'page' || i.t === 'login') && <label>颜色<select id="h-color" value={i.color} onChange={e => H.patch({ color: e.target.value })}>{Object.keys(HMI_COLOR).map(k => <option key={k} value={k}>{COLOR_NAME[k]}</option>)}</select></label>}
    {(i.t === 'btn' || i.t === 'input' || i.t === 'page') && <label>所需权限<select id="h-lv" value={i.lv ?? 0} onChange={e => H.patch({ lv: Number(e.target.value) || undefined })}>{LEVEL_NAME.map((q, k) => <option key={q} value={k}>{q}{k ? '及以上' : ''}</option>)}</select></label>}
    {i.t === 'btn' && isPop(H.project(), i.page ?? 0) && <label className="chk"><input type="checkbox" id="h-shut" checked={!!i.shut} onChange={e => H.patch({ shut: e.target.checked || undefined })} />按过后关闭窗口</label>}
    {usesValue(i.t) && <label>单位<input id="h-unit" value={i.unit ?? ''} maxLength={6} onChange={e => H.patch({ unit: e.target.value })} /></label>}
    {usesValue(i.t) && i.t !== 'num' && <div className="two">{num('min', '最小值')}{num('max', '最大值')}</div>}
    <div className="two">{num('x', '横坐标')}{num('y', '纵坐标')}{num('w', '宽')}{num('h', '高')}</div>
    {names.length > 1 && <label>所在画面<select id="h-page" value={i.page ?? 0} onChange={e => H.sendTo(Number(e.target.value))}>{names.map((q, k) => <option key={k} value={k}>{q}</option>)}</select></label>}
    <button className="btn" onClick={H.copyItem}>复制</button><button className="btn" onClick={H.toFront}>移到最前</button><button className="btn danger" onClick={H.removeItem}>删除</button></div>
}

export function HmiEditor() {
  const { doc, sim, frame, drawer } = useGame(), { run, sel, page, clip } = useHmi()
  void frame
  const c = H.current(), svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ it: (typeof PALETTE)[0]; sx: number; sy: number; x: number; y: number } | null>(null)
  const [mv, setMv] = useState<{ id: string; k: 'move' | 'size'; p: Pt; r: HmiItem } | null>(null)
  useEffect(() => {
    if (!drag) return
    const m = (e: PointerEvent) => setDrag(d => d && { ...d, x: e.clientX, y: e.clientY })
    const u = (e: PointerEvent) => { const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8; setDrag(null); if (!moved) { H.addItem(drag.it.it); if (G.narrow()) useGame.setState({ drawer: 'info' }) } else if (svg.current && document.elementFromPoint(e.clientX, e.clientY)?.closest('.hmisvg')) H.addItem(drag.it.it, toScr(svg.current, e)) }
    const off = () => setDrag(null)
    window.addEventListener('pointermove', m); window.addEventListener('pointerup', u); window.addEventListener('pointercancel', off); return () => { window.removeEventListener('pointermove', m); window.removeEventListener('pointerup', u); window.removeEventListener('pointercancel', off) }
  }, [drag])
  if (!c) return <p className="empty">还没有安装触摸屏。回到控制柜，从元件柜领取“工业触摸屏”，装在柜门上。</p>
  void page
  const s = sim.st[c.id], names = pagesOf(c.hmi), n = H.pageNo(), items = onPage(c.hmi, n), lost = names.filter((_, i) => !reachable(c.hmi).has(i)), [ax, ay, bx, by] = area(c.hmi, n), shown = mv ? { ...c.hmi, items: items.map(i => i.id === mv.id ? mv.r : i) } : c.hmi
  const plc = doc.comps.find(q => q.tag === c.props.plc), bad = (c.hmi?.items ?? []).filter(i => itemError(c.hmi, i)).length
  const status = `${s.ok ? `已连接 ${c.props.plc}` : s.pw >= 1 ? `与 ${c.props.plc} 没有通信` : '触摸屏未得电'}${!run && bad ? `，${bad} 个控件设置有误` : ''}${!run && lost.length ? `，没有翻页按钮能到“${lost[0]}”` : ''}`
  return <div className={'plc' + (drawer && !run ? ' show-' + drawer : '')} data-testid="hmi">
    <aside className="lib ops"><h2>控件</h2><div className="liblist"><div className="opgrid one">{PALETTE.map(p => <button key={p.key} data-widget={p.key} disabled={run} onTouchEnd={noGhostClick} onPointerDown={e => { (e.target as Element).releasePointerCapture?.(e.pointerId); setDrag({ it: p, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY }) }}>{p.name}</button>)}</div></div></aside>
    <div className="ladder"><div className="ptools"><div className="seg2" role="group" aria-label="触摸屏模式"><button className={!run ? 'on' : ''} onClick={() => useHmi.setState({ run: false })}>编辑</button><button className={run ? 'on' : ''} data-testid="hmi-mode-run" onClick={() => useHmi.setState({ run: true, sel: null })}>运行</button></div>
      <span className={'pstat ' + (s.ok ? 'ok' : '')} data-testid="hmi-status">{status}</span><button className="btn" onClick={G.undo}>撤销</button><button className="btn" onClick={G.redo}>重做</button></div>
      {!run && <div className="pages" role="group" aria-label="画面">{names.map((q, i) => <button key={i} data-page={i} className={i === n ? 'on' : ''} onClick={() => H.goPage(i)}>{q || '未命名'}{i === 0 && names.length > 1 ? '（开机）' : isPop(c.hmi, i) ? '（弹窗）' : ''}</button>)}<button data-testid="add-page" disabled={names.length >= PAGE_MAX} onClick={H.addPage}>新增画面</button>{clip && <button title="Ctrl+V" onClick={H.pasteClip}>粘贴“{clip.label.slice(0, 6)}”</button>}{names.length > 1 && <><input id="page-name" aria-label="画面名称" maxLength={12} value={names[n]} onChange={e => H.renamePage(e.target.value)} />{n > 0 && <label className="chk"><input type="checkbox" data-testid="page-pop" checked={isPop(c.hmi, n)} onChange={H.togglePop} />弹出窗口</label>}<button data-testid="del-page" onClick={H.removePage}>删除此画面</button></>}</div>}
      <div className="bezel">{run ? <HmiRun c={c} /> : <svg ref={svg} className="hmisvg" data-testid="hmi-edit" viewBox={`0 0 ${HMI_W} ${HMI_H}`}
        onPointerDown={e => { const el = e.target as Element, id = el.closest('[data-hmi]')?.getAttribute('data-hmi') ?? null, i = items.find(q => q.id === id); useHmi.setState({ sel: id }); if (i) { e.currentTarget.setPointerCapture(e.pointerId); setMv({ id: i.id, k: el.closest('[data-resize]') ? 'size' : 'move', p: toScr(e.currentTarget, e), r: i }) } }}
        onPointerMove={e => { if (!mv) return; const p = toScr(e.currentTarget, e), o = items.find(i => i.id === mv.id)!, dx = p[0] - mv.p[0], dy = p[1] - mv.p[1]; setMv({ ...mv, r: mv.k === 'move' ? { ...o, x: Math.max(ax, Math.min(bx - o.w, o.x + dx)), y: Math.max(ay, Math.min(by - o.h, o.y + dy)) } : { ...o, w: Math.max(30, o.w + dx), h: Math.max(20, o.h + dy) } }) }}
        onPointerUp={() => { if (!mv) return; const o = items.find(i => i.id === mv.id)!; if (Math.abs(o.x - mv.r.x) + Math.abs(o.y - mv.r.y) + Math.abs(o.w - mv.r.w) + Math.abs(o.h - mv.r.h) > 3) H.place(mv.id, mv.r); setMv(null) }}>
        <HmiScreen p={shown} edit sel={sel} page={n} /></svg>}</div>{!run && <MobileBar left="控件" right={sel ? '所选控件' : '用户与权限'} status={status} cls={s.ok ? 'ok' : ''} />}</div>
    <aside className="info"><div className="infobody"><Inspector run={run} i={items.find(i => i.id === sel)} /></div></aside>
    <datalist id="hmi-addrs">{Object.entries(plc?.program?.symbols ?? {}).map(([a, q]) => <option key={a} value={a}>{q.name}</option>)}</datalist>
    {drag && Math.hypot(drag.x - drag.sx, drag.y - drag.sy) > 8 && <div className="dragop" style={{ left: drag.x, top: drag.y }}>{drag.it.name}</div>}
  </div>
}
