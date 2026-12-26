import { makeComp as mk } from './docs'
import type { Bench } from './bench'
import type { Level } from './levels'

/* 第二章公共配置：主电路与 PLC 供电已由配电班接好，玩家负责 I/O 接线与编程 */
export const base = () => [mk('PS1', 'power3', 0, 50, {}, true), mk('QF1', 'qf3', 0, 250, {}, true), mk('QF2', 'qf1', 0, 366, {}, true), mk('PLC1', 'plc', 0, 420, {}, true)]
export const baseW = 'PS1:L1-QF1:1 PS1:L2-QF1:3 PS1:L3-QF1:5 QF1:2-QF2:1 QF2:2-PLC1:L PLC1:N-PS1:N PLC1:PE-PS1:PE'
const comW = ' PLC1:0V-PLC1:1M QF2:2-PLC1:1L'
export const sb = (id: string, x: number, color: string) => mk(id, 'btnNO', 1, x, { color }, true)
export const sbW = (...ids: string[]) => ids.map((id, i) => ` ${i ? ids[i - 1] + ':3' : 'PLC1:24V'}-${id}:3`).join('')
const feeder = (n: number, x: number) => [mk('KM' + n, 'contactor', 1, x, {}, true), mk('FR' + n, 'thermal', 2, x + 5, {}, true), mk('M' + n, 'motor3', 3, 60 + (n - 1) * 240, {}, true)]
const feederW = (n: number) => ` QF1:2-KM${n}:L1 QF1:4-KM${n}:L2 QF1:6-KM${n}:L3 KM${n}:T1-FR${n}:L1 KM${n}:T2-FR${n}:L2 KM${n}:T3-FR${n}:L3 FR${n}:T1-M${n}:U FR${n}:T2-M${n}:V FR${n}:T3-M${n}:W M${n}:PE-PS1:PE KM${n}:A2-FR${n}:95 FR${n}:96-PS1:N`

/** 每 0.1 秒采样一次状态，合并为 [状态, 持续秒] 片段，忽略 0.3 秒以下的切换过渡 */
export function timeline(b: Bench, seconds: number, key: () => string) {
  const seg: [string, number][] = []
  for (let i = 0; i < seconds * 10; i++) { b.run(0.1); const k = key(), l = seg[seg.length - 1]; if (l && l[0] === k) l[1] += 0.1; else seg.push([k, 0.1]) }
  const out: [string, number][] = []
  for (const s of seg) { if (s[1] < 0.3) continue; const l = out[out.length - 1]; if (l && l[0] === s[0]) l[1] += s[1]; else out.push([...s]) }
  return out
}
export const near = (a: number, t: number) => Math.abs(a - t) <= 0.6
export const plcInfo = (b: Bench) => { const s = b.sim.st.PLC1; if (!s?.ok) return 'PLC 没有得到电源。'; if (s.err) return '程序有错误，PLC 不能运行，请查看编程界面右侧的检查结果。'; const on = (m: number, p: string) => [...Array(16)].map((_, i) => m >> i & 1 ? `${p}${i >> 3}.${i & 7}` : '').filter(Boolean).join('、') || '无'; return `当前接通的输入：${on(s.I, 'I')}；输出：${on(s.Q, 'Q')}。` }
export function quiet(b: Bench, name: string, busy: () => boolean) { b.fresh().run(1); b.check(name, !b.tripped.length && !busy() && !!b.sim.st.PLC1?.run, b.tripped.length ? b.tripText : !b.sim.st.PLC1?.run ? plcInfo(b) : '没有按启动，设备就动作了。', 10) }

const T3 = (b: Bench) => ['M1', 'M2', 'M3'].map(m => +b.energized(m)).join('')

export const PLC_LEVELS: Level[] = [
  {
    id: 'plclamp', no: 7, title: 'PLC 控制指示灯', parTime: 600, reward: { coin: 700, exp: 260 }, plc: true,
    background: '车间开始改用 PLC。先从最简单的开始：两只按钮、一盏灯，但中间没有一根线直接相连，全靠程序。',
    tasks: ['给 PLC 接好输入公共端、输出公共端，把 SB1、SB2 接到输入点，HL1 接到输出点', '按 SB1 灯亮并保持，按 SB2 灯灭', '输入输出地址由你分配，在“PLC 编程”中编写程序'],
    principle: ['输入回路：24V → 按钮 → I 点，1M 接 0V。按钮闭合时该输入为 1。', '输出回路：1L 接相线，Q 点相当于一个继电器常开触点，程序让 Q 为 1 时 1L 与 Q 接通。', 'PLC 反复循环：读输入、执行程序、写输出。', '启保停：启动触点与输出自身的常开触点并联，再串联停止条件。'],
    preset: [...base(), sb('SB1', 970, 'green'), sb('SB2', 1060, 'red'), mk('HL1', 'lamp', 1, 1180, { color: 'green' }, true)], presetWires: baseW,
    parts: { relay: 1, fuse: 1, terminal: 3 },
    reference: { comps: [], wires: 'PLC1:0V-PLC1:1M PLC1:24V-SB1:3 SB1:3-SB2:3 SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 QF2:2-PLC1:1L PLC1:Q0.0-HL1:X1 HL1:X2-PS1:N', program: '启保停：SB1 点亮并保持，SB2 熄灭 | (I0.0 / Q0.0) !I0.1 = Q0.0', symbols: { 'I0.0': '启动 SB1', 'I0.1': '停止 SB2', 'Q0.0': '灯 HL1' } },
    tips: ['先确认按下 SB1 时，监视表里对应的 I 点变为 1。不变说明输入接线有问题。', '网络 1：放一个常开触点（SB1 的地址），串联一个常闭触点（SB2 的地址），末端放普通线圈（灯的地址）。', '选中 SB1 触点，点“并联支路”，在支路里放灯地址的常开触点，形成自锁。'],
    mistakes: ['输入灯不亮：1M 没有接 0V，或按钮没有接 24V。', '程序监控里 Q 点亮了灯却不亮：1L 没有接相线，或灯的另一端没有回到 N。', '松手就灭：缺少自锁支路。'],
    verify(b) {
      quiet(b, '上电后灯不亮，PLC 正常运行', () => b.lit('HL1'))
      b.push('SB1').run(1); const on = b.lit('HL1')
      b.check('按 SB1 灯亮并保持', on && !b.tripped.length, b.tripped.length ? b.tripText : '松开 SB1 后 1 秒，灯没有亮。' + plcInfo(b), 40)
      b.push('SB2').run(0.5); b.check('按 SB2 灯灭并保持', on && !b.lit('HL1'), on ? '灯没有熄灭。' : '灯没有亮过。', 30)
      b.set('SB1', true).set('SB2', true).run(0.5); b.check('同时按下时停止优先', on && !b.lit('HL1'), on ? '两只按钮同时按下时灯仍亮，停止条件应串联在整条支路上。' : '灯没有亮过。', 10)
    },
  },
  {
    id: 'three', no: 8, title: '三地控制一盏灯', parTime: 700, reward: { coin: 800, exp: 300 }, plc: true,
    background: '长走廊有三个门，每个门口一只按钮。无论在哪个门口，按一下灯就换一次状态。',
    tasks: ['SB1、SB2、SB3 任意一只按下，HL1 状态翻转一次', '按住不放只翻转一次，不能闪烁'],
    principle: ['边沿指令只在信号变化的那一个扫描周期接通，适合“按一下动作一次”。', '翻转逻辑：脉冲来时取反，没有脉冲时保持。灯 = 脉冲且灯灭，或 无脉冲且灯亮。'],
    preset: [...base(), sb('SB1', 960, 'green'), sb('SB2', 1040, 'green'), sb('SB3', 1120, 'green'), mk('HL1', 'lamp', 1, 1230, { color: 'yellow' }, true)], presetWires: baseW + comW + sbW('SB1', 'SB2', 'SB3') + ' HL1:X2-PS1:N',
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 SB3:4-PLC1:I0.2 PLC1:Q0.0-HL1:X1', program: '任一按钮按下产生一个脉冲 | (^I0.0 / ^I0.1 / ^I0.2) = M0.0\n脉冲来时翻转，否则保持 | (M0.0 !Q0.0 / !M0.0 Q0.0) = Q0.0', symbols: { 'I0.0': '门1 SB1', 'I0.1': '门2 SB2', 'I0.2': '门3 SB3', 'M0.0': '翻转脉冲', 'Q0.0': '灯 HL1' } },
    tips: ['网络 1：三个上升沿触点并联，输出到 M0.0，得到只维持一个周期的脉冲。', '网络 2：两条并联支路，“M0.0 常开 + Q0.0 常闭”和“M0.0 常闭 + Q0.0 常开”，输出 Q0.0。'],
    mistakes: ['按住按钮灯乱闪：用了普通触点而不是边沿触点。', '灯亮一瞬间就灭：缺少保持支路。'],
    verify(b) {
      quiet(b, '上电后灯不亮，PLC 正常运行', () => b.lit('HL1'))
      let want = false, bad = ''
      for (const s of ['SB1', 'SB2', 'SB3', 'SB1', 'SB3', 'SB2']) { b.push(s).run(0.3); want = !want; if (b.lit('HL1') !== want && !bad) bad = `按下 ${s} 后灯应${want ? '亮' : '灭'}，实际相反。${plcInfo(b)}` }
      b.check('任意按钮都能翻转灯的状态', !bad, bad, 50)
      const before = b.lit('HL1'); b.set('SB2', true).run(2.3); let flick = false; const now = b.lit('HL1'); for (let i = 0; i < 20; i++) { b.run(0.05); if (b.lit('HL1') !== now) flick = true } b.set('SB2', false).run(0.3)
      b.check('按住不放只翻转一次', !bad && now !== before && !flick && b.lit('HL1') === now, '长按 SB2 期间或松开后，灯的状态又发生了变化。', 30)
    },
  },
  {
    id: 'sequence', no: 9, title: '电动机顺序启动', parTime: 900, reward: { coin: 1000, exp: 380 }, plc: true,
    background: '三级输送机必须从最后一级开始依次启动，否则物料会堆在接口处。',
    tasks: ['按 SB1 后 M1 立即启动', 'M1 启动 5 秒后 M2 启动，再过 5 秒 M3 启动', '按 SB2 全部停止'],
    principle: ['TON 接通延时：输入一直接通，到设定时间后输出才接通。', '用前一个定时器的触点驱动后一个定时器，就能把动作串起来。', '主电路每台电动机都有自己的热继电器，它的常闭触点串在接触器线圈回路里，不依赖程序也能保护。'],
    preset: [...base(), sb('SB1', 980, 'green'), sb('SB2', 1080, 'red'), ...feeder(1, 120), ...feeder(2, 340), ...feeder(3, 560)], presetWires: baseW + comW + sbW('SB1', 'SB2') + feederW(1) + feederW(2) + feederW(3),
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:Q0.0-KM1:A1 PLC1:Q0.1-KM2:A1 PLC1:Q0.2-KM3:A1', program: '运行标志，同时启动 M1 | (I0.0 / M0.0) !I0.1 = M0.0 Q0.0\n5 秒后启动 M2 | M0.0 [TON T0 5s] = Q0.1\n再过 5 秒启动 M3 | T0 [TON T1 5s] = Q0.2', symbols: { 'I0.0': '启动 SB1', 'I0.1': '停止 SB2', 'M0.0': '运行标志', 'Q0.0': '电机1 KM1', 'Q0.1': '电机2 KM2', 'Q0.2': '电机3 KM3' } },
    tips: ['用一个 M 位作“运行标志”，做成启保停，再由它驱动 M1。', '网络 2：运行标志常开触点串联 TON（T0，5s），末端是 KM2 的输出。', '网络 3：T0 的常开触点串联 TON（T1，5s），末端是 KM3 的输出。'],
    mistakes: ['三台同时启动：输出没有放在定时器之后。', '停止后定时器没有清零：定时器输入必须受运行标志控制。'],
    verify(b) {
      quiet(b, '上电后电动机不启动，PLC 正常运行', () => T3(b) !== '000')
      b.push('SB1', 0.2); const t = timeline(b, 13, () => T3(b)), ok = t[0]?.[0] === '100' && t[1]?.[0] === '110' && t[2]?.[0] === '111'
      b.check('按 M1、M2、M3 的顺序启动', ok && !b.tripped.length, b.tripped.length ? b.tripText : `实际过程：${t.map(([k, s]) => `${name3(k)} ${s.toFixed(1)}s`).join(' → ')}。${plcInfo(b)}`, 40)
      b.check('两次间隔均为 5 秒', ok && near(t[0][1], 5) && near(t[1][1], 5), ok ? `实际间隔 ${t[0][1].toFixed(1)} 秒和 ${t[1][1].toFixed(1)} 秒。` : '启动顺序不正确，无法检验间隔。', 25)
      b.push('SB2', 0.2).run(0.2); b.check('按 SB2 全部停止且不再启动', ok && T3(b) === '000' && T3(b.run(7)) === '000', '停止后仍有电动机得电，或没有完整启动过。', 25)
    },
  },
  {
    id: 'cycle', no: 10, title: '三台电机循环控制', parTime: 1000, reward: { coin: 1300, exp: 480 }, plc: true,
    background: '重点实验一。搅拌站的三台电机需要交替工作：主搅拌 10 秒，两台卸料机 20 秒，不断循环。',
    tasks: ['按下 SB1 启动：电机 1 运行 10 秒后停止', '电机 2 与电机 3 同时运行 20 秒后停止', '电机 1 重新运行 10 秒，如此不断循环', '按下 SB2 后所有电机立即停止'],
    principle: ['两个 TON 首尾相接：T0 计 10 秒，T0 到时后 T1 计 20 秒，T1 到时用常闭触点把 T0 清零，重新开始。', 'T0 没到时是第一阶段，T0 到时后是第二阶段，用 T0 的常闭和常开触点区分。', '运行标志断开时，两个定时器都清零，再次启动总是从电机 1 开始。'],
    preset: [...base(), sb('SB1', 980, 'green'), sb('SB2', 1080, 'red'), ...feeder(1, 120), ...feeder(2, 340), ...feeder(3, 560)], presetWires: baseW + comW + sbW('SB1', 'SB2') + feederW(1) + feederW(2) + feederW(3),
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:Q0.0-KM1:A1 PLC1:Q0.1-KM2:A1 PLC1:Q0.2-KM3:A1', program: '运行标志 | (I0.0 / M0.0) !I0.1 = M0.0\n第一阶段计时 10 秒，T1 到时后重新开始 | M0.0 !T1 [TON T0 10s]\n第二阶段计时 20 秒 | T0 [TON T1 20s]\n第一阶段：电机 1 | M0.0 !T0 = Q0.0\n第二阶段：电机 2 与电机 3 | M0.0 T0 = Q0.1 Q0.2', symbols: { 'I0.0': '启动 SB1', 'I0.1': '停止 SB2', 'M0.0': '运行标志', 'Q0.0': '电机1 KM1', 'Q0.1': '电机2 KM2', 'Q0.2': '电机3 KM3', T0: '电机1 时间', T1: '电机2、3 时间' } },
    tips: ['先做运行标志 M0.0 的启保停。', '网络 2：M0.0 常开、T1 常闭、TON T0 10s。网络 3：T0 常开、TON T1 20s。', '网络 4：M0.0 常开、T0 常闭 → 电机 1。网络 5：M0.0 常开、T0 常开 → 电机 2 和电机 3（同一网络可放两个线圈）。'],
    mistakes: ['只循环一次就停：T1 没有用来清零 T0。', '停止后再启动，从中间阶段开始：定时器没有随运行标志清零。'],
    verify(b) {
      quiet(b, '上电后电动机不启动，PLC 正常运行', () => T3(b) !== '000')
      b.push('SB1', 0.2); const t = timeline(b, 43, () => T3(b)), txt = `实际过程：${t.map(([k, s]) => `${name3(k)} ${s.toFixed(1)}s`).join(' → ')}。`
      const a = t[0]?.[0] === '100' && near(t[0][1], 10), c = t[1]?.[0] === '011' && near(t[1][1], 20)
      b.check('电机 1 先单独运行 10 秒', a && !b.tripped.length, b.tripped.length ? b.tripText : txt + plcInfo(b), 25)
      b.check('电机 2、3 同时运行 20 秒', a && c, txt, 25)
      const d = a && c && t[2]?.[0] === '100' && near(t[2][1], 10) && t[3]?.[0] === '011'
      b.check('自动进入下一循环', d, txt, 20)
      b.push('SB2', 0.2).run(0.2); const s2 = T3(b) === '000' && T3(b.run(3)) === '000'
      b.fresh().push('SB1', 0.2).run(3).push('SB2', 0.2).run(0.2); const s1 = T3(b) === '000'
      b.check('任何阶段按 SB2 都立即全停', a && s1 && s2, '停止后仍有电动机得电，或电动机没有运行过。', 15)
      b.push('SB1', 0.2).run(1); b.check('重新启动从电机 1 开始', a && s1 && T3(b) === '100', '再次启动时没有从电机 1 开始。', 5)
    },
  },
  {
    id: 'traffic', no: 11, title: '交通信号灯', parTime: 1200, reward: { coin: 1300, exp: 520 }, plc: true,
    background: '厂区十字路口车多路窄，要装一套红绿灯。两个方向绝不能同时放行。',
    tasks: ['按 SB1 启动，按 SB2 全部熄灭', '一个方向绿灯 10 秒、黄灯 3 秒，此时另一方向红灯亮 13 秒', '然后两个方向交换，不断循环', 'HL1/HL2/HL3 为南北红/黄/绿，HL4/HL5/HL6 为东西红/黄/绿'],
    principle: ['整个周期 26 秒，只用一个定时器，再用比较指令判断当前处于哪一段。', 'T0.ET 是定时器当前值，单位毫秒：小于 10000 为第一段，10000 到 13000 为第二段。'],
    preset: [...base(), sb('SB1', 960, 'green'), sb('SB2', 1040, 'red'), ...[['HL1', 'red', 0, 960], ['HL2', 'yellow', 0, 1040], ['HL3', 'green', 0, 1120], ['HL4', 'red', 2, 960], ['HL5', 'yellow', 2, 1040], ['HL6', 'green', 2, 1120]].map(([i, c, r, x]) => mk(i as string, 'lamp', r as number, x as number, { color: c as string }, true))],
    presetWires: baseW + comW + sbW('SB1', 'SB2') + ' HL1:X2-PS1:N HL1:X2-HL2:X2 HL2:X2-HL3:X2 HL3:X2-HL4:X2 HL4:X2-HL5:X2 HL5:X2-HL6:X2',
    parts: { relay: 2, terminal: 4 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:Q0.0-HL1:X1 PLC1:Q0.1-HL2:X1 PLC1:Q0.2-HL3:X1 PLC1:Q0.3-HL4:X1 PLC1:Q0.4-HL5:X1 PLC1:Q0.5-HL6:X1', program: '运行标志 | (I0.0 / M0.0) !I0.1 = M0.0\n26 秒循环计时 | M0.0 !T0 [TON T0 26s]\n东西绿 0-10 秒 | M0.0 [T0.ET < 10000] = Q0.5\n东西黄 10-13 秒 | M0.0 [T0.ET >= 10000] [T0.ET < 13000] = Q0.4\n南北红 0-13 秒 | M0.0 [T0.ET < 13000] = Q0.0\n南北绿 13-23 秒 | M0.0 [T0.ET >= 13000] [T0.ET < 23000] = Q0.2\n南北黄 23-26 秒 | M0.0 [T0.ET >= 23000] = Q0.1\n东西红 13-26 秒 | M0.0 [T0.ET >= 13000] = Q0.3', symbols: { 'I0.0': '启动', 'I0.1': '停止', 'M0.0': '运行标志', 'Q0.0': '南北红', 'Q0.1': '南北黄', 'Q0.2': '南北绿', 'Q0.3': '东西红', 'Q0.4': '东西黄', 'Q0.5': '东西绿' } },
    tips: ['运行标志常开触点、T0 常闭触点串联 TON T0 26s，就是一个自动循环的时钟。', '每盏灯一个网络：运行标志加上一到两个比较指令，例如 T0.ET >= 10000 与 T0.ET < 13000。'],
    mistakes: ['两边同时绿灯：时间段划分重叠。', '比较总不成立：T0.ET 的单位是毫秒，10 秒要写 10000。'],
    verify(b) {
      const k = () => ['HL1', 'HL2', 'HL3', 'HL4', 'HL5', 'HL6'].map(h => +b.lit(h)).join('')
      const nm: Record<string, string> = { '100001': '南北红+东西绿', '100010': '南北红+东西黄', '001100': '南北绿+东西红', '010100': '南北黄+东西红' }
      quiet(b, '上电后灯全灭，PLC 正常运行', () => k() !== '000000')
      b.push('SB1', 0.2); const t = timeline(b, 40, k), txt = `实际过程：${t.map(([q, s]) => `${nm[q] ?? '异常组合 ' + q} ${s.toFixed(1)}s`).join(' → ')}。`
      const A = ['100001', '100010', '001100', '010100'], off = A.indexOf(t[0]?.[0] ?? '')
      const okSeq = (off === 0 || off === 2) && t.slice(0, 5).every(([q], i) => q === A[(off + i) % 4]) && t.length >= 5
      b.check('不会出现两个方向同时放行', t.length > 1 && t.every(([q]) => !((q[1] === '1' || q[2] === '1') && (q[4] === '1' || q[5] === '1'))), txt + plcInfo(b), 25)
      b.check('四个阶段顺序正确并循环', okSeq && !b.tripped.length, b.tripped.length ? b.tripText : txt, 30)
      b.check('绿灯 10 秒，黄灯 3 秒', okSeq && [10, 3, 10, 3].every((s, i) => near(t[i][1], s)), txt, 25)
      b.push('SB2', 0.2).run(0.4); b.check('按 SB2 全部熄灭', okSeq && k() === '000000', '按停止后仍有灯亮，或没有正常运行过。', 10)
    },
  },
  {
    id: 'carwash', no: 12, title: '自动洗车设备', parTime: 1300, reward: { coin: 1600, exp: 620 }, plc: true,
    background: '厂里的物流车每天都要冲洗。车一停到位，设备应当自己走完全套流程。',
    tasks: ['BG1 检测到车后自动开始：喷水 5 秒、刷洗 8 秒、再喷水 5 秒、吹干 6 秒', '完成后 HL1 亮，直到车开走', '喷水为电磁阀 YV1，刷洗为 M1，吹干为 M2', '按 SB2 立即全停，车没有离开前不会自行重启'],
    principle: ['顺序控制：每个定时器的完成触点启动下一个。', '同一个输出在多个阶段都要动作时，把条件并联到同一个网络，不要写两个线圈。', 'YV1 是直流 24V，KM 是交流 220V，电压不同的负载必须接在不同的输出公共端：1L 接 220V，2L 接 24V。', '三线 PNP 传感器：棕接 24V，蓝接 0V，黑接输入点。'],
    preset: [...base(), sb('SB2', 980, 'red'), mk('HL1', 'lamp', 1, 1080, { color: 'green' }, true), ...feeder(1, 160), ...feeder(2, 400), mk('BG1', 'photo', 3, 560, {}, true), mk('YV1', 'valve', 3, 700, {}, true)],
    presetWires: baseW + comW + sbW('SB2') + feederW(1) + feederW(2) + ' HL1:X2-PS1:N BG1:BN-PLC1:24V BG1:BU-PLC1:0V YV1:2-PLC1:0V PLC1:2L-PLC1:24V',
    parts: { relay: 2, terminal: 4 },
    reference: { comps: [], wires: 'BG1:BK-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:Q0.0-KM1:A1 PLC1:Q0.1-KM2:A1 PLC1:Q0.2-HL1:X1 PLC1:Q1.0-YV1:1', program: '车到位的瞬间开始流程 | ^I0.0 = S:M0.0\n按停止或车离开时结束 | (I0.1 / !I0.0) = R:M0.0\n喷水 5 秒 | M0.0 [TON T0 5s]\n刷洗 8 秒 | T0 [TON T1 8s]\n冲洗 5 秒 | T1 [TON T2 5s]\n吹干 6 秒 | T2 [TON T3 6s]\n喷水阀：第一次喷水或第二次冲洗 | (M0.0 !T0 / T1 !T2) = Q1.0\n刷洗电机 | T0 !T1 = Q0.0\n吹干风机 | T2 !T3 = Q0.1\n完成指示 | T3 = Q0.2', symbols: { 'I0.0': '车到位 BG1', 'I0.1': '停止 SB2', 'M0.0': '流程运行', 'Q0.0': '刷洗 KM1', 'Q0.1': '吹干 KM2', 'Q0.2': '完成灯', 'Q1.0': '喷水 YV1' } },
    tips: ['用上升沿触点检测车到位，置位运行标志；停止或车离开时复位。', '四个 TON 依次串接：运行标志→T0(5s)→T1(8s)→T2(5s)→T3(6s)。', '喷水阀网络有两条并联支路：运行标志且 T0 未到，或 T1 已到且 T2 未到。'],
    mistakes: ['第一次喷水不动作：YV1 写了两个普通线圈，后面的把前面的覆盖了。', 'YV1 烧毁：把 24V 电磁阀接到了 1L 供电的 Q0 组。', '按停止后松手又开始：用了到位信号的电平而不是上升沿来启动。'],
    verify(b) {
      const k = () => [+!!b.sim.st.YV1?.on, +b.energized('M1'), +b.energized('M2'), +b.lit('HL1')].join(''), nm: Record<string, string> = { '1000': '喷水', '0100': '刷洗', '0010': '吹干', '0001': '完成灯亮', '0000': '全停' }
      quiet(b, '没有车时设备不动作，PLC 正常运行', () => k() !== '0000')
      b.set('BG1', true); const t = timeline(b, 28, k).filter((s, i) => i || s[0] !== '0000'), txt = `实际过程：${t.map(([q, s]) => `${nm[q] ?? '同时动作 ' + q} ${s.toFixed(1)}s`).join(' → ')}。`
      const seq = ['1000', '0100', '1000', '0010', '0001'], ok = t.length === 5 && t.every(([q], i) => q === seq[i])
      b.check('四道工序顺序正确，完成灯亮', ok && !b.tripped.length, b.tripped.length ? b.tripText : txt + plcInfo(b), 40)
      b.check('工序时间 5、8、5、6 秒', ok && [5, 8, 5, 6].every((s, i) => near(t[i][1], s)), txt, 20)
      b.set('BG1', false).run(1); const off = k() === '0000'; b.set('BG1', true).run(2); b.check('车离开后复位，下一辆车重新开始', ok && off && k() === '1000', off ? '第二辆车到位后没有从喷水开始。' : '车离开后完成灯没有熄灭。', 15)
      b.fresh().set('BG1', true).run(7).push('SB2', 0.3).run(0.3); const s = k() === '0000'; b.run(3); b.check('按 SB2 立即全停，且不会自行重启', ok && s && k() === '0000', s ? '松开停止按钮后设备又自行启动。' : '按停止后仍有设备动作。', 15)
    },
  },
]
function name3(k: string) { return k === '000' ? '全停' : [...k].map((c, i) => c === '1' ? '电机' + (i + 1) : '').filter(Boolean).join('+') + ' 运行' }
