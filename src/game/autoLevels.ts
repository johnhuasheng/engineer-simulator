import type { HmiItem, HmiProject } from '../engine/hmi'
import type { DeviceState } from '../engine/types'
import type { Bench } from './bench'
import { makeComp as mk } from './docs'
import type { Level } from './levels'
import { base, baseW, near, plcInfo, quiet, sb, sbW, timeline } from './plcLevels'

/* 第三章公共配置：输出统一用 DC24V，触摸屏已供电，电动机主电路已接好 */
const comW = ' PLC1:0V-PLC1:1M PLC1:24V-PLC1:1L'
const hmiW = ' PLC1:24V-HMI1:24V PLC1:0V-HMI1:0V'
const hmi = (h?: HmiProject) => { const c = mk('HMI1', 'hmi', 0, 945, {}, true); c.hmi = h ?? { items: [] }; return c }
const drive = () => [mk('KM1', 'contactor', 1, 120, { coil: 'DC24' }, true), mk('FR1', 'thermal', 2, 125, {}, true), mk('M1', 'motor3', 3, 60, { load: 0.4, J: 0.3 }, true)]
const driveW = ' QF1:2-KM1:L1 QF1:4-KM1:L2 QF1:6-KM1:L3 KM1:T1-FR1:L1 KM1:T2-FR1:L2 KM1:T3-FR1:L3 FR1:T1-M1:U FR1:T2-M1:V FR1:T3-M1:W M1:PE-PS1:PE KM1:A2-FR1:95 FR1:96-PLC1:0V'
const lamp = (id: string, row: number, x: number, color: string) => mk(id, 'lamp', row, x, { color, U: 'DC24' }, true)
const it = (id: string, t: HmiItem['t'], x: number, y: number, w: number, h: number, label: string, a: string, p: Partial<HmiItem> = {}): HmiItem => ({ id, t, x, y, w, h, label, a, ...p })
const S = (b: Bench, id: string): DeviceState => b.sim.st[id] ?? {}
const why = (b: Bench, t: string) => b.tripped.length ? b.tripText : t + plcInfo(b)

export const ARM_VARS: Record<string, string> = {
  'M10.0': '启动', 'M10.1': '停止', 'M10.2': '复位', 'M10.3': '下一步', 'M11.0': '自动模式', 'M11.1': '单步模式',
  'M12.0': '手动下降', 'M12.1': '手动上升', 'M12.2': '手动左移', 'M12.3': '手动右移', 'M12.4': '手动夹紧', 'M12.5': '手动松开',
  'M13.0': '运行中', 'M13.1': '在原点', 'M13.2': '故障报警', MW30: '步号', MW32: '搬运件数',
}
const armHmi: HmiProject = { items: [
  it('t', 'text', 20, 14, 330, 40, '机械手搬运控制', ''),
  it('l1', 'lamp', 400, 10, 90, 78, '运行', 'M13.0', { color: 'green' }), it('l2', 'lamp', 500, 10, 90, 78, '原点', 'M13.1', { color: 'blue' }), it('l3', 'lamp', 600, 10, 90, 78, '报警', 'M13.2', { color: 'red' }),
  it('auto', 'btn', 20, 70, 150, 56, '自动', 'M11.0', { mode: 'toggle', color: 'grey' }), it('single', 'btn', 190, 70, 150, 56, '单步', 'M11.1', { mode: 'toggle', color: 'grey' }),
  it('start', 'btn', 20, 146, 150, 66, '启动', 'M10.0', { mode: 'hold', color: 'green' }), it('stop', 'btn', 190, 146, 150, 66, '停止', 'M10.1', { mode: 'hold', color: 'red' }),
  it('reset', 'btn', 20, 226, 150, 66, '复位回原点', 'M10.2', { mode: 'hold', color: 'blue' }), it('next', 'btn', 190, 226, 150, 66, '下一步', 'M10.3', { mode: 'hold', color: 'yellow' }),
  it('t2', 'text', 390, 100, 200, 30, '手动操作', ''),
  it('up', 'btn', 510, 136, 120, 52, '上升', 'M12.1', { mode: 'hold', color: 'grey' }), it('left', 'btn', 380, 196, 120, 52, '左移', 'M12.2', { mode: 'hold', color: 'grey' }), it('right', 'btn', 640, 196, 120, 52, '右移', 'M12.3', { mode: 'hold', color: 'grey' }), it('down', 'btn', 510, 256, 120, 52, '下降', 'M12.0', { mode: 'hold', color: 'grey' }),
  it('grip', 'btn', 380, 256, 120, 52, '夹紧', 'M12.4', { mode: 'hold', color: 'grey' }), it('open', 'btn', 640, 256, 120, 52, '松开', 'M12.5', { mode: 'hold', color: 'grey' }),
  it('n', 'num', 20, 312, 150, 66, '搬运件数', 'MW32', { unit: '件' }), it('s', 'num', 190, 312, 150, 66, '当前步号', 'MW30'),
  it('al', 'alarm', 380, 326, 400, 134, '报警记录', '', { alarms: [{ a: 'M13.2', msg: '动作超时或急停' }] }),
] }
const armProgram = `动作允许：连续运行，或单步模式下按过“下一步” | M13.0 (!M11.1 / M21.1) = M21.2
原点条件：上限、左限、气爪松开 | I0.0 I0.2 !M15.0 = M13.1
启动：自动模式，在原点或从中断处继续 | ^M10.0 M11.0 I0.6 !M13.2 ([MW30 == 0] M13.1 / [MW30 > 0] [MW30 < 9]) = S:M13.0
停止条件 | (M10.1 / !I0.6 / M13.2 / !M11.0 !M14.0) = R:M13.0 R:M14.0
复位：清报警并开始回原点 | ^M10.2 I0.6 !M13.0 [MOVE 20 MW30] = R:M13.2 S:M14.0
单步：每按一次允许走一步 | ^M10.3 M13.0 = S:M21.1
第8步 左移到位，回到等待 | M21.2 [MW30 == 8] I0.2 [MOVE 0 MW30] = R:M21.1 R:M21.2
第7步 上升到位 | M21.2 [MW30 == 7] I0.0 [MOVE 8 MW30] = R:M21.1 R:M21.2
第6步 松开半秒，件数加一 | M21.2 [MW30 == 6] [TON T1 500ms] [MOVE 7 MW30] [ADD MW32 1 MW32] = R:M21.1 R:M21.2
第5步 下降到位 | M21.2 [MW30 == 5] I0.1 [MOVE 6 MW30] = R:M21.1 R:M21.2
第4步 右移到位 | M21.2 [MW30 == 4] I0.3 [MOVE 5 MW30] = R:M21.1 R:M21.2
第3步 上升到位 | M21.2 [MW30 == 3] I0.0 [MOVE 4 MW30] = R:M21.1 R:M21.2
第2步 夹紧到位 | M21.2 [MW30 == 2] I0.4 [MOVE 3 MW30] = R:M21.1 R:M21.2
第1步 下降到位 | M21.2 [MW30 == 1] I0.1 [MOVE 2 MW30] = R:M21.1 R:M21.2
第0步 等待来料 | M21.2 [MW30 == 0] I0.5 M13.1 [MOVE 1 MW30]
回原点5 上升完成 | M14.0 [MW30 == 24] I0.0 [MOVE 0 MW30] = R:M14.0
回原点4 放回工件 | M14.0 [MW30 == 23] [TON T2 500ms] [MOVE 24 MW30]
回原点3 下降到位 | M14.0 [MW30 == 22] I0.1 [MOVE 23 MW30]
回原点2 左移到位，有工件则放回取料位 | M14.0 [MW30 == 21] I0.2 M15.0 [MOVE 22 MW30]
回原点2 左移到位，无工件则完成 | M14.0 [MW30 == 21] I0.2 !M15.0 [MOVE 0 MW30] = R:M14.0
回原点1 上升到位 | M14.0 [MW30 == 20] I0.0 [MOVE 21 MW30]
手动动过之后必须先复位 | !M11.0 !M14.0 (M12.0 / M12.1 / M12.2 / M12.3 / M12.4 / M12.5) [MOVE 99 MW30]
夹紧记忆 | (M21.2 [MW30 == 2] / !M11.0 !M14.0 M12.4) = S:M15.0
松开 | (M21.2 [MW30 == 6] / M14.0 [MW30 == 23] / !M11.0 !M14.0 M12.5) = R:M15.0
下降阀 | (M21.2 ([MW30 == 1] / [MW30 == 5]) / M14.0 [MW30 == 22] / !M11.0 !M14.0 M12.0 (I0.2 / I0.3)) !I0.1 !M13.2 I0.6 = Q0.0
上升阀 | (M21.2 ([MW30 == 3] / [MW30 == 7]) / M14.0 ([MW30 == 20] / [MW30 == 24]) / !M11.0 !M14.0 M12.1) !I0.0 !Q0.0 !M13.2 I0.6 = Q0.1
右移阀：必须在上限 | (M21.2 [MW30 == 4] / !M11.0 !M14.0 M12.3) I0.0 !I0.3 !M13.2 I0.6 = Q0.2
左移阀：必须在上限 | (M21.2 [MW30 == 8] / M14.0 [MW30 == 21] / !M11.0 !M14.0 M12.2) I0.0 !I0.2 !Q0.2 !M13.2 I0.6 = Q0.3
夹紧阀：停止和报警时保持，防止掉件 | M15.0 = Q0.4
换步瞬间 | [MW30 <> MW34] = M21.3
记住本步号 | [MOVE MW30 MW34]
一步超过 5 秒报警 | (M21.2 [MW30 > 0] / M14.0) !M21.3 [TON T0 5s] = S:M13.2
急停报警 | !I0.6 [TON T3 100ms] = S:M13.2
报警灯 | M13.2 = Q0.5`

export const AUTO_LEVELS: Level[] = [
  {
    id: 'count', no: 13, title: '传送带物料计数', parTime: 1000, reward: { coin: 1700, exp: 660 }, plc: true,
    background: '包装车间的工人总是数错箱。你来装一套自动计数装置，并在触摸屏上显示产量。',
    tasks: ['按 SB1 启动传送带，按 SB2 停止', '每落入料箱 5 件，传送带停 4 秒等工人换箱，HL1 亮，然后自动继续', '在触摸屏上放一个数字显示框，显示累计件数'],
    principle: ['光电传感器每来一件给一个脉冲，用上升沿计数，避免一件被数多次。', 'CTU 计数器数到 5 后输出接通，用它停带并启动换箱定时器，定时器到时再把计数器清零。', '累计件数用 ADD 指令加到 MW20。触摸屏控件绑定 MW20，就能显示它的值。', '从本章起输出统一用 24V，接触器线圈为 DC24V，1L 接 PLC 自带的 24V。'],
    preset: [...base(), hmi(), ...drive(), sb('SB1', 960, 'green'), sb('SB2', 1050, 'red'), lamp('HL1', 1, 1140, 'yellow'), mk('CV1', 'conveyor', 3, 300, {}, true)], presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2') + driveW + ' HL1:X2-PLC1:0V',
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:24V-CV1:24V PLC1:0V-CV1:0V CV1:S1-PLC1:I0.2 PLC1:Q0.0-KM1:A1 PLC1:Q0.1-HL1:X1',
      program: '运行标志 | (I0.0 / M0.0) !I0.1 = M0.0\n累计件数 | ^I0.2 [ADD MW20 1 MW20]\n每箱 5 件 | I0.2 [CTU C0 5 T0]\n换箱 4 秒 | C0 [TON T0 4s]\n传送带 | M0.0 !C0 = Q0.0\n换箱提示灯 | C0 = Q0.1\n箱内件数 | [MOVE C0.CV MW22]',
      symbols: { 'I0.0': '启动', 'I0.1': '停止', 'I0.2': '落料光电', 'Q0.0': '传送带', 'Q0.1': '换箱灯', MW20: '累计件数', MW22: '箱内件数' },
      hmi: { items: [it('t', 'text', 40, 30, 400, 44, '包装线产量', ''), it('n', 'num', 40, 110, 320, 110, '累计件数', 'MW20', { unit: '件' }), it('b', 'bar', 40, 250, 320, 70, '箱内件数', 'MW22', { min: 0, max: 5, unit: '件' }), it('v', 'belt', 430, 110, 320, 110, '传送带', 'Q0.0'), it('l', 'lamp', 530, 250, 120, 110, '请换箱', 'Q0.1', { color: 'yellow' })] } },
    tips: ['CTU 的 R 填换箱定时器 T0：时间到，计数清零，C0 断开，传送带自动继续。', '停带条件写成“运行标志 常开 + C0 常闭 → 传送带”。', '累计件数另起一个网络：光电上升沿 + ADD，IN1=MW20，IN2=1，OUT=MW20。', '到“触摸屏”页面放一个数字显示框，绑定 MW20，再到“现场”页面观察。'],
    mistakes: ['一件被数了很多次：ADD 前面用了普通常开触点，应改成上升沿。', '停带后再也不走：计数器没有清零。', '触摸屏显示“没有通信”：PLC 没有得电，或触摸屏没有 24V。'],
    verify(b) {
      quiet(b, '上电后传送带不动作', () => b.energized('M1'))
      b.push('SB1'); let stop = 0; const pause: number[] = [], lampOk: boolean[] = []
      for (let i = 0; i < 520; i++) { b.run(0.1); if (b.energized('M1') || !S(b, 'CV1').n) { if (stop > 0.3) pause.push(stop); stop = 0 } else { stop += 0.1; if (near(stop, 2)) lampOk.push(b.lit('HL1')) } }
      const c = S(b, 'CV1'), carts: number[] = c.cartons ?? [], ok = carts.length >= 3 && carts.every(n => n === 5)
      b.check('每箱正好 5 件', ok && !b.tripped.length, why(b, carts.length ? `实际各箱件数：${carts.join('、')}。` : `52 秒内没有完成一次换箱，共落料 ${c.n} 件。`), 30)
      b.check('换箱停带 4 秒后自动继续', ok && pause.length >= 3 && pause.every(p => near(p, 4)), pause.length ? `实际停带时间：${pause.map(p => p.toFixed(1) + 's').join('、')}。` : '没有检测到停带后继续运行。', 20)
      b.check('换箱时 HL1 亮，运行时灭', lampOk.length > 0 && lampOk.every(Boolean) && ok && (() => { while (!b.energized('M1') && b.sim.t < 80) b.run(0.1); return !b.lit('HL1') })(), '停带换箱时 HL1 没有亮，或运行时没有熄灭。', 10)
      b.push('SB2').run(1.5); const n = S(b, 'CV1').n
      b.check('触摸屏显示的累计件数正确', ok && b.shown('num').includes(n), b.hmiInfo || (b.shown('num').length ? `实际落料 ${n} 件，数字显示框显示 ${b.shown('num').join('、')}。` : '触摸屏上没有数字显示框。'), 20)
      b.run(6); b.check('按 SB2 停止且不自行启动', ok && !b.energized('M1') && S(b, 'CV1').n === n, '停止后传送带仍在运行，或没有正常运行过。', 10)
    },
  },
  {
    id: 'cylinder', no: 14, title: '气缸往复运动', parTime: 900, reward: { coin: 1500, exp: 600 }, plc: true,
    background: '冲压工位需要一只气缸反复推压工件。先把单缸的往复控制做可靠。',
    tasks: ['按 SB1 后气缸伸出，到位后停 2 秒再缩回', '缩回到位后停 1 秒，开始下一次', '往复 5 次后自动停止，HL1 亮；再按 SB1 重新开始', '任何时候按 SB2，气缸立即缩回并停止，HL1 不亮'],
    principle: ['二位五通单电控阀：线圈得电伸出，失电由弹簧复位而缩回。所以“伸出”要保持，“缩回”只需断电。', '气缸两端的磁性开关告诉 PLC 活塞是否到位。S1（1-2）为缩回到位，S2（3-4）为伸出到位。', '靠到位信号换向，比只靠时间更可靠：气压低时动作变慢也不会出错。'],
    preset: [...base(), sb('SB1', 960, 'green'), sb('SB2', 1050, 'red'), lamp('HL1', 1, 1140, 'green'), mk('YV1', 'valve', 3, 100, {}, true), mk('CY1', 'cylinder', 3, 300, { valve: 'YV1' }, true)], presetWires: baseW + comW + sbW('SB1', 'SB2') + ' HL1:X2-PLC1:0V YV1:2-PLC1:0V',
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:24V-CY1:1 CY1:1-CY1:3 CY1:2-PLC1:I0.2 CY1:4-PLC1:I0.3 PLC1:Q0.0-YV1:1 PLC1:Q0.1-HL1:X1',
      program: '运行标志，满 5 次自动断开 | (I0.0 / M0.0) !I0.1 !C0 = M0.0\n缩回到位等 1 秒后伸出 | M0.0 I0.2 !M0.1 [TON T0 1s] = S:M0.1\n伸出到位等 2 秒后缩回 | I0.3 [TON T1 2s] = R:M0.1\n停止时立即缩回 | !M0.0 = R:M0.1\n电磁阀 | M0.1 = Q0.0\n缩回到位计一次，按启动清零 | M0.0 ^I0.2 [CTU C0 5 I0.0]\n完成灯 | C0 = Q0.1', symbols: { 'I0.0': '启动', 'I0.1': '停止', 'I0.2': '缩回到位', 'I0.3': '伸出到位', 'M0.0': '运行', 'M0.1': '伸出记忆', 'Q0.0': '电磁阀', 'Q0.1': '完成灯' } },
    tips: ['用一个 M 位记住“应当伸出”：缩回到位延时后置位，伸出到位延时后复位，再用它驱动电磁阀。', '计数器数“缩回到位”的上升沿，数到 5 时用常闭触点断开运行标志。', '计数器的复位地址填启动按钮，再次启动时从零计数。'],
    mistakes: ['气缸只伸出一点又缩回：电磁阀没有保持，离开 S1 后条件就断了。', '上电就数了一次：没有串联运行标志。'],
    verify(b) {
      const pos = () => S(b, 'CY1').pos ?? 0, k = () => pos() > 0.97 ? '伸' : pos() < 0.03 ? '缩' : '动'
      quiet(b, '上电后气缸不动作', () => pos() > 0.01 || b.lit('HL1'))
      b.push('SB1', 0.2); const t = timeline(b, 40, k), n = t.filter(q => q[0] === '伸').length, txt = `实际伸出到位 ${n} 次。`
      b.check('到位后停 2 秒再缩回', n > 0 && t.filter(q => q[0] === '伸').every(q => near(q[1], 2)), n ? `伸出停留时间：${t.filter(q => q[0] === '伸').map(q => q[1].toFixed(1) + 's').join('、')}。` : why(b, '气缸没有伸出到位。'), 25)
      const inner = t.slice(1, -1).filter(q => q[0] === '缩'); b.check('缩回后停 1 秒再伸出', n > 1 && inner.every(q => near(q[1], 1)), n > 1 ? `缩回停留时间：${inner.map(q => q[1].toFixed(1) + 's').join('、')}。` : '没有第二次伸出。', 20)
      b.check('往复 5 次后停在缩回位，HL1 亮', n === 5 && pos() < 0.03 && b.lit('HL1'), txt + (b.lit('HL1') ? '' : 'HL1 没有亮。'), 20)
      b.push('SB1', 0.2).run(12); const again = b.sim.st.HL1 && !b.lit('HL1') && n === 5; let moved = false; for (let i = 0; i < 40; i++) { b.run(0.1); moved ||= pos() > 0.5 } b.check('再按 SB1 重新开始，灯熄灭', !!again && moved, '再次按启动后没有重新往复，或完成灯没有熄灭。', 10)
      b.fresh().push('SB1', 0.2); for (let i = 0; i < 60 && pos() < 0.5; i++) b.run(0.1); const out = pos() >= 0.5; b.push('SB2', 0.2).run(1.2); const back = pos() < 0.03; b.run(4)
      b.check('按 SB2 立即缩回并停止', out && back && pos() < 0.03 && !b.lit('HL1'), out ? '按停止后气缸没有立即缩回，或又自行动作。' : '气缸没有伸出过。', 15)
    },
  },
  {
    id: 'arm', no: 15, title: '机械手自动搬运', parTime: 2400, reward: { coin: 3200, exp: 1200 }, plc: true,
    background: '重点实验三。气动机械手把工件从左侧取料位搬到右侧放料位。触摸屏画面已由设计院给出，PLC 程序由你完成。',
    tasks: ['手动模式：触摸屏上的上升、下降、左移、右移按住动作、松开停止，夹紧、松开点按即可', '自动模式：按启动后循环完成下降、夹紧、上升、右移、下降、松开、上升、左移', '单步模式：在自动基础上打开“单步”，每按一次“下一步”只走一步', '按停止立即停在原处且工件不掉落，再按启动从中断处继续', '按“复位回原点”：先升到顶，再左移到原点，手里有工件要先放回取料位', '任何一步超过 5 秒没有到位，或拍下急停 SE1：停止动作，报警并点亮 HL1'],
    principle: ['顺序控制的常用写法：用一个字（例如 MW30）保存步号，每步只写“本步动作”和“到位后换到下一步”。', '气爪由单电控阀控制，失电就会松开，所以停止、报警时夹紧输出必须保持。', '左右移动必须以“上限到位”为条件，否则会撞坏工装。这个条件写在输出网络里，手动、自动都绕不过去。', '超时报警：换步时把定时器清零，一步停留太久说明气缸卡住或传感器坏了。', '急停按钮用常闭触点，断线也会停机。画面用到的 M 变量在“变量与 I/O”里已经命名。'],
    symbols: ARM_VARS,
    preset: [...base(), hmi(armHmi), mk('SE1', 'estop', 1, 960, {}, true), lamp('HL1', 1, 1060, 'red'), mk('AR1', 'arm', 3, 300, {}, true)], presetWires: baseW + comW + hmiW + ' PLC1:24V-SE1:1 HL1:X2-PLC1:0V',
    parts: { relay: 2, terminal: 4 },
    reference: { comps: [], wires: 'PLC1:24V-AR1:24V PLC1:0V-AR1:0V AR1:S1-PLC1:I0.0 AR1:S2-PLC1:I0.1 AR1:S3-PLC1:I0.2 AR1:S4-PLC1:I0.3 AR1:S5-PLC1:I0.4 AR1:S6-PLC1:I0.5 SE1:2-PLC1:I0.6 PLC1:Q0.0-AR1:Y1 PLC1:Q0.1-AR1:Y2 PLC1:Q0.2-AR1:Y3 PLC1:Q0.3-AR1:Y4 PLC1:Q0.4-AR1:Y5 PLC1:Q0.5-HL1:X1',
      program: armProgram, symbols: { 'I0.0': '上限', 'I0.1': '下限', 'I0.2': '左限', 'I0.3': '右限', 'I0.4': '夹紧到位', 'I0.5': '取料位有料', 'I0.6': '急停正常', 'Q0.0': '下降阀', 'Q0.1': '上升阀', 'Q0.2': '右移阀', 'Q0.3': '左移阀', 'Q0.4': '夹紧阀', 'Q0.5': '报警灯', 'M14.0': '回原点中', 'M15.0': '夹紧记忆', 'M21.1': '单步许可', 'M21.2': '动作允许', MW34: '上次步号' } },
    tips: ['先只写手动：每个输出网络放“自动模式 常闭 + 手动按钮”，再串上限位，到“现场”页面试动作。', '夹紧用置位、松开用复位，操作同一个 M 位，再由它驱动夹紧阀。', '自动部分用 MW30 保存步号。每步一个网络：步号比较 + 到位信号 + MOVE 下一步号。步号大的网络放在前面，避免一个扫描周期连跳几步。', '输出网络里把手动、自动、回原点三种情况并联，末尾统一串联限位、急停和报警条件。', '超时报警：步号没有变化时 TON 计时 5 秒，置位 M13.2；M13.2 复位运行标志。'],
    mistakes: ['撞上工装：左右移动没有以上限到位为条件。', '一按停止工件就掉：夹紧阀跟着运行标志断电了。', '单步一次走了好几步：换步后没有立即撤掉单步许可。', '上电就报警：第一次扫描时急停输入还没有读到，报警前加一小段延时。'],
    verify(b) {
      const a = () => S(b, 'AR1'), home = () => a().x < 0.02 && a().y < 0.02 && a().g < 0.1 && !a().part, miss = ['启动', '停止', '复位', '下一步', '自动', '单步', '上升', '下降', '左移', '右移', '夹紧', '松开'].filter(q => !b.hasBtn(q))
      const still = (s: number) => { const { x, y } = a(); b.run(s); return Math.abs(a().x - x) + Math.abs(a().y - y) < 0.001 }
      quiet(b, '上电后机械手不动作，没有误报警', () => a().x > 0.01 || a().y > 0.01 || b.lit('HL1'))
      if (miss.length) { b.check('触摸屏按钮齐全', false, `触摸屏上找不到这些按钮：${miss.join('、')}。`, 10) }
      b.mode('自动', false).tap('下降', 0.5); const d1 = a().y > 0.2 && a().y < 0.9 && still(0.5); b.tap('上升', 1.3); const u1 = a().y < 0.01; b.tap('右移', 0.8); const r1 = a().x > 0.3 && still(0.5); b.tap('左移', 1.4).tap('夹紧', 0.2).run(0.5); const g1 = a().g > 0.9; b.tap('松开', 0.2).run(0.6)
      b.check('手动操作：按住动作，松开停止', d1 && u1 && r1 && a().x < 0.02 && g1 && a().g < 0.1 && !b.tripped.length, why(b, `${[[d1, '下降'], [u1, '上升'], [r1, '右移'], [a().x < 0.02, '左移'], [g1, '夹紧'], [a().g < 0.1, '松开']].filter(q => !q[0]).map(q => q[1]).join('、')} 不正确。${b.hmiInfo}`), 12)
      b.fresh().mode('自动', true).tap('启动'); for (let i = 0; i < 300 && a().n < 2; i++) b.run(0.1)
      const auto = a().n >= 2; b.check('自动循环搬运', auto && !b.tripped.length, why(b, `30 秒内只搬运了 ${a().n ?? 0} 件，机械手停在左右 ${((a().x ?? 0) * 100).toFixed(0)}%、升降 ${((a().y ?? 0) * 100).toFixed(0)}% 处。${b.hmiInfo}`), 20)
      for (let i = 0; i < 150 && !(a().part && a().x > 0.4 && a().x < 0.7); i++) b.run(0.1)
      const mid = a().part && auto; b.tap('停止', 0.1).run(0.1); const hold = still(2) && a().part, n0 = a().n; b.tap('启动').run(6)
      b.check('停止时原地停住且工件不掉，再启动继续', mid && hold && a().n === n0 + 1 && !b.tripped.length, b.tripped.length ? b.tripText : !mid ? '自动循环没有运行到夹着工件右移这一步。' : !hold ? '按停止后手臂仍在移动，或工件掉落。' : '再次启动后没有把手里的工件送到放料位。', 12)
      b.fresh().mode('自动', true).mode('单步', true).tap('启动').run(1); const wait = home(); const seq: string[] = []
      for (let i = 0; i < 4; i++) { b.tap('下一步', 0.2).run(2.6); seq.push(`${a().x > 0.98 ? '右' : a().x < 0.02 ? '左' : '中'}${a().y > 0.98 ? '下' : a().y < 0.02 ? '上' : '中'}${a().part ? '夹' : '空'}`) }
      b.check('单步执行，每按一次走一步', wait && seq.join() === '左下空,左下夹,左上夹,右上夹' && !b.tripped.length, why(b, `前四步后的实际位置：${seq.join('、')}，应为 左下空、左下夹、左上夹、右上夹。`), 12)
      const carry = a().part; b.tap('停止').tap('复位').run(9); b.check('复位：放回工件并回到原点', carry && home() && a().a && !b.tripped.length, why(b, carry ? '复位后没有回到左上原点并松开气爪，或工件没有放回取料位。' : '单步没有走到夹着工件的位置，无法检验。'), 12)
      b.fresh(d => { const c = d.comps.find(q => q.type === 'arm'); if (c) c.fault = 'stuckX' }).mode('自动', true).tap('启动').run(6); const early = b.lit('HL1'); b.run(7); b.check('气缸卡滞时超时报警并停止', !early && b.lit('HL1') && !a().Y?.[2] && !!a().part, early ? '还没有卡滞就报警了。' : b.lit('HL1') ? '报警后右移阀仍然得电，或工件掉落。' : '右移气缸卡住 5 秒以上，HL1 没有亮。', 10)
      b.fresh().mode('自动', true).tap('启动'); for (let i = 0; i < 100 && !(a().x > 0.3); i++) b.run(0.1); const go = a().x > 0.3; b.set('SE1', true).run(0.3); const es = still(2) && b.lit('HL1') && a().part; b.set('SE1', false).run(1); const no = still(1); b.tap('复位').run(9)
      b.check('急停：停止并报警，松开后不自行启动，复位后恢复', go && es && no && home() && !b.lit('HL1') && !b.tripped.length, why(b, !go ? '自动循环没有运行。' : !es ? '拍下急停后手臂仍移动、工件掉落或 HL1 没有亮。' : !no ? '急停松开后机械手自行动作。' : '复位后没有回到原点或报警没有清除。'), 12)
    },
  },
  {
    id: 'tank', no: 16, title: '水箱液位控制', parTime: 1300, reward: { coin: 2000, exp: 780 }, plc: true,
    background: '冷却水箱以前靠人看着开泵，溢过好几次。改用液位变送器自动控制，并在触摸屏上看趋势。',
    tasks: ['按 SB1 投入自动，按 SB2 退出', '自动时液位低于 30% 开泵，高于 80% 停泵', '触摸屏显示液位百分比（液位、仪表盘、进度条或数字框均可），误差不超过 3%，并放一条趋势曲线', '变送器可能失灵：超高液位开关 HH 动作时必须停泵，HL1 亮并保持，按 SB2 解除'],
    principle: ['变送器把 0 至 100% 液位变成 0 至 10V，模拟量模块再变成 0 至 27648 的数。', '换算：百分比 = AIW0 × 100 ÷ 27648。先乘后除，乘积超过 32767，所以中间结果要放在 32 位的 MD 里。', '开泵点和停泵点分开，叫作回差，可以避免水泵在一个液位附近频繁启停。', '关键保护不能只依赖同一个传感器，所以另装独立的超高液位开关。'],
    preset: [...base(), hmi(), ...drive(), mk('EA1', 'plcai', 1, 300, {}, true), sb('SB1', 960, 'green'), sb('SB2', 1050, 'red'), lamp('HL1', 1, 1140, 'red'), mk('TK1', 'tank', 3, 330, { use: 60 }, true)], presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2') + driveW + ' HL1:X2-PLC1:0V',
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:24V-TK1:24V PLC1:0V-TK1:0V TK1:HH-PLC1:I0.2 TK1:LT-EA1:AI0 EA1:M-PLC1:0V PLC1:Q0.0-KM1:A1 PLC1:Q0.1-HL1:X1',
      program: '液位换算成百分比 | [MUL AIW0 100 MD4] [DIV MD4 27648 MW20]\n超高液位报警，保持到按停止 | I0.1 = R:M0.2\n超高液位动作 | I0.2 = S:M0.2\n自动投入 | (I0.0 / M0.0) !I0.1 !M0.2 = M0.0\n低于 30% 要水 | [MW20 < 30] = S:M0.1\n高于 80% 停 | [MW20 > 80] = R:M0.1\n水泵 | M0.0 M0.1 !I0.2 !M0.2 = Q0.0\n报警灯 | M0.2 = Q0.1', symbols: { 'I0.0': '自动', 'I0.1': '停止', 'I0.2': '超高液位', 'M0.0': '自动投入', 'M0.1': '要水', 'M0.2': '超高报警', 'Q0.0': '水泵', 'Q0.1': '报警灯', MW20: '液位%' },
      hmi: { items: [it('t', 'text', 30, 20, 300, 40, '冷却水箱', ''), it('v', 'level', 40, 80, 190, 340, '液位', 'MW20', { min: 0, max: 100, unit: '%' }), it('c', 'trend', 270, 80, 500, 220, '液位趋势', 'MW20', { min: 0, max: 100, unit: '%' }), it('m', 'motor', 290, 320, 130, 110, '水泵', 'Q0.0'), it('a', 'alarm', 450, 320, 320, 110, '报警', '', { alarms: [{ a: 'M0.2', msg: '超高液位，水泵已停' }] })] } },
    tips: ['接线：TK1 的 LT 接模拟量模块 AI0，模块的 M 接 0V，否则测不到电压。', '换算网络：MUL（AIW0、100 → MD4）串联 DIV（MD4、27648 → MW20）。', '开停泵用置位和复位：小于 30 置位，大于 80 复位，中间保持原状。', 'HH 的常闭触点直接串在水泵输出里，另用置位线圈记住报警。', '触摸屏放一个液位控件和一个趋势曲线，都绑定 MW20，量程 0 至 100。'],
    mistakes: ['液位总是 0：模拟量模块的 M 没有接 0V。', '数值变成负数：乘积放进了 16 位的 MW，溢出了。', '水泵频繁启停：只用了一个液位值判断，没有回差。'],
    verify(b) {
      const lv = () => S(b, 'TK1').lv as number, pump = () => b.energized('M1'), ty = ['level', 'gauge', 'bar', 'num'] as const
      quiet(b, '未投入自动时水泵不转', pump)
      b.fresh(d => { const c = d.comps.find(q => q.type === 'tank'); if (c) c.props.use = 100 }).push('SB1', 0.2); let hi = 0, lo = 1, starts = 0, was = false, full = false, err = 0
      for (let i = 0; i < 700; i++) { b.run(0.1); const p = pump(); if (p && !was) starts++; was = p; hi = Math.max(hi, lv()); if (hi > 0.75 && !p) full = true; if (full) lo = Math.min(lo, lv()); if (i % 20 === 0 && i > 10) { const v = b.shown(...ty); err = Math.max(err, v.length ? Math.min(...v.map(q => Math.abs(q - lv() * 100))) : 100) } }
      const up = hi > 0.76 && hi < 0.86, dn = lo > 0.24 && lo < 0.33
      b.check('80% 停泵', up && !b.tripped.length, why(b, `70 秒内最高液位 ${(hi * 100).toFixed(0)}%。`), 20)
      b.check('降到 30% 再次开泵，不频繁启停', up && dn && starts >= 2 && starts <= 5, `最低液位 ${full ? (lo * 100).toFixed(0) + '%' : '无数据'}，水泵启动 ${starts} 次。`, 20)
      b.check('触摸屏液位误差不超过 3%', err <= 3.5, b.hmiInfo || (err >= 100 ? '触摸屏上没有显示液位的控件。' : `最大误差 ${err.toFixed(0)}%，请检查换算和绑定的变量。`), 15)
      b.check('触摸屏有趋势曲线', b.shown('trend').some(v => Math.abs(v - lv() * 100) <= 3.5), '没有趋势曲线，或曲线绑定的变量不是液位百分比。', 5)
      b.push('SB2', 0.2).run(2); const off = !pump(); b.run(25); b.check('按 SB2 退出自动', up && off && !pump(), '退出自动后水泵仍会启动，或没有正常运行过。', 10)
      b.fresh(d => { const c = d.comps.find(q => q.type === 'tank'); if (c) c.fault = 'ltDead' }).push('SB1', 0.2); let top = 0; for (let i = 0; i < 60; i++) { b.run(0.5); top = Math.max(top, lv()) } const spill = b.tripped.length, al = b.lit('HL1') && !pump(); b.run(6); const keep = !pump() && b.lit('HL1'); b.push('SB2', 0.2).run(0.5)
      b.check('变送器失灵时由 HH 停泵并报警', !spill && al && keep && top > 0.9 && !b.lit('HL1'), spill ? b.tripText : !al ? '液位升到 95% 以上时水泵没有停，或 HL1 没有亮。' : !keep ? '液位回落后又自行开泵，或报警没有保持。' : '按 SB2 后报警没有解除，或水箱没有进过水。', 20)
    },
  },
  {
    id: 'sort', no: 17, title: '自动分拣系统', parTime: 1300, reward: { coin: 2200, exp: 860 }, plc: true,
    background: '一条皮带上混着金属件、白色件和黑色件，要自动分到三个料箱，并在触摸屏上看到各有多少。',
    tasks: ['按 SB1 启动皮带，按 SB2 停止', '金属件由推杆 1 推入一号箱，白色件由推杆 2 推入二号箱，黑色件走到末端', '触摸屏用三个数字显示框分别显示金属、白色、黑色的数量'],
    principle: ['电感传感器只对金属有反应，色标传感器只对白色有反应，黑色件两个都没有反应，自然走到末端。', '传感器正对推杆，检测到就推。用 TP 脉冲定时器给出固定宽度的推出时间，与信号长短无关。', '推杆伸出时会挡住后面的工件，所以推出时间不宜过长。'],
    preset: [...base(), hmi(), ...drive(), sb('SB1', 960, 'green'), sb('SB2', 1050, 'red'), mk('ST1', 'sorter', 3, 300, {}, true)], presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2') + driveW,
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:24V-ST1:24V PLC1:0V-ST1:0V ST1:S1-PLC1:I0.2 ST1:S2-PLC1:I0.3 ST1:S3-PLC1:I0.4 ST1:S4-PLC1:I0.5 PLC1:Q0.0-KM1:A1 PLC1:Q0.1-ST1:Y1 PLC1:Q0.2-ST1:Y2',
      program: '皮带启停 | (I0.0 / Q0.0) !I0.1 = Q0.0\n推杆 1 推金属 | ^I0.3 [TP T0 500ms] = Q0.1\n推杆 2 推白色 | ^I0.4 [TP T1 500ms] = Q0.2\n金属计数 | ^I0.3 [ADD MW20 1 MW20]\n白色计数 | ^I0.4 [ADD MW22 1 MW22]\n黑色计数 | ^I0.5 [ADD MW24 1 MW24]', symbols: { 'I0.0': '启动', 'I0.1': '停止', 'I0.2': '入口光电', 'I0.3': '电感', 'I0.4': '色标', 'I0.5': '末端光电', 'Q0.0': '皮带', 'Q0.1': '推杆1', 'Q0.2': '推杆2', MW20: '金属', MW22: '白色', MW24: '黑色' },
      hmi: { items: [it('t', 'text', 40, 24, 300, 44, '分拣统计', ''), it('a', 'num', 40, 100, 220, 100, '金属件', 'MW20', { unit: '件' }), it('b', 'num', 290, 100, 220, 100, '白色件', 'MW22', { unit: '件' }), it('c', 'num', 540, 100, 220, 100, '黑色件', 'MW24', { unit: '件' }), it('v', 'belt', 40, 240, 340, 110, '皮带', 'Q0.0'), it('p', 'cyl', 420, 240, 160, 90, '推杆 1', 'Q0.1'), it('q', 'cyl', 600, 240, 160, 90, '推杆 2', 'Q0.2')] } },
    tips: ['每个推杆一个网络：传感器上升沿 + TP 500ms → 电磁阀输出。', '计数用“上升沿 + ADD”，三种各用一个 MW，注意 MW 地址要隔 2。', '触摸屏放三个数字显示框，分别绑定三个 MW。'],
    mistakes: ['推不下去：推出时间太短，气缸没有走到位。', '后面的工件被挡住或推错：推出时间太长。', '两个计数互相影响：用了 MW20 和 MW21，两个字有一半重叠。'],
    verify(b) {
      quiet(b, '上电后皮带不动作', () => b.energized('M1'))
      b.push('SB1', 0.2).run(55); const bins = (S(b, 'ST1').bins ?? [[0, 0, 0], [0, 0, 0], [0, 0, 0]]) as number[][], n = S(b, 'ST1').n ?? 0, nm = ['金属', '白色', '黑色']
      const list = bins.map((q, i) => `${['一号箱', '二号箱', '末端箱'][i]}：${q.map((v, k) => v ? `${nm[k]} ${v}` : '').filter(Boolean).join('、') || '空'}`).join('；') + '。'
      for (const [i, t] of ['金属件进入一号箱', '白色件进入二号箱', '黑色件到达末端箱'].entries()) b.check(t, n >= 10 && bins[i][i] > 0 && bins.every((q, j) => j === i || !q[i]) && !b.tripped.length, why(b, n < 10 ? `55 秒内只完成 ${n} 件，皮带可能没有运行或被挡住。` : list), 20)
      b.push('SB2', 0.2).run(1.5); const stop = !b.energized('M1'), want = bins.map((q, i) => q[i]), num = b.shown('num')
      b.check('触摸屏三种数量正确', n >= 10 && (() => { const pool = [...num]; return want.every((w, i) => { const k = pool.findIndex(v => Math.abs(v - w) <= (i === 2 ? 1 : 0)); if (k >= 0) pool.splice(k, 1); return k >= 0 }) })(), b.hmiInfo || `实际数量 ${want.join('、')}，显示框读数 ${num.join('、') || '无'}。`, 20)
      b.run(4); b.check('按 SB2 停止', n > 0 && stop && !b.energized('M1'), '停止后皮带仍在运行，或没有运行过。', 10)
    },
  },
  {
    id: 'lift', no: 18, title: '四层电梯控制', parTime: 2000, reward: { coin: 3000, exp: 1100 }, plc: true,
    background: '老办公楼的货梯控制柜报废了。每层一只呼梯按钮，请重新编写控制程序。',
    tasks: ['SB1 至 SB4 分别呼叫 1 至 4 层，轿厢前往并准确停靠', '停稳后开门，开门到位保持 3 秒，再关门', '关门到位后才能运行，开着门绝不走车', '途中有同方向的呼叫要顺路停靠，再继续前往', '触摸屏用数字显示框显示当前楼层'],
    principle: ['曳引机正转上行、反转下行。两只接触器之间已经留好电气互锁触点，正反转换相由主电路完成。', '每层呼叫用一个 M 位记住，到站开门时清除。', '用 MW20 保存当前楼层：碰到哪层的平层开关就写入几。比较呼叫楼层与当前楼层，就知道该上还是该下。', '方向要“记住”：上行途中只要上方还有呼叫，就继续上行，不能中途掉头。'],
    preset: [...base(), hmi(), mk('KM1', 'contactor', 1, 100, { coil: 'DC24' }, true), mk('KM2', 'contactor', 1, 270, { coil: 'DC24' }, true), mk('FR1', 'thermal', 2, 105, {}, true), mk('M1', 'motor3', 3, 60, { load: 0.4, J: 0.3 }, true), ...['SB1', 'SB2', 'SB3', 'SB4'].map((q, i) => sb(q, 950 + i * 80, 'green')), mk('LF1', 'lift', 3, 320, {}, true)],
    presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2', 'SB3', 'SB4') + driveW.replace(' KM1:A2-FR1:95', ' KM1:A2-KM2:A2 KM2:A2-FR1:95') + ' KM1:L1-KM2:L1 KM1:L2-KM2:L2 KM1:L3-KM2:L3 KM2:T1-FR1:L3 KM2:T2-FR1:L2 KM2:T3-FR1:L1 KM2:22-KM1:A1 KM1:22-KM2:A1',
    parts: { relay: 2, terminal: 4 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 SB3:4-PLC1:I0.2 SB4:4-PLC1:I0.3 PLC1:24V-LF1:24V PLC1:0V-LF1:0V LF1:S1-PLC1:I0.4 LF1:S2-PLC1:I0.5 LF1:S3-PLC1:I0.6 LF1:S4-PLC1:I0.7 LF1:DK-PLC1:I1.0 LF1:DG-PLC1:I1.1 PLC1:Q0.0-KM2:21 PLC1:Q0.1-KM1:21 PLC1:Q0.2-LF1:Y1',
      program: `1 层呼叫 | I0.0 = S:M1.1
2 层呼叫 | I0.1 = S:M1.2
3 层呼叫 | I0.2 = S:M1.3
4 层呼叫 | I0.3 = S:M1.4
当前楼层 1 | I0.4 [MOVE 1 MW20]
当前楼层 2 | I0.5 [MOVE 2 MW20]
当前楼层 3 | I0.6 [MOVE 3 MW20]
当前楼层 4 | I0.7 [MOVE 4 MW20]
到达有呼叫的楼层：停站 | (M1.1 I0.4 / M1.2 I0.5 / M1.3 I0.6 / M1.4 I0.7) = S:M3.0
清除 1 层呼叫 | M3.0 [MW20 == 1] = R:M1.1
清除 2 层呼叫 | M3.0 [MW20 == 2] = R:M1.2
清除 3 层呼叫 | M3.0 [MW20 == 3] = R:M1.3
清除 4 层呼叫 | M3.0 [MW20 == 4] = R:M1.4
停稳半秒后开门 | M3.0 !M3.1 [TON T0 500ms] = Q0.2
开门保持 3 秒后关门 | I1.0 [TON T1 3s] = S:M3.1
关门到位，停站结束 | M3.1 I1.1 = R:M3.0 R:M3.1
上方有呼叫 | (M1.2 [MW20 < 2] / M1.3 [MW20 < 3] / M1.4 [MW20 < 4]) = M2.0
下方有呼叫 | (M1.1 [MW20 > 1] / M1.2 [MW20 > 2] / M1.3 [MW20 > 3]) = M2.1
记住上行 | M2.0 !M2.3 = S:M2.2
上方无呼叫，取消上行 | !M2.0 = R:M2.2
记住下行 | M2.1 !M2.2 = S:M2.3
下方无呼叫，取消下行 | !M2.1 = R:M2.3
上行接触器 | M2.2 !M3.0 I1.1 !Q0.1 = Q0.0
下行接触器 | M2.3 !M3.0 I1.1 !Q0.0 = Q0.1`,
      symbols: { 'I0.0': '呼叫1层', 'I0.1': '呼叫2层', 'I0.2': '呼叫3层', 'I0.3': '呼叫4层', 'I0.4': '平层1', 'I0.5': '平层2', 'I0.6': '平层3', 'I0.7': '平层4', 'I1.0': '开门到位', 'I1.1': '关门到位', 'Q0.0': '上行', 'Q0.1': '下行', 'Q0.2': '开门', 'M2.2': '上行方向', 'M2.3': '下行方向', 'M3.0': '停站', 'M3.1': '关门中', MW20: '当前楼层' },
      hmi: { items: [it('t', 'text', 40, 24, 300, 44, '货梯监视', ''), it('n', 'num', 40, 100, 260, 160, '当前楼层', 'MW20', { unit: '层' }), it('u', 'lamp', 360, 100, 120, 110, '上行', 'Q0.0', { color: 'green' }), it('d', 'lamp', 500, 100, 120, 110, '下行', 'Q0.1', { color: 'blue' }), it('o', 'lamp', 640, 100, 120, 110, '开门', 'Q0.2', { color: 'yellow' })] } },
    tips: ['先做楼层：四个平层开关各用一个 MOVE，把 1 至 4 写进 MW20。触摸屏的数字显示框绑定 MW20。', '每层呼叫一个置位线圈。到站条件是“该层有呼叫 且 该层平层开关接通”，置位停站标志。', '停站流程：延时半秒 → 开门 → 开门到位 3 秒 → 关门 → 关门到位，清除停站标志。', '上方有呼叫：M1.2 且 MW20<2，或 M1.3 且 MW20<3，或 M1.4 且 MW20<4。下方同理。', '用置位和复位记住方向，上行方向期间不允许置位下行方向。', '接触器输出必须串联“停站 常闭”和“关门到位 常开”。'],
    mistakes: ['冲顶或蹲底：平层信号没有用来停车，或上下行接反。', '停在两层之间开门：开门条件里没有停站标志。', '中途掉头：没有记住运行方向。', '呼叫自己消失：MW 与 M 位地址重叠，例如 MW0 就是 M0.0 至 M1.7。', '门反复开关：开门到位的定时器在门离开后清零，需要用一个 M 位记住“正在关门”。'],
    verify(b) {
      const l = () => S(b, 'LF1'), log: number[] = []; let open = false, held = 0, minHold = 99, off = 0
      const go = (s: number, stopAt = 99) => { for (let i = 0; i < s * 10 && log.length < stopAt; i++) { b.run(0.1); const d = l().door ?? 0; if (d > 0.97) { if (!open) { open = true; held = 0; log.push(Math.round(l().pos) + 1); off = Math.max(off, Math.abs(l().pos - Math.round(l().pos))) } held += 0.1 } else if (open) { open = false; minHold = Math.min(minHold, held) } } }
      quiet(b, '上电后轿厢不动、门不开', () => (l().pos ?? 0) > 0.05 || (l().door ?? 0) > 0.05)
      b.push('SB3', 0.2); go(13); const one = log.join() === '3'; b.check('呼叫 3 层，到站停靠开门', one && off < 0.1 && !b.tripped.length, why(b, log.length ? `实际在 ${log.join('、')} 层开门，平层偏差 ${(off * 100).toFixed(0)}%。` : `13 秒内没有开门，轿厢在第 ${((l().pos ?? 0) + 1).toFixed(1)} 层位置。`), 25)
      b.check('开门保持 3 秒后关门', one && !open && near(minHold, 3), minHold < 99 ? `实际开门到位保持 ${minHold.toFixed(1)} 秒。` : '门没有打开后再关上。', 15)
      b.check('触摸屏显示当前楼层', one && b.shown('num').includes(3), b.hmiInfo || `轿厢在 3 层，数字显示框读数 ${b.shown('num').join('、') || '无'}。`, 10)
      b.fresh(); log.length = 0; open = false; b.push('SB4', 0.2).run(0.6).push('SB2', 0.2); go(25, 2); const up = log.join() === '2,4'; b.check('上行顺路停靠', up && !b.tripped.length, why(b, `从 1 层先呼叫 4 层再呼叫 2 层，实际停靠顺序：${log.join('、') || '无'}，应为 2、4。`), 20)
      log.length = 0; go(6); b.push('SB1', 0.2).push('SB3', 0.2); log.length = 0; go(28, 2); const dn = log.join() === '3,1'; b.check('下行顺路停靠', up && dn && !b.tripped.length, why(b, `从 4 层呼叫 1 层和 3 层，实际停靠顺序：${log.join('、') || '无'}，应为 3、1。`), 20)
    },
  },
]
