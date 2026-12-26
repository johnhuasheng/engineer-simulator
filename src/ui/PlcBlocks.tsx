import { useState } from 'react'
import type { Block, BlockVar, PlcRuntime, Program } from '../engine/plc'
import * as E from '../game/plcEdit'
import { usePlc } from '../game/plcEdit'

/** 改完按回车或离开输入框才生效；名称不合法时恢复原值 */
function Name({ value, set, label, max = 12 }: { value: string; set: (s: string) => boolean | void; label: string; max?: number }) {
  const [t, setT] = useState<string | null>(null)
  const done = () => { if (t !== null) set(t.trim()); setT(null) }
  return <input aria-label={label} value={t ?? value} maxLength={max} onChange={e => setT(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
}

/** 主程序与各程序块之间切换 */
export function BlockBar({ p }: { p: Program }) {
  const blk = usePlc(s => s.blk), cur = E.blockOf(p); void blk
  return <nav className="blocks" aria-label="程序块">
    <button className={cur ? '' : 'on'} data-block="main" onClick={() => E.openBlock(null)}>主程序</button>
    {p.blocks?.map(b => <button key={b.id} className={cur === b ? 'on' : ''} data-block={b.name} title={b.note} onClick={() => E.openBlock(b.id)}><small>{b.kind === 'FB' ? '功能块' : '子程序'}</small>{b.name}</button>)}
    <span />
    <button className="add" data-testid="add-fb" title="有自己的数据，适合带自锁、定时、计数的重复设备" onClick={() => E.addBlock('FB')}>新建功能块</button>
    <button className="add" data-testid="add-sub" title="没有记忆，适合换算和把长程序分段" onClick={() => E.addBlock('SUB')}>新建子程序</button>
    <button className="add" data-testid="add-example" title="放入一个带延时的电动机启停功能块" onClick={E.addExample}>放入示例</button>
  </nav>
}

const DIR = { in: '输入', out: '输出', var: '内部' } as const
/** 块的接口：变量表和监控位置 */
export function BlockHead({ b, sites, at, view }: { b: Block; sites: { path: string; label: string }[]; at?: string; view?: ReturnType<PlcRuntime['at']> }) {
  return <section className="bhead" data-testid="block-head">
    <header><b>{b.kind === 'FB' ? '功能块' : '子程序'}</b><Name label="块名" value={b.name} set={s => E.renameBlock(b.id, s)} /><Name label="块说明" max={60} value={b.note} set={s => E.setNote(b.id, s)} />
      {sites.length > 0 ? <label>监控 <select id="site" value={at} onChange={e => usePlc.setState({ site: e.target.value })}>{sites.map(s => <option key={s.path} value={s.path}>{s.label}</option>)}</select></label> : <span className="note">还没有被调用</span>}
      <button className="btn" onClick={() => E.removeBlock(b.id)}>删除块</button></header>
    {b.vars.length > 0 && <table><thead><tr><th>用途</th><th>名称</th><th>类型</th><th>当前值</th><th /></tr></thead><tbody>{b.vars.map((v, i) => <tr key={i} data-var={v.name}>
      <td><select aria-label={v.name + ' 用途'} value={v.dir} onChange={e => E.setVar(i, { dir: e.target.value as BlockVar['dir'] })}>{Object.entries(DIR).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td>
      <td><Name label={v.name + ' 名称'} value={v.name} set={s => E.setVar(i, { name: s })} /></td>
      <td><select aria-label={v.name + ' 类型'} value={v.type} onChange={e => E.setVar(i, { type: e.target.value as BlockVar['type'] })}><option value="BOOL">位 BOOL</option><option value="INT">数值 INT</option></select></td>
      <td data-live={v.name}>{!view ? '—' : v.type === 'INT' ? view.value('#' + v.name) : view.bit('#' + v.name) ? 'TRUE' : 'FALSE'}</td>
      <td><button className="bit" aria-label={'删除变量 ' + v.name} onClick={() => E.removeVar(i)}>×</button></td></tr>)}</tbody></table>}
    <footer>{(['in', 'out', 'var'] as const).map(d => <button key={d} className="btn" data-addvar={d} onClick={() => E.addVar(d)}>加{DIR[d]}变量</button>)}<p>在梯形图里写作 #名称，例如 #{b.vars[0]?.name ?? '启动'}。{b.kind === 'FB' ? '块内定时器、计数器写作 #T0、#C0，每份背景数据各有一套。' : '子程序没有记忆，内部变量每次调用都从 0 开始。'}</p></footer>
  </section>
}
