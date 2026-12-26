import * as G from '../game/store'
import { useGame } from '../game/store'

export const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n} 星`}>{[1, 2, 3].map(i => <svg key={i} viewBox="0 0 24 24" className={i <= n ? 'on' : ''}><path d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z" /></svg>)}</span>
export function ReportDialog() {
  const { report: r, level, order, mode, home } = useGame()
  if (!r || !level) return null
  const i = G.LEVELS.indexOf(level), next = i >= 0 ? G.LEVELS[i + 1] : undefined
  return <div className="modal"><div className="dialog report" role="dialog" aria-label="验收报告" data-testid="report" data-pass={r.pass}>
    <header><div><h2>{r.pass ? (mode === 'order' ? '设备恢复正常' : '验收通过') : '验收未通过'}</h2><p>{r.pass ? '以下项目均由仿真台实际送电、操作和制造异常后测得。' : '未通过的项目附有仿真读数和排查方向，可以返回继续修改。'}</p></div><div className="total"><Stars n={r.stars} /><strong>{r.score}</strong>分</div></header>
    <ul className="checks">{r.items.map((q, k) => <li key={k} className={q.ok ? 'ok' : 'no'}><b>{q.ok ? '合格' : '不合格'}</b><div>{q.name}{q.detail && <p>{q.detail}</p>}</div></li>)}</ul>
    <table><tbody>{r.rows.map(q => <tr key={q.name}><td>{q.name}</td><td>{q.max ? `${q.got} / ${q.max}` : q.got}</td></tr>)}</tbody></table>
    {r.pass && mode === 'order' && order && <p className="cause"><b>故障原因：</b>{order.hints[2]}</p>}
    {r.reward && <dl className="settle"><dt>工钱</dt><dd>¥{r.reward.coin}</dd>{r.reward.parts > 0 && <><dt>扣除材料费</dt><dd>¥{r.reward.parts}</dd></>}<dt>经验</dt><dd>{r.reward.exp}</dd><dt>实际入账</dt><dd><b>¥{r.reward.coin - r.reward.parts}</b></dd></dl>}
    {r.reward && !r.reward.first && <p className="note">重复完成，奖励减少。</p>}
    {r.reward?.review && <p className="cause"><b>客户评价 {r.reward.review.star} 星：</b>{r.reward.review.text}</p>}
    <div className="row"><button className="btn" onClick={() => useGame.setState({ report: null })}>{r.pass ? '留下继续操作' : '返回修改'}</button>
      {r.pass && mode === 'level' && next && <button className="btn primary" onClick={() => void G.openLevel(next)}>下一关：{next.title}</button>}
      {r.pass && <button className="btn" onClick={G.exitWork}>{level.testing ? '返回自由接线台' : home ? '返回厂房' : '返回列表'}</button>}</div>
  </div></div>
}
