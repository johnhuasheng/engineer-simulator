import type { HmiItem } from '../engine/hmi'
import type { DeviceState } from '../engine/types'
import type { Bench } from './bench'
import { AUTO_LEVELS } from './autoLevels'
import { makeComp as mk } from './docs'
import type { Level } from './levels'
import { base, baseW, plcInfo, quiet, sb, sbW } from './plcLevels'
import { parseLadder } from '../engine/plc'

/* 第四章公共配置：变频器直接带电动机，不再经过接触器和热继电器 */
const comW = ' PLC1:0V-PLC1:1M PLC1:24V-PLC1:1L'
const hmiW = ' PLC1:24V-HMI1:24V PLC1:0V-HMI1:0V'
const hmi = () => { const c = mk('HMI1', 'hmi', 0, 945, {}, true); c.hmi = { items: [] }; return c }
const lamp = (id: string, x: number, color: string) => mk(id, 'lamp', 1, x, { color, U: 'DC24' }, true)
const vfd = () => mk('VF1', 'vfd', 1, 50, { acc: 3, dec: 3 }, true)
const vfdW = ' QF1:2-VF1:L1 QF1:4-VF1:L2 QF1:6-VF1:L3 VF1:PE-PS1:PE VF1:U-M1:U VF1:V-M1:V VF1:W-M1:W M1:PE-PS1:PE'
const it = (id: string, t: HmiItem['t'], x: number, y: number, w: number, h: number, label: string, a: string, p: Partial<HmiItem> = {}): HmiItem => ({ id, t, x, y, w, h, label, a, ...p })
const S = (b: Bench, id: string): DeviceState => b.sim.st[id] ?? {}
const why = (b: Bench, t: string) => b.tripped.length ? b.tripText : t + plcInfo(b)
const until = (b: Bench, max: number, ok: () => boolean) => { let t = 0; while (t < max && !ok()) { b.run(0.1); t += 0.1 } return t }
const SORT = AUTO_LEVELS.find(l => l.id === 'sort')!

export const ADV_LEVELS: Level[] = [
  {
    id: 'vfd', no: 19, title: '变频器调速', parTime: 1300, reward: { coin: 2600, exp: 1000 }, plc: true,
    background: '老风机只有全速一档，又吵又费电。换上变频器后，要能选低速和高速，还要平稳停车。',
    tasks: ['按 SB1 以 20Hz 低速运行，按 SB2 以 45Hz 高速运行，运行中可以直接切换', '按 SB3 减速停车', '变频器故障时 HL1 亮，电动机停止。按 SB3 复位后不能自行启动，要重新按 SB1 或 SB2', '触摸屏用数字显示框显示编码器测得的转速，误差不超过 60 r/min'],
    principle: ['变频器先把交流变成直流，再变成频率可调的交流。同步转速 = 60 × 频率 ÷ 极对数，四极电机 50Hz 时为 1500 r/min。', '电压随频率按比例下降，磁通基本不变，所以低速时仍有足够转矩，启动电流也小得多。', '模拟量给定：0 至 10V 对应 0 至 50Hz，也就是数值 0 至 27648。20Hz 对应 27648 × 20 ÷ 50 = 11059。', '测速：编码器每转一个脉冲。数 2 秒内的脉冲数，乘以 30 就是每分钟转数。'],
    preset: [...base(), hmi(), vfd(), mk('EA1', 'plcai', 1, 300, {}, true), sb('SB1', 950, 'green'), sb('SB2', 1030, 'green'), sb('SB3', 1110, 'red'), lamp('HL1', 1190, 'red'), mk('M1', 'motor3', 3, 60, { load: 0.4, J: 0.3 }, true), mk('BE1', 'encoder', 3, 300, {}, true)],
    presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2', 'SB3') + vfdW + ' HL1:X2-PLC1:0V BE1:24V-PLC1:24V BE1:0V-PLC1:0V',
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 SB3:4-PLC1:I0.2 PLC1:24V-VF1:FA VF1:FB-PLC1:I0.3 BE1:A-PLC1:I0.4 VF1:COM-PLC1:0V PLC1:Q0.0-VF1:FWD PLC1:Q0.1-VF1:RST PLC1:Q0.2-HL1:X1 EA1:AQ0-VF1:AI EA1:MA-VF1:ACM EA1:MA-PLC1:0V',
      program: '变频器故障，保持到复位 | I0.3 = S:M0.2\n故障解除后按 SB3 清除 | I0.2 !I0.3 = R:M0.2\n复位信号 | I0.2 = Q0.1\n运行标志 | (I0.0 / I0.1 / M0.0) !I0.2 !I0.3 !M0.2 = M0.0 Q0.0\n低速 20Hz | ^I0.0 [MOVE 11059 AQW0]\n高速 45Hz | ^I0.1 [MOVE 24883 AQW0]\n故障灯 | M0.2 = Q0.2\n数脉冲 | ^I0.4 [ADD MW50 1 MW50]\n每 2 秒一次 | !T5 [TON T5 2s]\n换算成每分钟转数 | T5 [MUL MW50 30 MW20] [MOVE 0 MW50]',
      symbols: { 'I0.0': '低速', 'I0.1': '高速', 'I0.2': '停止复位', 'I0.3': '变频器故障', 'I0.4': '编码器A', 'M0.0': '运行', 'M0.2': '故障记忆', 'Q0.0': '正转指令', 'Q0.1': '故障复位', 'Q0.2': '故障灯', MW20: '转速', MW50: '脉冲数', AQW0: '频率给定' },
      hmi: { items: [it('t', 'text', 40, 24, 300, 44, '风机转速', ''), it('g', 'gauge', 40, 90, 300, 260, '转速', 'MW20', { min: 0, max: 1500, unit: 'r/min' }), it('n', 'num', 400, 90, 300, 100, '转速', 'MW20', { unit: 'r/min' }), it('m', 'motor', 400, 220, 150, 120, '风机', 'Q0.0'), it('l', 'lamp', 600, 220, 100, 110, '故障', 'M0.2', { color: 'red' })] } },
    tips: ['接线：PLC 的 0V 接变频器 COM，Q0.0 接 FWD。模拟量模块 AQ0 接 AI，MA 接 ACM。', '运行标志用自锁写法，两只启动按钮并联，停止和故障串常闭。', '频率给定用两个 MOVE：低速写 11059，高速写 24883，目标都是 AQW0。', '故障触点 FA 接 24V，FB 接一个输入点。用置位线圈记住故障，按 SB3 时同时给 RST 信号。', '测速：编码器上升沿把 MW50 加一；每 2 秒用 MUL 乘 30 存到 MW20，再把 MW50 清零。'],
    mistakes: ['给了频率电机不转：没有接 FWD，或 COM 没有接 0V。', '给了运行信号频率为 0：ACM 没有与 MA 相连，或 AQW0 没有写入数值。', '复位后自己转起来：运行标志没有被故障切断。', '在变频器输出端加接触器频繁通断，会引起过流。启停应当用 FWD 信号。'],
    verify(b) {
      const f = () => (S(b, 'VF1').f ?? 0) * 50, rpm = () => Math.abs(b.speed('M1')) * 1500, at = (h: number) => Math.abs(f() - h) <= 1 && b.running('M1', h / 50 * 0.7)
      quiet(b, '上电后电动机不转', () => f() > 0)
      let peak = 0; const go = (id: string) => { b.push(id, 0.2); peak = 0; for (let i = 0; i < 80; i++) { b.run(0.1); peak = Math.max(peak, S(b, 'M1').i ?? 0) } }
      const shown = () => { const v = b.shown('num'); return v.length ? Math.min(...v.map(q => Math.abs(q - rpm()))) : 9999 }
      go('SB1'); const lo = at(20), e1 = shown(), r1 = rpm()
      b.check('SB1 低速 20Hz', lo && !b.tripped.length, why(b, `实际输出 ${f().toFixed(1)}Hz，转速 ${rpm().toFixed(0)} r/min。`), 20)
      go('SB2'); const hi = at(45), e2 = shown(), r2 = rpm(); go('SB1'); const lo2 = at(20)
      b.check('SB2 高速 45Hz，可直接切换', hi && lo2 && !b.tripped.length, why(b, `按 SB2 后转速 ${r2.toFixed(0)} r/min，再按 SB1 后输出 ${f().toFixed(1)}Hz。`), 20)
      b.check('触摸屏转速误差不超过 60 r/min', lo && hi && e1 <= 60 && e2 <= 60, b.hmiInfo || (e1 > 9000 ? '触摸屏上没有数字显示框。' : `实际 ${r1.toFixed(0)} 和 ${r2.toFixed(0)} r/min，显示误差 ${e1.toFixed(0)} 和 ${e2.toFixed(0)}。`), 20)
      b.push('SB3', 0.2).run(5); b.check('SB3 减速停车', lo && f() === 0 && !b.running('M1'), '按 SB3 后变频器仍有输出，或没有正常运行过。', 10)
      b.fresh().push('SB2', 0.2).run(5); const was = at(45); const v = b.sim.st.VF1; if (v) { v.trip = '外部故障'; v.f = 0 }
      b.run(3); const al = b.lit('HL1') && f() === 0; b.push('SB3', 0.4).run(3); const quietAfter = f() === 0 && !v?.trip && !b.lit('HL1'); b.push('SB1', 0.2).run(5)
      b.check('故障报警，复位后不自行启动', was && al && quietAfter && at(20), !was ? '电动机没有正常运行过。' : !al ? '变频器故障时 HL1 没有亮，或仍有输出。' : !quietAfter ? '按 SB3 后变频器没有复位、灯没有灭，或电动机自行启动。' : '复位后按 SB1 不能重新启动。', 20)
    },
  },
  {
    id: 'pid', no: 20, title: 'PID 恒压供水', parTime: 1500, reward: { coin: 3000, exp: 1150 }, plc: true,
    background: '小区水压忽高忽低，用水高峰六楼没水，夜里水管又直响。用变频器和 PID 让压力保持恒定。',
    tasks: ['按 SB1 投入自动，按 SB2 停止', '管网压力稳定在设定值，误差不超过 0.02MPa；用水量突变后 15 秒内恢复', '触摸屏上用数字输入框修改设定压力，用数字显示框显示实际压力，单位都是 kPa，开机默认 400kPa', '变送器失灵时水泵会越转越快。超压开关 PH 动作时必须停泵，HL1 亮并保持，按 SB2 解除'],
    principle: ['PID 比较设定值与反馈值。比例项按误差大小立即出力，积分项累积误差，消除最后剩下的一点偏差。', '比例增益太大，压力来回振荡；太小则恢复缓慢。积分时间越短，纠偏越快，也越容易超调。', '0 至 1.0MPa 对应 0 至 27648。400kPa 换算为 400 × 27648 ÷ 1000 = 11059。乘积很大，中间结果放在 MD 里。', '反馈信号消失时，PID 以为压力是零，会一直加速。所以需要独立的超压开关兜底。'],
    preset: [...base(), hmi(), vfd(), mk('EA1', 'plcai', 1, 300, {}, true), sb('SB1', 960, 'green'), sb('SB2', 1050, 'red'), lamp('HL1', 1140, 'red'), mk('M1', 'motor3', 3, 60, { load: 0.4, J: 0.3 }, true), mk('WS1', 'water', 3, 300, { use: 40 }, true)],
    presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2') + vfdW + ' HL1:X2-PLC1:0V VF1:COM-PLC1:0V EA1:M-PLC1:0V EA1:MA-PLC1:0V',
    parts: { relay: 1, terminal: 3 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:24V-WS1:24V PLC1:0V-WS1:0V WS1:PT-EA1:AI0 WS1:PH-PLC1:I0.2 PLC1:Q0.0-VF1:FWD EA1:AQ0-VF1:AI EA1:MA-VF1:ACM PLC1:Q0.1-HL1:X1',
      program: '默认设定 400kPa | [MW40 == 0] [MOVE 400 MW40]\n设定值换算成模拟量刻度 | [MUL MW40 27648 MD4] [DIV MD4 1000 MW24]\n实际压力换算成 kPa | [MUL AIW0 1000 MD8] [DIV MD8 27648 MW20]\n按停止解除报警 | I0.1 = R:M0.2\n超压报警 | I0.2 = S:M0.2\n自动投入 | (I0.0 / M0.0) !I0.1 !M0.2 = M0.0 Q0.0\nPID 调节 | M0.0 [PID AIW0 MW24 AQW0 1.5,4s]\n停止时给定清零 | !M0.0 [MOVE 0 AQW0]\n报警灯 | M0.2 = Q0.1',
      symbols: { 'I0.0': '启动', 'I0.1': '停止', 'I0.2': '超压开关', 'M0.0': '自动', 'M0.2': '超压报警', 'Q0.0': '变频器运行', 'Q0.1': '报警灯', MW20: '实际压力', MW24: '设定刻度', MW40: '设定压力', AIW0: '压力反馈', AQW0: '频率给定' },
      hmi: { items: [it('t', 'text', 30, 20, 300, 40, '恒压供水', ''), it('s', 'input', 40, 80, 240, 90, '设定压力', 'MW40', { min: 100, max: 500, unit: 'kPa' }), it('n', 'num', 40, 190, 240, 90, '实际压力', 'MW20', { unit: 'kPa' }), it('c', 'trend', 310, 80, 460, 240, '压力趋势', 'MW20', { min: 0, max: 600, unit: 'kPa' }), it('m', 'motor', 40, 310, 130, 110, '水泵', 'Q0.0'), it('a', 'alarm', 310, 340, 460, 110, '报警', '', { alarms: [{ a: 'M0.2', msg: '管网超压，水泵已停' }] })] } },
    tips: ['接线：PT 接 AI0，AQ0 接变频器 AI，MA 接 ACM，Q0.0 接 FWD，PH 接一个输入点。', '先写换算：设定值 kPa 乘 27648 除以 1000，实际值乘 1000 除以 27648。', 'PID 网络：运行标志常开 + PID。反馈 AIW0，设定用换算后的 MW，输出 AQW0，参数先用 1.5,4s。', '停止后用 MOVE 把 AQW0 清零，否则下次启动会从旧频率开始。', '超压用置位线圈记住，常闭触点串进运行标志。触摸屏输入框绑定设定压力的 MW。'],
    mistakes: ['压力来回振荡：比例增益太大，或积分时间太短。', '压力总差一点：把积分时间写得太长。', '压力冲到最高：反馈没有接到 AI0，或模块的 M 没有接 0V。', '设定值和反馈值刻度不同：一个是 kPa，一个是 0 至 27648。'],
    verify(b) {
      const p = () => (S(b, 'WS1').p ?? 0) as number, use = (u: number) => { const c = b.sim.doc.comps.find(q => q.type === 'water'); if (c) c.props.use = u }
      const hold = (sp: number, wait: number, s = 10) => { b.run(wait); let e = 0; for (let i = 0; i < s * 5; i++) { b.run(0.2); e = Math.max(e, Math.abs(p() - sp)) } return e }
      quiet(b, '未投入时水泵不转', () => (S(b, 'VF1').f ?? 0) > 0)
      b.push('SB1', 0.2); const a = hold(0.4, 25)
      b.check('压力稳定在 0.40MPa', a <= 0.02 && !b.tripped.length, why(b, `最后 10 秒最大偏差 ${a.toFixed(3)}MPa，当前压力 ${p().toFixed(2)}MPa。`), 25)
      use(80); const c = hold(0.4, 15); use(20); const d = hold(0.4, 15)
      b.check('用水量突变后 15 秒内恢复', a <= 0.02 && c <= 0.02 && d <= 0.02, `用水增大后偏差 ${c.toFixed(3)}MPa，用水减小后偏差 ${d.toFixed(3)}MPa。`, 20)
      const num = b.shown('num'), near2 = num.some(v => Math.abs(v - p() * 1000) <= 15), has = b.enter('', 300); b.run(1); const e = hold(0.3, 20)
      b.check('触摸屏显示并可修改设定压力', near2 && has && e <= 0.02, b.hmiInfo || (!has ? '触摸屏上没有数字输入框。' : !near2 ? `数字显示框读数 ${num.join('、') || '无'}，实际 ${(p() * 1000).toFixed(0)}kPa。` : `设定改为 300kPa 后，偏差仍有 ${(e * 1000).toFixed(0)}kPa。`), 20)
      b.push('SB2', 0.2).run(5); const off = (S(b, 'VF1').f ?? 0) === 0; b.run(5); b.check('按 SB2 停止', a <= 0.02 && off && (S(b, 'VF1').f ?? 0) === 0, '停止后水泵仍在运行，或没有正常运行过。', 10)
      b.fresh(q => { const w = q.comps.find(z => z.type === 'water'); if (w) { w.fault = 'ptDead'; w.props.use = 10 } }).push('SB1', 0.2); let top = 0; for (let i = 0; i < 200; i++) { b.run(0.1); top = Math.max(top, p()) } const al = b.lit('HL1') && (S(b, 'VF1').f ?? 1) === 0; b.run(8); const keep = b.lit('HL1') && (S(b, 'VF1').f ?? 1) === 0; b.push('SB2', 0.2).run(0.5)
      b.check('变送器失灵时由 PH 停泵并报警', top > 0.58 && top < 0.72 && al && keep && !b.lit('HL1'), !(top > 0.58) ? `压力最高只到 ${top.toFixed(2)}MPa，PH 没有动作过。` : !al ? `最高压力 ${top.toFixed(2)}MPa，超压后水泵没有停，或 HL1 没有亮。` : !keep ? '压力回落后自行重新启动，或报警没有保持。' : '按 SB2 后报警没有解除。', 15)
    },
  },
  {
    id: 'line', no: 21, title: '多工位加工生产线', parTime: 2200, reward: { coin: 3600, exp: 1350 }, plc: true,
    background: '四工位转盘每次转 90 度，上料、钻孔、检测、卸料同时进行。原来的控制器已经停产，由你重新编程。',
    tasks: ['按 SB1 开始自动循环：有料且各工位完成后，转盘转一格', '钻孔位：主轴先转起来，再进给到底，然后退回', '检测不合格的工件，到卸料位时先打开废品门再推出；合格品正常推出，不允许分错', '按 SB2 后做完当前一格再停，再按 SB1 接着加工', '加工超过 8 秒没有完成时停止动作，HL1 亮并保持，按 SB2 解除', '触摸屏用两个数字显示框显示合格数和废品数'],
    principle: ['步进控制：用 MW30 保存当前步。0 等料，1 各工位加工，2 发出转位信号，3 等待转盘到位。', '并行工位：每个工位各用一个 M 位记录“做完了”，全部做完才允许换步。', '检测结果跟着工件走：检测在第三位，剔除在第四位，所以要在转位的同时把结果存下来，留给下一格使用。这就是移位寄存器的思想。', '机械联锁：钻头不在上限、推杆不在后位时，绝不能转盘。'],
    preset: [...base(), hmi(), sb('SB1', 960, 'green'), sb('SB2', 1050, 'red'), lamp('HL1', 1140, 'red'), mk('RT1', 'cell', 3, 300, {}, true)],
    presetWires: baseW + comW + hmiW + sbW('SB1', 'SB2') + ' HL1:X2-PLC1:0V RT1:24V-PLC1:24V RT1:0V-PLC1:0V',
    parts: { relay: 2, terminal: 4 },
    reference: { comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 RT1:S1-PLC1:I0.2 RT1:S2-PLC1:I0.3 RT1:S3-PLC1:I0.4 RT1:S4-PLC1:I0.5 RT1:S5-PLC1:I0.6 RT1:S6-PLC1:I0.7 RT1:S7-PLC1:I1.0 RT1:S8-PLC1:I1.1 PLC1:Q0.0-RT1:Y1 PLC1:Q0.1-RT1:Y2 PLC1:Q0.2-RT1:Y3 PLC1:Q0.3-RT1:Y4 PLC1:Q0.4-RT1:Y5 PLC1:Q0.5-HL1:X1',
      program: '运行标志 | (I0.0 / M0.0) !I0.1 !M0.2 = M0.0\n按停止解除报警 | I0.1 = R:M0.2\n第3步 转盘到位，回到等料 | [MW30 == 3] I0.3 [TON T3 100ms] [MOVE 0 MW30]\n第2步 转盘已离开原位 | [MW30 == 2] !I0.3 [MOVE 3 MW30]\n全部完成，钻头和推杆都已退回 | [MW30 == 1] M1.0 M1.1 I0.4 I1.1 !M0.2 = M2.0\n检测合格，记下来 | M2.0 I0.6 = S:M3.1\n检测不合格 | M2.0 !I0.6 = R:M3.1\n第1步 完成，准备转位 | M2.0 [MOVE 2 MW30]\n第0步 有料且到位，开始加工 | M0.0 [MW30 == 0] I0.2 I0.3 I0.4 I1.1 [MOVE 1 MW30] = R:M1.0 R:M1.1 M2.1\n卸料位没有工件，直接算完成 | M2.1 !I0.7 = S:M1.1\n主轴 | [MW30 == 1] (!M1.0 / !I0.4) !M0.2 = Q0.2\n主轴转稳后进给 | Q0.2 !M1.0 [TON T0 500ms] = Q0.1\n钻到底 | [MW30 == 1] I0.5 = S:M1.0\n不合格则打开废品门 | [MW30 == 1] I0.7 !M3.1 = S:M2.2\n换步后关门 | [MW30 <> 1] = R:M2.2\n废品门 | M2.2 = Q0.4\n等门到位后推出 | [MW30 == 1] !M1.1 !M0.2 [TON T1 400ms] = Q0.3\n合格计数 | ^I1.0 M3.1 [ADD MW20 1 MW20]\n废品计数 | ^I1.0 !M3.1 [ADD MW22 1 MW22]\n推出到位 | I1.0 = S:M1.1\n转位信号 | [MW30 == 2] !M0.2 = Q0.0\n加工超时 | [MW30 == 1] !M0.2 [TON T5 8s] = S:M0.2\n报警灯 | M0.2 = Q0.5',
      symbols: { 'I0.0': '启动', 'I0.1': '停止', 'I0.2': '上料位有件', 'I0.3': '转盘到位', 'I0.4': '钻头上限', 'I0.5': '钻头下限', 'I0.6': '检测合格', 'I0.7': '卸料位有件', 'I1.0': '推出到位', 'I1.1': '推杆缩回', 'Q0.0': '转盘', 'Q0.1': '进给', 'Q0.2': '主轴', 'Q0.3': '推杆', 'Q0.4': '废品门', 'Q0.5': '报警灯', 'M0.0': '运行', 'M0.2': '超时报警', 'M1.0': '钻孔完成', 'M1.1': '卸料完成', 'M3.1': '卸料位合格', MW20: '合格数', MW22: '废品数', MW30: '步号' },
      hmi: { items: [it('t', 'text', 40, 24, 300, 44, '加工线产量', ''), it('a', 'num', 40, 100, 260, 110, '合格品', 'MW20', { unit: '件' }), it('b', 'num', 340, 100, 260, 110, '废品', 'MW22', { unit: '件' }), it('s', 'num', 40, 240, 180, 90, '步号', 'MW30'), it('r', 'lamp', 340, 240, 100, 100, '运行', 'M0.0', { color: 'green' }), it('e', 'lamp', 480, 240, 100, 100, '报警', 'M0.2', { color: 'red' })] } },
    tips: ['先列步：0 等料，1 加工，2 转位，3 等到位。每步一个网络：步号比较 + 条件 + MOVE 下一步号。', '钻孔：主轴输出后用 TON 延时 0.5 秒再进给，碰到下限置位“钻孔完成”，进给断电后自动退回。', '卸料位没有工件时，也要把“卸料完成”置位，否则头几格永远等不到。', '换到第 2 步的同一个扫描周期里，把 S5 的状态存进一个 M 位，供下一格卸料时判断开不开废品门。', '计数用推出到位的上升沿，再按刚才保存的检测结果分别加到两个 MW。'],
    mistakes: ['钻头折断：主轴还没转就进给。', '撞机：钻头或推杆还没退回就转盘。', '好坏分错：直接拿 S5 控制废品门。S5 看到的是检测位的工件，不是卸料位的。', '第一格就卡住：卸料位没有工件，等不到推出到位。'],
    verify(b) {
      const c = () => S(b, 'RT1'), n = () => (c().good ?? 0) + (c().bad ?? 0), Y = () => (c().Y ?? []) as boolean[]
      quiet(b, '上电后设备不动作', () => c().turn || c().d > 0 || c().p > 0)
      b.push('SB1', 0.2); until(b, 130, () => n() >= 14 || b.tripped.length > 0)
      b.check('连续加工 14 件，没有损坏设备', n() >= 14 && !b.tripped.length, why(b, `130 秒内只卸下 ${n()} 件。`), 30)
      b.check('合格品与废品没有分错', n() >= 14 && c().wrong === 0 && c().bad > 0, n() ? `合格 ${c().good} 件，废品 ${c().bad} 件，其中分错 ${c().wrong} 件。` : '没有卸下过工件。', 20)
      b.push('SB2', 0.2).run(9); const n1 = n(), an = c().angle, still = !c().turn && c().d < 0.02 && c().p < 0.03, num = b.shown('num')
      b.check('触摸屏合格数、废品数正确', n1 >= 14 && num.length >= 2 && num.includes(c().good) && num.includes(c().bad), b.hmiInfo || `实际合格 ${c().good}、废品 ${c().bad}，显示框读数 ${num.join('、') || '无'}。`, 15)
      b.run(8); const stop = still && c().angle === an && n() === n1; b.push('SB1', 0.2).run(14)
      b.check('按 SB2 做完当前一格后停止，可继续', n1 >= 14 && stop && n() > n1 && !b.tripped.length && c().wrong === 0, why(b, stop ? '再次启动后没有继续加工。' : '停止后转盘仍在继续循环，或钻头、推杆没有退回。'), 15)
      b.fresh(d => { const q = d.comps.find(z => z.type === 'cell'); if (q) q.fault = 'drillStuck' }).push('SB1', 0.2).run(5); const early = b.lit('HL1'); b.run(9); const al = b.lit('HL1') && !Y().some(Boolean); b.push('SB2', 0.2).run(0.5)
      b.check('钻头卡滞时超时报警', !early && al && !b.lit('HL1') && !b.tripped.length, early ? '还没有超时就报警了。' : why(b, al ? '按 SB2 后报警没有解除。' : '进给卡住 8 秒以上，HL1 没有亮，或仍有电磁阀得电。'), 10)
    },
  },
  {
    id: 'store', no: 22, title: '自动化仓库', parTime: 2400, reward: { coin: 4000, exp: 1500 }, plc: true,
    background: '备件库新装了一台堆垛机。操作员在触摸屏上输入货位，机器自动存取。空格由操作员自己选，程序不必记录每格有没有货。',
    tasks: ['触摸屏放“目标列”（1 至 4）、“目标层”（1 至 3）两个数字输入框，以及“入库”“出库”两个按钮', '入库：到出入库台取货，送到目标格放下，货叉收回', '出库：到目标格取货，送回出入库台放下', '一次作业没有完成时，新的指令和新的目标都不能影响当前作业', '列号或层号超出范围时不动作', '行走超过 8 秒没有到位时停止，HL1 亮并保持，按 SB1 复位后可重新作业'],
    principle: ['位置用数出来的：XP 每对准一列给一次信号。右行时加一，左行时减一，回到 X0 时清零。层号同理。', '先比较当前列与目标列，决定左行还是右行。相等时立即断开输出，停在对准位置。', '收到指令时把目标复制到内部变量，后面改输入框就不会影响正在做的作业。', '安全联锁：货叉收回到位才能行走；两个方向都对准才能伸叉。'],
    preset: [...base(), hmi(), sb('SB1', 960, 'blue'), lamp('HL1', 1050, 'red'), mk('SR1', 'stacker', 3, 300, {}, true)],
    presetWires: baseW + comW + hmiW + sbW('SB1') + ' HL1:X2-PLC1:0V SR1:24V-PLC1:24V SR1:0V-PLC1:0V',
    parts: { relay: 2, terminal: 4 },
    reference: { comps: [], wires: 'SR1:X0-PLC1:I0.0 SR1:XP-PLC1:I0.1 SR1:Z0-PLC1:I0.2 SR1:ZP-PLC1:I0.3 SR1:FI-PLC1:I0.4 SR1:FO-PLC1:I0.5 SR1:LD-PLC1:I0.6 SR1:IN-PLC1:I0.7 SB1:4-PLC1:I1.0 PLC1:Q0.0-SR1:Y1 PLC1:Q0.1-SR1:Y2 PLC1:Q0.2-SR1:Y3 PLC1:Q0.3-SR1:Y4 PLC1:Q0.4-SR1:Y5 PLC1:Q0.5-HL1:X1',
      program: '右行时列号加一 | ^I0.1 Q0.0 [ADD MW20 1 MW20]\n左行时列号减一 | ^I0.1 Q0.1 [SUB MW20 1 MW20]\n出入库台为第 0 列 | I0.0 [MOVE 0 MW20]\n上升时层号加一 | ^I0.3 Q0.2 [ADD MW22 1 MW22]\n下降时层号减一 | ^I0.3 Q0.3 [SUB MW22 1 MW22]\n最低层为 0 | I0.2 [MOVE 0 MW22]\n目标有效且空闲 | [MW30 == 0] [MW40 >= 1] [MW40 <= 4] [MW42 >= 1] [MW42 <= 3] !M0.2 !I0.6 = M2.0\n复位后回原点 | ^I1.0 M0.2 [MOVE 9 MW30] = R:M0.2\n第9步 已回到出入库台 | [MW30 == 9] I0.0 I0.2 I0.4 [MOVE 0 MW30]\n第6步 收叉完成，作业结束 | [MW30 == 6] I0.4 [MOVE 0 MW30]\n第5步 伸叉到位 | [MW30 == 5] I0.5 [TON T1 200ms] [MOVE 6 MW30]\n第4步 到达第二个位置 | [MW30 == 4] M2.3 [MOVE 5 MW30]\n第3步 收叉完成，换第二个目标 | [MW30 == 3] I0.4 [MOVE MW44 MW24] [MOVE MW46 MW26] [MOVE 4 MW30]\n第2步 伸叉到位 | [MW30 == 2] I0.5 [TON T2 200ms] [MOVE 3 MW30]\n第1步 到达第一个位置 | [MW30 == 1] M2.3 [MOVE 2 MW30]\n入库：先去出入库台，再去货格 | ^M10.0 M2.0 I0.7 [MOVE 0 MW24] [MOVE 0 MW26] [MOVE MW40 MW44] [SUB MW42 1 MW46] [MOVE 1 MW30]\n出库：先去货格，再回出入库台 | ^M10.1 M2.0 [MW30 == 0] [MOVE MW40 MW24] [SUB MW42 1 MW26] [MOVE 0 MW44] [MOVE 0 MW46] [MOVE 1 MW30]\n允许行走：货叉已收回 | ([MW30 == 1] / [MW30 == 4]) I0.4 !M0.2 = M2.1\n两个方向都已对准目标 | M2.1 [MW20 == MW24] [MW22 == MW26] I0.1 I0.3 [TON T0 200ms] = M2.3\n右行 | M2.1 [MW20 < MW24] = Q0.0\n左行 | (M2.1 [MW20 > MW24] / [MW30 == 9] I0.4 !I0.0) !Q0.0 = Q0.1\n上升 | M2.1 [MW22 < MW26] = Q0.2\n下降 | (M2.1 [MW22 > MW26] / [MW30 == 9] I0.4 !I0.2) !Q0.2 = Q0.3\n伸叉 | ([MW30 == 2] / [MW30 == 5]) !M0.2 = Q0.4\n换步瞬间 | [MW30 <> MW34] = M2.4\n记住本步号 | [MOVE MW30 MW34]\n一步超过 8 秒 | [MW30 > 0] !M2.4 !M0.2 [TON T5 8s] = S:M0.2\n报警灯 | M0.2 = Q0.5',
      symbols: { 'I0.0': '出入库台列', 'I0.1': '列对准', 'I0.2': '最低层', 'I0.3': '层对准', 'I0.4': '货叉收回', 'I0.5': '货叉伸出', 'I0.6': '叉上有货', 'I0.7': '入库台有货', 'I1.0': '复位', 'Q0.0': '右行', 'Q0.1': '左行', 'Q0.2': '上升', 'Q0.3': '下降', 'Q0.4': '伸叉', 'Q0.5': '报警灯', 'M10.0': '入库指令', 'M10.1': '出库指令', 'M0.2': '超时报警', 'M2.0': '可接指令', 'M2.1': '允许行走', 'M2.3': '已对准', MW20: '当前列', MW22: '当前层', MW24: '目标列A', MW26: '目标层A', MW30: '步号', MW40: '输入列', MW42: '输入层', MW44: '第二目标列', MW46: '第二目标层' },
      hmi: { items: [it('t', 'text', 40, 20, 300, 44, '备件库', ''), it('c', 'input', 40, 80, 200, 90, '目标列', 'MW40', { min: 0, max: 9 }), it('l', 'input', 270, 80, 200, 90, '目标层', 'MW42', { min: 0, max: 9 }), it('i', 'btn', 40, 200, 200, 80, '入库', 'M10.0', { mode: 'hold', color: 'green' }), it('o', 'btn', 270, 200, 200, 80, '出库', 'M10.1', { mode: 'hold', color: 'blue' }), it('x', 'num', 520, 80, 120, 90, '当前列', 'MW20'), it('s', 'num', 660, 80, 110, 90, '步号', 'MW30'), it('a', 'alarm', 40, 320, 700, 120, '报警', '', { alarms: [{ a: 'M0.2', msg: '行走超时，请检查列对准开关' }] })] } },
    tips: ['先做计数：列对准的上升沿串上右行输出，ADD 当前列；串上左行输出，SUB 当前列。', '作业分六步：走到位置一、伸叉、收叉、走到位置二、伸叉、收叉。入库和出库只是两个位置互换。', '收到指令时用 MOVE 把两个位置的列、层都存好，再把步号置 1。空闲（步号为 0）时才接受指令。', '行走输出：允许行走 + 当前列小于目标列就右行，大于就左行。层也一样。', '输入层号从 1 开始，内部层号从 0 开始，记得减一。', '步号大的网络放前面，避免一个扫描周期连跳几步。'],
    mistakes: ['撞机：货叉没有收回就行走，或没有对准就伸叉。', '列号越数越偏：行走方向和加减没有对应，或用了普通触点而不是上升沿。', '作业途中改了输入框，机器就跑偏了：没有保存目标。', '存进已有货的格子会撞坏货架。选格由操作员负责，验收时不会这样做。'],
    verify(b) {
      const s = () => S(b, 'SR1'), slot = (c: number, l: number) => !!s().slots?.[c - 1]?.[l - 1], set = (c: number, l: number) => b.enter('列', c) && b.enter('层', l), idle = () => s().f < 0.03 && !s().Y?.some(Boolean)
      const ready = set(1, 1) && b.hasBtn('入库') && b.hasBtn('出库')
      quiet(b, '上电后堆垛机不动作', () => s().x > 0.05 || s().f > 0)
      b.check('触摸屏控件齐全', ready, b.hmiInfo || '需要标签含“列”“层”的两个数字输入框，以及“入库”“出库”两个按钮。', 5)
      const put = (c: number, l: number) => { set(c, l); b.run(0.3).tap('入库'); until(b, 40, () => (slot(c, l) && idle()) || b.tripped.length > 0); b.run(1) }
      put(2, 3); const a = slot(2, 3); put(4, 1); const c = slot(4, 1); b.run(3); put(1, 2); const d = slot(1, 2)
      b.check('入库到指定货格', a && c && d && s().nIn === 3 && !b.tripped.length, why(b, `依次要求第 2 列第 3 层、第 4 列第 1 层、第 1 列第 2 层，实际存入 ${s().nIn ?? 0} 件。`), 25)
      set(2, 3); b.run(0.3).tap('出库'); until(b, 40, () => (s().nOut > 0 && idle()) || b.tripped.length > 0); const o = !slot(2, 3) && s().nOut === 1 && slot(4, 1) && slot(1, 2)
      b.check('从指定货格出库', a && o && !b.tripped.length, why(b, a ? `要求取出第 2 列第 3 层，实际出库 ${s().nOut ?? 0} 件。` : '入库没有成功，无法检验出库。'), 20)
      b.run(4); set(3, 2); b.run(0.3).tap('入库').run(3); set(1, 1); b.run(0.2).tap('出库').run(0.5).tap('入库'); until(b, 40, () => (s().nIn > 3 && idle()) || b.tripped.length > 0); b.run(6)
      b.check('作业中不受新指令影响', a && slot(3, 2) && !slot(1, 1) && s().nIn === 4 && s().nOut === 1 && !b.tripped.length, why(b, '入库第 3 列第 2 层的途中改了目标并按了按钮，工件没有准确存到原来的格子，或多做了一次作业。'), 15)
      const n0 = s().nIn; set(7, 1); b.run(0.3).tap('入库').run(8); set(2, 5); b.run(0.3).tap('入库').run(8); set(0, 1); b.run(0.3).tap('入库').run(8)
      const bad = [...[0, 1, 2, 3].flatMap(i => [1, 2, 3].map(l => slot(i + 1, l)))].filter(Boolean).length; b.check('目标超出范围时不会乱走', a && !b.tripped.length && bad === 3 + (s().nIn - n0) && !(s().f > 0), why(b, '输入第 7 列、第 5 层或第 0 列后，堆垛机走出了货架或停在半途。'), 10)
      b.fresh(q => { const z = q.comps.find(w => w.type === 'stacker'); if (z) z.fault = 'xpDead' }).run(0.2); set(3, 1); b.run(0.3).tap('入库').run(3); const early = b.lit('HL1'); b.run(16); const al = b.lit('HL1') && !s().Y?.some(Boolean); const z = b.sim.doc.comps.find(w => w.type === 'stacker'); if (z) z.fault = undefined
      b.push('SB1', 0.3).run(10); const clr = !b.lit('HL1'); if (!s().load) put(3, 1)
      b.check('列对准开关失灵时停止报警，复位后恢复', !early && al && clr && (s().load || slot(3, 1)) && !b.tripped.length, why(b, early ? '还没有超时就报警了。' : !al ? '行走超过 8 秒没有到位，HL1 没有亮，或仍有输出。' : !clr ? '按 SB1 后报警没有解除。' : '复位后不能重新作业。'), 15)
    },
  },
  {
    id: 'mixed', no: 23, title: '综合故障排查', parTime: 1800, reward: { coin: 4500, exp: 1600 }, plc: true, repair: true,
    background: '分拣线停产检修后，几个班组都动过它，现在问题不止一个。电路、程序、触摸屏都可能有毛病。请逐一找出并修好。',
    tasks: ['恢复分拣线全部功能：SB1 启动，SB2 停止，三种工件各进各的料箱', '触摸屏上的金属、白色、黑色数量要与实际一致', '至少有五处问题，分布在主电路、控制线路、传感器、程序和触摸屏里', '损坏的元件点选后可以“更换新件”，断开的导线可以“更换并紧固”'],
    principle: ['先分层：设备完全不动，查电源和主电路；能动但动作不对，查传感器和程序；只有数字不对，查触摸屏绑定。', '看 PLC 输入监控：按下按钮，对应的输入位没有变绿，问题就在 PLC 之外；变绿了却没有输出，问题在程序。', '电动机嗡嗡响、电流偏大、转不动，多半是缺相。停电后用通断档逐极测量。', '一次只改一处，改完就试。几处故障叠在一起时，修好一处，现象不一定马上消失。'],
    preset: SORT.preset, presetWires: SORT.presetWires, parts: { relay: 1, terminal: 3 }, reference: SORT.reference,
    prepare(d) {
      const c = (id: string) => d.comps.find(q => q.id === id)!, w = (a: string, b: string) => d.wires.find(q => q.a === a && q.b === b)!
      c('QF1').fault = 'poleOpen'; c('ST1').fault = 'noSignal'; w('SB2:4', 'PLC1:I0.1').fault = 'open'
      // 有人改过程序：推杆 2 推出时间被改短，黑色件计数用错了传感器
      c('PLC1').program = parseLadder(SORT.reference.program!.replace('[TP T1 500ms]', '[TP T1 50ms]').replace('^I0.5 [ADD MW24', '^I0.4 [ADD MW24'), SORT.reference.symbols)
      const i = c('HMI1').hmi!.items; i.find(q => q.id === 'b')!.a = 'MW26'
    },
    tips: ['先送电按 SB1。电动机声音异常、转不动，停电后用通断档测 QF1 三个极。', '皮带转起来后按 SB2，看 PLC 监控里 I0.1 有没有变化。没有变化，就从按钮到输入点逐段检查。', '金属件经过推杆 1 时，看 ST1 的 S2 有没有信号输出。', '推杆 2 只伸出一点就缩回：检查程序里 T1 的时间，应当与推杆 1 相同。', '核对计数网络用的输入点：黑色件应当数末端光电 I0.5。再核对触摸屏白色数量绑定的变量，应为 MW22。'],
    mistakes: ['只修好最明显的一处就提交：其他故障还在。', '怀疑什么就换什么：先测量再更换，才知道原因。'],
    verify: b => SORT.verify(b),
  },
  {
    id: 'free', no: 24, title: '独立设计自动化工厂', parTime: 4200, reward: { coin: 8000, exp: 3000 }, plc: true,
    background: '毕业考核。车间里只有电源和两台机械设备：一条装箱传送带，一只供料水箱。控制柜只装好了最上面一根导轨，其余导轨、元件、线路、程序、画面全部由你决定。',
    tasks: ['触摸屏上放“启动”和“停止”按钮，控制整个系统', '传送带每落下 5 件停下等待换箱，等待 2 至 10 秒后自动继续', '水箱自动保持液位在 30% 至 80% 之间，每次都要补到 70% 以上再停泵', '触摸屏用数字显示框显示累计件数，并显示液位百分比', '装一只急停按钮：拍下后两台电动机立即停止，松开后不能自行恢复', '变送器失灵时水箱不能溢出', '主电路要有短路和过载保护，电动机外壳接地'],
    principle: ['先定方案再动手：列出输入输出点，画出主电路，再写程序，最后做画面。', '传送带由 M1 拖动，水泵由 M2 拖动，都要按正确相序接线。', '急停用常闭触点，断线也会停机。更稳妥的做法是让急停直接切断接触器线圈的电源。', '验收只看设备表现，不限定用什么元件、怎样接线。'],
    bare: true,
    preset: [mk('DR1', 'rail', 0, 44, {}, true), mk('PS1', 'power3', 0, 50, {}, true), mk('M1', 'motor3', 3, 44, { load: 0.4, J: 0.3 }, true), mk('CV1', 'conveyor', 3, 262, {}, true), mk('M2', 'motor3', 3, 690, { load: 0.4, J: 0.3 }, true), mk('TK1', 'tank', 3, 910, { use: 60, motor: 'M2' }, true)],
    parts: { rail: 2, qf3: 3, qf1: 4, fuse: 6, psu24: 1, contactor: 4, mlock: 1, relay: 6, timer: 2, thermal: 2, vfd: 2, plc: 1, plcext: 1, plcai: 1, hmi: 1, btnNO: 4, btnNC: 4, estop: 2, selector: 2, lamp: 6, buzzer: 1, terminal: 8 },
    reference: {
      comps: [mk('DR2', 'rail', 1, 44), mk('DR3', 'rail', 2, 44), mk('QF1', 'qf3', 0, 250), mk('QF2', 'qf1', 0, 366), mk('PLC1', 'plc', 0, 420), mk('HMI1', 'hmi', 0, 945), mk('KM1', 'contactor', 1, 60, { coil: 'DC24' }), mk('KM2', 'contactor', 1, 210, { coil: 'DC24' }), mk('EA1', 'plcai', 1, 360), mk('SE1', 'estop', 1, 960), mk('HL1', 'lamp', 1, 1060, { U: 'DC24', color: 'red' }), mk('FR1', 'thermal', 2, 65), mk('FR2', 'thermal', 2, 215)],
      wires: baseW + comW + hmiW + [1, 2].map(n => ` QF1:2-KM${n}:L1 QF1:4-KM${n}:L2 QF1:6-KM${n}:L3 KM${n}:T1-FR${n}:L1 KM${n}:T2-FR${n}:L2 KM${n}:T3-FR${n}:L3 FR${n}:T1-M${n}:U FR${n}:T2-M${n}:V FR${n}:T3-M${n}:W M${n}:PE-PS1:PE KM${n}:A2-FR${n}:95 FR${n}:96-PLC1:0V`).join('') + ' PLC1:24V-SE1:1 SE1:2-PLC1:I0.0 PLC1:24V-CV1:24V PLC1:0V-CV1:0V CV1:S1-PLC1:I0.1 PLC1:24V-TK1:24V PLC1:0V-TK1:0V TK1:HH-PLC1:I0.2 TK1:LT-EA1:AI0 EA1:M-PLC1:0V PLC1:Q0.0-KM1:A1 PLC1:Q0.1-KM2:A1 PLC1:Q0.2-HL1:X1 HL1:X2-PLC1:0V',
      program: '系统运行 | (M10.0 / M0.0) !M10.1 I0.0 = M0.0\n累计件数 | ^I0.1 [ADD MW22 1 MW22]\n每箱 5 件 | I0.1 [CTU C0 5 T0]\n换箱 4 秒 | C0 [TON T0 4s]\n传送带 | M0.0 !C0 = Q0.0\n液位换算 | [MUL AIW0 100 MD4] [DIV MD4 27648 MW20]\n低于 35% 要水 | [MW20 < 35] = S:M0.1\n高于 75% 停 | [MW20 > 75] = R:M0.1\n超高液位报警 | I0.2 = S:M0.2\n按停止解除 | M10.1 = R:M0.2\n水泵 | M0.0 M0.1 !I0.2 !M0.2 = Q0.1\n报警灯 | (M0.2 / !I0.0) = Q0.2',
      symbols: { 'I0.0': '急停正常', 'I0.1': '落料光电', 'I0.2': '超高液位', 'M10.0': '启动', 'M10.1': '停止', 'M0.0': '系统运行', 'M0.1': '要水', 'M0.2': '超高报警', 'Q0.0': '传送带', 'Q0.1': '水泵', 'Q0.2': '报警灯', MW20: '液位%', MW22: '累计件数' },
      hmi: { items: [it('t', 'text', 30, 16, 300, 40, '包装车间总控', ''), it('s', 'btn', 30, 70, 160, 70, '启动', 'M10.0', { mode: 'hold', color: 'green' }), it('p', 'btn', 210, 70, 160, 70, '停止', 'M10.1', { mode: 'hold', color: 'red' }), it('n', 'num', 30, 160, 340, 100, '累计件数', 'MW22', { unit: '件' }), it('b', 'belt', 30, 290, 340, 120, '传送带', 'Q0.0'), it('l', 'level', 410, 70, 160, 340, '液位', 'MW20', { min: 0, max: 100, unit: '%' }), it('m', 'motor', 610, 70, 150, 120, '水泵', 'Q0.1'), it('a', 'lamp', 630, 220, 110, 110, '报警', 'M0.2', { color: 'red' })] },
    },
    tips: ['把第 13 关（计数传送带）和第 16 关（水箱液位）的做法合到一台 PLC 上。', '两台电动机各用一只接触器和一只热继电器，95-96 串在各自的线圈回路。', '接触器线圈要选 DC24V，才能由 PLC 的 24V 输出驱动。', '急停常闭触点接一个输入点，在程序里串进系统运行标志，断开后运行标志不会自己恢复。', '水箱另接 HH 超高液位开关，常闭触点串在水泵输出里。', '触摸屏：启动、停止按钮绑定 M 区位地址；累计件数用数字显示框；液位用液位控件或仪表盘。'],
    mistakes: ['两套设备的中间变量地址重复，互相干扰。', '急停只停了一台电动机。', '忘了给控制电源单独加断路器，一处短路全厂停电。'],
    verify(b) {
      const lv = () => (S(b, 'TK1').lv ?? 0) as number, m1 = () => b.energized('M1'), m2 = () => b.energized('M2'), es = b.sim.doc.comps.filter(c => c.type === 'estop').map(c => c.id), start = () => b.tap('启动')
      const type = (d: { comps: { type: string; fault?: string; props: Record<string, unknown> }[] }, t: string) => d.comps.find(c => c.type === t)!
      b.fresh().run(2); b.check('送电安全，设备不自行启动', !b.tripped.length && !m1() && !m2(), b.tripped.length ? b.tripText : '没有按启动，电动机就得电了。', 10)
      b.check('触摸屏有启动、停止按钮并能通信', b.hasBtn('启动') && b.hasBtn('停止') && !b.hmiInfo, b.hmiInfo || '找不到标签含“启动”“停止”的按钮。', 5)
      start(); let stop = 0, hi = 0, lo = 1, full = false, was = false; const pause: number[] = [], tops: number[] = []
      for (let i = 0; i < 1100; i++) { b.run(0.1); if (m1()) { if (stop > 0.5 && S(b, 'CV1').n) pause.push(stop); stop = 0 } else stop += 0.1; const p = m2(); if (was && !p) { tops.push(lv()); full = true } was = p; hi = Math.max(hi, lv()); if (full) lo = Math.min(lo, lv()) }
      const c = S(b, 'CV1'), carts: number[] = c.cartons ?? [], okC = carts.length >= 4 && carts.every(n => n === 5), okL = tops.length >= 1 && lo >= 0.28 && hi <= 0.82 && tops.every(t => t >= 0.7)
      b.check('每箱正好 5 件，换箱后自动继续', okC && pause.length >= 3 && pause.every(p => p >= 1.8 && p <= 10.3), why(b, carts.length ? `各箱件数：${carts.join('、')}；停带时间：${pause.map(p => p.toFixed(1) + 's').join('、') || '无'}。` : `110 秒内没有完成换箱，共落料 ${c.n ?? 0} 件。`), 20)
      b.check('液位保持在 30% 至 80%，补水到 70% 以上', okL && !b.tripped.length, why(b, tops.length ? `最低 ${(lo * 100).toFixed(0)}%，最高 ${(hi * 100).toFixed(0)}%，停泵液位 ${tops.map(t => (t * 100).toFixed(0) + '%').join('、')}。` : `水泵没有完成过一次补水，最高液位 ${(hi * 100).toFixed(0)}%。`), 20)
      const num = b.shown('num'), lev = b.shown('level', 'gauge', 'bar', 'num'); b.check('触摸屏显示件数和液位', num.includes(c.n) && c.n > 0 && lev.some(v => Math.abs(v - lv() * 100) <= 3.5), b.hmiInfo || `实际 ${c.n ?? 0} 件、液位 ${(lv() * 100).toFixed(0)}%；画面数值 ${lev.join('、') || '无'}。`, 10)
      b.tap('停止').run(1.5); const off = !m1() && !m2(); b.run(20); b.check('按停止后全部停止', okC && off && !m1() && !m2(), '停止后仍有电动机运行，或没有正常运行过。', 10)
      const both = () => { b.fresh(d => { const t = type(d, 'tank'); t.props.use = 100 }); start(); until(b, 60, () => m1() && m2()); return m1() && m2() }
      const run = both(); for (const e of es) b.set(e, true); b.run(1.2); const dead = !m1() && !m2(); for (const e of es) b.set(e, false); b.run(4)
      b.check('急停立即停机，松开后不自行恢复', es.length > 0 && run && dead && !m1() && !m2(), !es.length ? '没有安装急停按钮。' : !run ? '两台电动机没有同时运行过，无法检验。' : !dead ? '拍下急停后仍有电动机得电。' : '急停松开后设备自行启动。', 15)
      b.fresh(d => { type(d, 'tank').fault = 'ltDead' }); start(); b.run(60); const spill = b.tripped.length > 0, end = m2(); b.check('变送器失灵时水箱不溢出', okL && !spill && !end, spill ? b.tripText : '变送器没有信号时水泵一直不停，或水箱没有正常补过水。', 10)
      for (const m of ['M1', 'M2']) { b.fresh(d => { d.comps.find(q => q.id === m)!.props.load = 3; type(d, 'tank').props.use = 100 }); start(); until(b, 60, () => b.energized(m)); const on = b.energized(m); let off = 0; for (let t = 0; on && t < 75; t++) { b.run(1); off = b.energized(m) ? 0 : off + 1 } b.check(`${m} 过载保护`, on && off >= 15 && !S(b, m).dmg, on ? '带 3 倍负载运行 60 秒，保护没有切断电动机。' : '电动机没有启动。', 5) }
      b.fresh(d => { d.wires.push({ id: 'test-short', a: 'M1:U', b: 'M1:V', color: 'black', no: '' }) }); start(); b.run(1); b.check('短路由本柜保护切断', b.tripped.length > 0 && !b.upstreamTripped, b.upstreamTripped ? '电动机短路时，车间上级断路器越级跳闸。请在进线后串入断路器或熔断器。' : '在 M1 模拟短路，没有保护动作。', 5)
      b.fresh(); const g = ['M1', 'M2'].every(m => (b.probe(m + ':PE', 'PS1:PE') ?? Infinity) < 1); b.check('电动机外壳接地', g, 'M1 或 M2 的 PE 没有和进线 PE 连通。', 5)
    },
  },
]
