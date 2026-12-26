import { useState } from 'react'
import { canPress, canSwitch, checkCustom, cleanCustom, describe, exportCustom, isCheck, nameOf, READ, readsOf, whatsOf, type CustomLevel, type Reading, type Step, type What } from '../game/custom'
import * as G from '../game/store'
import { useGame } from '../game/store'
import type { CheckItem } from '../game/bench'

interface Host { use(n: 'downloads'): Promise<{ save(f: { filename: string; data: string }): Promise<unknown> } | null> }
/** 桌面版和本地网页直接下载；在线试玩页不允许直接下载，要通过宿主页面保存 */
export async function saveFile(raw: string, text: string) {
  const name = raw.replace(/[\\/:*?"<>|]/g, '_'), host = (window as { claude?: Host }).claude
  if (host?.use) {
    try { const d = await host.use('downloads'); if (!d) throw new Error(); await d.save({ filename: name, data: text }) }
    catch { G.toast('文件没有保存。在线试玩页可能不允许下载，可以改用桌面版导出', 'warn') }
    return
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const KINDS = [['press', '按一下按钮'], ['on', '开关动作'], ['off', '开关恢复'], ['wait', '等待'], ['tap', '点触摸屏按钮'], ['enter', '触摸屏输入数值'], ['break', '电动机过载'], ['is', '检查：状态'], ['show', '检查：触摸屏显示'], ['range', '检查：数值范围']] as const
type Kind = typeof KINDS[number][0]
let draft: CustomLevel | null = null


export function Builder({ close }: { close: () => void }) {
  const doc = useGame(s => s.doc)
  const [c, setC] = useState<CustomLevel>(() => { const d = structuredClone(doc), ids = new Set(d.comps.map(q => q.id)); return draft ? { ...draft, solution: d, keep: draft.keep.filter(k => ids.has(k)), steps: draft.steps.filter(s => !('id' in s) || ids.has(s.id)) } : { id: 'c' + Date.now().toString(36), title: '', background: '', tasks: [], tips: [], minutes: 15, solution: d, keep: d.comps.filter(q => /^(power|motor|btn|estop|selector|lamp|plc)/.test(q.type) || /^(conveyor|sorter|tank|arm|lift|cylinder|water|cell|stacker)$/.test(q.type)).map(q => q.id), keepWires: false, keepProgram: false, steps: [] } })
  const [kind, setKind] = useState<Kind>('press'), [id, setId] = useState(''), [label, setLabel] = useState('启动'), [n, setN] = useState(3), [what, setWhat] = useState(''), [key, setKey] = useState(''), [lo, setLo] = useState(0), [hi, setHi] = useState(100)
  const [res, setRes] = useState<{ why: string | null; items: CheckItem[] } | null>(null)
  const put = (p: Partial<CustomLevel>) => { const v = { ...c, ...p }; setC(v); draft = v; setRes(null) }
  const tag = (i: string) => c.solution.comps.find(q => q.id === i)?.tag ?? i, type = (i: string) => c.solution.comps.find(q => q.id === i)?.type ?? ''
  const fit = c.solution.comps.filter(q => kind === 'press' ? canPress(q.type) : kind === 'on' || kind === 'off' ? canSwitch(q.type) : kind === 'break' ? /^motor/.test(q.type) : kind === 'is' ? whatsOf(q.type).length : kind === 'range' ? readsOf(q.type).length : false)
  const cur = fit.some(q => q.id === id) ? id : fit[0]?.id ?? '', whats = whatsOf(type(cur)), reads = readsOf(type(cur)), w = (whats.includes(what as What) ? what : whats[0]) as What, r = (reads.includes(key as Reading) ? key : reads[0]) as Reading
  const needId = !['wait', 'tap', 'enter', 'show'].includes(kind), can = needId ? !!cur : kind === 'wait' ? n > 0 && n <= 120 : !!label.trim()
  const add = () => { const s: Step = kind === 'wait' ? { do: 'wait', s: n } : kind === 'tap' ? { do: 'tap', label: label.trim() } : kind === 'enter' ? { do: 'enter', label: label.trim(), v: n } : kind === 'show' ? { do: 'show', label: label.trim(), lo, hi } : kind === 'is' ? { do: 'is', id: cur, what: w } : kind === 'range' ? { do: 'range', id: cur, key: r, lo, hi } : { do: kind, id: cur }; put({ steps: [...c.steps, s], keep: needId && !c.keep.includes(cur) ? [...c.keep, cur] : c.keep }) }
  const move = (i: number, d: number) => { const s = [...c.steps]; [s[i], s[i + d]] = [s[i + d], s[i]]; put({ steps: s }) }
  const lines = (v: string) => v.split('\n').slice(0, 12), num = (v: number, f: (n: number) => void, i: string, u = '') => <span className="unit"><input id={i} type="number" value={v} onChange={e => f(Number(e.target.value))} />{u}</span>
  return <div className="modal"><div className="dialog builder" role="dialog" aria-label="制作关卡"><h2>制作关卡</h2><p className="note">以接线台上现有的电路作为参考答案。玩家可以用别的接法，验收只看下面的操作和检查结果。</p>
    <div className="two"><label>关卡名称<input id="cl-title" maxLength={24} value={c.title} onChange={e => put({ title: e.target.value })} /></label><label>参考用时（分钟）<input id="cl-min" type="number" min={1} max={120} value={c.minutes} onChange={e => put({ minutes: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })} /></label></div>
    <label>背景说明<textarea id="cl-back" className="low" maxLength={300} value={c.background} onChange={e => put({ background: e.target.value })} /></label>
    <div className="two"><label>任务要求（每行一条，空着则用验收步骤代替）<textarea id="cl-tasks" className="low" value={c.tasks.join('\n')} onChange={e => put({ tasks: lines(e.target.value) })} /></label><label>提示（每行一条，按顺序给出）<textarea id="cl-tips" className="low" value={c.tips.join('\n')} onChange={e => put({ tips: lines(e.target.value) })} /></label></div>
    <h3>开局装好的设备</h3><p className="note">不勾选的元件放进元件柜，由玩家安装。</p>
    <div className="keep">{c.solution.comps.map(q => <label key={q.id}><input type="checkbox" data-keep={q.id} checked={c.keep.includes(q.id)} onChange={e => put({ keep: e.target.checked ? [...c.keep, q.id] : c.keep.filter(k => k !== q.id) })} />{q.tag} <small>{nameOf(q.type)}</small></label>)}{!c.solution.comps.length && <p className="note">接线台是空的，请先搭好电路。</p>}</div>
    <div className="keep"><label><input type="checkbox" id="cl-wires" checked={c.keepWires} onChange={e => put({ keepWires: e.target.checked })} />保留这些设备之间的导线</label><label><input type="checkbox" id="cl-prog" checked={c.keepProgram} onChange={e => put({ keepProgram: e.target.checked })} />保留 PLC 程序和触摸屏画面</label></div>
    <h3>验收步骤</h3><p className="note">从送电并合上断路器开始，按顺序执行。</p>
    <ol className="steps">{c.steps.map((s, i) => <li key={i} className={isCheck(s) ? 'chk' : ''}><span>{describe(s, tag)}</span><button className="btn" aria-label={`第 ${i + 1} 步上移`} disabled={!i} onClick={() => move(i, -1)}>上移</button><button className="btn" aria-label={`删除第 ${i + 1} 步`} onClick={() => put({ steps: c.steps.filter((_, k) => k !== i) })}>删除</button></li>)}{!c.steps.length && <li className="note">还没有步骤。例如：按一下 SB2，等待 3 秒，检查 M1 正转。</li>}</ol>
    <div className="row addstep"><select id="st-kind" aria-label="步骤类型" value={kind} onChange={e => setKind(e.target.value as Kind)}>{KINDS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      {needId && (fit.length ? <select id="st-id" aria-label="设备" value={cur} onChange={e => setId(e.target.value)}>{fit.map(q => <option key={q.id} value={q.id}>{q.tag} {nameOf(q.type)}</option>)}</select> : <span className="note">电路里没有适用的元件</span>)}
      {(kind === 'tap' || kind === 'enter' || kind === 'show') && <input id="st-label" aria-label="控件标注" maxLength={24} value={label} onChange={e => setLabel(e.target.value)} />}
      {(kind === 'wait' || kind === 'enter') && num(n, setN, 'st-n', kind === 'wait' ? '秒' : '')}
      {kind === 'is' && cur && <select id="st-what" aria-label="应有状态" value={w} onChange={e => setWhat(e.target.value)}>{whats.map(q => <option key={q}>{q}</option>)}</select>}
      {kind === 'range' && cur && <><select id="st-key" aria-label="读数" value={r} onChange={e => setKey(e.target.value)}>{reads.map(q => <option key={q} value={q}>{READ[q].name}</option>)}</select>{num(lo, setLo, 'st-lo')}至{num(hi, setHi, 'st-hi', READ[r].unit)}</>}
      {kind === 'show' && <>{num(lo, setLo, 'st-lo')}至{num(hi, setHi, 'st-hi')}<span className="note">指示灯、电机等控件亮为 1，灭为 0</span></>}
      <button className="btn" data-testid="add-step" disabled={!can || c.steps.length >= 60} onClick={add}>添加步骤</button></div>
    {res && <div role="status" className={res.why ? 'bad' : 'good'}><p>{res.why ?? '检查通过，关卡已保存到“关卡任务”页面底部。'}</p>{res.why && <ul className="checks">{res.items.map((q, i) => <li key={i} className={q.ok ? 'ok' : 'no'}><b>{q.ok ? '合格' : '不合格'}</b><div>{q.name}{q.detail && <p>{q.detail}</p>}</div></li>)}</ul>}</div>}
    <div className="row"><button className="btn primary" data-testid="save-level" onClick={() => { const v = { ...c, title: c.title.trim(), tasks: c.tasks.map(t => t.trim()).filter(Boolean), tips: c.tips.map(t => t.trim()).filter(Boolean) }, q = checkCustom(v); if (!q.why) { G.putCustom({ ...v, best: undefined }); setC(v); draft = v } setRes(q) }}>检查并保存</button>
      <button className="btn" onClick={() => { const q = checkCustom(c); if (q.why) setRes(q); else { G.tryCustom(c); close() } }}>试玩</button><button className="btn" onClick={() => { draft = null; close() }}>放弃修改</button><button className="btn" onClick={close}>关闭</button></div></div></div>
}

export function CustomList() {
  const list = useGame(s => s.customs), [err, setErr] = useState(''), [del, setDel] = useState('')
  const imp = async (f?: File) => { if (!f) return; try { const c = cleanCustom(JSON.parse(await f.text()), G.cleanDoc), q = checkCustom(c); if (q.why) throw new Error(q.why); G.putCustom(c); setErr(''); G.toast(`已导入“${c.title}”`, 'ok') } catch (e) { setErr('无法导入：' + (e as Error).message) } }
  return <section className="chap" data-testid="customs"><h2>自制关卡</h2><p className="row cust-tools"><button className="btn" onClick={() => void G.openSandbox()}>去自由接线台制作</button><label className="btn">导入关卡文件<input type="file" accept=".json,application/json" hidden onChange={e => { void imp(e.target.files?.[0]); e.target.value = '' }} /></label></p>{err && <p className="bad" role="alert">{err}</p>}
    {list.length ? <div className="cards">{list.map(c => <article key={c.id}><header><span className="no">自</span><h3>{c.title}</h3></header><p>{c.background || c.steps.length + ' 个验收步骤'}</p><footer><span>{c.best ? `最高 ${c.best} 分` : '还没有通关'}</span><span className="row"><button className="btn" onClick={() => saveFile(c.title + '.json', exportCustom(c))}>导出</button><button className="btn" onClick={() => { draft = c; G.editCustom(c); G.toast('点“制作关卡”继续修改') }}>修改</button>{del === c.id ? <button className="btn danger" onClick={() => G.removeCustom(c.id)}>确认删除</button> : <button className="btn" onClick={() => setDel(c.id)}>删除</button>}<button className="btn primary" data-custom={c.title} onClick={() => void G.openCustom(c)}>进入</button></span></footer></article>)}</div> : <p className="note">还没有自制关卡。通关自制关卡不发工资和经验。</p>}</section>
}
