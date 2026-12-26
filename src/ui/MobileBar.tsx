import { useGame } from '../game/store'

/** 点指令后版面会变，拦下浏览器随后补发的点击，免得误触移到手指下面的按钮 */
export const noGhostClick = (e: React.TouchEvent) => { if (e.cancelable) e.preventDefault() }

/** 窄屏上编辑器底部的一条：打开左右两栏，并显示运行状态 */
export function MobileBar({ left, right, status, cls }: { left: string; right: string; status: string; cls: string }) {
  const drawer = useGame(s => s.drawer), flip = (d: 'lib' | 'info') => useGame.setState({ drawer: drawer === d ? null : d })
  return <div className="mbar"><button className={drawer === 'lib' ? 'on' : ''} data-testid="m-lib" onClick={() => flip('lib')}>{left}</button><span className={cls}>{status}</span><button className={drawer === 'info' ? 'on' : ''} data-testid="m-info" onClick={() => flip('info')}>{right}</button></div>
}
