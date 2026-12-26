import type { CircuitDoc } from '../engine/types'
import { walk, type Elem } from '../engine/plc'
import { LEVELS, referenceDoc, verifyLevel, type Level } from './levels'

/** 维修订单：在正确电路上注入一个真实作用于仿真的故障。 */
export interface FaultOrder {
  id: string
  no: number
  name: string
  level: string
  client: string
  symptom: string
  hints: [string, string, string]
  pay: number
  exp: number
  parTime: number
  /** 熟练电工的测量次数参考 */
  parMeasure: number
  /** 随机派发的临时报修 */
  rand?: boolean
  apply(d: CircuitDoc): void
}
const comp = (d: CircuitDoc, id: string) => d.comps.find(c => c.id === id)!
const wire = (d: CircuitDoc, a: string, b: string) => d.wires.find(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))!
const fault = (id: string, f: string) => (d: CircuitDoc) => { comp(d, id).fault = f }

const ladder = (d: CircuitDoc) => { const p = comp(d, 'PLC1').program!; return { p, all: p.networks.flatMap(n => [...walk(n.logic), ...n.outs]) as Elem[] } }

export const ORDERS: FaultOrder[] = [
  { id: 'f-fuse', no: 1, name: '熔断器损坏', level: 'latch', client: '一号排风机', symptom: '早上来了按启动，一点反应都没有，接触器也不响。', hints: ['主电源是正常的，先看控制回路有没有电。', '检查从 QF1 出线到停止按钮之间的控制电源段。', 'FU1 熔体熔断。送电测 FU1 出线端对 N 没有 220V；停电测两端不通。更换 FU1。'], pay: 260, exp: 70, parTime: 300, parMeasure: 5, apply: fault('FU1', 'blown') },
  { id: 'f-start', no: 2, name: '启动按钮损坏', level: 'latch', client: '二号排风机', symptom: '按启动没反应。昨天还得使劲按好几下才行。', hints: ['控制回路有电，但线圈得不到电。', '检查停止按钮之后、线圈之前的这一段。', 'SB2 常开触点按下也不导通。停电后按住 SB2 测 3-4 通断。更换 SB2。'], pay: 260, exp: 70, parTime: 300, parMeasure: 6, apply: fault('SB2', 'stuckOpen') },
  { id: 'f-latch', no: 3, name: '自锁回路失效', level: 'latch', client: '三号排风机', symptom: '按住启动能转，一松手就停。', hints: ['能点动，说明主电路和线圈都是好的。', '检查并联在启动按钮两端的自锁支路。', 'KM1:14 到 SB2:4 的自锁导线内部断开。停电测这根线两端不通，更换导线。'], pay: 300, exp: 80, parTime: 300, parMeasure: 5, apply: d => { wire(d, 'KM1:14', 'SB2:4').fault = 'open' } },
  { id: 'f-aux', no: 4, name: '接触器辅助触点异常', level: 'latch', client: '空压机房冷却泵', symptom: '按一下转一下，松手就停。前一班的人说线都查过了。', hints: ['和自锁导线断开的现象一样，但导线可能是好的。', '检查 KM1 的 13-14 触点在吸合时是否接通。', 'KM1 的 13-14 触点接触不良。按住 SB2 使其吸合，测 13 与 14 之间仍有 220V 压差。更换 KM1，也可以改用好的 43-44。'], pay: 340, exp: 90, parTime: 360, parMeasure: 7, apply: fault('KM1', 'auxNO') },
  { id: 'f-coil', no: 5, name: '接触器线圈损坏', level: 'latch', client: '冷却水泵', symptom: '按启动时听不到接触器的声音。', hints: ['先判断线圈两端有没有得到电压。', '按住启动，测 A1-A2：有 220V 却不吸合，问题在哪里就清楚了。', 'KM1 线圈断路。停电测 A1-A2 电阻为 OL，正常约 6kΩ。更换 KM1。'], pay: 320, exp: 85, parTime: 300, parMeasure: 6, apply: fault('KM1', 'coilOpen') },
  { id: 'f-stop', no: 6, name: '停止按钮损坏', level: 'latch', client: '除尘风机', symptom: '按启动没有反应，停止按钮看着好好的。', hints: ['从控制电源开始，沿线圈回路逐点测对零线的电压。', '电压在主令按钮附近消失。', 'SB1 常闭触点断开。停电测 1-2 不通。更换 SB1。'], pay: 260, exp: 70, parTime: 300, parMeasure: 6, apply: fault('SB1', 'stuckOpen') },
  { id: 'f-thermal', no: 7, name: '热继电器动作', level: 'latch', client: '搅拌机', symptom: '运行一会儿就停，之后按启动没反应。', hints: ['观察柜内保护器件的状态指示。', '热继电器已脱扣。先想清楚为什么会脱扣，再复位。', 'FR1 整定电流被误调到 1.5A，远低于电动机额定 3.7A。把整定值调回约 3.7A，等双金属片冷却后按“复位”。'], pay: 380, exp: 100, parTime: 420, parMeasure: 4, apply: d => { Object.assign(comp(d, 'FR1').props, { Iset: 1.5, preTripped: true }) } },
  { id: 'f-phase', no: 8, name: '电机缺相', level: 'latch', client: '输送机驱动电机', symptom: '启动后电机嗡嗡响，不转，过一会儿就自己断了。', hints: ['嗡嗡响但不转，是典型的缺相。', '按住启动，逐级测主电路三相之间的线电压，找到哪一级少了一相。', 'KM1 的 L2-T2 主触点烧蚀断开。吸合时 L 侧三相正常，T 侧 L2 相无电。更换 KM1。'], pay: 420, exp: 110, parTime: 420, parMeasure: 8, apply: fault('KM1', 'mainOpen') },
  { id: 'f-loose', no: 9, name: '接线端子松动', level: 'latch', client: '振动筛', symptom: '运行时好时坏，过两三秒接触器自己就掉了，再按又能启动。', hints: ['间歇性故障，多半是接触不良。', '检查线圈回路的零线侧，测量时多等几秒观察读数是否跳动。', 'KM1:A2 到 PS1:N 的导线端子松动。选中这根导线并紧固。'], pay: 400, exp: 110, parTime: 420, parMeasure: 8, apply: d => { wire(d, 'KM1:A2', 'PS1:N').fault = 'loose' } },
  { id: 'f-supply', no: 10, name: '电源断开', level: 'lamp', client: '仓库照明箱', symptom: '灯不亮了。灯泡刚换过，还是不亮。', hints: ['灯和开关先别急着换，看看电有没有送到。', '断路器是合上的，测它的进线和出线。', 'QF1 触头不导通：进线有 220V，出线没有。更换 QF1。'], pay: 160, exp: 40, parTime: 240, parMeasure: 4, apply: fault('QF1', 'poleOpen') },
  { id: 'f-wire', no: 11, name: '导线断路', level: 'twoplace', client: '三十米输送机', symptom: '机头能启动，机尾按启动没有反应。', hints: ['机头正常，说明公共部分都是好的。', '只检查机尾启动按钮 SB4 和它的两根线。', 'SB2:4 到 SB4:4 的导线断路。停电后测两端不通，更换导线。'], pay: 360, exp: 95, parTime: 360, parMeasure: 6, apply: d => { wire(d, 'SB2:4', 'SB4:4').fault = 'open' } },
  { id: 'f-inter', no: 12, name: '互锁触点失效', level: 'reverse', client: '升降台', symptom: '能下降，不能上升。按上升（SB2）时 KM1 完全不动作。', hints: ['反转正常，说明公共控制电源没有问题。', '检查 KM1 线圈支路上的互锁触点。', 'KM2 的 21-22 辅助常闭触点不通，KM1 永远得不到电。更换 KM2，也可以改用 31-32。'], pay: 480, exp: 130, parTime: 480, parMeasure: 8, apply: fault('KM2', 'auxNC') },
  { id: 'f-interlogic', no: 13, name: '互锁逻辑错误', level: 'reverse', client: '卷帘门（刚改过线）', symptom: '上次有人改过线。换方向时偶尔“砰”一声跳闸，平时都正常。', hints: ['不要急着合闸反复试，先看原理图。', '对比两只接触器线圈支路，互锁触点应该来自对方。', 'KM1 线圈支路缺少 KM2 的常闭触点，SB3:2 被直接接到了 KM1:A1。拆掉这根线，改为 SB3:2 → KM2:21，KM2:22 → KM1:A1。'], pay: 620, exp: 170, parTime: 720, parMeasure: 6, apply: d => { d.wires = d.wires.filter(w => !(w.a === 'KM2:22' && w.b === 'KM1:A1')); const w = wire(d, 'SB3:2', 'KM2:21'); w.b = 'KM1:A1' } },
  { id: 'f-timer', no: 14, name: '时间继电器不切换', level: 'stardelta', client: '消防水泵', symptom: '启动后一直转得没劲，水压上不来，也不跳闸。', hints: ['电动机一直停留在降压状态。', '等待超过设定时间后，检查时间继电器的延时触点。', 'KT1 延时触点不动作：线圈有 220V，计时已到，15-18 仍不通。更换 KT1，并核对延时设定。'], pay: 560, exp: 150, parTime: 540, parMeasure: 8, apply: fault('KT1', 'stuck') },
  { id: 'p-addr', no: 15, name: 'PLC 地址分配错误', level: 'cycle', client: '搅拌站', symptom: '昨天有人改过程序，今天三号电机一直不转，一号二号正常。', hints: ['电机和接触器先不要拆，看看 PLC 的输出指示灯。', '对照“变量表”和实际接线，核对电机 3 用的是哪个输出点。', '程序把电机 3 的线圈写成了 Q0.3，而 KM3 接在 Q0.2。把线圈地址改回 Q0.2。'], pay: 620, exp: 180, parTime: 420, parMeasure: 3, apply: d => { ladder(d).all.find(e => e.op === 'COIL' && e.a === 'Q0.2')!.a = 'Q0.3' } },
  { id: 'p-timer', no: 16, name: '定时器参数错误', level: 'cycle', client: '搅拌站二线', symptom: '一号电机刚转起来就停了，料根本没搅匀。要求是搅 10 秒。', hints: ['循环顺序是对的，只是时间不对。', '在梯形图监控中观察 T0 的当前值和设定值。', 'T0 的设定时间被写成 1s，应为 10s。'], pay: 520, exp: 150, parTime: 300, parMeasure: 2, apply: d => { ladder(d).all.find(e => e.op === 'TON' && e.a === 'T0')!.b = '1s' } },
  { id: 'p-logic', no: 17, name: '梯形图逻辑错误', level: 'cycle', client: '搅拌站三线', symptom: '停止按钮要一直按着才停，一松手又转起来了！', hints: ['按住停止有效，说明输入接线没有问题。', '检查运行标志 M0.0 所在的网络，停止触点放在了哪里。', '停止触点只串在启动按钮那条支路上，自锁支路绕过了它，而输出网络里另加了停止触点。应把 I0.1 常闭触点移到并联块之后。'], pay: 760, exp: 220, parTime: 600, parMeasure: 3, apply: d => { const { p } = ladder(d), [par, stop] = p.networks[0].logic.items as [any, Elem]; p.networks[0].logic.items = [par]; par.items[0].items.push(stop); for (const i of [3, 4]) p.networks[i].logic.items.push({ ...stop, id: stop.id + i }) } },
  { id: 'p-nosig', no: 18, name: '传感器无信号', level: 'carwash', client: '洗车房', symptom: '车停到位了，设备没有任何反应。', hints: ['先看车到位时 PLC 的输入指示灯亮不亮。', '用直流电压档测传感器：供电正常吗？检测到车时输出端有没有 24V？', 'BG1 供电正常但检测到车时 BK 没有输出。更换 BG1。'], pay: 640, exp: 180, parTime: 420, parMeasure: 4, apply: fault('BG1', 'noSignal') },
  { id: 'p-always', no: 19, name: '传感器持续输出', level: 'carwash', client: '南门洗车房', symptom: '早上一送电，没有车它就自己喷水。', hints: ['没有车时，哪个输入不该亮却亮着？', '断开 BG1 的 BK 线或测量它的输出，判断信号来自传感器还是线路。', 'BG1 输出级击穿，没有物体也一直输出 24V。更换 BG1。'], pay: 640, exp: 180, parTime: 420, parMeasure: 4, apply: fault('BG1', 'alwaysOn') },
  { id: 'p-valve', no: 20, name: '电磁阀故障', level: 'carwash', client: '北门洗车房', symptom: '流程都在走，就是不出水。刷洗和吹干都正常。', hints: ['喷水阶段看 PLC 的 Q1.0 指示灯是否亮。', '输出正常时，测 YV1 两端有没有 24V。', 'YV1 线圈断路：得到 24V 却不动作，停电测线圈为 OL，正常约 120Ω。更换 YV1。'], pay: 680, exp: 190, parTime: 420, parMeasure: 4, apply: fault('YV1', 'coilOpen') },
  { id: 'a-stuck', no: 21, name: '气缸卡滞', level: 'cylinder', client: '冲压二线', symptom: '按了启动，电磁阀咔哒一声，气缸纹丝不动。', hints: ['先分清是电气问题还是机械问题：输出指示灯亮不亮，阀有没有得电。', '电磁阀已经得电换向，气缸却没有行程，接着查执行机构。', 'CY1 活塞卡滞：YV1 两端有 24V 且已换向，行程一直停在 0mm。更换 CY1。'], pay: 720, exp: 200, parTime: 420, parMeasure: 3, apply: fault('CY1', 'stuck') },
  { id: 'a-hmi', no: 22, name: '触摸屏变量绑错', level: 'count', client: '包装车间', symptom: '传送带一切正常，就是屏幕上的产量一直是 0。', hints: ['设备动作正确，说明 PLC 程序在正常计数。', '在监视表里看累计件数 MW20 的值，再对照触摸屏控件绑定的变量。', '触摸屏的累计件数控件绑成了 MW24，程序里的累计件数在 MW20。打开触摸屏编辑，把变量改回 MW20。'], pay: 700, exp: 200, parTime: 360, parMeasure: 2, apply: d => { for (const i of comp(d, 'HMI1').hmi!.items) if (i.a === 'MW20') i.a = 'MW24' } },
  { id: 'a-level', no: 23, name: '液位变送器失灵', level: 'tank', client: '冷却水站', symptom: '水一直往上涨，涨到最高处才靠超高开关停下来，屏幕上液位显示 0。', hints: ['屏幕显示和实际液位对不上，问题在测量环节。', '用直流电压档测变送器 LT 对 0V 的电压，液位 50% 时应当约为 5V。', 'TK1 的液位变送器无输出。更换 TK1 的变送器（在游戏中为更换 TK1）。'], pay: 900, exp: 260, parTime: 480, parMeasure: 3, apply: fault('TK1', 'ltDead') },
  { id: 'a-grip', no: 24, name: '夹紧开关无信号', level: 'arm', client: '上料机械手', symptom: '机械手下去抓住工件就不动了，过一会儿报警。', hints: ['看它停在哪一步，这一步在等什么信号。', '夹紧后，PLC 上对应 S5 的输入指示灯应当点亮。', 'AR1 的夹紧到位开关 S5 没有信号，程序等不到到位就超时报警。更换 AR1 的开关（在游戏中为更换 AR1）。'], pay: 980, exp: 280, parTime: 480, parMeasure: 3, apply: fault('AR1', 'noGrip') },
  { id: 'a-enc', no: 25, name: '编码器反馈异常', level: 'vfd', client: '锅炉房引风机', symptom: '风机转得好好的，屏幕上的转速却一直是 0。', hints: ['电机和变频器都正常，问题在测速这一段。', '看 PLC 上接编码器 A 相的输入指示灯，电机转动时应当不停闪烁。', 'BE1 有 24V 供电，A 相却没有脉冲输出。更换 BE1。'], pay: 860, exp: 250, parTime: 420, parMeasure: 4, apply: fault('BE1', 'noSignal') },
]

export const orderLevel = (o: FaultOrder): Level => LEVELS.find(l => l.id === o.level)!
export function orderDoc(o: FaultOrder): CircuitDoc { const d = referenceDoc(orderLevel(o)); o.apply(d); return d }
export const orderSolved = (o: FaultOrder, d: CircuitDoc) => verifyLevel(orderLevel(o), d)

export interface RepairStats { time: number; measures: number; cost: number; mistakes: number; hints: number }
/** 维修评分：解决 50，时间 15，测量 10，成本 10，操作安全 10，稳定性包含在验收中；提示逐级扣分 */
export function scoreRepair(o: FaultOrder, s: RepairStats, ratio: number, k = { hint: 1, time: 1, safe: 4 }) {
  const part = (v: number, par: number, max: number) => Math.round(max * Math.max(0, Math.min(1, 2 - v / par)))
  const rows = [
    { name: '故障排除与运行稳定性', got: Math.round(55 * ratio), max: 55 },
    { name: `用时 ${Math.round(s.time)} 秒`, got: part(s.time, o.parTime * k.time, 15), max: 15 },
    { name: `测量 ${s.measures} 次`, got: part(s.measures, o.parMeasure, 10), max: 10 },
    { name: `更换费用 ¥${s.cost}`, got: s.cost <= 150 ? 10 : s.cost <= 320 ? 6 : 2, max: 10 },
    { name: `错误操作 ${s.mistakes} 次`, got: Math.max(0, 10 - s.mistakes * k.safe), max: 10 },
    { name: `使用提示 ${s.hints} 级`, got: -Math.round([0, 5, 12, 25][s.hints] * k.hint), max: 0 },
  ]
  return { rows, total: Math.max(0, rows.reduce((a, r) => a + r.got, 0)) }
}
