import { useEffect } from 'react'
import { coachStep } from '../game/coach'
import { narrow, useGame } from '../game/store'

export const useCoach = () => {
  const { coach, level, doc, sim, from, placing, triple, drawer } = useGame()
  return coach === null || !level ? null : coachStep(level, doc, sim, { from, placing, triple, lib: !narrow() || drawer === 'lib', phone: narrow() }, coach)
}
/** 边做边学的引导条；高亮哪个按钮由根元素的 data-coach 决定 */
export function Coach() {
  const s = useCoach(), { coach, report } = useGame(), ui = s?.ui ?? '', next = !!s?.next
  useEffect(() => { document.documentElement.dataset.coach = ui; return () => { delete document.documentElement.dataset.coach } }, [ui])
  useEffect(() => { if (next && coach !== null) useGame.setState({ coach: coach + 1 }) }, [next, coach])
  useEffect(() => { if (report?.pass) useGame.setState({ coach: null }) }, [report])
  if (!s || report) return null
  return <div className="coach" role="status" data-testid="coach"><div><small>边做边学　{s.done + 1} / {s.total}</small><p>{s.text}</p></div><button onClick={() => useGame.setState({ coach: null })}>退出引导</button><i style={{ width: `${s.done / s.total * 100}%` }} /></div>
}
