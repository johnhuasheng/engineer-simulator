import type { Bench } from './bench'
import { makeComp as mk } from './docs'
import type { Level } from './levels'
import { base, baseW, sb, sbW } from './plcLevels'

/* 第五章公共配置：两台 PLC 各有自己的断路器，可以单独断电。主电路与供电已接好 */
const com = ' PLC1:0V-PLC1:1M QF2:2-PLC1:1L QF1:2-QF3:1 QF3:2-PLC2:L PLC2:N-PS1:N PLC2:PE-PS1:PE PLC2:0V-PLC2:1M QF3:2-PLC2:1L'
const second = () => [mk('QF3', 'qf1', 1, 420, {}, true), mk('PLC2', 'plc', 1, 470, {}, true)]
const motor = (n: number, x: number) => [mk('KM' + n, 'contactor', 1, x, {}, true), mk('FR' + n, 'thermal', 2, x + 5, {}, true), mk('M' + n, 'motor3', 3, 60 + (n - 1) * 260, {}, true)]
const motorW = (n: number) => ` QF1:2-KM${n}:L1 QF1:4-KM${n}:L2 QF1:6-KM${n}:L3 KM${n}:T1-FR${n}:L1 KM${n}:T2-FR${n}:L2 KM${n}:T3-FR${n}:L3 FR${n}:T1-M${n}:U FR${n}:T2-M${n}:V FR${n}:T3-M${n}:W M${n}:PE-PS1:PE KM${n}:A2-FR${n}:95 FR${n}:96-PS1:N`
const lamp = (id: string, x: number, color: string) => mk(id, 'lamp', 1, x, { color }, true)

/** 失败时附上两台 PLC 的实际状态 */
const info = (b: Bench) => b.tripped.length ? b.tripText : ['PLC1', 'PLC2'].map(id => { const s = b.sim.st[id]; return `${id}${!s?.ok ? ' 没有得电' : s.err ? ' 程序有错误，没有运行' : ' 正在运行'}` }).join('，') + '。'
const quietStart = (b: Bench, ...motors: string[]) => { b.fresh().run(1.5); const up = b.sim.st.PLC1?.run && b.sim.st.PLC2?.run, self = motors.some(m => b.energized(m)); b.check('上电后两台 PLC 都运行，电动机不自行启动', !b.tripped.length && !!up && !self, self ? '没有按启动，电动机就得电了。' : info(b), 10) }

export const NET_LEVELS: Level[] = [
  {
    id: 'remote', no: 25, title: '两台 PLC 远程启停', parTime: 1500, reward: { coin: 3200, exp: 1200 }, plc: true,
    background: '排风机装在屋顶，由屋顶的 PLC2 控制。按钮和指示灯在值班室，接在 PLC1 上。两台 PLC 之间只有一根网线。',
    tasks: ['在值班室按 SB1，屋顶的 M1 启动并保持；按 SB2 停止', 'HL1 表示风机接触器真的吸合了，不是表示“已经发出命令”', '与 PLC2 通信中断时 HL2 亮，HL1 灭；恢复后 HL2 灭，风机不能自行启动', 'PLC1 断电时，屋顶的风机要在 1.5 秒内停下，来电后不能自行启动'],
    principle: ['GET 把对方 PLC 的一个字读到本机。两台 PLC 各有自己的 M 区，同名地址互不相干。', '传递位的办法：先把位放进一个字，例如 M10.0 属于 MW10。对方把 MW10 读到 MW40，就在 M40.0 看到这个位。', '通信中断时，GET 后面的能流断开，但上一次读到的数据还留在内存里。只看数据、不看通信状态，会一直执行过期的命令。', '反馈信号取自接触器的辅助常开触点 13-14。线圈断路时命令还在，触点却不会闭合。'],
    preset: [...base(), ...second(), sb('SB1', 960, 'green'), sb('SB2', 1040, 'red'), lamp('HL1', 1120, 'green'), lamp('HL2', 1200, 'red'), ...motor(1, 60)],
    presetWires: baseW + com + sbW('SB1', 'SB2') + motorW(1) + ' HL1:X2-PS1:N HL2:X2-PS1:N',
    parts: { relay: 1, terminal: 3 },
    reference: {
      comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:Q0.0-HL1:X1 PLC1:Q0.1-HL2:X1 PLC2:Q0.0-KM1:A1 PLC2:24V-KM1:13 KM1:14-PLC2:I0.0',
      program: '读屋顶状态，M0.1 表示通信正常 | !M200.0 [GET PLC2 MW20 MW30] = M0.1\n启动命令，通信中断就撤销 | (I0.0 / M10.0) !I0.1 M0.1 = M10.0\n风机已运行 | M0.1 M30.0 = Q0.0\n通信中断 | !M0.1 = Q0.1',
      symbols: { 'I0.0': '启动 SB1', 'I0.1': '停止 SB2', 'M0.1': '通信正常', 'M10.0': '启动命令', 'M30.0': '风机反馈', 'Q0.0': '运行灯', 'Q0.1': '通信故障灯' },
      programs: { PLC2: { program: '读值班室命令，M1.0 表示通信正常 | !M200.0 [GET PLC1 MW10 MW40] = M1.0\n通信正常且有命令才运行 | M1.0 M40.0 = Q0.0\n接触器反馈 | I0.0 = M20.0', symbols: { 'I0.0': '接触器反馈', 'M1.0': '通信正常', 'M40.0': '启动命令', 'M20.0': '反馈给值班室', 'Q0.0': '风机' } } },
    },
    tips: ['编程界面左上角可以切换正在编程的 PLC，两台都要写程序。', 'PLC1：用启保停把命令存到 M10.0，它属于 MW10。', 'PLC2：用一个常闭触点（例如没有用到的 M200.0）让 GET 一直执行，把 PLC1 的 MW10 读到本机 MW40，再用 M40.0 控制输出。', 'GET 右边接一个线圈，例如 M1.0，它就是“通信正常”。把它串进风机的条件里。', '反馈：PLC2 把接触器触点存到 M20.0，PLC1 用 GET 读 MW20 到 MW30，用“通信正常”串 M30.0 点亮 HL1。', '恢复后不自启：把 PLC1 的“通信正常”串进启保停，通信一断命令就撤销。'],
    mistakes: ['PLC1 断电后风机不停：PLC2 只看读来的命令，没有看通信是否正常。', '线圈坏了运行灯还亮：灯接的是命令，不是反馈。', '通信恢复后风机自己转起来：启动命令没有在通信中断时撤销。', '数据对不上：GET 的第一个地址是对方的，第二个才是本机的。'],
    verify(b) {
      const on = () => b.energized('M1'), start = () => { b.fresh().run(0.5); b.push('SB1').run(1.5); return on() }
      quietStart(b, 'M1')
      b.fresh().run(0.5); b.push('SB1').run(3); const run = on() && b.running('M1'), l1 = b.lit('HL1'), l2 = b.lit('HL2')
      b.check('按 SB1 风机启动并保持', run, '松开 SB1 后风机没有运行。' + info(b), 20)
      b.check('运行时 HL1 亮、HL2 灭', run && l1 && !l2, !run ? '风机没有运行过。' : !l1 ? '风机在运行，HL1 没有亮。' : '通信正常，HL2 却亮着。', 10)
      b.push('SB2').run(1); b.check('按 SB2 风机停止', run && !on() && !b.lit('HL1'), run ? '按 SB2 后风机仍得电，或 HL1 没有灭。' : '风机没有运行过。', 10)
      b.fresh(d => { d.comps.find(c => c.id === 'KM1')!.fault = 'coilOpen' }).run(0.5); b.push('SB1').run(1.5)
      b.check('HL1 反映真实运行状态', run && l1 && !b.lit('HL1'), run && l1 ? '假设 KM1 线圈断路：风机没有转，HL1 却亮了。' : '运行时 HL1 没有亮过，无法检验。', 15)
      let was = start(); b.set('QF3', false).run(1.5); const dark = !b.lit('HL1'), warn = b.lit('HL2'); b.set('QF3', true).run(3); const self = on()
      b.check('屋顶 PLC2 断电时值班室报警', was && dark && warn && !b.lit('HL2'), !was ? '风机没有运行过。' : !warn ? 'PLC2 断电后 HL2 没有亮。' : !dark ? 'PLC2 断电后 HL1 仍亮着，显示的是过期数据。' : '通信恢复后 HL2 没有灭。', 15)
      b.check('通信恢复后不自行启动', was && !self, was ? 'PLC2 重新得电后，没有人按启动，风机自己转了。' : '风机没有运行过。', 10)
      was = start(); b.set('QF2', false).run(1.5); const stopped = !on(); b.set('QF2', true).run(3); const again = on(); b.push('SB1').run(1.5)
      b.check('值班室 PLC1 断电时风机停机', was && stopped && !again && on(), !was ? '风机没有运行过。' : !stopped ? 'PLC1 断电 1.5 秒后风机仍在运行，这时值班室已经无法停机。' : again ? 'PLC1 重新得电后，没有人按启动，风机自己转了。' : '恢复供电后按 SB1 不能重新启动。', 20)
    },
  },
  {
    id: 'relaybelt', no: 26, title: '两段输送机联锁', parTime: 1700, reward: { coin: 3600, exp: 1350 }, plc: true,
    background: '两段输送机首尾相接，各有一台 PLC。上段 M1 归 PLC1，下段 M2 归 PLC2。上次下段停了上段没停，物料堆了一地。',
    tasks: ['按 SB1：下段 M2 先启动，确认运转后上段 M1 才启动', '按 SB2：上段 M1 立即停，下段 M2 再运行 5 秒，把物料送完后停', '下段因任何原因停下时，上段要在 1 秒内停', '通信中断时上段要在 1 秒内停'],
    principle: ['逆着物料方向启动，顺着物料方向停止，接口处就不会堆料。', '上段能不能运行，要看下段“真的在转”，所以用 KM2 的辅助触点作反馈，而不是用启动命令。', 'TOF 断电延时：输入断开后，输出再保持一段时间，适合“停机前送完物料”。', '通信状态也是联锁条件。收不到下段的消息，就当作下段已经停了。'],
    preset: [...base(), ...second(), sb('SB1', 980, 'green'), sb('SB2', 1080, 'red'), ...motor(1, 60), ...motor(2, 215)],
    presetWires: baseW + com + sbW('SB1', 'SB2') + motorW(1) + motorW(2),
    parts: { relay: 1, terminal: 3 },
    reference: {
      comps: [], wires: 'SB1:4-PLC1:I0.0 SB2:4-PLC1:I0.1 PLC1:Q0.0-KM1:A1 PLC2:Q0.0-KM2:A1 PLC2:24V-KM2:13 KM2:14-PLC2:I0.0',
      program: '读下段状态，M0.1 表示通信正常 | !M200.0 [GET PLC2 MW20 MW30] = M0.1\n运行命令，通信中断就撤销 | (I0.0 / M10.0) !I0.1 M0.1 = M10.0\n下段真的在转，上段才能转 | M10.0 M0.1 M30.0 = Q0.0',
      symbols: { 'I0.0': '启动 SB1', 'I0.1': '停止 SB2', 'M0.1': '通信正常', 'M10.0': '运行命令', 'M30.0': '下段反馈', 'Q0.0': '上段 M1' },
      programs: { PLC2: { program: '读上段命令，M1.0 表示通信正常 | !M200.0 [GET PLC1 MW10 MW40] = M1.0\n命令撤销后再送 5 秒 | M1.0 M40.0 [TOF T1 5s] = Q0.0\n下段反馈 | I0.0 = M20.0', symbols: { 'I0.0': 'KM2 反馈', 'M1.0': '通信正常', 'M40.0': '运行命令', 'M20.0': '反馈给上段', 'Q0.0': '下段 M2' } } },
    },
    tips: ['两台 PLC 都要写程序，编程界面左上角切换。', 'PLC1 用启保停产生命令 M10.0，PLC2 用 GET 把 PLC1 的 MW10 读到 MW40。', 'PLC2：通信正常串 M40.0，后面接 TOF 定时器 5 秒，再输出 Q0.0。', '反馈：KM2 的 13-14 接 PLC2 的输入，存到 M20.0。PLC1 用 GET 读 MW20 到 MW30。', 'PLC1 的上段输出要同时满足三个条件：命令、通信正常、下段反馈。'],
    mistakes: ['两段同时启动：上段用的是命令，没有等下段的反馈。', '下段跳闸后上段还在送料：没有把反馈串进上段的输出。', 'PLC2 断电后上段不停：只看了留在内存里的旧反馈，没有看通信是否正常。', '按停止后下段立即停：把 TON 当成了 TOF。'],
    verify(b) {
      const m1 = () => b.energized('M1'), m2 = () => b.energized('M2'), start = () => { b.fresh().run(0.5); b.push('SB1').run(8); return m1() && m2() }
      /** 上段在给定时间内停下所用的秒数，没停返回 Infinity */
      const stopTime = (max: number) => { let t = 0; while (m1() && t < max) { b.run(0.05); t += 0.05 } return m1() ? Infinity : t }
      quietStart(b, 'M1', 'M2')
      b.fresh().run(0.5); b.set('SB1', true); let t1 = -1, t2 = -1; for (let i = 0; i < 200; i++) { if (i === 8) b.set('SB1', false); b.run(0.05); if (t1 < 0 && m1()) t1 = i * 0.05; if (t2 < 0 && m2()) t2 = i * 0.05 }
      const run = m1() && m2()
      b.check('下段先启动，上段后启动', run && t2 >= 0 && t1 > t2, !run ? '按 SB1 后 10 秒，两段没有都运行。' + info(b) : `下段在 ${t2.toFixed(2)} 秒启动，上段在 ${t1.toFixed(2)} 秒启动，顺序不对。`, 20)
      b.set('SB2', true); const s1 = stopTime(1); let more = s1 === Infinity ? 0 : s1; b.set('SB2', false); while (m2() && more < 12) { b.run(0.05); more += 0.05 }
      b.check('按 SB2 上段立即停', run && s1 <= 0.5, run ? '按 SB2 后 0.5 秒，上段仍在运行。' : '两段没有都运行过。', 10)
      b.check('下段再运行 5 秒后停', run && s1 <= 0.5 && !m2() && Math.abs(more - 5) <= 0.6, !run ? '两段没有都运行过。' : m2() ? '按停止 12 秒后，下段仍在运行。' : `下段只多运行了 ${more.toFixed(1)} 秒，要求 5 秒。`, 15)
      b.fresh(d => { d.comps.find(c => c.id === 'KM2')!.fault = 'coilOpen' }).run(0.5); b.push('SB1').run(8)
      b.check('下段不转时上段不能启动', run && !m1(), run ? '假设 KM2 线圈断路：下段没有转，上段却启动了。' : '两段没有都运行过，无法检验。', 15)
      b.fresh(d => { d.comps.find(c => c.id === 'M2')!.props.load = 3 }).run(0.5); b.push('SB1').run(1); let t = 0; const began = m2(); while (m2() && t < 60) { b.run(0.1); t += 0.1 }
      const jam = began && !m2() ? stopTime(3) : Infinity
      b.check('下段过载跳闸时上段 1 秒内停', run && jam <= 1, !run || !began ? '两段没有都运行过。' : m2() ? '让下段带 3 倍负载运行 60 秒，热继电器没有切断它。' : '下段跳闸后 1 秒，上段仍在送料。', 15)
      const was = start(); b.set('QF3', false); const lost = stopTime(3); b.set('QF3', true).run(8)
      b.check('通信中断时上段 1 秒内停', was && lost <= 1, was ? 'PLC2 断电后 1 秒，上段仍在运行。' : '两段没有都运行过。', 15)
      b.check('通信恢复后不自行启动', was && lost <= 1 && !m1() && !m2(), was ? '恢复供电后，没有人按启动，输送机自己转了。' : '两段没有都运行过。', 10)
    },
  },
]
