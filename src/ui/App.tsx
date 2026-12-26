import { Component, lazy, Suspense, useEffect, useState } from 'react'
import { unlockAudio, sfx } from '../audio/sound'
import { Fps, gpuName, softGpu } from './Fps'
import * as G from '../game/store'
import { useGame, type Screen } from '../game/store'
import { pointsLeft } from '../game/career'
import { persistent } from '../game/db'
import { copyClip, pasteClip, removeItem } from '../game/hmiEdit'
import { copy, cut, paste, remove as removeLadder } from '../game/plcEdit'
import { LESSONS } from '../game/coach'
import { CustomList } from './Builder'
import { Career, Orders, Shop } from './Career'
import { Factory } from './Factory'
import { Page } from './Page'
import { Stars } from './Report'
import { Work } from './Work'

const MenuScene = lazy(() => import('../three/Scene').then(m => ({ default: m.MenuScene })))

function Menu() {
  const p = useGame(s => s.profile), r = G.rankOf(p.exp)
  const nextLv = G.LEVELS.find((l, i) => G.levelUnlocked(i) && !p.levels[l.id]?.stars)
  const items: [string, string, () => void][] = [
    ['关卡任务', `已完成 ${Object.values(p.levels).filter(l => l.stars).length} / ${G.LEVELS.length}`, () => G.goto('levels')],
    ['走进厂房', '三维车间，走到设备旁操作', () => G.goto('factory')],
    ['维修订单', `已修复 ${Object.values(p.orders).filter(l => l.stars).length} / ${G.ORDERS.length}，临时报修 ${p.board.length} 张`, () => G.goto('orders')],
    ['自由接线台', '全部元件，随意搭接', () => void G.openSandbox()],
    ['新手教程', '边做边学，几分钟点亮第一盏灯', () => G.goto('tutorial')],
    ['采购与工具', `积蓄 ¥${p.coin}`, () => G.goto('shop')],
    ['职业履历', `LV${r.lv} ${r.name}${pointsLeft(p) > 0 ? `，${pointsLeft(p)} 点技能待分配` : ''}`, () => G.goto('career')],
    ['设置', '音量、画质与存档', () => G.goto('settings')],
  ]
  return <div className="menu"><div className="menu3d"><Suspense fallback={null}><MenuScene /></Suspense></div>
    <div className="menubox"><h1>电气工程师模拟器</h1><p className="en">Engineer Simulator</p>
      <button className="start" data-testid="start" onClick={() => void (Object.keys(p.levels).length ? G.openLevel(nextLv ?? G.LEVELS[2]) : G.openLesson(G.LEVELS[0]))}><b>{Object.keys(p.levels).length ? '继续任务' : '开始上班'}</b><span>第 {(nextLv ?? G.LEVELS[2]).no} 关 {(nextLv ?? G.LEVELS[2]).title}</span></button>
      <nav>{items.map(([a, b, f]) => <button key={a} onClick={f}><b>{a}</b><span>{b}</span></button>)}</nav>
      <p className="legal">教学与娱乐用逻辑仿真，不连接、不控制真实设备，不能代替电工培训与操作规程。</p></div></div>
}
const time = (s: number) => `${Math.floor(s / 60)}分${Math.round(s % 60)}秒`
function Levels() {
  const p = useGame(s => s.profile)
  return <Page title="关卡任务">{(['第一章 基础电气控制', '第二章 PLC 基础控制', '第三章 工业自动化', '第四章 高级自动化', '第五章 PLC 联网'] as const).map((ch, ci) => <section key={ch} className="chap"><h2>{ch}</h2><div className="cards">{G.LEVELS.map((l, i) => { if (Math.floor(i / 6) !== ci) return null; const d = p.levels[l.id], open = G.levelOpen(i); return <article key={l.id} className={open ? '' : 'locked'}><header><span className="no">{l.no}</span><h3>{l.title}</h3>{d && <Stars n={d.stars} />}</header><p>{l.background}</p><footer><span>{d ? `最高 ${d.score} 分，${time(d.time)}` : `工资 ¥${l.reward.coin}　经验 ${l.reward.exp}`}</span>{open ? <span className="row"><button className="btn" onClick={() => void G.openLevel(l, true)}>从头开始</button><button className="btn primary" data-level={l.id} onClick={() => void G.openLevel(l)}>进入</button></span> : <span className="note">完成上一关后开放</span>}</footer></article> })}</div></section>)}
    <CustomList /></Page>
}
function Tutorial() {
  const s: [string, string][] = [
    ['先断电，再动手', '顶部“总电源”是进线开关。带电时系统会拒绝拆装和接线，并记一次违章，影响评分。'],
    ['安装元件', '从元件柜按住元件拖到导轨上松手，也可以先点元件，再点安装位。手机上点左边的“元件柜”展开。按住元件外壳可以移动位置。自由接线台里导轨也能拆装，没有导轨的一排装不了元件。'],
    ['连接导线', '点一个端子的螺钉，再点另一个端子；或者按住端子拖到目标端子松手。导线会自动沿线槽走线。手机上看全图时点端子会先放大，再点一次才算接线。'],
    ['三相并接', '打开“三相并接”后，接一极就同时接好三极。例如 L1 接 1，另外两相自动接 3 和 5。接到不同序号的极（例如 T1 接 L3）会对调两相，正反转主电路就这样接。'],
    ['改线和删除', '点选导线后可以改颜色、改线号或拆除。断电时拖动导线上的白色手柄可以调整走线，双击手柄增加折弯。Ctrl+Z 撤销，Ctrl+Y 重做，Delete 删除。'],
    ['送电试运行', '合上总电源，再点断路器手柄合闸，然后按住或点按柜门上的按钮。导线上流动的亮线表示有电流。'],
    ['看原理图', '随时切换“原理图”，两边是同一份接线。在原理图里同样可以接线、操作按钮和拖动符号。'],
    ['PLC 编程', '装有 PLC 时，顶部会出现“PLC 编程”。点梯形图空位放光标，再点指令插入，手机上点左下角“指令”展开；选中触点后点“并联支路”做自锁。Ctrl+C、Ctrl+X、Ctrl+V 复制、剪切和粘贴触点、线圈或整个网络。送电后程序实时监控，绿色表示能流接通。'],
    ['功能块与子程序', '同样的控制要用好几遍时，在 PLC 编程页点“新建功能块”，或先点“放入示例”看一个电动机启停块。块里的变量写作 #名称，定时器写作 #T0。回到主程序插入“调用块”，填好输入和输出；每台设备用不同的背景数据名，自锁和计时就互不影响。子程序没有记忆，适合做换算。'],
    ['变频器与 PID', '变频器输入接 L1、L2、L3，输出 U、V、W 直接接电动机。FWD 对 COM 加 24V 才会运行，频率由 AI 的 0 至 10V 决定。PID 指令根据反馈与设定的差值自动调整输出，参数写成 比例,积分时间。不知道填多少时，先让它运行，再选中 PID 指令点“开始自整定”。'],
    ['使用万用表', '打开万用表，旋到档位，点两个端子测量。电压档带电测；电阻档和通断档必须停电测，否则会报警。'],
    ['触摸屏与现场', '装有触摸屏时可以自己设计画面，把控件绑定到 PLC 变量。画面多了可以新增画面，用翻页按钮切换；勾选“弹出窗口”的画面会叠在当前画面上，适合做确认框。点画面空白处可以添加用户，给按钮设置所需权限。“现场”里能看到设备实际动作，也能直接按按钮和触摸屏。'],
    ['走进厂房', '主菜单的“走进厂房”是三维车间。走到设备旁，会载入你自己接好的电路，合闸就能运行。红灯亮的设备有人报修。'],
    ['接单与备件', '维修时换件会用掉库存。没有库存就得临时调货，价格更高，从工钱里扣。先测准再换，既省钱又得好评。'],
    ['制作自己的关卡', '在自由接线台搭好电路并调通，点“制作关卡”，选择哪些元件留给玩家安装，再列出操作和检查步骤。自己的电路先通过检查才能保存。'],
    ['卡住了怎么办', '点“提示下一步”会高亮一根参考导线。参考接法不是唯一答案，验收只看设备实际表现。'],
  ]
  return <Page title="新手教程"><h2>边做边学</h2><p>在真实可操作的电路上，一步一步带着你接线、送电、操作。做错了或跳着做也接得上。</p><div className="lessons">{LESSONS.map(l => <button key={l.id} data-lesson={l.id} onClick={() => void G.openLesson(l)}><b>{l.id === 'lamp' ? '点亮一盏灯' : '让电动机自锁运行'}</b><span>第 {l.no} 关 {l.title}，约 {l.id === 'lamp' ? 2 : 6} 分钟。你已有的接线不会被改动</span></button>)}</div><h2>操作说明</h2><ol className="tut">{s.map(([a, b]) => <li key={a}><h3>{a}</h3><p>{b}</p></li>)}</ol><h2>画面操作</h2><p>滚轮缩放，按住空白处或鼠标中键拖动平移。触屏用双指缩放，单指拖动平移，双击空白处在全图和放大之间切换。</p><h2>看懂自锁电路</h2><p>按下 SB2，线圈 A1-A2 得电，接触器吸合，它自己的常开触点 13-14 随之闭合。因为 13-14 并联在 SB2 两端，松手后电流改从 13-14 流过，线圈继续得电。按 SB1 切断整条回路，接触器释放，13-14 也断开，于是松开 SB1 也不会再启动。</p><button className="btn primary" onClick={() => void G.openLevel(G.LEVELS[2])}>去做第 3 关：接触器自锁</button></Page>
}
function Settings() {
  const { volume: v, quality, fps } = useGame(s => s.settings), [ask, setAsk] = useState(false)
  return <Page title="设置"><section className="career"><h2>音量</h2><label className="num"><input id="volume" type="range" min={0} max={1} step={0.05} value={v} onChange={e => G.saveSettings({ volume: Number(e.target.value) })} /><output>{Math.round(v * 100)}%</output></label><p><button className="btn" onClick={() => { unlockAudio(); sfx.contactorOn() }}>试听接触器吸合声</button></p>
    <h2>画面</h2><label className="check">三维画质<select className="pickq" id="quality" value={quality} onChange={e => G.saveSettings({ quality: e.target.value as G.Quality })}><option value="high">高：阴影，最高两倍像素</option><option value="mid">中：阴影，标准像素</option><option value="low">低：无阴影，降低像素</option></select></label>
    <label className="check"><input id="show-fps" type="checkbox" checked={fps} onChange={e => G.saveSettings({ fps: e.target.checked })} />在画面角落显示帧率</label>
    <p>当前显卡：<span data-testid="gpu">{gpuName()}</span></p>{softGpu() && <p className="bad">现在是软件渲染，三维画面会很慢。{/Windows/.test(navigator.userAgent) ? '请更新显卡驱动，并在 Windows 的“图形设置”里给本游戏选择高性能显卡。' : '可以把三维画质调低。'}</p>}
    <h2>存档</h2><p>{persistent ? '进度自动保存在本机（IndexedDB），不会上传。' : '当前环境不允许本地存储，关闭页面后进度会丢失。'}</p>{ask ? <p className="row"><button className="btn danger" onClick={() => { G.resetProfile(); setAsk(false); G.toast('职业进度已清空') }}>确认清空，无法恢复</button><button className="btn" onClick={() => setAsk(false)}>取消</button></p> : <button className="btn" onClick={() => setAsk(true)}>清空职业进度</button>}</section></Page>
}
const SCREENS: Record<Screen, () => React.ReactNode> = { menu: Menu, levels: Levels, orders: Orders, work: Work, tutorial: Tutorial, career: Career, settings: Settings, shop: Shop, factory: Factory }

/** 界面意外出错时给出出路，不留白屏。接线进度已自动保存 */
class Guard extends Component<{ children: React.ReactNode }, { err: string }> {
  state = { err: '' }
  static getDerivedStateFromError(e: Error) { return { err: e.message || '未知错误' } }
  render() { return this.state.err ? <Page title="界面出错了"><p>接线进度已自动保存。返回主菜单后可以继续。</p><p className="note">{this.state.err}</p><button className="btn primary" onClick={() => { G.goto('menu'); this.setState({ err: '' }) }}>返回主菜单</button></Page> : this.props.children }
}
export function App() {
  const { screen, ready, toasts, settings } = useGame()
  useEffect(() => { void G.boot(); let id = 0; const f = (t: number) => { G.tick(t); id = requestAnimationFrame(f) }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id) }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (useGame.getState().screen !== 'work' || /INPUT|TEXTAREA|SELECT/.test((e.target as Element).tagName)) return
      const z = e.key.toLowerCase()
      if (e.key === 'Escape') useGame.setState({ from: null, placing: null, sel: null })
      else if (e.key === 'Delete' || e.key === 'Backspace') { const v = useGame.getState().view; if (v === 'plc') removeLadder(); else if (v === 'hmi') removeItem(); else if (v !== 'site') G.removeSel() }
      else if ((e.ctrlKey || e.metaKey) && 'cxv'.includes(z)) {
        const v = useGame.getState().view
        if (v === 'plc') { e.preventDefault(); if (z === 'c') copy(); else if (z === 'x') cut(); else paste() }
        if (v === 'hmi') { e.preventDefault(); if (z === 'v') pasteClip(); else { copyClip(); if (z === 'x') removeItem() } }
      }
      else if ((e.ctrlKey || e.metaKey) && z === 'z') { e.preventDefault(); if (e.shiftKey) G.redo(); else G.undo() }
      else if ((e.ctrlKey || e.metaKey) && z === 'y') { e.preventDefault(); G.redo() }
      else if (e.key === 'Tab') { e.preventDefault(); useGame.setState(s => ({ view: s.view === 'panel' ? 'schem' as const : 'panel' as const, from: null, placing: null })) }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  const S = SCREENS[screen]
  return <><Guard>{ready && <S />}</Guard>{settings.fps && <Fps />}<div className="toasts" aria-live="polite">{toasts.map(t => <div key={t.id} className={t.kind}>{t.text}</div>)}</div></>
}
