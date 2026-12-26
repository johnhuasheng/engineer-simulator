import { useEffect, useMemo, useState } from 'react'
import { PLC_DI, PLC_DO, PLC_TAGS } from '../engine/catalog'
import { callSites, checkProgram, COILS, goodName, isArg, isBitRef, isPreset, isValue, isWord, localAddrs, OP_INFO, pidGain, units, walk, watchable, watchRef, type Elem, type Op, type Par, type PlcRuntime, type Program, type Series } from '../engine/plc'
import * as E from '../game/plcEdit'
import { usePlc, type Cursor } from '../game/plcEdit'
import * as G from '../game/store'
import { useGame } from '../game/store'
import { MobileBar, noGhostClick } from './MobileBar'
import { BlockBar, BlockHead } from './PlcBlocks'

const ON = '#158243', OFF = '#5b6770'
const BOX = (op: Op) => !['NO', 'NC', 'P', 'N', ...COILS].includes(op)
const EW = (e: Elem) => (e.op === 'CALL' ? 190 : BOX(e.op) ? 138 : 96), GAP = 20, BASE = 38
interface Size { w: number; h: number }
/** 调用框里要列出的参数 */
const params = (e: Elem, p: Program) => e.op === 'CALL' ? p.blocks?.find(b => b.name === e.a)?.vars.filter(v => v.dir !== 'var').sort((a, b) => +(a.dir === 'out') - +(b.dir === 'out')) ?? [] : []
const extra = (e: Elem, p: Program) => Math.max(0, params(e, p).length - 3) * 15
const EH = (e: Elem, p: Program) => BOX(e.op) ? 104 + extra(e, p) : 74
const sizeS = (s: Series, p: Program): Size => s.items.length ? s.items.reduce((a, i) => { const q = i.t === 'E' ? { w: EW(i), h: EH(i, p) } : sizeP(i, p); return { w: a.w + q.w + GAP, h: Math.max(a.h, q.h) } }, { w: GAP, h: 74 }) : { w: 96, h: 60 }
const sizeP = (q: Par, p: Program): Size => q.items.map(s => sizeS(s, p)).reduce((a, q) => ({ w: Math.max(a.w, q.w), h: a.h + q.h }), { w: 0, h: 0 })

type View = ReturnType<PlcRuntime['at']>
function Net({ i, p, rt, mon, bad }: { i: number; p: Program; rt?: View; mon: boolean; bad: Set<string> }) {
  const cur = usePlc(s => s.cur), drag = usePlc(s => s.drag), nw = E.scopeOf(p).networks[i]
  const sym = (a?: string) => (a && p.symbols[a]?.name) || ''
  const color = (on: boolean) => (mon ? (on ? ON : OFF) : '#333d45'), wd = (on: boolean) => (mon && on ? 4 : 2)
  const line = (x1: number, y1: number, x2: number, y2: number, on: boolean, k: string) => <path key={k} d={`M${x1} ${y1}L${x2} ${y2}`} stroke={color(on)} strokeWidth={wd(on)} />
  const out: React.ReactNode[] = [], slots: React.ReactNode[] = []
  const pick = (c: Cursor) => (e: React.PointerEvent) => { e.stopPropagation(); if (e.shiftKey && c.k === 'elem' && cur.k === 'elem' && cur.series === c.series && cur.net === c.net) usePlc.setState({ cur: { ...c, from: Math.min(cur.from, c.from), to: Math.max(cur.to, c.to) } }); else usePlc.setState({ cur: c, ...(c.k === 'elem' || c.k === 'out' ? { tab: 'inst' as const } : {}) }) }
  const slot = (s: Series, idx: number, x: number, y: number, w: number) => { const act = cur.net === i && cur.k === 'slot' && cur.series === s.id && cur.i === idx; slots.push(<g key={s.id + idx} data-slot={`${i}|${s.id}|${idx}`} onPointerDown={pick({ net: i, k: 'slot', series: s.id, i: idx })} style={{ cursor: 'pointer' }}><rect x={x - w / 2} y={y - 24} width={w} height={48} fill="transparent" />{(act || drag) && <rect x={x - 5} y={y - 15} width={10} height={30} rx={3} fill={act ? '#0b62b8' : '#7fb2de'} />}</g>) }

  const drawElem = (e: Elem, x: number, y: number, on: boolean, sel: boolean, c: Cursor, pin: boolean) => {
    const w = EW(e), box = BOX(e.op), coil = COILS.includes(e.op), err = bad.has(e.id), stc = err ? '#c2352b' : '#1d252b'
    const cx = x + w / 2
    out.push(<g key={e.id} data-elem={e.id} data-op={e.op} onPointerDown={pick(c)} style={{ cursor: 'pointer' }}>
      <rect x={x + 1} y={y - BASE + 1} width={w - 2} height={EH(e, p) - 4} rx={3} fill={sel ? '#d7e8f7' : err ? '#fbe4e1' : 'transparent'} stroke={sel ? '#0b62b8' : 'none'} />
      {box ? <>
        {line(x, y, x + 12, y, pin, 'l')}{line(x + w - 12, y, x + w, y, on, 'r')}
        <rect x={x + 12} y={y - 18} width={w - 24} height={78 + extra(e, p)} fill="#fff" stroke={stc} strokeWidth={1.6} />
        <text x={cx} y={y - 24} textAnchor="middle" fontSize={13} fontWeight={700} fill={stc}>{e.op === 'CMP' ? '' : /^(T|CT)/.test(e.op) ? e.a : e.op === 'CALL' ? e.b : ''}{sym(e.a) && /^(T|CT)/.test(e.op) ? ' ' + sym(e.a) : ''}</text>
        <text x={cx} y={y - 3} textAnchor="middle" fontSize={13} fontWeight={700} fill={stc}>{e.op === 'CMP' ? e.cmp : e.op === 'PID' ? 'PID ' + e.cmp : e.op === 'CALL' ? e.a || '未选择块' : e.op}</text>
        {(/^(T|CT)/.test(e.op) ? [[e.op[0] === 'T' ? 'PT' : 'PV', e.b], [e.op === 'CTU' ? 'R' : e.op === 'CTD' ? 'LD' : 'ET', e.op[0] === 'T' ? (rt && mon ? ((rt.value(e.a + '.ET')) / 1000).toFixed(1) + 's' : '—') : e.c], ...(e.op[0] === 'C' ? [['CV', rt && mon ? String(rt.value(e.a + '.CV')) : '—']] : [])]
          : e.op === 'CALL' ? params(e, p).map(v => { const a = e.args?.[v.name] ?? '', on = !!a && v.type === 'BOOL' && isBitRef(a, E.blockOf(p)); return [v.name.slice(0, 6), (v.dir === 'in' ? '← ' : '→ ') + (a || '未填') + (rt && mon && a && (on || isWord(a, E.blockOf(p))) ? '=' + (on ? +rt.bit(a) : rt.value(a)) : '')] })
          : e.op === 'CMP' ? [['', e.a + (rt && mon && !/^-?\d+$/.test(e.a) ? '=' + rt.value(e.a) : '')], ['', e.b + (rt && mon && !/^-?\d+$/.test(e.b ?? '') ? '=' + rt.value(e.b ?? '') : '')]]
            : e.op === 'PID' ? [['PV', e.a + (rt && mon ? '=' + rt.value(e.a) : '')], ['SP', e.b + (rt && mon ? '=' + rt.value(e.b ?? '') : '')], ['OUT', e.c + (rt && mon ? '=' + rt.value(e.c ?? '') : '')]]
            : e.op === 'GET' || e.op === 'PUT' ? [[e.op === 'GET' ? '从' : '到', e.a], ['IN', e.b], ['OUT', e.c + (rt && mon && e.op === 'GET' ? '=' + rt.value(e.c ?? '') : '')]]
            : [['IN1', e.a], ...(e.op === 'MOVE' ? [] : [['IN2', e.b]]), ['OUT', e.c + (rt && mon ? '=' + rt.value(e.c ?? '') : '')]]).map(([k, v], q) => <text key={q} x={x + 18} y={y + 15 + q * 15} fontSize={12} fill="#1d252b"><tspan fill="#667480">{k}</tspan> <tspan fontWeight={600} fill={(k === 'ET' || k === 'CV') && mon ? ON : '#1d252b'}>{v}</tspan></text>)}
      </> : <>
        {line(x, y, cx - 11, y, pin, 'l')}{line(cx + 11, y, x + w, y, on, 'r')}
        {coil ? <path d={`M${cx - 8} ${y - 14}Q${cx - 18} ${y} ${cx - 8} ${y + 14}M${cx + 8} ${y - 14}Q${cx + 18} ${y} ${cx + 8} ${y + 14}`} stroke={color(on)} strokeWidth={2.6} fill="none" /> : <path d={`M${cx - 10} ${y - 13}V${y + 13}M${cx + 10} ${y - 13}V${y + 13}`} stroke={color(mon && !!rt && (e.op === 'NC' ? !rt.bit(e.a) : e.op === 'NO' ? rt.bit(e.a) : on))} strokeWidth={2.8} />}
        {e.op === 'NC' && <path d={`M${cx - 13} ${y + 14}L${cx + 13} ${y - 14}`} stroke={color(!!rt && !rt.bit(e.a))} strokeWidth={2} />}
        {['P', 'N', 'SET', 'RESET'].includes(e.op) && <text x={cx} y={y + 5} fontSize={13} fontWeight={700} textAnchor="middle" fill={stc}>{e.op === 'SET' ? 'S' : e.op === 'RESET' ? 'R' : e.op}</text>}
        <text x={cx} y={y - 20} textAnchor="middle" fontSize={13} fontWeight={700} fill={stc}>{e.a}</text><text x={cx} y={y + 29} textAnchor="middle" fontSize={11.5} fill="#52606a">{sym(e.a).slice(0, 8)}</text>
      </>}
    </g>)
  }
  const drawS = (s: Series, x: number, y: number, pin: boolean, wide: number): boolean => {
    const { w } = sizeS(s, p)
    if (!s.items.length) { out.push(<path key={s.id} d={`M${x} ${y}H${x + wide}`} stroke={i >= 0 ? '#9aa5ad' : ''} strokeWidth={2} strokeDasharray={s === nw.logic ? undefined : '5 5'} />); slot(s, 0, x + wide / 2, y, Math.min(wide, 90)); return s === nw.logic ? pin : false }
    let cx = x
    out.push(line(cx, y, cx + GAP, y, pin, s.id + 'a')); slot(s, 0, cx + GAP / 2, y, GAP); cx += GAP
    s.items.forEach((it, k) => {
      const sel = cur.net === i && cur.k === 'elem' && cur.series === s.id && k >= cur.from && k <= cur.to, c: Cursor = { net: i, k: 'elem', series: s.id, from: k, to: k }
      if (it.t === 'E') { const on = !!rt?.flow(it.id); drawElem(it, cx, y, on, sel, c, pin); pin = on; cx += EW(it) }
      else {
        const q = sizeP(it, p); let yy = y, any = false; const ys: [number, boolean][] = []
        if (sel) out.push(<rect key={it.id + 's'} x={cx - 3} y={y - BASE} width={q.w + 6} height={q.h - 4} rx={4} fill="#d7e8f7" stroke="#0b62b8" />)
        for (const b of it.items) { const r = drawS(b, cx, yy, pin, q.w); ys.push([yy, r]); any ||= r; yy += sizeS(b, p).h }
        const last = ys[ys.length - 1][0]
        out.push(line(cx, y, cx, last, pin, it.id + 'l'), line(cx + q.w, y, cx + q.w, last, any, it.id + 'r'))
        out.push(<g key={it.id + 'h'} onPointerDown={pick(c)} style={{ cursor: 'pointer' }}><path d={`M${cx} ${y}V${last}M${cx + q.w} ${y}V${last}`} stroke="transparent" strokeWidth={12} /></g>)
        pin = any; cx += q.w
      }
      out.push(line(cx, y, cx + GAP, y, pin, s.id + k)); slot(s, k + 1, cx + GAP / 2, y, GAP); cx += GAP
    })
    if (cx < x + wide) { out.push(line(cx, y, x + wide, y, pin, s.id + 'z')); slot(s, s.items.length, (cx + x + wide) / 2, y, Math.min(80, wide - w)) }
    return pin
  }
  const L = sizeS(nw.logic, p), lw = Math.max(L.w, G.narrow() ? 210 : 460), W = lw + 170, H = Math.max(L.h, nw.outs.length * 74, 74) + 14
  const res = drawS(nw.logic, 26, BASE + 6, !!rt && mon, lw)
  const ox = 26 + lw
  nw.outs.forEach((o, k) => { const y = BASE + 6 + k * 74; if (k) out.push(line(ox, y - 74, ox, y, res, o.id + 'v')); out.push(line(ox, y, ox + 14, y, res, o.id + 'i')); drawElem(o, ox + 14, y, res, cur.net === i && cur.k === 'out' && cur.i === k, { net: i, k: 'out', i: k }, res); out.push(line(ox + 110, y, ox + 128, y, res, o.id + 'o')) })
  const active = cur.net === i
  return <section className={'net' + (active ? ' on' : '')} data-net={i} onPointerDown={() => usePlc.setState({ cur: { net: i, k: 'net' } })}>
    <header><b>网络 {i + 1}</b><input aria-label={`网络 ${i + 1} 注释`} value={nw.comment} placeholder="网络注释" maxLength={60} onPointerDown={e => e.stopPropagation()} onChange={e => E.setComment(i, e.target.value)} /></header>
    <div className="rung"><svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}><path d={`M26 4V${H - 4}`} stroke={color(mon)} strokeWidth={4} /><path d={`M${ox + 128} 4V${H - 4}`} stroke="#333d45" strokeWidth={2} />{out}{slots}{!nw.outs.length && <text x={ox + 20} y={BASE + 10} fontSize={13} fill="#7b8890">放线圈</text>}</svg></div>
  </section>
}

function Field({ id, label, value, ok, set, list, raw }: { raw?: boolean; id: string; label: string; value: string; ok: boolean; set: (v: string) => void; list?: string }) {
  return <label>{label}<input id={id} value={value} list={list} aria-invalid={!ok} maxLength={18} onChange={e => set(raw ? e.target.value.trim() : e.target.value.trim().replace(/^＃/, '#').replace(/^#[tc](?=\d)/, c => c.toUpperCase()).replace(/^[iqmtc]/, c => c.toUpperCase()).replace(/^a[iq]w/i, c => c.toUpperCase()).replace(/^MW|^mw|^Mw/, 'MW').replace(/^Md/, 'MD').replace(/\.et$/i, '.ET').replace(/\.cv$/i, '.CV'))} /></label>
}
function Inst({ p, rt, path }: { p: Program; rt?: PlcRuntime; path?: string }) {
  usePlc(s => s.cur); usePlc(s => s.blk)
  const loc = E.blockOf(p), blk = p.blocks?.find(b => b.name === E.selected()?.a)
  const e = E.selected(), diag = useMemo(() => checkProgram(p), [p])
  const set = (k: 'a' | 'b' | 'c' | 'cmp') => (v: string) => E.setParam({ [k]: v })
  return <><div className="props">{e ? <><h3>{OP_INFO[e.op].name}</h3><p>{OP_INFO[e.op].help}</p>
    {!BOX(e.op) && <Field id="p-a" label="地址" value={e.a} ok={isBitRef(e.a, loc)} set={set('a')} list="addrs" />}
    {/^T/.test(e.op) && <><Field id="p-a" label="定时器号" value={e.a} ok={isBitRef(e.a, loc) && /^#?T/.test(e.a)} set={set('a')} /><Field id="p-b" label="设定时间（如 10s、500ms）" value={e.b!} ok={isPreset(e.b!, loc)} set={set('b')} /></>}
    {/^CT/.test(e.op) && <><Field id="p-a" label="计数器号" value={e.a} ok={isBitRef(e.a, loc) && /^#?C/.test(e.a)} set={set('a')} /><Field id="p-b" label="设定值" value={e.b!} ok={isValue(e.b!, loc)} set={set('b')} /><Field id="p-c" label={e.op === 'CTU' ? '复位地址 R' : '装载地址 LD'} value={e.c!} ok={isBitRef(e.c!, loc)} set={set('c')} list="addrs" /></>}
    {e.op === 'CALL' && <><label>程序块<select id="p-block" value={e.a} onChange={q => E.setCall(q.target.value)}>{!blk && <option value={e.a}>{e.a || '请选择'}</option>}{(p.blocks ?? []).filter(b => b !== loc).map(b => <option key={b.id}>{b.name}</option>)}</select></label>
      {!p.blocks?.length && <p className="empty">还没有程序块。先点梯形图上方的“新建功能块”或“新建子程序”。</p>}
      {blk?.kind === 'FB' && <Field id="p-b" label="背景数据名（每处调用各用一个）" value={e.b ?? ''} ok={goodName(e.b ?? '')} set={set('b')} raw />}
      {blk && params(e, p).map(v => <Field key={v.name} id={'arg-' + v.name} label={`${v.dir === 'in' ? '输入' : '输出'} ${v.name}（${v.type === 'BOOL' ? '位' : v.dir === 'in' ? '数值，可写 2s' : '数值'}）`} value={e.args?.[v.name] ?? ''} ok={!e.args?.[v.name] || isArg(v, e.args[v.name], loc)} set={a => E.setArg(v.name, a)} list={v.type === 'BOOL' ? 'addrs' : undefined} />)}
      {blk && <button className="btn" onClick={() => E.openBlock(blk.id)}>打开“{blk.name}”</button>}</>}
    {e.op === 'CMP' && <><Field id="p-a" label="操作数 1" value={e.a} ok={isValue(e.a, loc)} set={set('a')} /><label>关系<select id="p-cmp" value={e.cmp} onChange={q => set('cmp')(q.target.value)}>{['==', '<>', '>', '>=', '<', '<='].map(o => <option key={o}>{o}</option>)}</select></label><Field id="p-b" label="操作数 2" value={e.b!} ok={isValue(e.b!, loc)} set={set('b')} /></>}
    {['MOVE', 'ADD', 'SUB', 'MUL', 'DIV'].includes(e.op) && <><Field id="p-a" label="输入 1" value={e.a} ok={isValue(e.a, loc)} set={set('a')} />{e.op !== 'MOVE' && <Field id="p-b" label="输入 2" value={e.b!} ok={isValue(e.b!, loc)} set={set('b')} />}<Field id="p-c" label="输出" value={e.c!} ok={isWord(e.c!, loc)} set={set('c')} /></>}
    {e.op === 'PID' && <><Field id="p-a" label="反馈值 PV" value={e.a} ok={isValue(e.a, loc)} set={set('a')} /><Field id="p-b" label="设定值 SP" value={e.b!} ok={isValue(e.b!, loc)} set={set('b')} /><Field id="p-c" label="输出" value={e.c!} ok={isWord(e.c!, loc)} set={set('c')} /><Field id="p-cmp" label="比例,积分[,微分]（如 1.5,4s 或 1.5,4s,0.2s）" value={e.cmp!} ok={!!pidGain(e.cmp)} set={set('cmp')} />{path !== undefined && <TunePid e={e} rt={rt} path={path} />}</>}
    {(e.op === 'GET' || e.op === 'PUT') && <><label>对方 PLC<select id="p-peer" value={e.a} onChange={q => set('a')(q.target.value)}>{PLC_TAGS.map(t => <option key={t}>{t}</option>)}</select></label><Field id="p-b" label={e.op === 'GET' ? '对方的地址' : '本机的地址'} value={e.b!} ok={isValue(e.b!, loc)} set={set('b')} /><Field id="p-c" label={e.op === 'GET' ? '存到本机' : '写到对方'} value={e.c!} ok={isWord(e.c!, loc)} set={set('c')} /></>}
    {!BOX(e.op) && ['NO', 'NC', 'P', 'N'].includes(e.op) && <label>触点类型<select id="p-op" value={e.op} onChange={q => E.setParam({ op: q.target.value as Op })}>{(['NO', 'NC', 'P', 'N'] as Op[]).map(o => <option key={o} value={o}>{OP_INFO[o].name}</option>)}</select></label>}
  </> : <p className="empty">点梯形图上的空位放光标，再点左侧指令插入，也可以把指令拖到蓝色插入点。选中触点后可在这里改地址。</p>}</div>
    <h3 className="dh">程序检查</h3><ul className="diag">{diag.map((d, i) => <li key={i} className={d.level}><button onClick={() => E.openBlock(d.blk ?? null, d.net)}>{d.msg}</button></li>)}{!diag.length && <li>没有发现问题。</li>}</ul></>
}
const usedAddrs = (p: Program) => [...new Set(units(p).flatMap(u => u.networks).flatMap(n => [...walk(n.logic), ...n.outs]).flatMap(localAddrs).filter(a => /^(M|T\d|C\d)/.test(a)).map(a => a.replace(/\.(ET|CV)$/, '')))].sort()
function Vars({ p, rt }: { p: Program; rt?: PlcRuntime }) {
  const { doc } = useGame(), c = E.current()!
  const ext = doc.comps.filter(q => q.type === 'plcext' && (q.props.host || E.plcs()[0]?.tag) === c.tag).map(q => Number(q.props.byte))
  // I/O 分配表：根据实际接线列出每个点连接的外部端子
  const wired = (t: string) => doc.wires.flatMap(w => w.a === c.id + ':' + t ? [w.b] : w.b === c.id + ':' + t ? [w.a] : []).map(r => r.replace(/^[^:]+/, id => doc.comps.find(q => q.id === id)?.tag ?? id)).join('、')
  const onHmi = (a: string) => doc.comps.flatMap(q => q.type === 'hmi' ? (q.hmi?.items ?? []).filter(i => i.a === a).map(i => '屏：' + i.label) : []).join('、')
  const row = (a: string, inp: boolean) => { const f = rt?.force[a]; return <tr key={a}><td><b>{a}</b></td><td><input aria-label={a + ' 符号名'} value={p.symbols[a]?.name ?? ''} maxLength={12} placeholder="命名" onChange={e => E.setSymbol(a, { name: e.target.value })} /></td><td className="w">{a[0] === 'M' ? onHmi(a) : wired(a)}</td><td><button className={'bit' + (rt?.bit(a) ? ' on' : '') + (f !== undefined ? ' f' : '')} disabled={!inp} data-force={inp ? a : undefined} title={inp ? '点击切换虚拟输入：强制 1、强制 0、取消' : ''} onClick={() => E.cycleForce(a)}>{f !== undefined ? '强' : ''}{isWord(a) || a[0] === 'A' ? rt?.value(a) ?? '' : rt?.bit(a) ? 1 : 0}</button></td></tr> }
  const x = (l: string) => ext.flatMap(b => [...Array(8)].map((_, i) => `${l}${b}.${i}`))
  return <div className="vars"><p className="note">右列为实时值。点输入的值可以强制虚拟信号，不需要真的按按钮。</p>{rt && Object.keys(rt.force).length > 0 && <button className="btn" onClick={E.clearForce}>取消全部强制</button>}<table><thead><tr><th>地址</th><th>符号</th><th>接线</th><th>值</th></tr></thead><tbody>{[...PLC_DI, ...x('I')].map(a => row(a, true))}{[...PLC_DO, ...x('Q')].map(a => row(a, false))}{[...new Set([...usedAddrs(p), ...doc.comps.flatMap(q => q.type === 'hmi' && q.props.plc === c.tag ? (q.hmi?.items ?? []).flatMap(i => [i.a, ...(i.alarms ?? []).map(o => o.a)]) : []).filter(a => isWord(a) || /^M\d/.test(a))])].map(a => row(a, false))}</tbody></table></div>
}
/** 监视表的一项：全局地址，或功能块的 背景数据名.变量名 */
function watchItem(p: Program, s: string, rt?: PlcRuntime) {
  const g = isBitRef(s) || (isValue(s) && !/^-?\d/.test(s)), r = g ? null : watchRef(p, s); if (!g && !r) return null
  const v = r ? rt?.at(r.path) : rt, ref = r?.ref ?? s, bit = r ? r.bit : isBitRef(s) && !/^M[WD]/.test(s)
  return { bit, value: !v ? '—' : bit ? (v.bit(ref) ? 'TRUE' : 'FALSE') : String(v.value(ref)), write: r ? r.write : /^M/.test(s), flip: () => { v?.setBit(ref, !v.bit(ref)); G.bump() }, put: (n: number) => { v?.setValue(ref, n); G.bump() } }
}
function Watch({ p, rt }: { p: Program; rt?: PlcRuntime }) {
  const [t, setT] = useState(''), a = watchItem(p, t) ? t : t.toUpperCase(), ok = !!watchItem(p, a), groups = useMemo(() => watchable(p), [p])
  const add = (s: string) => { if (s && !p.watch.includes(s)) E.setWatch([...p.watch, s]) }
  return <div className="vars"><form className="row" onSubmit={e => { e.preventDefault(); if (ok) { add(a); setT('') } }}><input id="watch-add" placeholder="例如 M0.0、MW2、T0.ET、DB1.运行" value={t} onChange={e => setT(e.target.value.trim())} /><button className="btn" disabled={!ok}>添加</button></form>
    {groups.length > 0 && <select id="watch-pick" aria-label="从功能块里选变量" value="" onChange={e => add(e.target.value)}><option value="">从功能块里选变量…</option>{groups.map(g => <optgroup key={g.label} label={g.label}>{g.items.map(s => <option key={s} value={s} disabled={p.watch.includes(s)}>{s}</option>)}</optgroup>)}</select>}
    <table><thead><tr><th>地址</th><th>当前值</th><th>修改</th><th /></tr></thead><tbody>{p.watch.map(s => { const w = watchItem(p, s, rt); return <tr key={s}><td><b>{s}</b> {p.symbols[s]?.name}</td><td data-watch={s}>{w ? w.value : <span className="bad">已不存在</span>}</td><td>{!w?.write ? '' : w.bit ? <button className="bit" aria-label={s + ' 取反'} onClick={w.flip}>取反</button> : <input aria-label={s + ' 写入值'} type="number" onKeyDown={e => { if (e.key === 'Enter') w.put(Number(e.currentTarget.value)) }} placeholder="回车写入" />}</td><td><button className="bit" aria-label={'移除 ' + s} onClick={() => E.setWatch(p.watch.filter(q => q !== s))}>×</button></td></tr> })}</tbody></table>{!p.watch.length && <p className="note">添加地址后可以在这里观察和修改变量。</p>}</div>
}
/** PID 自整定：在运行中的回路上试探，结果由玩家决定是否采用 */
function TunePid({ e, rt, path }: { e: Elem; rt?: PlcRuntime; path: string }) {
  const key = path + e.id, u = rt?.tunes.get(key), live = !!rt?.flow.get(key), kpa = (n: number) => Math.round(n)
  return <section className="tune" data-testid="tune"><h3>自整定</h3>
    {u?.state === 'run' ? <><p data-tune="run">正在试探，已用 {Math.floor(u.t / 1000)} 秒，测到 {u.cycles.length} 次摆动。输出会在 {kpa(u.base - u.d)} 和 {kpa(u.base + u.d)} 之间跳变，被控量会在设定值上下摆动。</p><button className="btn" onClick={() => { rt!.tuneStop(key); G.bump() }}>停止整定</button></>
      : <><p>{live ? '让输出小幅跳变，测出设备自己的摆动幅度和周期，再算出参数。整定期间被控量会波动。' : '先送电并让这条 PID 的能流接通，才能整定。'}</p><button className="btn" data-testid="tune-go" disabled={!live} onClick={() => { rt!.tune(key, rt!.at(path).value(e.c ?? '')); G.bump() }}>{u ? '重新整定' : '开始自整定'}</button></>}
    {u?.state === 'fail' && <p className="bad" data-tune="fail">{u.msg}</p>}
    {u?.state === 'ok' && <><dl data-tune="ok"><dt>测得的摆动</dt><dd>幅度 {kpa(u.amp!)}，周期 {(u.Tu! / 1000).toFixed(1)} 秒</dd></dl><div className="row">{([['PI', u.pi!], ['PID', u.pid!]] as const).map(([n, v]) => <button key={n} className="btn" data-use={n} disabled={e.cmp === v} onClick={() => E.setParam({ cmp: v })}>{e.cmp === v ? '已采用' : '采用'} {n}：{v}</button>)}</div><p className="note">先试 PI。带微分的一组恢复更快，但反馈有抖动时输出也会跟着抖。</p></>}
  </section>
}
function SaveBox() {
  const [l, setL] = useState<string[]>([]), [n, setN] = useState('程序1')
  useEffect(() => { void E.listPrograms().then(setL) }, [])
  return <div className="row savebox"><input id="prog-name" value={n} maxLength={16} onChange={e => setN(e.target.value)} aria-label="程序名" /><button className="btn" disabled={!n.trim()} onClick={async () => { await E.saveProgram(n.trim()); setL(await E.listPrograms()) }}>保存程序</button><select id="prog-load" value="" onChange={e => void E.loadProgram(e.target.value)}><option value="">加载程序…</option>{l.map(q => <option key={q}>{q}</option>)}</select></div>
}
const OPS: [string, Op[]][] = [['位逻辑', ['NO', 'NC', 'P', 'N']], ['输出', ['COIL', 'SET', 'RESET']], ['定时计数', ['TON', 'TOF', 'TP', 'CTU', 'CTD']], ['数据', ['CMP', 'MOVE', 'ADD', 'SUB', 'MUL', 'DIV', 'PID']], ['程序块', ['CALL']], ['通信', ['GET', 'PUT']]]

export function PlcEditor() {
  const { doc, sim, frame, drawer } = useGame(), { tab, drag, id, clip, blk, site } = usePlc()
  void doc; void frame; void id; void blk
  const c = E.current(), p = E.program(), s = c && sim.st[c.id], rt: PlcRuntime | undefined = s?.rt, mon = !!s?.ok && !s.err && s.sw !== 'stop'
  const bad = useMemo(() => new Set(checkProgram(p).filter(d => d.level === 'error').map(d => d.id)), [p])
  const loc = E.blockOf(p), sites = loc ? callSites(p, loc.name) : [], at = loc ? (sites.find(q => q.path === site) ?? sites[0])?.path : ''
  const view = at === undefined ? undefined : rt?.at(at), live = mon && !!view?.ran
  const [ghost, setGhost] = useState<[number, number] | null>(null)
  useEffect(() => {
    if (!drag) return
    let sx = 0, sy = 0, first = true
    const mv = (e: PointerEvent) => { if (first) { sx = e.clientX; sy = e.clientY; first = false } setGhost([e.clientX, e.clientY]) }
    const upH = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY), sl = el?.closest('[data-slot]')?.getAttribute('data-slot'), nt = el?.closest('[data-net]')?.getAttribute('data-net')
      const moved = !first && Math.hypot(e.clientX - sx, e.clientY - sy) > 8
      usePlc.setState({ drag: null }); setGhost(null)
      if (!moved) E.insertOp(drag)
      else if (sl && !COILS.includes(drag)) { const [n, q, i] = sl.split('|'); E.insertOp(drag, { net: +n, k: 'slot', series: q, i: +i }) }
      else if (nt) E.insertOp(drag, { net: +nt, k: 'net' })
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upH)
    // 手指上下滑动指令栏时浏览器接管手势，这次按下不算插入
    const off = () => { usePlc.setState({ drag: null }); setGhost(null) }; window.addEventListener('pointercancel', off)
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upH); window.removeEventListener('pointercancel', off) }
  }, [drag])
  if (!c || !s) return <p className="empty">还没有安装 PLC。回到控制柜，从元件柜领取“PLC 主机”。</p>
  const status = !s.ok ? 'PLC 未得电，合上总电源和断路器后监控' : s.err ? '程序有错误，未运行' : s.sw === 'run' ? '运行中，正在监控' : s.sw === 'step' ? `单步，已扫描 ${rt!.scans} 次` : '已停止', stc = s.err ? 'bad' : mon ? 'ok' : '', pickd = E.selected()
  return <div className={'plc' + (drawer ? ' show-' + drawer : '')} data-testid="plc">
    <aside className="lib ops"><h2>指令</h2><div className="liblist">{OPS.map(([g, ops]) => <section key={g}><h3>{g}</h3><div className="opgrid">{ops.map(o => <button key={o} data-insert={o} title={OP_INFO[o].help} onTouchEnd={noGhostClick} onPointerDown={e => { (e.target as Element).releasePointerCapture?.(e.pointerId); usePlc.setState({ drag: o }) }}>{OP_INFO[o].name}</button>)}</div></section>)}<p className="note">教学仿真器，指令行为参照 IEC 61131-3 的常见定义，不保证与任何商业 PLC 一致。</p></div></aside>
    <div className="ladder">
      <div className="ptools">{E.plcs().length > 1 && <select id="plc-pick" aria-label="正在编程的 PLC" value={c.id} onChange={e => usePlc.setState({ id: e.target.value, blk: null, cur: { net: 0, k: 'net' } })}>{E.plcs().map(q => <option key={q.id} value={q.id}>{q.tag}</option>)}</select>}<div className="seg2" role="group" aria-label="PLC 模式"><button className={s.sw === 'run' ? 'on' : ''} onClick={() => E.setSwitch('run')}>运行</button><button className={s.sw === 'stop' ? 'on' : ''} onClick={() => E.setSwitch('stop')}>停止</button><button className={s.sw === 'step' ? 'on' : ''} data-testid="step" title="执行一个扫描周期，按 100ms 计时" onClick={E.stepOnce}>单步扫描</button></div>
        <span className={'pstat ' + stc} data-testid="plc-status">{status}</span>
        <button className="btn" data-testid="branch" onClick={E.branch}>并联支路</button><button className="btn" data-testid="lad-copy" title="Ctrl+C" onClick={E.copy}>复制</button><button className="btn" data-testid="lad-cut" title="Ctrl+X" onClick={E.cut}>剪切</button><button className="btn" data-testid="lad-paste" title="Ctrl+V" disabled={!clip} onClick={E.paste}>粘贴{clip ? { net: '网络', items: '指令', out: '输出' }[clip.k] : ''}</button><button className="btn" onClick={E.remove}>删除所选</button><button className="btn" data-testid="addnet" onClick={E.addNetwork}>新增网络</button><button className="btn" onClick={() => E.moveNetwork(-1)}>上移</button><button className="btn" onClick={() => E.moveNetwork(1)}>下移</button><button className="btn" onClick={G.undo}>撤销</button><button className="btn" onClick={G.redo}>重做</button></div>
      <BlockBar p={p} />
      <div className="nets">{loc && <BlockHead key={loc.id} b={loc} sites={sites} at={at} view={mon ? view : undefined} />}{E.scopeOf(p).networks.map((n, i) => <Net key={n.id} i={i} p={p} rt={view} mon={live} bad={bad} />)}</div>
      <MobileBar left="指令" right={pickd ? '参数 ' + (pickd.op === 'CALL' ? pickd.b || pickd.a : pickd.a) : '参数与变量'} status={status} cls={stc} />
    </div>
    <aside className="info"><nav className="tabs">{([['inst', '参数'], ['vars', '变量与 I/O'], ['watch', '监视表']] as const).map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => usePlc.setState({ tab: k })}>{n}</button>)}</nav><div className="infobody">{tab === 'inst' && <Inst p={p} rt={mon ? rt : undefined} path={at} />}{tab === 'vars' && <Vars p={p} rt={rt} />}{tab === 'watch' && <Watch p={p} rt={rt} />}</div><SaveBox /></aside>
    <datalist id="addrs">{loc?.vars.filter(v => v.type === 'BOOL').map(v => <option key={'#' + v.name} value={'#' + v.name} />)}{[...PLC_DI, ...PLC_DO, ...usedAddrs(p)].map(a => <option key={a} value={a}>{p.symbols[a]?.name}</option>)}</datalist>
    {drag && ghost && <div className="dragop" style={{ left: ghost[0], top: ghost[1] }}>{OP_INFO[drag].name}</div>}
  </div>
}
