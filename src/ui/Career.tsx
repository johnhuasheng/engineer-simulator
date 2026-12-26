import { useEffect, useState } from 'react'
import { CATEGORIES, COMP_LIST } from '../engine/catalog'
import { ACHS, buyPrice, canLearn, partLv, payFactor, pointsLeft, pointsTotal, rankOf, RANKS, reputation, skill, SKILLS, TOOLS } from '../game/career'
import { LEVELS } from '../game/levels'
import { jobOrder, ORDERS } from '../game/store'
import * as G from '../game/store'
import { useGame } from '../game/store'
import { Page } from './Page'
import { Stars } from './Report'

const Rate = () => { const p = useGame(s => s.profile); return <>{p.rep.length ? `客户评价 ${reputation(p).toFixed(1)} 星（${p.rep.length} 次），工钱系数 ${payFactor(p).toFixed(2)}` : `还没有客户评价，工钱系数 ${payFactor(p).toFixed(2)}`}</> }

export function Orders() {
  const p = useGame(s => s.profile)
  useEffect(() => { G.fillBoard() }, [])
  return <Page title="维修订单"><p className="lead">故障已经真实注入电路。观察现象，用万用表定位，断电后更换元件或导线，再送电验收。<Rate />。</p>
    <h2>临时报修</h2><div className="cards" data-testid="board">{p.board.map(j => { const o = jobOrder(j); return <article key={j.id} className="urgent"><header><span className="no">急</span><h3>{j.client}</h3></header><p>{j.symptom}</p><footer><span>工钱 ¥{j.pay}　经验 {j.exp}</span><span className="row"><button className="btn" onClick={() => G.dropJob(j.id)}>推掉</button><button className="btn primary" data-order={j.id} onClick={() => G.openOrder(o)}>接单</button></span></footer></article> })}{p.board.length < 3 && <article className="locked"><p>{Object.values(p.levels).some(l => l.stars) ? '调度正在派单，稍等片刻。' : '先完成任意一关，就会有人来报修。'}</p></article>}</div>
    <h2 className="gap">固定订单</h2><div className="cards">{ORDERS.map(o => { const d = p.orders[o.id], open = G.orderUnlocked(o), lv = LEVELS.find(l => l.id === o.level)!; return <article key={o.id} className={open ? '' : 'locked'}><header><span className="no">{o.no}</span><h3>{o.client}</h3>{d && <Stars n={d.stars} />}</header><p>“{o.symptom}”</p><footer><span>{d ? `已修复：${o.name}，${d.score} 分` : `工钱 ¥${o.pay}　经验 ${o.exp}`}</span>{open ? <button className="btn primary" data-order={o.id} onClick={() => G.openOrder(o)}>接单</button> : <span className="note">先完成第 {lv.no} 关</span>}</footer></article> })}</div></Page>
}

export function Shop() {
  const p = useGame(s => s.profile), lv = rankOf(p.exp).lv, [own, setOwn] = useState(false)
  const list = COMP_LIST.filter(d => d.price > 0 && d.type !== 'rail' && d.type !== 'mlock' && (!own || p.stock[d.type]))
  return <Page title="采购与工具"><p className="lead">关卡任务的元件由公司提供。维修订单更换元件时，先用你的库存；没有库存就临时调货，价格更高，从工钱里扣。</p>
    <h2>工具</h2><div className="cards">{TOOLS.map(t => { const has = p.tools.includes(t.id); return <article key={t.id} className={has || lv >= t.lv ? '' : 'locked'}><header><h3>{t.name}</h3></header><p>{t.desc}</p><footer><span>¥{t.price}</span>{has ? <span className="have">已拥有</span> : lv < t.lv ? <span className="note">LV{t.lv} 开放</span> : <button className="btn primary" data-tool={t.id} disabled={p.coin < t.price} onClick={() => G.buyTool(t.id)}>购买</button>}</footer></article> })}</div>
    <h2 className="gap">备件</h2><p className="row"><label><input type="checkbox" checked={own} onChange={e => setOwn(e.target.checked)} /> 只看库存</label></p>
    {CATEGORIES.map(cat => { const items = list.filter(d => d.cat === cat); return items.length > 0 && <table key={cat} className="stock"><thead><tr><th>{cat}</th><th>单价</th><th>库存</th><th></th></tr></thead><tbody>{items.map(d => <tr key={d.type}><td>{d.name}</td><td>¥{buyPrice(p, d.type)}</td><td data-stock={d.type}>{p.stock[d.type] ?? 0}</td><td>{lv < partLv(d.type) ? <span className="note">LV{partLv(d.type)} 开放</span> : <><button className="btn" disabled={!p.stock[d.type]} title="按原价六成回收" onClick={() => G.sellPart(d.type)}>退回</button><button className="btn" data-buy={d.type} disabled={p.coin < buyPrice(p, d.type)} onClick={() => G.buyPart(d.type)}>购买</button></>}</td></tr>)}</tbody></table> })}
    {!list.length && <p className="note">库存是空的。</p>}</Page>
}

const TABS = ['履历', '技能', '成就', '结算'] as const
export function Career() {
  const p = useGame(s => s.profile), r = rankOf(p.exp), [tab, setTab] = useState<typeof TABS[number]>('履历')
  return <Page title="职业履历"><nav className="tabs wide">{TABS.map(t => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</nav>
    {tab === '履历' && <section className="career"><h2>LV{r.lv} {r.name}</h2><div className="xp"><i style={{ width: `${r.next ? (p.exp - r.from) / (r.next - r.from) * 100 : 100}%` }} /></div><p>{r.next ? `经验 ${p.exp}，距离下一级还差 ${r.next - p.exp}` : `经验 ${p.exp}，已达最高职级`}　积蓄 ¥{p.coin}</p><p><Rate /></p>
      <dl className="settle"><dt>累计工钱</dt><dd>¥{p.n.earned}</dd><dt>累计支出</dt><dd>¥{p.n.spent}</dd><dt>完成临时报修</dt><dd>{p.n.rand} 张</dd><dt>测量次数</dt><dd>{p.n.measure}</dd><dt>事故与违章</dt><dd>{p.n.accident}</dd></dl>
      <ol className="ranks">{RANKS.map(([e, n], i) => <li key={n} className={i < r.lv ? 'on' : ''}><b>LV{i + 1}</b> {n}<span>{e} 经验</span></li>)}</ol>
      <h2>项目记录</h2><table><tbody>{LEVELS.filter(l => p.levels[l.id]).map(l => <tr key={l.id}><td>第 {l.no} 关 {l.title}</td><td>{p.levels[l.id].score} 分</td><td><Stars n={p.levels[l.id].stars} /></td></tr>)}{ORDERS.filter(o => p.orders[o.id]).map(o => <tr key={o.id}><td>维修 {o.client}：{o.name}</td><td>{p.orders[o.id].score} 分</td><td><Stars n={p.orders[o.id].stars} /></td></tr>)}</tbody></table>
      {!Object.keys(p.levels).length && <p className="note">还没有完成的项目。</p>}</section>}
    {tab === '技能' && <section><p className="lead">可用技能点 <b data-testid="points">{pointsLeft(p)}</b>，累计获得 {pointsTotal(p)}。每升一级、每完成一整章、每达成 4 项成就各得 1 点。</p><div className="tree">{[...new Set(SKILLS.map(s => s.branch))].map(b => <div key={b}><h2>{b}</h2>{SKILLS.filter(s => s.branch === b).map(s => { const n = skill(p, s.id), why = canLearn(p, s); return <article key={s.id} className={(n ? 'on' : '') + (s.need ? ' child' : '')}><header><h3>{s.name}</h3><span>{n} / {s.max}</span></header>{n > 0 && <p>现在：{s.effect(n)}</p>}{n < s.max && <p className="note">下一级：{s.effect(n + 1)}</p>}{n < s.max ? <button className="btn" data-skill={s.id} disabled={!!why} onClick={() => G.learn(s.id)}>{why ?? '学习'}</button> : <span className="have">已学满</span>}</article> })}</div>)}</div></section>}
    {tab === '成就' && <section><p className="lead">已达成 {Object.keys(p.ach).length} / {ACHS.length}</p><ul className="achs">{ACHS.map(a => <li key={a.id} className={p.ach[a.id] ? 'on' : ''}><b>{a.name}</b><p>{a.desc}</p><small>{p.ach[a.id] ? `达成于 ${new Date(p.ach[a.id]).toLocaleDateString('zh-CN')}` : '未达成'}</small></li>)}</ul></section>}
    {tab === '结算' && <section className="career"><table className="stock"><thead><tr><th>项目</th><th>得分</th><th>工钱</th><th>材料</th><th>经验</th></tr></thead><tbody>{p.log.map((l, i) => <tr key={i}><td>{l.title}{l.review && <small>客户 {l.star} 星：{l.review}</small>}</td><td>{l.score}</td><td>¥{l.wage}</td><td>{l.parts ? `¥${l.parts}` : '无'}</td><td>{l.exp}</td></tr>)}</tbody></table>{!p.log.length && <p className="note">还没有结算记录。</p>}</section>}
  </Page>
}
