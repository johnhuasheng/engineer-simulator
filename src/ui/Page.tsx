import { rankOf } from '../game/career'
import * as G from '../game/store'
import { useGame } from '../game/store'

export function Page({ title, children }: { title: string; children: React.ReactNode }) {
  const p = useGame(s => s.profile), r = rankOf(p.exp)
  return <div className="page"><header className="bar"><button className="btn" onClick={() => G.goto('menu')}>主菜单</button><h1>{title}</h1><span className="who">LV{r.lv} {r.name}　¥{p.coin}</span></header><main>{children}</main></div>
}
