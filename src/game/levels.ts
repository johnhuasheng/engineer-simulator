import type { CircuitDoc, Comp } from '../engine/types'
import { emptyProgram, parseLadder } from '../engine/plc'
import type { HmiProject } from '../engine/hmi'
import { ADV_LEVELS } from './advLevels'
import { AUTO_LEVELS } from './autoLevels'
import { NET_LEVELS } from './netLevels'
import { PLC_LEVELS } from './plcLevels'
import { Bench, type CheckItem } from './bench'
import { makeComp as mk, withWires } from './docs'

export interface Level {
  id: string
  no: number
  title: string
  background: string
  tasks: string[]
  principle: string[]
  /** 开局已装好的设备 */
  preset: Comp[]
  /** 元件柜：type -> 可领取数量 */
  parts: Record<string, number>
  /** 参考方案（仅用于提示与教学，不参与验收） */
  presetWires?: string
  plc?: boolean
  /** 导轨也要玩家自己装 */
  bare?: boolean
  /** 维修关：开局装好整套参考设备，再由 prepare 设置故障 */
  repair?: boolean
  prepare?(d: CircuitDoc): void
  /** 玩家自制关卡；testing 表示作者正在试玩 */
  custom?: CircuitDoc
  testing?: boolean
  /** PLC 关卡的编程提示，逐条给出 */
  tips?: string[]
  reference: { comps: Comp[]; wires: string; program?: string; symbols?: Record<string, string>; hmi?: HmiProject
    /** 其余 PLC 的参考程序，按元件编号；program 属于第一台 */
    programs?: Record<string, { program: string; symbols?: Record<string, string> }> }
  /** 开局就给出的变量名，例如预置触摸屏画面用到的变量表 */
  symbols?: Record<string, string>
  mistakes: string[]
  reward: { coin: number; exp: number }
  parTime: number
  verify(b: Bench): void
}

const PS3 = () => mk('PS1', 'power3', 0, 50, {}, true)
const M1 = () => mk('M1', 'motor3', 3, 120, {}, true)
const btn = (id: string, type: string, x: number, color: string, row = 1) => mk(id, type, row, x, { color }, true)

const shortBetween = (a: string, b: string) => (d: CircuitDoc) => { d.wires.push({ id: 'test-short', a, b, color: 'black', no: '' }) }

/* —— 可复用的验收片段 —— */
function noTripOnPower(b: Bench, motors: string[]) {
  b.fresh().run(1)
  const self = motors.some(m => b.energized(m))
  b.check('送电安全，设备不会自行启动', !b.tripped.length && !self, b.tripped.length ? `送电即出现保护动作：${b.tripText}` : '没有按任何按钮，电动机就得电了。检查启动触点是否被短接，或主电路是否绕过了接触器。')
}
function overload(b: Bench, m: string, start: () => void, points = 10) {
  b.fresh(d => { const c = d.comps.find(q => q.id === m); if (c) c.props.load = 3 })
  start()
  let t = 0
  const began = b.energized(m)
  while (t < 60 && b.energized(m)) { b.run(1); t++ }
  b.check('过载时能自动停机', began && t < 60 && !b.sim.st[m]?.dmg, began ? '让电动机带 3 倍负载运行 60 秒，保护没有切断电动机。热继电器主极应串在主电路，95-96 应串在线圈回路，整定电流约等于电动机额定电流。' : '电动机未能启动，无法检验过载保护。', points)
}
function shortProtect(b: Bench, x: string, y: string, start: () => void, points = 10) {
  b.fresh(shortBetween(x, y)); start(); b.run(0.5)
  const own = b.tripped.length > 0 && !b.upstreamTripped
  b.check('负载短路时由本柜保护切断', own, b.upstreamTripped ? '在负载端模拟短路时，车间上级断路器越级跳闸。请在进线后串入断路器或熔断器。' : '在负载端模拟短路，没有任何保护动作，说明负载没有真正得电。', points)
}
function earthed(b: Bench, m: string) {
  b.fresh()
  const r = new Bench(b.sim.doc).sim.measure('OHM', m + ':PE', 'PS1:PE')
  b.check('电动机外壳可靠接地', (r.value ?? Infinity) < 1, `${m} 的 PE 端子没有和进线 PE 连通，绕组碰壳时外壳会带电。`, 5)
}
function noRestart(b: Bench, m: string) {
  b.sim.setPower(false); b.run(4); b.sim.setPower(true); b.run(1.5)
  b.check('停电后来电不会自行启动', !b.energized(m), '突然恢复供电时电动机自行启动，会造成伤害。启动按钮不能是保持式的，自锁触点应与启动按钮并联。')
}

const CHAPTER1: Level[] = [
  {
    id: 'lamp', no: 1, title: '点亮指示灯', parTime: 240, reward: { coin: 200, exp: 60 },
    background: '你第一天到车间报到。师傅让你给新配电箱装一盏“电源指示”灯：转动旋钮，绿灯亮；转回来，绿灯灭。',
    tasks: ['从元件柜领取一只断路器或熔断器，装到导轨上', '用旋钮开关 SA1 控制指示灯 HL1', '开关必须断开火线，回路要有短路保护'],
    principle: ['电流要有完整回路：火线 L → 保护 → 开关 → 灯 → 零线 N。', '开关装在火线上，关灯后灯座才不带电；装在零线上时灯虽然灭了，灯头仍有 220V。', '灯短路时电流会非常大，断路器必须抢在上级跳闸之前切断。'],
    preset: [mk('PS1', 'power1', 0, 60, {}, true), mk('SA1', 'selector', 1, 980, {}, true), mk('HL1', 'lamp', 1, 1140, { color: 'green', U: 'AC220' }, true)],
    parts: { qf1: 1, fuse: 1, terminal: 1 },
    reference: { comps: [mk('QF1', 'qf1', 0, 300)], wires: 'PS1:L-QF1:1 QF1:2-SA1:3 SA1:4-HL1:X1 HL1:X2-PS1:N' },
    mistakes: ['灯不亮：断路器没合闸、送电开关没合，或回路缺了回到 N 的那根线。', '一送电就跳闸：L 和 N 被直接连在一起，中间没有经过灯。', '开关动作反了：用了旋钮的 1-2（常闭）而不是 3-4（常开）。'],
    verify(b) {
      b.fresh().run(0.5)
      b.check('旋钮在 0 位时灯不亮', !b.lit('HL1') && !b.tripped.length, b.tripped.length ? b.tripText : '开关还没转动灯就亮了，检查是否接到了常闭触点 1-2 或绕过了开关。')
      const off = Math.max(b.sim.potential('HL1:X1'), b.sim.potential('HL1:X2'))
      b.set('SA1', true).run(0.5)
      const lit = b.lit('HL1')
      b.check('旋钮转到 1 位时灯亮', lit && !b.tripped.length, b.tripped.length ? b.tripText : `灯两端电压只有 ${b.volts('HL1:X1', 'HL1:X2')}，顺着 L→保护→开关→灯→N 逐段检查。`, 20)
      b.check('开关断开的是火线', lit && off < 50, lit ? `关灯后灯头对地仍有 ${off.toFixed(0)}V，开关被接在了零线侧。` : '灯未点亮，无法检验。')
      b.set('SA1', false).run(0.5)
      b.check('转回 0 位后灯熄灭', lit && !b.lit('HL1'), '灯不能熄灭或从未点亮。')
      shortProtect(b, 'HL1:X1', 'HL1:X2', () => b.set('SA1', true))
    },
  },
  {
    id: 'jog', no: 2, title: '电机点动控制', parTime: 480, reward: { coin: 350, exp: 100 },
    background: '维修班要给行车校准位置，需要“按住就转、松手就停”的点动控制。',
    tasks: ['安装断路器和接触器，接好主电路', '按住 SB1，电动机 M1 运转', '松开 SB1，电动机立即断电', '主电路要有短路保护，外壳接地'],
    principle: ['小电流控制大电流：按钮只控制接触器线圈，电动机的电流走接触器主触点。', '线圈两端电压要符合铭牌。AC220V 线圈接在相线与 N 之间；AC380V 线圈接在两根相线之间。', '点动没有自锁：按钮松开，线圈失电，主触点弹开。'],
    preset: [PS3(), M1(), btn('SB1', 'btnNO', 1000, 'green')],
    parts: { qf3: 1, qf1: 1, fuse: 2, contactor: 1, thermal: 1, terminal: 2 },
    reference: { comps: [mk('QF1', 'qf3', 0, 300), mk('FU1', 'fuse', 0, 470), mk('KM1', 'contactor', 1, 300)], wires: 'PS1:L1-QF1:1 PS1:L2-QF1:3 PS1:L3-QF1:5 QF1:2-KM1:L1 QF1:4-KM1:L2 QF1:6-KM1:L3 KM1:T1-M1:U KM1:T2-M1:V KM1:T3-M1:W M1:PE-PS1:PE QF1:2-FU1:1 FU1:2-SB1:3 SB1:4-KM1:A1 KM1:A2-PS1:N' },
    mistakes: ['接触器嗡嗡响但不吸合：380V 线圈接了 220V，电压不够。', '线圈烧毁：220V 线圈接到了两根相线之间（380V）。', '电动机嗡嗡响不转：缺一相，检查三根主线。'],
    verify(b) {
      noTripOnPower(b, ['M1'])
      b.set('SB1', true).run(3)
      const ran = b.running('M1')
      b.check('按住 SB1 电动机运转', ran && !b.tripped.length, b.tripped.length ? b.tripText : `${b.motorInfo('M1')}；${b.coilInfo()}。`, 25)
      b.set('SB1', false).run(0.3)
      b.check('松开 SB1 立即断电', ran && !b.energized('M1'), ran ? '松手后电动机仍然得电，点动回路里不应有自锁触点。' : '电动机没有运转过。', 20)
      shortProtect(b, 'M1:U', 'M1:V', () => b.set('SB1', true))
      earthed(b, 'M1')
    },
  },
  {
    id: 'latch', no: 3, title: '接触器自锁控制', parTime: 720, reward: { coin: 500, exp: 160 },
    background: '车间的排风机总要有人按着按钮才转，班长受不了了：“改成按一下就一直转，再按停止才停。”',
    tasks: ['安装断路器、接触器和热继电器，接好主电路', '按一下 SB2 启动，松手后电动机持续运行（自锁）', '按 SB1 停止', '电动机过载时自动停机，停电再来电不会自启动'],
    principle: ['自锁：把接触器自己的辅助常开触点 13-14 并联在启动按钮 SB2 两端。吸合后，线圈电流改走 13-14，松手也不会断。', '停止按钮用常闭触点串在线圈回路，按下即断。', '热继电器主极串在主电路感受电流，常闭触点 95-96 串在线圈回路负责断电。', '停电后线圈释放、自锁断开，来电不会自行启动，这叫失压保护。'],
    preset: [PS3(), M1(), btn('SB1', 'btnNC', 1000, 'red'), btn('SB2', 'btnNO', 1090, 'green')],
    parts: { qf3: 1, qf1: 1, fuse: 2, contactor: 1, thermal: 1, relay: 1, terminal: 3 },
    reference: { comps: [mk('QF1', 'qf3', 0, 300), mk('FU1', 'fuse', 0, 470), mk('KM1', 'contactor', 1, 280), mk('FR1', 'thermal', 2, 290)], wires: 'PS1:L1-QF1:1 PS1:L2-QF1:3 PS1:L3-QF1:5 QF1:2-KM1:L1 QF1:4-KM1:L2 QF1:6-KM1:L3 KM1:T1-FR1:L1 KM1:T2-FR1:L2 KM1:T3-FR1:L3 FR1:T1-M1:U FR1:T2-M1:V FR1:T3-M1:W M1:PE-PS1:PE QF1:2-FU1:1 FU1:2-FR1:95 FR1:96-SB1:1 SB1:2-SB2:3 SB2:4-KM1:A1 KM1:A2-PS1:N KM1:13-SB2:3 KM1:14-SB2:4' },
    mistakes: ['松手就停：13-14 没有并联在 SB2 两端，或接成了常闭触点。', '一送电就转：13-14 位置接了常闭触点，或启动按钮被短接。', '按停止不停：自锁触点把停止按钮也一起并联掉了，应只跨接 SB2。'],
    verify(b) {
      noTripOnPower(b, ['M1'])
      b.push('SB2').run(3)
      const ran = b.running('M1')
      b.check('按一下 SB2，松手后持续运行', ran && !b.tripped.length, b.tripped.length ? b.tripText : b.sim.events.some(e => e.kind === 'pull') ? '接触器吸合过，但松手后释放了：自锁触点 13-14 没有起作用。' : `按下 SB2 后接触器没有吸合。${b.coilInfo()}。`, 30)
      b.set('SB1', true).run(0.3)
      const stopped = !b.energized('M1')
      b.set('SB1', false).run(1)
      b.check('按 SB1 停止，松开后不再启动', ran && stopped && !b.energized('M1'), !ran ? '电动机没有运行过。' : !stopped ? '按下 SB1 时电动机仍然得电，SB1 没有串在线圈回路里，或被自锁触点旁路。' : '松开 SB1 后电动机又转了起来。', 20)
      b.fresh().push('SB2').run(2); noRestart(b, 'M1')
      overload(b, 'M1', () => b.push('SB2').run(0.2))
      shortProtect(b, 'M1:U', 'M1:V', () => b.push('SB2'))
      earthed(b, 'M1')
    },
  },
  {
    id: 'twoplace', no: 4, title: '两地启停控制', parTime: 780, reward: { coin: 600, exp: 200 },
    background: '输送机有三十米长，机头和机尾各有一个操作盒，两处都要能启动，也都要能停止。',
    tasks: ['机头：SB1 停止、SB2 启动；机尾：SB3 停止、SB4 启动', '任一处按启动都能自锁运行', '任一处按停止都能停机', '具备过载保护'],
    principle: ['启动按钮并联：任何一个闭合都能让线圈得电。', '停止按钮串联：任何一个断开都能让线圈失电。', '自锁触点只跨接启动按钮，不能跨过任何停止按钮。'],
    preset: [PS3(), M1(), btn('SB1', 'btnNC', 960, 'red'), btn('SB2', 'btnNO', 1040, 'green'), btn('SB3', 'btnNC', 1180, 'red'), btn('SB4', 'btnNO', 1260, 'green')],
    parts: { qf3: 1, qf1: 1, fuse: 2, contactor: 1, thermal: 1, relay: 1, terminal: 3 },
    reference: { comps: [mk('QF1', 'qf3', 0, 300), mk('FU1', 'fuse', 0, 470), mk('KM1', 'contactor', 1, 280), mk('FR1', 'thermal', 2, 290)], wires: 'PS1:L1-QF1:1 PS1:L2-QF1:3 PS1:L3-QF1:5 QF1:2-KM1:L1 QF1:4-KM1:L2 QF1:6-KM1:L3 KM1:T1-FR1:L1 KM1:T2-FR1:L2 KM1:T3-FR1:L3 FR1:T1-M1:U FR1:T2-M1:V FR1:T3-M1:W M1:PE-PS1:PE QF1:2-FU1:1 FU1:2-FR1:95 FR1:96-SB1:1 SB1:2-SB3:1 SB3:2-SB2:3 SB2:3-SB4:3 SB2:4-SB4:4 SB2:4-KM1:A1 KM1:A2-PS1:N KM1:13-SB2:3 KM1:14-SB2:4' },
    mistakes: ['只有一处能停：另一只停止按钮没有串进线圈回路。', '两只启动按钮串联了：必须同时按才会启动。'],
    verify(b) {
      noTripOnPower(b, ['M1'])
      for (const [on, off, place] of [['SB2', 'SB1', '机头'], ['SB4', 'SB3', '机尾']]) {
        b.fresh().push(on).run(3)
        b.check(`${place} ${on} 启动并自锁`, b.running('M1') && !b.tripped.length, b.tripped.length ? b.tripText : `单独按 ${on} 后电动机没有持续运行。${b.coilInfo()}。`, 20)
        const other = on === 'SB2' ? 'SB3' : 'SB1'
        for (const s of [off, other]) {
          b.fresh().push('SB2').push('SB4').run(1)
          const ran = b.energized('M1')
          b.set(s, true).run(0.3)
          const cut = !b.energized('M1')
          b.set(s, false).run(0.5)
          if (s === off) b.check(`${place} ${off} 能停机`, ran && cut && !b.energized('M1'), ran ? `按 ${off} 时电动机仍得电或松手后重启。` : '电动机没有运行。', 15)
        }
      }
      overload(b, 'M1', () => b.push('SB2').run(0.2))
      shortProtect(b, 'M1:U', 'M1:V', () => b.push('SB2'))
      earthed(b, 'M1')
    },
  },
  {
    id: 'reverse', no: 5, title: '电动机正反转', parTime: 1200, reward: { coin: 900, exp: 320 },
    background: '升降台要能上也能下。电动机需要正转和反转，但两只接触器绝不能同时吸合，否则两根相线直接短路。',
    tasks: ['两只接触器：一只正序送电，一只对调两相送电', 'SB2 正转、SB3 反转，各自自锁；SB1 停止', '加入电气互锁：一只接触器粘住时，另一只不得吸合', '具备过载保护和短路保护'],
    principle: ['对调任意两根相线，旋转磁场方向相反，电动机反转。', '电气互锁：把 KM2 的常闭触点串进 KM1 的线圈回路，反之亦然。对方吸合时，自己的线圈回路就断开。', '按钮互锁：复合按钮的常闭触点串进对方回路，可以不按停止直接换向。它不能代替电气互锁，因为触点熔焊时按钮管不住接触器。', '双重互锁就是两种同时使用。', '机械联锁件夹在两只接触器中间，一边吸合就顶住另一边，触点熔焊时仍然有效。它是附加保护，不能代替电气互锁：线圈被顶住会一直通大电流，时间长了会烧毁。'],
    preset: [PS3(), M1(), btn('SB1', 'btnNC', 970, 'red'), btn('SB2', 'btnDual', 1070, 'green'), btn('SB3', 'btnDual', 1170, 'black')],
    parts: { qf3: 1, qf1: 1, fuse: 2, contactor: 2, mlock: 1, thermal: 1, relay: 2, terminal: 4 },
    reference: { comps: [mk('QF1', 'qf3', 0, 300), mk('FU1', 'fuse', 0, 470), mk('KM1', 'contactor', 1, 240), mk('KM2', 'contactor', 1, 440), mk('FR1', 'thermal', 2, 290)], wires: 'PS1:L1-QF1:1 PS1:L2-QF1:3 PS1:L3-QF1:5 QF1:2-KM1:L1 QF1:4-KM1:L2 QF1:6-KM1:L3 KM1:L1-KM2:L1 KM1:L2-KM2:L2 KM1:L3-KM2:L3 KM1:T1-FR1:L1 KM1:T2-FR1:L2 KM1:T3-FR1:L3 KM2:T1-FR1:L3 KM2:T2-FR1:L2 KM2:T3-FR1:L1 FR1:T1-M1:U FR1:T2-M1:V FR1:T3-M1:W M1:PE-PS1:PE QF1:2-FU1:1 FU1:2-FR1:95 FR1:96-SB1:1 SB1:2-SB2:3 SB2:3-SB3:3 KM1:13-SB2:3 KM1:14-SB2:4 SB2:4-SB3:1 SB3:2-KM2:21 KM2:22-KM1:A1 KM2:13-SB3:3 KM2:14-SB3:4 SB3:4-SB2:1 SB2:2-KM1:21 KM1:22-KM2:A1 KM1:A2-KM2:A2 KM1:A2-PS1:N' },
    mistakes: ['正转反转方向相同：KM2 的三根线没有对调，或对调了两次。', '换向时跳闸：缺少互锁，两只接触器同时吸合造成相间短路。', '反转没有自锁：KM2 的 13-14 没有并联在 SB3 的 3-4 两端。'],
    verify(b) {
      noTripOnPower(b, ['M1'])
      b.push('SB2').run(3)
      const f = b.running('M1') ? Math.sign(b.speed('M1')) : 0
      b.check('SB2 启动并自锁', f !== 0 && !b.tripped.length, b.tripped.length ? b.tripText : `${b.motorInfo('M1')}；${b.coilInfo()}。`, 20)
      b.set('SB1', true).run(0.3)
      const s1 = !b.energized('M1'); b.set('SB1', false).run(5)
      b.push('SB3').run(3)
      const r = b.running('M1') ? Math.sign(b.speed('M1')) : 0
      b.check('SB3 反方向启动并自锁', r !== 0 && r === -f && !b.tripped.length, b.tripped.length ? b.tripText : r === f && r ? '两只按钮的转向相同，KM2 支路没有对调两相。' : `${b.motorInfo('M1')}；${b.coilInfo()}。`, 25)
      b.set('SB1', true).run(0.3)
      b.check('SB1 在两个方向都能停机', f !== 0 && r !== 0 && s1 && !b.energized('M1'), '至少有一个方向按 SB1 后仍然得电，或该方向没有运行过。', 15)
      let bad = ''
      for (const [x, y] of [['SB2', 'SB3'], ['SB3', 'SB2']]) {
        b.fresh().push(x).run(1).push(y).run(1.5).set(x, true).set(y, true).run(1)
        if (b.shorts.length) bad = b.tripText
      }
      b.check('抢按和同时按两只按钮不短路', f !== 0 && !bad, bad ? `操作时发生：${bad}。` : '电动机没有运行过。', 15)
      let weld = ''
      const kms = b.sim.doc.comps.filter(c => c.type === 'contactor').map(c => c.id)
      for (const k of kms) for (const p of ['SB2', 'SB3']) {
        b.fresh(d => { d.comps.find(c => c.id === k)!.fault = 'welded'; d.comps = d.comps.filter(c => c.type !== 'mlock') }).push(p).run(0.6) // 只检验电气互锁，先取下机械联锁件
        if (b.shorts.length) weld = `假设 ${k} 主触点熔焊，再按 ${p}：${b.tripText}`
      }
      b.check('电气互锁有效（触点粘连试验）', f !== 0 && kms.length >= 2 && !weld, weld ? weld + '。请把对方接触器的常闭触点串入线圈回路。' : '需要两只接触器并能正常运行。', 15)
      overload(b, 'M1', () => b.push('SB2').run(0.2))
      shortProtect(b, 'M1:U', 'M1:V', () => b.push('SB2'))
      earthed(b, 'M1')
    },
  },
  {
    id: 'stardelta', no: 6, title: '星三角降压启动', parTime: 1500, reward: { coin: 1300, exp: 450 },
    background: '新到的 7.5kW 水泵一启动，全车间的灯都暗一下。工程师要求先用星形低压启动，转起来后再切换成三角形全压运行。',
    tasks: ['按 SB2 后以星形接法启动，绕组电压约 220V', '延时 2～20 秒后自动切换为三角形，绕组电压 380V', '星形与三角形接触器必须互锁', 'SB1 停止，具备过载保护'],
    principle: ['绕组额定 380V。星形接法时每相只有 220V，启动转矩和线电流都降到三角形直接启动的三分之一。', '主接触器 KM1 给 U1/V1/W1 送电；KM2 把 U2/V2/W2 短接成星点；KM3 把 W2、U2、V2 分别接回 U1、V1、W1 所在相，构成三角形。', '通电延时继电器 KT1 计时到，先断开星形再接通三角形。', 'KM2 与 KM3 同时吸合会三相短路，所以互锁必不可少。'],
    preset: [PS3(), mk('M1', 'motor6', 3, 120, {}, true), btn('SB1', 'btnNC', 1000, 'red'), btn('SB2', 'btnNO', 1090, 'green')],
    parts: { qf3: 1, qf1: 1, fuse: 2, contactor: 3, thermal: 1, timer: 1, relay: 2, terminal: 4 },
    reference: { comps: [mk('QF1', 'qf3', 0, 300, { In: 32 }), mk('FU1', 'fuse', 0, 470), mk('KT1', 'timer', 0, 580, { T: 4 }), mk('KM1', 'contactor', 1, 160), mk('KM2', 'contactor', 1, 360), mk('KM3', 'contactor', 1, 560), mk('FR1', 'thermal', 2, 200, { Iset: 15.4 })], wires: 'PS1:L1-QF1:1 PS1:L2-QF1:3 PS1:L3-QF1:5 QF1:2-KM1:L1 QF1:4-KM1:L2 QF1:6-KM1:L3 KM1:T1-FR1:L1 KM1:T2-FR1:L2 KM1:T3-FR1:L3 FR1:T1-M1:U1 FR1:T2-M1:V1 FR1:T3-M1:W1 M1:PE-PS1:PE FR1:T1-KM3:L1 FR1:T2-KM3:L2 FR1:T3-KM3:L3 KM3:T1-M1:W2 KM3:T2-M1:U2 KM3:T3-M1:V2 M1:W2-KM2:L1 M1:U2-KM2:L2 M1:V2-KM2:L3 KM2:T1-KM2:T2 KM2:T2-KM2:T3 QF1:2-FU1:1 FU1:2-FR1:95 FR1:96-SB1:1 SB1:2-SB2:3 KM1:13-SB2:3 KM1:14-SB2:4 SB2:4-KM1:A1 KM1:A1-KT1:A1 KT1:A1-KT1:15 KT1:16-KM3:21 KM3:22-KM2:A1 KT1:18-KM2:21 KM2:22-KM3:A1 KM1:A2-KM2:A2 KM2:A2-KM3:A2 KM3:A2-KT1:A2 KT1:A2-PS1:N' },
    mistakes: ['切换时跳闸：KM3 的相序接错，或者缺少互锁。', '一直是星形：KT1 的 15-18 没有接到 KM3 线圈回路。', '热继电器启动时动作：整定电流没有调到 15.4A。', '断路器选得太小：7.5kW 电动机额定 15.4A，建议 D25 或 D32。'],
    verify(b) {
      noTripOnPower(b, ['M1'])
      b.push('SB2').run(0.6)
      const y = (b.sim.st.M1?.vw as number[]) ?? [0]
      const star = y.every(v => v > 180 && v < 260)
      b.check('星形启动，绕组电压约 220V', star && !b.tripped.length, b.tripped.length ? b.tripText : b.motorInfo('M1') + '。', 25)
      let t = 0.6
      while (t < 21 && !(b.sim.st.M1?.vw as number[])?.every(v => v > 340)) { b.run(0.2); t += 0.2 }
      const delta = t < 21
      b.run(3)
      b.check('自动切换到三角形并持续运行', star && delta && t >= 1.8 && b.running('M1') && !b.tripped.length, b.tripped.length ? `切换过程中：${b.tripText}。` : !delta ? '20 秒内没有切换到三角形。' + b.motorInfo('M1') + '。' : t < 1.8 ? '切换太早，电动机还没有转起来，延时请设为 2 秒以上。' : b.motorInfo('M1'), 30)
      b.set('SB1', true).run(0.3)
      b.check('SB1 停机', star && delta && !b.energized('M1'), '按下 SB1 后电动机仍得电，或没有正常运行过。', 15)
      let weld = ''
      const kms = b.sim.doc.comps.filter(c => c.type === 'contactor').map(c => c.id)
      for (const k of kms) {
        b.fresh(d => { d.comps.find(c => c.id === k)!.fault = 'welded' }).push('SB2').run(8)
        if (b.shorts.length) weld = `假设 ${k} 主触点熔焊后启动：${b.tripText}`
      }
      b.check('星形与三角形互锁有效', delta && !weld, weld ? weld + '。' : '未完成星三角切换，无法检验。', 15)
      overload(b, 'M1', () => b.push('SB2').run(0.2))
      earthed(b, 'M1')
    },
  },
]

export const LEVELS: Level[] = [...CHAPTER1, ...PLC_LEVELS, ...AUTO_LEVELS, ...ADV_LEVELS, ...NET_LEVELS]

export function verifyLevel(lv: Level, doc: CircuitDoc): CheckItem[] {
  const b = new Bench(doc)
  lv.verify(b)
  return b.items
}
export const presetDoc = (lv: Level): CircuitDoc => {
  if (lv.custom) return structuredClone(lv.custom)
  if (lv.repair) { const d = referenceDoc(lv); lv.prepare?.(d); return d }
  return bareDoc(lv)
}
const bareDoc = (lv: Level): CircuitDoc => {
  const comps = structuredClone(lv.preset)
  for (const c of comps) if (c.type === 'plc') c.program = { ...emptyProgram(), symbols: Object.fromEntries(Object.entries(lv.symbols ?? {}).map(([k, v]) => [k, { name: v, note: '' }])) }
  return withWires({ version: 1, comps, wires: [], ...(lv.bare ? { bare: true } : {}) }, lv.presetWires ?? '')
}
export const referenceDoc = (lv: Level): CircuitDoc => {
  const d = bareDoc(lv)
  d.comps.push(...structuredClone(lv.reference.comps))
  if (lv.reference.program) d.comps.find(c => c.type === 'plc')!.program = parseLadder(lv.reference.program, { ...lv.symbols, ...lv.reference.symbols })
  for (const [id, q] of Object.entries(lv.reference.programs ?? {})) d.comps.find(c => c.id === id)!.program = parseLadder(q.program, q.symbols)
  if (lv.reference.hmi) d.comps.find(c => c.type === 'hmi')!.hmi = structuredClone(lv.reference.hmi)
  return withWires(d, lv.reference.wires)
}
