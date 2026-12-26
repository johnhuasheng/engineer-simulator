import { makeComp } from '../game/docs'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DEVICES } from '../engine/devices'
import { CATALOG } from '../engine/catalog'
import type { Comp, DeviceState } from '../engine/types'
import { splitRef } from '../engine/types'
import { beginWire, bendWire, finishWire, HOLD, moveComp, movePart, narrow, operate, OPERABLE, placeComp, probe, routeWire, toast, useGame } from '../game/store'
import { useHmi } from '../game/hmiEdit'
import { useCoach } from './Coach'
import { usePlc } from '../game/plcEdit'
import { compY, ductY, GEO, pathOf, movePath, roundPath, routePanel, SHEET, snapPlace, termPos, WIRE_COLORS, wirePoints, zoneTop, type Pt } from '../library/geometry'
import { PanelComp, PanelDefs } from '../library/PanelComp'
import { partAt, partPos, PARTS, routeSchematic, schemSize, schemTerm } from '../library/schematic'
import { SchemPart } from '../library/SchemPart'

/** 元件上可操作区域（局部坐标） */
function actuator(c: Comp, x: number, y: number): boolean | 'reset' | 'test' {
  const w = GEO[c.type].w, r = (cx: number, cy: number, q: number) => Math.hypot(x - cx, y - cy) < q
  switch (c.type) {
    case 'btnNO': case 'btnNC': case 'btnDual': case 'selector': case 'estop': return r(w / 2, 80, 32)
    case 'qf1': case 'qf3': return y > 50 && y < 110
    case 'power1': case 'power3': return y > 34 && y < 100
    case 'thermal': return y > 38 && y < 66 ? (x > 58 && x < 91 ? 'reset' : x >= 91 && x < 122 ? 'test' : false) : false
    case 'plc': return y > 60 && y < 130
    case 'hmi': return y > 8 && y < 144
    case 'limit': return y > 82
    case 'prox': case 'photo': return y > 32
  }
  return false
}
const stateSig = (s: DeviceState) => { let q = ''; for (const k in s) { const v = s[k]; q += v && typeof v === 'object' && !Array.isArray(v) ? '' : typeof v === 'number' ? (k === 'heat' || k === 'T' || k === 'k' || k === 'i' ? '' : v.toFixed(k === 'ang' ? 1 : 2)) : Array.isArray(v) ? '' : v; q += ',' } return q }

export function Workspace() {
  const { doc, sim, view, sel, from, placing, showLive, hint, meter, frame } = useGame()
  const guide = useCoach(), svg = useRef<SVGSVGElement>(null)
  const [vb, setVb] = useState({ x: 0, y: 0, w: 1400, h: 888 })
  const [cursor, setCursor] = useState<Pt | null>(null)
  const [drag, setDrag] = useState<{ id: string; part?: string; dx: number; dy: number } | null>(null)
  const [freeProbe, setFreeProbe] = useState<{ which: 'red' | 'black'; p: Pt } | null>(null)
  /** 正在拖动的导线段 */
  const [seg, setSeg] = useState<{ id: string; path: number[] } | null>(null)
  const act = useRef<any>(null)
  const touches = useRef(new Map<number, Pt>())
  const pinch = useRef<{ d: number; c: Pt } | null>(null)
  const schem = view === 'schem'

  const size = schem ? schemSize(doc) : { w: SHEET.w, h: SHEET.h }
  /** 自己缩放或平移过；此后窗口尺寸变化（如手机弹出键盘）只保持中心和比例，不跳回全图 */
  const own = useRef(false), last = useRef(0)
  const fit = () => {
    const r = svg.current!.getBoundingClientRect()
    if (!r.width) return
    own.current = false; last.current = r.width
    const low = narrow() ? 58 : 0 // 小屏上底部工具条会盖住图纸，把它让出来
    const k = Math.max(size.w / r.width, size.h / (r.height - low)) * 1.01
    setVb({ x: (size.w - r.width * k) / 2, y: (size.h - (r.height - low) * k) / 2, w: r.width * k, h: r.height * k })
  }
  useLayoutEffect(() => { fit(); const ro = new ResizeObserver(() => { const r = svg.current!.getBoundingClientRect(); if (!own.current || !last.current || !r.width) { fit(); return } const o = last.current; last.current = r.width; setVb(v => { const k = v.w / o, w = r.width * k, h = r.height * k; return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h } }) }); ro.observe(svg.current!); return () => ro.disconnect() }, [view, size.w, size.h])
  const toWorld = (cx: number, cy: number): Pt => { const r = svg.current!.getBoundingClientRect(); return [vb.x + (cx - r.left) / r.width * vb.w, vb.y + (cy - r.top) / r.height * vb.h] }
  const scale = () => vb.w / (svg.current?.getBoundingClientRect().width || 1)
  const pos = (ref: string) => { const [id, t] = splitRef(ref); const c = doc.comps.find(q => q.id === id); return c ? (schem ? schemTerm(c, t) : termPos(c, t)) : null }

  const terms = useMemo(() => doc.comps.flatMap(c => CATALOG[c.type].terms.map(t => ({ ref: c.id + ':' + t, ...(schem ? schemTerm(c, t) : termPos(c, t)) }))), [doc, schem])
  const near = (p: Pt, extra = 1) => { let b: (typeof terms)[0] | null = null, d = Math.max(schem ? 11 : 15, Math.min(26, 17 * scale())) * extra; for (const t of terms) { const q = Math.hypot(t.x - p[0], t.y - p[1]); if (q < d) { d = q; b = t } } return b }

  const schemRoutes = useMemo(() => (schem ? routeSchematic(doc) : null), [doc, schem])
  const routes = useMemo(() => (schem ? schemRoutes!.paths : Object.fromEntries(doc.wires.map((w, i) => [w.id, wirePoints(doc, seg?.id === w.id ? { ...w, path: seg.path } : w, i)]))), [doc, schem, schemRoutes, seg])

  const zoom = (p: Pt, k: number) => { own.current = true; setVb(v => { const w = Math.max(260, Math.min(size.w * 2, v.w * k)), q = w / v.w; return { x: p[0] - (p[0] - v.x) * q, y: p[1] - (p[1] - v.y) * q, w, h: v.h * q } }) }
  /** 手机上看全图时端子只有几个像素，点不准：先放大到手指点得中的比例，再点一次才接线 */
  const tiny = () => scale() > 1.9
  const zoomAt = (p: Pt) => { own.current = true; const r = svg.current!.getBoundingClientRect(), w = r.width * .85, h = r.height * .85; setVb({ x: p[0] - w / 2, y: p[1] - h / 2, w, h }) }
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)
  const step = (k: number) => { own.current = true; setVb(v => { const w = Math.max(260, Math.min(size.w * 2, v.w * k)), h = v.h * w / v.w; return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h } }) }
  useEffect(() => { const el = svg.current!; const h = (e: WheelEvent) => { e.preventDefault(); zoom(toWorld(e.clientX, e.clientY), e.deltaY > 0 ? 1.12 : 0.89) }; el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h) })

  // 在元件柜上原地点选时，第一次松手只是“拿起”元件，不应立即安装
  const lift = useRef<Pt | null>(null)
  useEffect(() => { lift.current = null }, [placing])
  // 从元件柜拖出时，松手位置可能不在画布发起的指针序列里，因此监听整个窗口
  useEffect(() => {
    if (!placing) return
    const inside = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom && (document.elementFromPoint(e.clientX, e.clientY)?.closest('.canvas') ?? null) }
    const mv = (e: PointerEvent) => { lift.current ??= [e.clientX, e.clientY]; setCursor(inside(e) ? toWorld(e.clientX, e.clientY) : null) }
    const pd = (e: PointerEvent) => { lift.current = [-1e4, e.clientY] }
    const upH = (e: PointerEvent) => { const l = lift.current; lift.current ??= [e.clientX, e.clientY]; if (!l || Math.hypot(l[0] - e.clientX, l[1] - e.clientY) < 12) return; if (inside(e)) { const p = toWorld(e.clientX, e.clientY); if (schem) placeComp(placing, 450, 100); else placeComp(placing, p[0], p[1]) } }
    window.addEventListener('pointerdown', pd); window.addEventListener('pointermove', mv); window.addEventListener('pointerup', upH)
    return () => { window.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', upH) }
  })

  const down = (e: React.PointerEvent) => {
    if (placing) return
    const p = toWorld(e.clientX, e.clientY)
    touches.current.set(e.pointerId, [e.clientX, e.clientY])
    svg.current!.setPointerCapture(e.pointerId)
    if (touches.current.size === 2) { release(); if (act.current?.k === 'wire') useGame.setState({ from: null }); act.current = null; setDrag(null); const [a, b] = [...touches.current.values()]; pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return }
    const base = { sx: e.clientX, sy: e.clientY, p, moved: false }
    if (e.button === 1) { act.current = { ...base, k: 'pan' }; return }
    /** 手指按在端子、断路器手柄、PLC 上先不算数，松手时没有移动才算点中，这样可以从任何位置开始平移和双指缩放 */
    const later = e.pointerType === 'touch'
    const el = e.target as Element, sg = el.closest('[data-seg]')
    if (later && tiny() && (near(p) || from)) { act.current = { ...base, k: 'pan', tap: () => zoomAt(p) }; return }
    if (sg && sel) { const path = pathOf(routes[sel.id]); act.current = { ...base, k: 'seg', id: sel.id, i: Number(sg.getAttribute('data-seg')), path }; return }
    if (meter.open) {
      for (const which of ['red', 'black'] as const) { const t = meter[which] ? pos(meter[which]!) : null; const q = t ? [t.x, t.y] : dock(which); if (el.closest(`[data-probe=${which}]`) || (t && Math.hypot(q[0] - p[0], q[1] - p[1]) < 8 && e.shiftKey)) { act.current = { ...base, k: 'probe', which }; setFreeProbe({ which, p }); return } }
      const t = near(p)
      if (t) { if (later) act.current = { ...base, k: 'pan', tap: () => probe(meter.next, t.ref) }; else probe(meter.next, t.ref); return }
    } else {
      const t = near(p)
      if (t) { if (from && later) act.current = { ...base, k: 'pan', tap: () => finishWire(t.ref) }; else if (from) { finishWire(t.ref); act.current = { ...base, k: 'none' } } else { beginWire(t.ref); setCursor(p); act.current = { ...base, k: 'wire', start: t.ref } } return }
    }
    if (schem) {
      const h = partAt(doc, p[0], p[1])
      if (h) { const op = OPERABLE.has(h.c.type) && h.c.type !== 'thermal' && h.p.kind !== 'main'; if (op && HOLD.has(h.c.type)) operate(h.c.id, true); const q = partPos(h.c, h.p); act.current = { ...base, k: 'part', id: h.c.id, part: h.p.key, op, hold: HOLD.has(h.c.type), ox: q.x, oy: q.y }; return }
    } else {
      const c = [...doc.comps].sort((a, b) => Number(a.type === 'rail') - Number(b.type === 'rail')).find(q => { const y = compY(q), g = GEO[q.type]; return p[0] >= q.x && p[0] <= q.x + g.w && p[1] >= y && p[1] <= y + g.h })
      const wireEl = el.closest('[data-wire]')
      if (c && !(wireEl && !actuator(c, p[0] - c.x, p[1] - compY(c)))) {
        const z = actuator(c, p[0] - c.x, p[1] - compY(c))
        const go = z && c.type === 'plc' ? () => { usePlc.setState({ id: c.id }); useGame.setState({ view: 'plc', from: null, drawer: null }) }
          : z && c.type === 'hmi' ? () => { useHmi.setState({ id: c.id, run: sim.powered }); useGame.setState({ view: 'hmi', from: null, drawer: null }) }
          : z && later && !HOLD.has(c.type) ? () => operate(c.id, true, z === true ? undefined : z) : null
        if (go) { if (later) act.current = { ...base, k: 'pan', tap: go }; else go(); return }
        if (z) { operate(c.id, true, z === true ? undefined : z); act.current = { ...base, k: 'hold', id: c.id }; return }
        act.current = { ...base, k: 'comp', id: c.id }; return
      }
    }
    const w = el.closest('[data-wire]')?.getAttribute('data-wire')
    if (w) { useGame.setState({ sel: { kind: 'wire', id: w } }); act.current = { ...base, k: 'none' }; return }
    act.current = { ...base, k: 'pan' }
  }
  const release = () => { const a = act.current; if (a && (a.k === 'hold' || a.hold)) { const c = doc.comps.find(q => q.id === a.id); if (c && HOLD.has(c.type)) operate(a.id, false) } }
  const move = (e: React.PointerEvent) => {
    const p = toWorld(e.clientX, e.clientY)
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pinch.current && touches.current.size === 2) {
      const [a, b] = [...touches.current.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], old = pinch.current, r = svg.current!.getBoundingClientRect(), at = (q: Pt) => [(q[0] - r.left) / r.width, (q[1] - r.top) / r.height], [u, m] = at(old.c), [s, t] = at(c)
      // 一帧里可能来多个触摸事件，先算好本次的变化量，再交给状态更新；两指之间的那一点始终跟着手指
      own.current = true; pinch.current = { d, c }
      setVb(v => { const w = Math.max(260, Math.min(size.w * 2, v.w * old.d / d)), h = v.h * w / v.w; return { x: v.x + u * v.w - s * w, y: v.y + m * v.h - t * h, w, h } }); return
    }
    if (from || meter.open) setCursor(p)
    const a = act.current
    if (!a) return
    if (!a.moved && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) > 6) a.moved = true
    if (!a.moved) return
    if (a.k === 'pan') { own.current = true; const k = scale(), dx = (e.clientX - (a.lx ?? a.sx)) * k, dy = (e.clientY - (a.ly ?? a.sy)) * k; setVb(v => ({ ...v, x: v.x - dx, y: v.y - dy })); a.lx = e.clientX; a.ly = e.clientY }
    if ((a.k === 'comp' || (a.k === 'part' && !a.hold))) {
      if (sim.powered) { if (!a.warned) { a.warned = true; toast('带电时不能移动元件，请先断开总电源', 'warn') } return }
      setDrag({ id: a.id, part: a.part, dx: p[0] - a.p[0], dy: p[1] - a.p[1] })
    }
    if (a.k === 'probe') setFreeProbe({ which: a.which, p })
    if (a.k === 'seg') setSeg({ id: a.id, path: movePath(a.path, a.i, a.path[a.i] + p[a.i % 2 ? 0 : 1] - a.p[a.i % 2 ? 0 : 1]) })
  }
  const upH = (e: React.PointerEvent) => {
    touches.current.delete(e.pointerId); if (touches.current.size < 2) pinch.current = null
    const p = toWorld(e.clientX, e.clientY), a = act.current
    release(); act.current = null
    if (!a) return
    if (a.k === 'wire' && a.moved) { const t = near(p, 1.3); if (t && t.ref !== a.start) finishWire(t.ref); else if (t?.ref !== a.start) useGame.setState({ from: null }) }
    if (a.k === 'comp') { if (drag) { const c = doc.comps.find(q => q.id === a.id)!, g = GEO[c.type]; moveComp(a.id, c.x + g.w / 2 + p[0] - a.p[0], compY(c) + g.h / 2 + p[1] - a.p[1]) } else useGame.setState({ sel: { kind: 'comp', id: a.id } }) }
    if (a.k === 'part') { if (drag) movePart(a.id, a.part, a.ox + p[0] - a.p[0], a.oy + p[1] - a.p[1]); else { if (a.op && !a.hold) operate(a.id, true); useGame.setState({ sel: { kind: 'comp', id: a.id } }) } }
    if (a.k === 'probe') { const t = near(p, 1.4); probe(a.which, t?.ref ?? null); setFreeProbe(null) }
    if (a.k === 'seg' && seg) routeWire(seg.id, seg.path)
    setSeg(null)
    if (a.k === 'pan' && !a.moved && a.tap) { if (e.type !== 'pointercancel') a.tap() }
    else if (a.k === 'pan' && !a.moved) {
      useGame.setState({ sel: null, from: null })
      // 双击空白处在全图和放大之间切换
      const l = lastTap.current, two = e.pointerType === 'touch' && l && e.timeStamp - l.t < 350 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 30
      lastTap.current = two ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY }; if (two) { if (scale() > 1.3) zoomAt(p); else fit() }
    }
    setDrag(null)
  }

  const live = showLive && sim.powered
  const ghost = placing && cursor && !schem ? snapPlace(doc, placing, cursor[0], cursor[1]) : null
  const dc = drag && !drag.part ? doc.comps.find(c => c.id === drag.id) : null
  const dragAt = dc && drag ? snapPlace(doc, dc.type, dc.x + GEO[dc.type].w / 2 + drag.dx, compY(dc) + GEO[dc.type].h / 2 + drag.dy, dc.id) : null
  const hover = from && cursor ? near(cursor, 1.3) : null
  const fp = from ? pos(from) : null
  const dock = (which: string): Pt => [vb.x + vb.w * (which === 'red' ? 0.46 : 0.54), vb.y + vb.h * 0.9]

  return <><svg ref={svg} className="canvas" data-testid="canvas" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} data-vb={`${vb.x},${vb.y},${vb.w},${vb.h}`} preserveAspectRatio="xMidYMid meet"
    onPointerDown={down} onPointerMove={move} onPointerUp={upH} onPointerCancel={upH} onContextMenu={e => { e.preventDefault(); useGame.setState({ from: null, placing: null }) }}>
    <PanelDefs />
    {schem ? <SchemSheet w={size.w} h={size.h} /> : <Cabinet bare={!!doc.bare} />}
    {!schem && [...doc.comps].sort((a, b) => Number(b.type === 'rail') - Number(a.type === 'rail')).map(c => <g key={c.id} transform={`translate(${c.x} ${compY(c)})`} opacity={drag?.id === c.id ? 0.35 : 1} data-comp={c.id}>
      <PanelComp c={c} s={sim.st[c.id] ?? DEVICES[c.type].init(c)} tick={stateSig(sim.st[c.id] ?? {}) as any} />
      {sel?.id === c.id && <rect x={-4} y={-4} width={GEO[c.type].w + 8} height={GEO[c.type].h + 8} rx={6} fill="none" stroke="#0b62b8" strokeWidth={2.5} />}
    </g>)}
    {schem && doc.comps.map(c => { const s = sim.st[c.id] ?? DEVICES[c.type].init(c); const on = Object.fromEntries(DEVICES[c.type].branches(c, s).map(b => [b.key, b.g > 0])); return PARTS[c.type].map(p => { const q = partPos(c, p), d = drag?.id === c.id && drag.part === p.key; return <g key={c.id + p.key} data-comp={c.id} data-part={p.key} transform={`translate(${d ? Math.round((q.x + drag!.dx) / 20) * 20 : q.x} ${d ? Math.round((q.y + drag!.dy) / 20) * 20 : q.y})`} opacity={d ? 0.5 : 1}><SchemPart c={c} p={p} s={s} on={on} sel={sel?.id === c.id} /></g> }) })}
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {doc.wires.map(w => {
        const pts = routes[w.id]; if (!pts?.length) return null
        const d = roundPath(pts, schem ? 0 : 6), hex = WIRE_COLORS[w.color]?.hex ?? '#2b2d30', on = sel?.id === w.id
        const i = live ? sim.wireCurrent(w.id) : 0, hot = live && sim.potential(w.a) > 12
        const lbl = pts[Math.floor(pts.length / 2)], prev = pts[Math.floor(pts.length / 2) - 1] ?? lbl
        return <g key={w.id} data-wire={w.id} data-a={w.a} data-b={w.b}>
          <path d={d} stroke="transparent" strokeWidth={schem ? 10 : 11} />
          {on && <path d={d} stroke="#0b62b8" strokeWidth={schem ? 7 : 9} opacity={.45} />}
          {!schem && <path d={d} stroke="#14171a" strokeWidth={5} opacity={.55} />}
          <path d={d} stroke={schem ? (hot ? '#d0452b' : '#1c2227') : hex} strokeWidth={schem ? 1.9 : 3.6} />
          {!schem && w.color === 'pe' && <path d={d} stroke="#1f9a4a" strokeWidth={3.6} strokeDasharray="7 7" />}
          {!schem && <path d={d} stroke="#fff" strokeWidth={0.9} opacity={hot ? .6 : .3} />}
          {i > 0.002 && <path d={d} className="flow" stroke={schem ? '#ff8a3c' : '#fff6cf'} strokeWidth={schem ? 3 : 1.8} />}
          <g pointerEvents="none"><text x={(lbl[0] + prev[0]) / 2} y={(lbl[1] + prev[1]) / 2 - (schem ? 3 : -3)} fontSize={schem ? 10 : 8} fill={schem ? '#0b62b8' : '#fff'} stroke={schem ? '#fff' : '#22262a'} strokeWidth={2.4} paintOrder="stroke" textAnchor="middle">{w.no}</text></g>
        </g>
      })}
      {schemRoutes?.dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4} fill="#1c2227" />)}
    </g>
    {!schem && doc.comps.map(c => <g key={c.id} pointerEvents="none" transform={`translate(${c.type === 'rail' ? c.x + GEO.rail.w - 36 : c.type === 'mlock' ? c.x - 6 : c.x - 5} ${c.type === 'rail' ? compY(c) + GEO.rail.h / 2 - 4 : compY(c) - 10})`} opacity={drag?.id === c.id ? 0.35 : 1}><rect x={-3} y={-9} width={Math.max(34, c.tag.length * 8 + 10)} height={17} rx={2} fill={sel?.id === c.id ? '#0b62b8' : '#f4f1d8'} stroke="#5d5a43" strokeWidth=".7" /><text x={Math.max(34, c.tag.length * 8 + 10) / 2 - 3} y={4} fontSize={12} fontWeight={700} textAnchor="middle" fill={sel?.id === c.id ? '#fff' : '#222'}>{c.tag}</text></g>)}
    {!schem && !live && sel?.kind === 'wire' && !from && !meter.open && !sim.powered && routes[sel.id] && pathOf(routes[sel.id]).map((_, i) => { const a = routes[sel.id][i + 1], b = routes[sel.id][i + 2], v = i % 2 === 1; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 16) return null; return <g key={i} data-seg={i} transform={`translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2})`} style={{ cursor: v ? 'ew-resize' : 'ns-resize' }} onDoubleClick={() => bendWire(sel.id, routes[sel.id], i)}><rect x={-14} y={-14} width={28} height={28} fill="transparent" /><rect x={v ? -5 : -11} y={v ? -11 : -5} width={v ? 10 : 22} height={v ? 22 : 10} rx={3} fill="#fff" stroke="#0b62b8" strokeWidth={2.5} /></g> })}
    {guide?.comp && doc.comps.filter(c => c.id === guide.comp && !schem).map(c => <rect key={c.id} className="pulse" x={c.x - 7} y={compY(c) - 7} width={GEO[c.type].w + 14} height={GEO[c.type].h + 14} rx={9} fill="none" stroke="#e8590c" strokeWidth={6} pointerEvents="none" />)}
    {[...new Set([...(hint?.terms ?? []), ...(guide?.terms ?? [])])].map(r => { const q = pos(r); return q && <circle key={r} className="pulse" cx={q.x} cy={q.y} r={15} fill="none" stroke="#e8590c" strokeWidth={4} pointerEvents="none" /> })}
    {from && fp && <g pointerEvents="none"><circle cx={fp.x} cy={fp.y} r={12} fill="none" stroke="#0b62b8" strokeWidth={3} />{cursor && <path d={roundPath(schem ? [[fp.x, fp.y], [fp.x, (fp.y + cursor[1]) / 2], [cursor[0], (fp.y + cursor[1]) / 2], cursor] : hover ? routePanel(fp, hover, 2) : [[fp.x, fp.y], [fp.x, cursor[1]], cursor])} fill="none" stroke="#0b62b8" strokeWidth={3} strokeDasharray="8 5" />}{hover && hover.ref !== from && <circle cx={hover.x} cy={hover.y} r={13} fill="none" stroke="#1d8a45" strokeWidth={3.5} />}</g>}
    {ghost && placing && <g pointerEvents="none" transform={`translate(${ghost.x} ${zoneTop(ghost.row) + (SHEET.zoneH - GEO[placing].h) / 2})`} opacity={.75}><PanelComp c={makeComp('?', placing, 0, 0)} s={DEVICES[placing].init(makeComp('?', placing, 0, 0))} tick={0} /><rect width={GEO[placing].w} height={GEO[placing].h} fill="none" stroke="#0b62b8" strokeWidth={3} strokeDasharray="8 4" /></g>}
    {dc && dragAt && <rect pointerEvents="none" x={dragAt.x} y={zoneTop(dragAt.row) + (SHEET.zoneH - GEO[dc.type].h) / 2} width={GEO[dc.type].w} height={GEO[dc.type].h} fill="#0b62b8" fillOpacity={.18} stroke="#0b62b8" strokeWidth={2.5} strokeDasharray="8 4" />}
    {meter.open && (['black', 'red'] as const).map(which => {
      const t = meter[which] ? pos(meter[which]!) : null
      const q: Pt = freeProbe?.which === which ? freeProbe.p : t ? [t.x, t.y] : dock(which), k = scale(), col = which === 'red' ? '#d02d23' : '#1b1d1f', end: Pt = [vb.x + vb.w * .5, vb.y + vb.h + 20]
      const sx = which === 'red' ? 1 : -1
      return <g key={which}><path pointerEvents="none" d={`M${q[0] + 46 * k * sx} ${q[1] + 74 * k}Q${q[0] + 80 * k * sx} ${q[1] + 170 * k} ${end[0]} ${end[1]}`} fill="none" stroke={col} strokeWidth={4 * k} opacity={.8} />
        <g data-probe={which} transform={`translate(${q[0]} ${q[1]}) scale(${k * sx} ${k}) rotate(-32)`} style={{ cursor: 'grab' }}><path d="M0 0L0 26" stroke="#cfd4d8" strokeWidth={3.4} strokeLinecap="round" /><rect x={-6} y={24} width={12} height={62} rx={5} fill={col} stroke="#000" strokeOpacity=".5" /><rect x={-9} y={34} width={18} height={5} rx={2} fill={col} /></g></g>
    })}
    <desc>{frame}</desc>
  </svg>
    <div className="zoom" role="group" aria-label="缩放"><button aria-label="放大" onClick={() => step(0.7)}>＋</button><button aria-label="缩小" onClick={() => step(1.43)}>－</button><button onClick={fit}>全图</button></div></>
}

/** bare 为真时导轨由玩家安装，这里只画出安装位 */
function Cabinet({ bare }: { bare: boolean }) {
  return useMemo(() => <g pointerEvents="none">
    <rect x={-26} y={-26} width={SHEET.w + 52} height={SHEET.h + 52} rx={10} fill="#8d959b" /><rect x={-26} y={-26} width={SHEET.w + 52} height={SHEET.h + 52} rx={10} fill="none" stroke="#5a6268" strokeWidth={3} />
    <rect width={SHEET.w} height={SHEET.h} fill="url(#back)" />
    <rect x={940} y={zoneTop(0)} width={420} height={ductY(3) - 20 - zoneTop(0)} fill="#b9c0c4" /><rect x={944} y={zoneTop(0) + 4} width={412} height={ductY(3) - 28 - zoneTop(0)} fill="none" stroke="#87909a" strokeWidth={2} />
    <rect x={0} y={zoneTop(3)} width={1400} height={SHEET.zoneH + 40} fill="#a79f90" /><path d={`M0 ${zoneTop(3) + 160}H1400`} stroke="#e2b51d" strokeWidth={5} strokeDasharray="26 14" opacity={.75} />
    {[0, 1, 2].map(r => bare ? <g key={r}><rect x={44} y={zoneTop(r) + 70} width={852} height={32} fill="none" stroke="#8d8b80" strokeDasharray="9 7" />{[60, 470, 880].map(x => <circle key={x} cx={x} cy={zoneTop(r) + 86} r={5} fill="#6d6b62" />)}<text x={260} y={zoneTop(r) + 91} fontSize={13} fill="#6d6b62" textAnchor="middle">导轨安装位</text></g> : <g key={r}><rect x={44} y={zoneTop(r) + 70} width={852} height={32} fill="url(#steel)" stroke="#6d757b" /><rect x={44} y={zoneTop(r) + 80} width={852} height={12} fill="#9aa2a8" />{Array.from({ length: 28 }, (_, i) => <rect key={i} x={56 + i * 30} y={zoneTop(r) + 83} width={16} height={6} rx={3} fill="#5d656b" />)}</g>)}
    {[0, 1, 2, 3].map(k => <g key={k} transform={`translate(0 ${ductY(k) - 20})`}><rect width={1400} height={40} fill="url(#slots)" stroke="#747c82" /></g>)}
    {[0, 900, 1360].map(x => <g key={x} transform={`translate(${x} 0)`}><rect width={40} height={ductY(3) + 20} fill="url(#vslots)" stroke="#747c82" /></g>)}
    <g fontSize={13} fontWeight={700} fill="#4a5258"><text x={952} y={zoneTop(0) + 20}>柜门操作面板</text><text x={14} y={SHEET.h - 14} fill="#4b4436">现场设备区</text></g>
  </g>, [bare])
}
const SchemSheet = ({ w, h }: { w: number; h: number }) => useMemo(() => <g pointerEvents="none">
  <defs><pattern id="grid" width={20} height={20} patternUnits="userSpaceOnUse"><circle cx={0} cy={0} r={1} fill="#c3cbd1" /><circle cx={20} cy={0} r={1} fill="#c3cbd1" /><circle cx={0} cy={20} r={1} fill="#c3cbd1" /><circle cx={20} cy={20} r={1} fill="#c3cbd1" /></pattern></defs>
  <rect width={w} height={h} fill="#fcfcfa" /><rect width={w} height={h} fill="url(#grid)" /><rect x={8} y={8} width={w - 16} height={h - 16} fill="none" stroke="#8b959c" />
  <path d={`M610 20V${h - 20}`} stroke="#c3cbd1" strokeDasharray="10 6" /><text x={600} y={h - 24} fontSize={14} fill="#75818a" textAnchor="end">主电路</text><text x={622} y={h - 24} fontSize={14} fill="#75818a">控制电路</text>
</g>, [w, h])
