import type { PropValue } from './types'

/** 元件目录：纯数据，不含画面与仿真逻辑。新增元件时在此登记，再到 devices.ts 写行为、library/ 写外形。 */
export interface PropDef {
  key: string
  label: string
  kind: 'select' | 'number'
  def: PropValue
  options?: { v: PropValue; label: string }[]
  min?: number
  max?: number
  step?: number
  unit?: string
}
/** plate 表示直接固定在安装板上 */
export type Mount = 'rail' | 'door' | 'field' | 'plate'
export interface CompDef {
  type: string
  name: string
  cat: string
  prefix: string
  price: number
  mount: Mount
  desc: string
  rated: string
  terms: string[]
  props: PropDef[]
  faults: Record<string, string>
}

const sel = (key: string, label: string, def: PropValue, options: [PropValue, string][]): PropDef => ({ key, label, kind: 'select', def, options: options.map(([v, l]) => ({ v, label: l })) })
const num = (key: string, label: string, def: number, min: number, max: number, step: number, unit: string): PropDef => ({ key, label, kind: 'number', def, min, max, step, unit })

const coil = (def: string) => sel('coil', '线圈电压', def, [['AC220', 'AC 220V'], ['AC380', 'AC 380V'], ['DC24', 'DC 24V']])
const colorProp = (def: string) => sel('color', '颜色', def, [['red', '红'], ['green', '绿'], ['yellow', '黄'], ['blue', '蓝'], ['black', '黑']])
/** 可被扩展模块、触摸屏和通信指令指定的主机标签 */
export const PLC_TAGS = ['PLC1', 'PLC2', 'PLC3', 'PLC4']
const HOST = sel('host', '所属 PLC', '', [['', '自动（第一台）'], ...PLC_TAGS.map(t => [t, t] as [string, string])])

/** 机械联锁件宽度、接触器宽度，以及联锁杆够得着的最大间隙（图纸单位） */
export const MLOCK_W = 16, CONTACTOR_W = 140, MLOCK_GAP = 14
export const PLC_DI = [...Array(8)].map((_, i) => 'I0.' + i).concat([...Array(6)].map((_, i) => 'I1.' + i))
export const PLC_DO = [...Array(8)].map((_, i) => 'Q0.' + i).concat(['Q1.0', 'Q1.1'])
const defs: CompDef[] = [
  { type: 'power3', name: '三相交流电源', cat: '电源', prefix: 'PS', price: 0, mount: 'rail', rated: '3~ 380V/220V 50Hz，TN-S', desc: '车间配电箱送来的三相五线制进线：L1、L2、L3 相线间 380V，相线对零线 N 为 220V，PE 为保护接地。上级断路器在严重短路时会跳闸。', terms: ['L1', 'L2', 'L3', 'N', 'PE'], props: [], faults: { l1Open: 'L1 相无电', l2Open: 'L2 相无电', l3Open: 'L3 相无电', dead: '进线完全断电' } },
  { type: 'power1', name: '单相交流电源', cat: '电源', prefix: 'PS', price: 0, mount: 'rail', rated: '1~ 220V 50Hz', desc: '单相三线制进线：火线 L、零线 N、保护接地 PE。', terms: ['L', 'N', 'PE'], props: [], faults: { dead: '进线完全断电' } },
  { type: 'psu24', name: 'DC24V 开关电源', cat: '电源', prefix: 'GS', price: 180, mount: 'rail', rated: '输入 AC100-240V，输出 DC24V 5A', desc: '把交流 220V 变成直流 24V，给传感器、继电器、电磁阀供电。输出过流时进入保护并周期性重试；误接 380V 会损坏。', terms: ['L', 'N', 'PE', '+V', '-V'], props: [], faults: { noOut: '无输出' } },
  { type: 'qf3', name: '空气断路器 3P', cat: '保护', prefix: 'QF', price: 90, mount: 'rail', rated: 'AC400V，D 型脱扣', desc: '主电路总开关，同时提供短路（电磁脱扣）和过载（热脱扣）保护。点击手柄可合闸/分闸；跳闸后应先排除故障再合闸。', terms: ['1', '2', '3', '4', '5', '6'], props: [sel('In', '额定电流', 16, [[6, 'D6'], [10, 'D10'], [16, 'D16'], [25, 'D25'], [32, 'D32']])], faults: { poleOpen: '中间极触头烧蚀断开' } },
  { type: 'qf1', name: '空气断路器 1P', cat: '保护', prefix: 'QF', price: 35, mount: 'rail', rated: 'AC230V，C 型脱扣', desc: '单极断路器，常用于照明和控制回路。', terms: ['1', '2'], props: [sel('In', '额定电流', 6, [[3, 'C3'], [6, 'C6'], [10, 'C10'], [16, 'C16']])], faults: { poleOpen: '触头不导通' } },
  { type: 'fuse', name: '熔断器', cat: '保护', prefix: 'FU', price: 12, mount: 'rail', rated: 'AC500V，gG 熔体', desc: '串在回路里的一次性保护。电流过大时熔体熔断，必须更换后才能恢复。', terms: ['1', '2'], props: [sel('In', '熔体电流', 4, [[2, '2A'], [4, '4A'], [6, '6A'], [10, '10A']])], faults: { blown: '熔体熔断' } },
  { type: 'contactor', name: '交流接触器', cat: '控制', prefix: 'KM', price: 120, mount: 'rail', rated: 'AC-3 380V 12A，辅助 2NO+2NC', desc: '线圈 A1-A2 得电后衔铁吸合：主触点 L1/L2/L3-T1/T2/T3 接通，辅助常开 13-14、43-44 闭合，辅助常闭 21-22、31-32 断开。先断后合。', terms: ['A1', 'A2', 'L1', 'L2', 'L3', 'T1', 'T2', 'T3', '13', '14', '21', '22', '31', '32', '43', '44'], props: [coil('AC220')], faults: { coilOpen: '线圈断路', auxNO: '13-14 辅助常开触点接触不良', auxNC: '21-22 辅助常闭触点不通', welded: '主触点熔焊粘连', mainOpen: 'L2 主触点烧蚀断开' } },
  { type: 'relay', name: '中间继电器', cat: '控制', prefix: 'KA', price: 38, mount: 'rail', rated: '5A，2 组转换触点', desc: '用小信号带动多路触点。11、21 为公共端，12、22 为常闭，14、24 为常开。', terms: ['A1', 'A2', '11', '12', '14', '21', '22', '24'], props: [coil('DC24')], faults: { coilOpen: '线圈断路', auxNO: '11-14 常开触点接触不良', auxNC: '11-12 常闭触点不通' } },
  { type: 'timer', name: '时间继电器', cat: '控制', prefix: 'KT', price: 85, mount: 'rail', rated: '通电延时，0.5~60s', desc: '通电延时型：A1-A2 得电并保持到设定时间后，公共端 15 从常闭 16 切换到常开 18；失电立即复位。', terms: ['A1', 'A2', '15', '16', '18'], props: [coil('AC220'), num('T', '延时设定', 5, 0.5, 60, 0.5, 's')], faults: { coilOpen: '线圈断路', stuck: '延时触点不动作' } },
  { type: 'thermal', name: '热继电器', cat: '保护', prefix: 'FR', price: 75, mount: 'rail', rated: 'AC690V，手动复位', desc: '主回路串在接触器与电动机之间，过载发热后动作：常闭 95-96 断开、常开 97-98 闭合。整定电流应调到电动机额定电流附近。游戏中热积累比真实器件快，便于观察。', terms: ['L1', 'L2', 'L3', 'T1', 'T2', 'T3', '95', '96', '97', '98'], props: [num('Iset', '整定电流', 3.7, 1, 20, 0.1, 'A')], faults: { ncOpen: '95-96 常闭触点断开' } },
  { type: 'btnNO', name: '常开按钮', cat: '主令', prefix: 'SB', price: 15, mount: 'door', rated: 'AC-15 240V 3A', desc: '按下时 3-4 接通，松开后弹回断开。常用作启动按钮。', terms: ['3', '4'], props: [colorProp('green')], faults: { stuckOpen: '触点不导通', stuckClosed: '触点粘连常通' } },
  { type: 'btnNC', name: '常闭按钮', cat: '主令', prefix: 'SB', price: 15, mount: 'door', rated: 'AC-15 240V 3A', desc: '平时 1-2 接通，按下时断开。常用作停止按钮，断线时设备也会停下，更安全。', terms: ['1', '2'], props: [colorProp('red')], faults: { stuckOpen: '触点不导通', stuckClosed: '触点粘连常通' } },
  { type: 'btnDual', name: '复合按钮', cat: '主令', prefix: 'SB', price: 24, mount: 'door', rated: 'AC-15 240V 3A', desc: '一常开 3-4、一常闭 1-2，机械联动，先断后合。用于正反转的按钮互锁。', terms: ['1', '2', '3', '4'], props: [colorProp('green')], faults: { stuckOpen: '3-4 触点不导通' } },
  { type: 'estop', name: '急停按钮', cat: '主令', prefix: 'SE', price: 45, mount: 'door', rated: 'AC-15 240V 3A，自锁', desc: '拍下后机械自锁，1-2 断开；再次点击（旋转）复位。', terms: ['1', '2'], props: [], faults: { stuckOpen: '触点不导通' } },
  { type: 'selector', name: '旋钮开关', cat: '主令', prefix: 'SA', price: 22, mount: 'door', rated: 'AC-15 240V 3A，2 位', desc: '两位保持式：0 位时 1-2 通，1 位时 3-4 通。', terms: ['1', '2', '3', '4'], props: [], faults: { stuckOpen: '3-4 触点不导通' } },
  { type: 'limit', name: '行程开关', cat: '检测', prefix: 'SQ', price: 32, mount: 'field', rated: 'AC-15 240V 3A', desc: '机械挡块压下滚轮时动作：11-12 断开，13-14 闭合。点击滚轮可模拟压下。', terms: ['11', '12', '13', '14'], props: [], faults: { stuckOpen: '13-14 触点不导通', stuckClosed: '13-14 触点粘连' } },
  { type: 'prox', name: '接近开关', cat: '检测', prefix: 'SQ', price: 58, mount: 'field', rated: 'DC10-30V，PNP 常开，200mA', desc: '电感式三线传感器：棕 BN 接 +24V，蓝 BU 接 0V，黑 BK 输出。检测到金属时 BK 输出 +24V。点击感应面切换金属目标。', terms: ['BN', 'BK', 'BU'], props: [], faults: { noSignal: '无输出信号', alwaysOn: '持续输出' } },
  { type: 'photo', name: '光电传感器', cat: '检测', prefix: 'BG', price: 76, mount: 'field', rated: 'DC10-30V，PNP 常开，100mA', desc: '漫反射光电开关：有物体遮挡时 BK 输出 +24V。点击镜头切换有无物体。', terms: ['BN', 'BK', 'BU'], props: [], faults: { noSignal: '无输出信号', alwaysOn: '持续输出' } },
  { type: 'lamp', name: '指示灯', cat: '信号', prefix: 'HL', price: 14, mount: 'door', rated: 'LED，20mA', desc: '两端达到额定电压时点亮，欠压时发暗，严重过压会烧毁。', terms: ['X1', 'X2'], props: [sel('color', '颜色', 'green', [['red', '红'], ['yellow', '黄'], ['green', '绿']]), sel('U', '额定电压', 'AC220', [['AC220', 'AC 220V'], ['AC380', 'AC 380V'], ['DC24', 'DC 24V']])], faults: { open: '灯珠断路' } },
  { type: 'buzzer', name: '蜂鸣器', cat: '信号', prefix: 'HA', price: 20, mount: 'door', rated: '80dB', desc: '得到额定电压时持续鸣响，用于报警。', terms: ['X1', 'X2'], props: [sel('U', '额定电压', 'AC220', [['AC220', 'AC 220V'], ['DC24', 'DC 24V']])], faults: { open: '内部断路' } },
  { type: 'motor3', name: '三相异步电动机', cat: '负载', prefix: 'M', price: 680, mount: 'field', rated: '1.5kW 380V 3.7A Y 接 1440r/min', desc: '内部已接成星形，引出 U、V、W。旋转方向由相序决定：任意对调两根相线即反转。缺相时不能启动，电流升高。', terms: ['U', 'V', 'W', 'PE'], props: [num('load', '机械负载', 0.8, 0, 3, 0.1, '倍额定'), num('J', '机械惯量', 1, 0.2, 3, 0.1, '倍')], faults: { phaseOpen: 'V 相绕组断路' } },
  { type: 'motor6', name: '三相电动机（六端子）', cat: '负载', prefix: 'M', price: 1500, mount: 'field', rated: '7.5kW 380V 15.4A △ 接 1440r/min', desc: '引出六个绕组端子 U1-U2、V1-V2、W1-W2。绕组额定 380V：正常运行接三角形，启动时可先接星形以降低启动电流。', terms: ['U1', 'V1', 'W1', 'W2', 'U2', 'V2', 'PE'], props: [num('load', '机械负载', 0.5, 0, 3, 0.1, '倍额定'), num('J', '机械惯量', 1, 0.2, 3, 0.1, '倍')], faults: { phaseOpen: 'V 相绕组断路' } },
  { type: 'dcmotor', name: '直流电机', cat: '负载', prefix: 'MD', price: 160, mount: 'field', rated: 'DC24V 2A 3000r/min', desc: '永磁直流电机，转向由正负极性决定，转速近似与电压成正比。', terms: ['+', '-'], props: [], faults: { open: '电枢断路' } },
  { type: 'valve', name: '电磁阀', cat: '负载', prefix: 'YV', price: 110, mount: 'field', rated: 'DC24V 4.8W，二位五通单电控', desc: '线圈得电换向，使关联气缸伸出；失电弹簧复位，气缸缩回。', terms: ['1', '2'], props: [], faults: { coilOpen: '线圈断路', stuck: '阀芯卡滞' } },
  { type: 'cylinder', name: '气缸', cat: '负载', prefix: 'CY', price: 140, mount: 'field', rated: '0.5MPa，行程 100mm，带磁性开关', desc: '由编号对应的电磁阀驱动。缩回到位时磁性开关 S1（1-2）接通，伸出到位时 S2（3-4）接通。', terms: ['1', '2', '3', '4'], props: [sel('valve', '气源来自', 'YV1', [['YV1', 'YV1'], ['YV2', 'YV2'], ['YV3', 'YV3']])], faults: { stuck: '活塞卡滞' } },
  { type: 'plc', name: 'PLC 主机', cat: 'PLC', prefix: 'PLC', price: 980, mount: 'rail', rated: 'AC220V 供电，14 点 DC24V 输入，10 点继电器输出 2A', desc: '教学用可编程控制器。L、N 接 220V；自带 24V 传感器电源（24V、0V）。输入公共端 1M 接 0V，信号给 +24V 有效。输出为继电器触点：1L 为 Q0.0 至 Q0.7 的公共端，2L 为 Q1.0、Q1.1 的公共端。', terms: ['L', 'N', 'PE', '24V', '0V', '1M', ...PLC_DI, '1L', ...PLC_DO.slice(0, 8), '2L', 'Q1.0', 'Q1.1'], props: [], faults: { diDead: 'I0.0 输入通道损坏', doDead: 'Q0.0 输出触点不通', doStuck: 'Q0.0 输出触点粘连' } },
  { type: 'plcext', name: 'PLC 扩展模块', cat: 'PLC', prefix: 'EM', price: 420, mount: 'rail', rated: '8 点 DC24V 输入，8 点继电器输出 2A', desc: '通过背板总线连接 PLC 主机，由主机供电。模块地址为 2 时，对应 I2.0 至 I2.7、Q2.0 至 Q2.7。', terms: ['2M', ...[...Array(8)].map((_, i) => 'DI' + i), '3L', ...[...Array(8)].map((_, i) => 'DQ' + i)], props: [sel('byte', '模块地址', 2, [[2, 'I2 / Q2'], [3, 'I3 / Q3'], [4, 'I4 / Q4'], [5, 'I5 / Q5']]), HOST], faults: { bus: '总线通信中断' } },
  { type: 'terminal', name: '接线端子', cat: '附件', prefix: 'XT', price: 8, mount: 'rail', rated: '600V 24A，4 点并接', desc: '四个接线点内部连通，用于汇集和分配导线，也可当作电气节点使用。', terms: ['1', '2', '3', '4'], props: [], faults: { open: '3 号点松脱' } },
]

/* 机构：自带接线盒，传感器为 PNP 24V 输出，电磁阀线圈为 DC24V，公共端均为 0V */
const from = (label: string, p: string) => sel(p === 'M' ? 'motor' : 'valve', label, p + '1', [1, 2, 3, 4].map(i => [p + i, p + i] as [string, string]))
defs.push(
  { type: 'plcai', name: '模拟量模块', cat: 'PLC', prefix: 'EA', price: 560, mount: 'rail', rated: '4 路输入 2 路输出，0-10V', desc: '通过背板总线连接 PLC 主机。AI0 至 AI3 对应 AIW0、AIW2、AIW4、AIW6，AQ0、AQ1 对应 AQW0、AQW2。0 至 10V 对应数值 0 至 27648。M 为信号公共端，必须与变送器的 0V 相连。', terms: ['M', 'AI0', 'AI1', 'AI2', 'AI3', 'MA', 'AQ0', 'AQ1'], props: [HOST], faults: { bus: '总线通信中断', ai0: 'AI0 通道损坏' } },
  { type: 'hmi', name: '工业触摸屏', cat: 'PLC', prefix: 'HMI', price: 1280, mount: 'door', rated: 'DC24V 0.3A，800×480', desc: '供电后通过以太网与 PLC 通信（网线默认已插好）。画面由你设计：把控件拖到屏幕上，再绑定 PLC 变量。按钮和输入框只能写 M 区。', terms: ['24V', '0V'], props: [sel('plc', '连接的 PLC', 'PLC1', PLC_TAGS.map(t => [t, t] as [string, string]))], faults: { dead: '黑屏，无显示', comm: '与 PLC 通信中断' } },
  { type: 'conveyor', name: '计数传送带', cat: '机构', prefix: 'CV', price: 2600, mount: 'field', rated: '皮带 0.4m/s，出口光电', desc: '由所选电动机拖动，电动机正转时向右送料。箱体从出口落入料箱时，S1 光电发出一个信号。', terms: ['24V', '0V', 'S1'], props: [from('拖动电机', 'M')], faults: { noSignal: '出口光电无信号', slip: '皮带打滑' } },
  { type: 'sorter', name: '分拣线', cat: '机构', prefix: 'ST', price: 5200, mount: 'field', rated: '皮带 0.3m/s，2 只推料气缸', desc: 'S1 入口光电；S2 电感传感器，只对金属件有信号，正对推杆 1；S3 色标传感器，对白色件有信号，正对推杆 2；S4 末端光电。Y1、Y2 为推杆电磁阀，得电推出，失电缩回。', terms: ['24V', '0V', 'S1', 'S2', 'S3', 'S4', 'Y1', 'Y2'], props: [from('拖动电机', 'M')], faults: { noSignal: 'S2 电感传感器无信号', stuck: '推杆 1 卡滞' } },
  { type: 'tank', name: '水箱', cat: '机构', prefix: 'TK', price: 3100, mount: 'field', rated: '1m³，液位变送器 0-10V', desc: '水泵由所选电动机拖动，正转时进水。LL 低液位开关（25%）、LH 高液位开关（85%）、HH 超高液位开关（95%），液位高于安装点时有信号。LT 输出 0 至 10V，对应液位 0 至 100%。', terms: ['24V', '0V', 'LL', 'LH', 'HH', 'LT'], props: [from('水泵电机', 'M'), num('use', '用水量', 40, 0, 100, 5, '%')], faults: { lhDead: 'LH 高液位开关失灵', ltDead: '液位变送器无输出', slip: '水泵空转不出水' } },
  { type: 'arm', name: '气动机械手', cat: '机构', prefix: 'AR', price: 6800, mount: 'field', rated: '左右 600mm，升降 200mm，气爪', desc: '传感器：S1 上限，S2 下限，S3 左限，S4 右限，S5 夹紧到位，S6 取料位有料。电磁阀：Y1 下降，Y2 上升，Y3 右移，Y4 左移，失电即停在原处；Y5 夹紧，失电松开。工件从左侧取料位搬到右侧放料位。手臂在低位时左右移动会撞坏工装。', terms: ['24V', '0V', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'], props: [], faults: { stuckX: '左右气缸中途卡滞', stuckY: '升降气缸卡滞', noGrip: '夹紧到位开关无信号' } },
  { type: 'lift', name: '四层电梯', cat: '机构', prefix: 'LF', price: 12800, mount: 'field', rated: '4 层 4 站，0.5 层/秒，带抱闸', desc: '曳引机由所选电动机拖动，正转上行、反转下行，断电时抱闸制动。S1 至 S4 为各层平层开关；DK 开门到位，DG 关门到位；Y1 为开门机，得电开门，失电关门。开着门走车、非平层开门、冲顶蹲底都会触发安全钳。', terms: ['24V', '0V', 'S1', 'S2', 'S3', 'S4', 'DK', 'DG', 'Y1'], props: [from('曳引电机', 'M')], faults: { doorStuck: '门机卡滞', s2Dead: '2 层平层开关无信号' } },
)
defs.push(
  { type: 'vfd', name: '变频器', cat: '控制', prefix: 'VF', price: 1650, mount: 'rail', rated: '3~380V 1.5kW 4A，0-50Hz', desc: 'L1、L2、L3 接电源，U、V、W 接电动机，接反会烧毁。FWD、REV、RST 对 COM 加 24V 有效。AI 对 ACM 的 0 至 10V 对应 0 至 50Hz。FA-FB 在故障时接通。输出按设定的加减速时间变化，换向时先减速到零。', terms: ['L1', 'L2', 'L3', 'PE', 'COM', 'FWD', 'REV', 'RST', 'ACM', 'AI', 'U', 'V', 'W', 'FA', 'FB'], props: [sel('src', '频率给定', 'AI', [['AI', '模拟量 AI'], ['panel', '面板设定']]), num('f0', '面板频率', 30, 0, 50, 1, 'Hz'), num('acc', '加速时间（0 到 50Hz）', 3, 0.5, 20, 0.5, 's'), num('dec', '减速时间（50Hz 到 0）', 3, 0.5, 20, 0.5, 's')], faults: { noOut: '输出模块损坏', aiDead: '模拟量给定通道损坏' } },
  { type: 'encoder', name: '编码器', cat: '检测', prefix: 'BE', price: 260, mount: 'field', rated: 'DC24V，每转 1 脉冲，A/B 两相', desc: '装在所选电动机轴上。每转输出一个脉冲，A、B 两相相差四分之一转，用来测速和判断方向。脉冲数按教学需要设得很低，普通输入点就能数清。', terms: ['24V', '0V', 'A', 'B'], props: [from('所在电机', 'M')], faults: { noSignal: '无脉冲输出', noise: '丢失部分脉冲' } },
  { type: 'water', name: '恒压供水管网', cat: '机构', prefix: 'WS', price: 4200, mount: 'field', rated: '0-1.0MPa，变送器 0-10V', desc: '水泵由所选电动机拖动，压力随转速的平方升高，随用水量增大而下降。PT 输出 0 至 10V，对应 0 至 1.0MPa。PH 为超压开关，压力高于 0.60MPa 时有信号。', terms: ['24V', '0V', 'PT', 'PH'], props: [from('水泵电机', 'M'), num('use', '用水量', 40, 0, 100, 5, '%')], faults: { ptDead: '压力变送器无输出', slip: '水泵空转不出水' } },
  { type: 'cell', name: '四工位转盘', cat: '机构', prefix: 'RT', price: 9800, mount: 'field', rated: '上料、钻孔、检测、卸料', desc: 'Y1 得电一次，转盘转一格。Y2 钻头进给，失电退回。Y3 主轴旋转。Y4 卸料推杆推出，失电缩回。Y5 打开废品门。S1 上料位有件，S2 转盘到位，S3 钻头上限，S4 钻头下限，S5 检测合格，S6 卸料位有件，S7 推杆伸出到位，S8 推杆缩回到位。钻头或推杆没有退回就转盘、主轴没转就进给，都会损坏设备。', terms: ['24V', '0V', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'], props: [], faults: { drillStuck: '钻头进给卡滞', s5Dead: '检测传感器无信号' } },
  { type: 'stacker', name: '堆垛机货架', cat: '机构', prefix: 'SR', price: 16800, mount: 'field', rated: '4 列 3 层，单货叉', desc: '第 0 列第 1 层是出入库台，第 1 至 4 列是货架。Y1 右行，Y2 左行，Y3 上升，Y4 下降，失电即停；Y5 伸叉，失电收回。X0 在出入库台列，XP 对准任一列，Z0 在最低层，ZP 对准任一层，FI 货叉收回到位，FO 货叉伸出到位，LD 叉上有货，IN 入库台有货。货叉伸到位时，叉上有货就放下，没有货就取出。货叉没收回就行走，或放进已有货的格子，都会撞机。', terms: ['24V', '0V', 'X0', 'XP', 'Z0', 'ZP', 'FI', 'FO', 'LD', 'IN', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5'], props: [], faults: { xpDead: '列对准开关无信号', forkStuck: '货叉卡滞' } },
)
defs.splice(defs.findIndex(d => d.type === 'relay'), 0,
  { type: 'mlock', name: '机械联锁件', cat: '控制', prefix: 'ML', price: 26, mount: 'rail', rated: '用于两只并排的接触器', desc: '夹在两只接触器中间，用联锁杆连着两边的衔铁：一边吸合，另一边就被顶住，线圈得电也吸不上。不需要接线，但左右两边都要紧挨接触器。交流线圈被顶住时电流很大，时间一长会烧毁，所以还要同时做电气互锁。', terms: [], props: [], faults: { broken: '联锁杆断裂，不起作用' } })
defs.push({ type: 'rail', name: 'DIN 导轨', cat: '安装附件', prefix: 'DR', price: 18, mount: 'plate', rated: '35mm 标准宽度，钢制镀锌', desc: '固定在柜内安装板上，断路器、接触器、PLC 等元件都卡在它上面。每排装一根，装好以后这一排才能安装元件。拆导轨前要先移走上面的元件。', terms: [], props: [], faults: {} })
export const MACHINES = new Set(['conveyor', 'sorter', 'tank', 'arm', 'lift', 'cylinder', 'water', 'cell', 'stacker'])

export const CATALOG: Record<string, CompDef> = Object.fromEntries(defs.map(d => [d.type, d]))
export const CATEGORIES = [...new Set(defs.map(d => d.cat))]
export const COMP_LIST = defs
