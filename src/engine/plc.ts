/**
 * 教学用 PLC：IEC 61131-3 风格梯形图与循环扫描。不与任何商业 PLC 兼容。
 * 每个扫描周期：读输入映像 → 按网络顺序执行 → 写输出映像。
 */
export type Op = 'NO' | 'NC' | 'P' | 'N' | 'TON' | 'TOF' | 'TP' | 'CTU' | 'CTD' | 'CMP' | 'MOVE' | 'ADD' | 'SUB' | 'MUL' | 'DIV' | 'PID' | 'GET' | 'PUT' | 'CALL' | 'COIL' | 'SET' | 'RESET'
export interface Elem { t: 'E'; id: string; op: Op; /** 位地址或定时器/计数器号 */ a: string; /** 操作数，含义随指令而定 */ b?: string; c?: string; cmp?: string; /** 调用指令的参数：变量名 → 地址或常数 */ args?: Record<string, string> }
export interface Series { t: 'S'; id: string; items: (Elem | Par)[] }
export interface Par { t: 'P'; id: string; items: Series[] }
export interface Network { id: string; comment: string; logic: Series; outs: Elem[] }
export interface BlockVar { name: string; dir: 'in' | 'out' | 'var'; type: 'BOOL' | 'INT' }
/** FB 功能块：每个背景数据名各有一份数据，断开后仍保留。SUB 子程序：没有记忆，每次调用时内部变量清零。块内变量写作 #名称 */
export interface Block { id: string; kind: 'FB' | 'SUB'; name: string; note: string; vars: BlockVar[]; networks: Network[] }
export interface Program { blocks?: Block[]; networks: Network[]; symbols: Record<string, { name: string; note: string }>; watch: string[] }

export const COILS: Op[] = ['COIL', 'SET', 'RESET']
export const OP_INFO: Record<Op, { name: string; cat: string; def: Partial<Elem>; help: string }> = {
  NO: { name: '常开触点', cat: '位逻辑', def: { a: 'I0.0' }, help: '地址为 1 时接通。' },
  NC: { name: '常闭触点', cat: '位逻辑', def: { a: 'I0.1' }, help: '地址为 0 时接通。' },
  P: { name: '上升沿', cat: '位逻辑', def: { a: 'I0.0' }, help: '地址由 0 变 1 的那个扫描周期接通一次。' },
  N: { name: '下降沿', cat: '位逻辑', def: { a: 'I0.0' }, help: '地址由 1 变 0 的那个扫描周期接通一次。' },
  COIL: { name: '普通线圈', cat: '输出', def: { a: 'Q0.0' }, help: '能流通则写 1，不通则写 0。同一地址只应使用一次。' },
  SET: { name: '置位线圈', cat: '输出', def: { a: 'M0.0' }, help: '能流通时写 1，断开后保持。' },
  RESET: { name: '复位线圈', cat: '输出', def: { a: 'M0.0' }, help: '能流通时写 0，断开后保持。' },
  TON: { name: 'TON 接通延时', cat: '定时计数', def: { a: 'T0', b: '5s' }, help: '输入接通并保持到设定时间后输出接通；输入断开立即清零。时间也可以填 MW 等数值地址，单位毫秒。触点地址为 T 号，当前值为 T0.ET（毫秒）。' },
  TOF: { name: 'TOF 断开延时', cat: '定时计数', def: { a: 'T0', b: '5s' }, help: '输入接通时输出立即接通；输入断开后延时关断。' },
  TP: { name: 'TP 脉冲', cat: '定时计数', def: { a: 'T0', b: '1s' }, help: '输入上升沿触发一个固定宽度的脉冲，期间不受输入影响。' },
  CTU: { name: 'CTU 加计数', cat: '定时计数', def: { a: 'C0', b: '3', c: 'M0.0' }, help: '输入每来一个上升沿加 1，达到设定值时输出接通。R 为复位地址。当前值为 C0.CV。' },
  CTD: { name: 'CTD 减计数', cat: '定时计数', def: { a: 'C0', b: '3', c: 'M0.0' }, help: '输入每来一个上升沿减 1，减到 0 时输出接通。LD 为装载地址。' },
  CMP: { name: '比较', cat: '数据', def: { a: 'MW0', b: '10', cmp: '>=' }, help: '比较成立时接通。可用 MW、MD、AIW、T0.ET、C0.CV 或常数。' },
  MOVE: { name: 'MOVE 传送', cat: '数据', def: { a: '0', c: 'MW0' }, help: '能流通时把输入值写到输出地址。' },
  ADD: { name: 'ADD 加', cat: '数据', def: { a: 'MW0', b: '1', c: 'MW0' }, help: '能流通的每个扫描周期都会执行，只想执行一次请串联边沿触点。' },
  SUB: { name: 'SUB 减', cat: '数据', def: { a: 'MW0', b: '1', c: 'MW0' }, help: '输出 = 输入1 - 输入2。' },
  MUL: { name: 'MUL 乘', cat: '数据', def: { a: 'MW0', b: '2', c: 'MW2' }, help: '输出 = 输入1 × 输入2。' },
  DIV: { name: 'DIV 除', cat: '数据', def: { a: 'MW0', b: '2', c: 'MW2' }, help: '整数除法，除数为 0 时不执行且能流中断。' },
  PID: { name: 'PID 调节', cat: '数据', def: { a: 'AIW0', b: 'MW0', c: 'AQW0', cmp: '1.5,4s' }, help: '反馈值低于设定值时加大输出。反馈、设定、输出都用 0 至 27648 的模拟量刻度。参数写成 比例,积分时间，例如 1.5,4s；需要微分时再加一项，例如 1.5,4s,0.2s。制冷、排水这类反馈偏高时才要加大输出的场合，比例写成负数，例如 -1.5,4s。微分只看反馈值的变化，改设定值不会引起冲击。能流断开时停止运算并清除积分，输出保持最后的值，需要另用 MOVE 清零。运行中可以用下面的自整定测出参数。' },
  CALL: { name: '调用块', cat: '程序块', def: { a: '', b: 'DB1' }, help: '能流通时执行一次所选的功能块或子程序，执行后能流继续往右；能流断开时块不执行，输出保持最后的值。功能块要起一个背景数据名，名称不同，数据就各自独立。' },
  GET: { name: 'GET 读取', cat: '通信', def: { a: 'PLC2', b: 'MW0', c: 'MW20' }, help: '能流通时，把另一台 PLC 的数据读到本机。对方要得电；通信成功时能流继续往右，失败时中断。柜内网线默认已插好。要传递位，把它们放进同一个 MW，例如 M20.0 属于 MW20。' },
  PUT: { name: 'PUT 写入', cat: '通信', def: { a: 'PLC2', b: 'MW0', c: 'MW20' }, help: '能流通时，把本机的数据写到另一台 PLC 的 M 区。对方要得电；通信成功时能流继续往右，失败时中断。' },
}

let n = 0
export const uid = () => 'e' + Date.now().toString(36) + (n++).toString(36)
export const elem = (op: Op, p: Partial<Elem> = {}): Elem => ({ t: 'E', id: uid(), op, a: '', ...OP_INFO[op].def, ...p })
export const series = (items: Series['items'] = []): Series => ({ t: 'S', id: uid(), items })
export const network = (comment = ''): Network => ({ id: uid(), comment, logic: series(), outs: [] })
export const emptyProgram = (): Program => ({ networks: [network()], symbols: {}, watch: [] })

/* —— 地址 —— */
interface Addr { area: 'I' | 'Q' | 'M' | 'AI' | 'AQ'; byte: number; bit?: number; size?: 2 | 4 }
export function parseAddr(s: string): Addr | null {
  let m = /^([IQM])(\d{1,3})\.([0-7])$/.exec(s)
  if (m) { const byte = +m[2]; return byte <= (m[1] === 'M' ? 255 : 7) ? { area: m[1] as Addr['area'], byte, bit: +m[3] } : null }
  m = /^M([WD])(\d{1,3})$/.exec(s)
  if (m) { const size = m[1] === 'W' ? 2 : 4, byte = +m[2]; return byte + size <= 256 ? { area: 'M', byte, size } : null }
  m = /^A([IQ])W([0246])$/.exec(s)
  if (m && (m[1] === 'I' || +m[2] < 4)) return { area: ('A' + m[1]) as Addr['area'], byte: +m[2], size: 2 }
  return null
}
const TIMER = /^T(\d{1,3})$/, COUNTER = /^C(\d{1,3})$/, CONST = /^-?\d{1,10}$/
/** 块变量与背景数据的名称规则；T0、C0 这类写法留给块内定时器和计数器 */
export const goodName = (s: string) => /^[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]{0,11}$/.test(s) && !/^[TC]\d+$/i.test(s)
/** 去掉 # 后的定时器、计数器号；#T0 只在功能块里有效，因为子程序没有记忆 */
const own = (s: string, loc?: Block) => s[0] !== '#' ? s : loc?.kind === 'FB' ? s.slice(1) : ''
const inRange = (m: RegExpExecArray | null) => !!m && +m[1] <= 255
const isTimer = (s: string, loc?: Block) => inRange(TIMER.exec(own(s, loc))), isCounter = (s: string, loc?: Block) => inRange(COUNTER.exec(own(s, loc)))
export const localVar = (s: string, loc?: Block) => s[0] === '#' ? loc?.vars.find(v => v.name === s.slice(1)) : undefined
/* 以下判断的 loc 是正在编辑的块，主程序不传 */
export const isBit = (s: string, loc?: Block) => parseAddr(s)?.bit !== undefined || localVar(s, loc)?.type === 'BOOL'
export const isBitRef = (s: string, loc?: Block) => isBit(s, loc) || isTimer(s, loc) || isCounter(s, loc)
export const isValue = (s: string, loc?: Block) => CONST.test(s) || !!parseAddr(s)?.size || localVar(s, loc)?.type === 'INT' || (s.endsWith('.ET') && isTimer(s.slice(0, -3), loc)) || (s.endsWith('.CV') && isCounter(s.slice(0, -3), loc))
/** 可写的数值地址 */
export const isWord = (s: string, loc?: Block) => { const a = parseAddr(s); return (!!a?.size && a.area !== 'AI') || localVar(s, loc)?.type === 'INT' }
/** 定时器设定：时间常数，或以毫秒为单位的数值地址 */
export const isPreset = (s: string, loc?: Block) => parseTime(s) !== null || (isValue(s, loc) && !CONST.test(s))
/** 调用块时某个参数能不能这样填；输入可用常数，INT 输入还可写 5s 这样的时间 */
export const isArg = (v: BlockVar, s: string, loc?: Block) => v.dir === 'in' ? (v.type === 'BOOL' ? /^[01]$/.test(s) || isBitRef(s, loc) : parseTime(s) !== null || isValue(s, loc)) : (v.type === 'BOOL' ? isBit(s, loc) && s[0] !== 'I' : isWord(s, loc)) && localVar(s, loc)?.dir !== 'in'
export function parseTime(s = ''): number | null { const m = /^(\d+(?:\.\d+)?)(ms|s|m)$/i.exec(s.trim()); return m ? Math.round(+m[1] * { ms: 1, s: 1000, m: 60000 }[m[2].toLowerCase()]!) : null }

export function* walk(node: Series | Par | Elem): Generator<Elem> { if (node.t === 'E') yield node; else for (const i of node.items) yield* walk(i) }
const elems = (nw: Network) => [...walk(nw.logic), ...nw.outs]
/** 全部网络，含各块；blk 缺省表示主程序 */
export const units = (p: Program): { blk?: Block; networks: Network[] }[] => [{ networks: p.networks }, ...(p.blocks ?? []).map(b => ({ blk: b, networks: b.networks }))]
export const MAX_DEPTH = 8, BLOCK_MAX = 30, VAR_MAX = 24
const subPath = (e: Elem, b: Block) => (b.kind === 'FB' ? e.b : e.id) + '/'
/** 某个块在程序里被执行的每一处，path 用来读取那一处的数据 */
export function callSites(p: Program, name: string): { path: string; label: string }[] {
  const out: { path: string; label: string }[] = []
  const go = (nets: Network[], path: string, label: string, n: number) => {
    if (n > MAX_DEPTH) return
    nets.forEach((nw, i) => { for (const e of elems(nw)) { const b = e.op === 'CALL' ? p.blocks?.find(q => q.name === e.a) : undefined; if (!b) continue; const q = path + subPath(e, b), l = label + (b.kind === 'FB' ? e.b : `${b.name}（网络 ${i + 1}）`); if (b.name === name && !out.some(o => o.path === q)) out.push({ path: q, label: l }); go(b.networks, q, l + ' / ', n + 1) } })
  }
  go(p.networks, '', '', 1); return out
}
/** 监视表里的功能块数据，写作 背景数据名.变量名，嵌套时用 / 隔开，例如 一号泵.请求、线A/一号泵.T0.ET。找不到返回 null */
export function watchRef(p: Program, s: string): { path: string; ref: string; bit: boolean; /** 输入由调用处给值，定时器由指令给值 */ write: boolean } | null {
  const m = /^((?:[^/.]+\/)*[^/.]+)\.(.+)$/.exec(s); if (!m) return null
  const path = m[1] + '/', ref = '#' + m[2], b = p.blocks?.find(q => q.kind === 'FB' && callSites(p, q.name).some(c => c.path === path)); if (!b) return null
  const bit = isBitRef(ref, b), v = localVar(ref, b); return bit || isValue(ref, b) ? { path, ref, bit, write: !!v && v.dir !== 'in' } : null
}
/** 可以加进监视表的功能块数据，按调用处分组 */
export function watchable(p: Program): { label: string; items: string[] }[] {
  return (p.blocks ?? []).filter(b => b.kind === 'FB').flatMap(b => {
    const used = new Set(b.networks.flatMap(elems).flatMap(e => /^(T|CT)/.test(e.op) && e.a[0] === '#' ? [e.a.slice(1) + (e.op[0] === 'T' ? '.ET' : '.CV')] : []))
    return callSites(p, b.name).map(c => ({ label: `${c.label}（${b.name}）`, items: [...b.vars.map(v => v.name), ...used].map(n => c.path.slice(0, -1) + '.' + n).filter(s => watchRef(p, s)) }))
  }).filter(g => g.items.length)
}
/** PID 参数文本：比例增益,积分时间[,微分时间]；增益为负是反作用 */
export function pidGain(s = ''): [number, number, number] | null { const m = /^(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?(?:ms|s|m))(?:,(\d+(?:\.\d+)?(?:ms|s|m)))?$/i.exec(s.replace(/\s/g, '')); return m && parseTime(m[2]) ? [+m[1], parseTime(m[2])!, parseTime(m[3]) ?? 0] : null }
/** 指令中属于本机的地址；GET 的 b 与 PUT 的 c 在对方 PLC 里 */
export const localAddrs = (e: Elem) => (e.op === 'CALL' ? Object.values(e.args ?? {}) : e.op === 'GET' ? [e.c] : e.op === 'PUT' ? [e.b] : [e.a, e.b, e.c]).filter((s): s is string => !!s)
export interface Diag { /** 所在块的 id，主程序为空 */ blk?: string; net: number; id: string; level: 'error' | 'warn'; msg: string }
export function checkProgram(p: Program): Diag[] {
  const out: Diag[] = [], coils = new Map<string, number>(), blocks = new Map<string, number>()
  // 位地址与字地址占用同一字节时给出提醒
  const all = units(p), names = new Map((p.blocks ?? []).map(b => [b.name, b]))
  const bits = new Map<number, string>(), words = new Map<number, string>(), got = new Map<number, string>(), written = new Map<number, string>()
  for (const u of all) for (const nw of u.networks) for (const e of elems(nw)) for (const s of localAddrs(e)) {
    const a = parseAddr(s); if (a?.area !== 'M') continue
    // 通信用一个字传送多个位是正常用法：收到的字只逐位读取，或只把写好的位整字送出，都不算冲突
    if (a.size) { if (e.op !== 'PUT') for (let k = 0; k < a.size; k++) (e.op === 'GET' ? got : words).set(a.byte + k, s!) }
    else { bits.set(a.byte, s!); if (['COIL', 'SET', 'RESET'].includes(e.op)) written.set(a.byte, s!) }
  }
  for (const [y, w] of got) if (written.has(y)) { out.push({ net: 0, id: '', level: 'warn', msg: `${w} 与 ${written.get(y)} 占用同一个字节，读回的数据会改掉它` }); break }
  for (const [y, w] of words) if (bits.has(y)) { out.push({ net: 0, id: '', level: 'warn', msg: `${w} 与 ${bits.get(y)} 占用同一个字节，写一个会改掉另一个` }); break }
  /** 块名 → 各处调用次数，用来提醒全局地址被重复使用 */
  const uses = new Map<string, number>()
  for (const u of all) for (const nw of u.networks) for (const e of elems(nw)) if (e.op === 'CALL') uses.set(e.a, (uses.get(e.a) ?? 0) + 1)
  const depth = (b: Block, seen: Block[]): number => seen.includes(b) ? Infinity : 1 + Math.max(0, ...b.networks.flatMap(elems).map(e => { const q = e.op === 'CALL' ? names.get(e.a) : undefined; return q ? depth(q, [...seen, b]) : 0 }))
  for (const b of p.blocks ?? []) {
    const bad = (msg: string, level: Diag['level'] = 'error') => out.push({ blk: b.id, net: 0, id: '', level, msg: `${b.name}：${msg}` }), d = depth(b, [])
    if (names.get(b.name) !== b) bad('有重名的程序块')
    if (d === Infinity) bad('块直接或间接调用了自己'); else if (d > MAX_DEPTH) bad(`调用嵌套超过 ${MAX_DEPTH} 层`)
    for (const [k, v] of b.vars.entries()) { if (!goodName(v.name)) bad(`变量名“${v.name}”无效`); if (b.vars.findIndex(q => q.name === v.name) !== k) bad(`变量 ${v.name} 重名`) }
    if (!uses.has(b.name)) bad('还没有被调用，不会执行', 'warn')
  }
  for (const { blk: loc, networks } of all) { const insts = new Map<string, string>(); networks.forEach((nw, i) => {
    const key = (a: string) => a[0] === '#' ? loc!.id + a : a, inputs = (a?: string) => localVar(a ?? '', loc)?.dir === 'in'
    const bad = (e: { id: string }, msg: string, level: Diag['level'] = 'error') => out.push({ ...(loc && { blk: loc.id }), net: i, id: e.id, level, msg: `${loc ? loc.name + ' ' : ''}网络 ${i + 1}：${msg}` })
    const empties = (s: Series) => { for (const q of s.items) if (q.t === 'P') for (const b of q.items) { if (!b.items.length) bad(b, '有空的并联支路，按断开处理', 'warn'); empties(b) } }
    empties(nw.logic)
    for (const e of elems(nw)) {
      const info = OP_INFO[e.op].name
      if (['NO', 'NC', 'P', 'N'].includes(e.op) && !isBitRef(e.a, loc)) bad(e, `${info}地址“${e.a}”无效`)
      if (COILS.includes(e.op)) {
        if (!isBit(e.a, loc)) bad(e, `${info}地址“${e.a}”无效`)
        else if (e.a[0] === 'I') bad(e, `不能给输入 ${e.a} 写值`)
        else if (inputs(e.a)) bad(e, `${e.a} 是块的输入，不能写值`)
        else if (e.op === 'COIL') { if (coils.has(key(e.a))) bad(e, `${e.a} 在前面的网络 ${coils.get(key(e.a))! + 1} 已有普通线圈，双线圈时以后执行的为准`, 'warn'); coils.set(key(e.a), i) }
      }
      if (['TON', 'TOF', 'TP'].includes(e.op)) { if (!isTimer(e.a, loc)) bad(e, `定时器号“${e.a}”无效，应为 T0 至 T255${loc ? (loc.kind === 'FB' ? '，或块内的 #T0' : '，子程序没有记忆，不能用 #T0') : ''}`); if (!isPreset(e.b ?? '', loc)) bad(e, `时间“${e.b}”无效，例如 10s、500ms，或存放毫秒数的地址`) }
      if (['CTU', 'CTD'].includes(e.op)) { if (!isCounter(e.a, loc)) bad(e, `计数器号“${e.a}”无效`); if (!isValue(e.b ?? '', loc)) bad(e, '计数设定值无效'); if (!isBitRef(e.c ?? '', loc)) bad(e, '计数器复位/装载地址无效') }
      if (/^(T|CT)/.test(e.op)) { if (blocks.has(key(e.a))) bad(e, `${e.a} 被重复使用`); blocks.set(key(e.a), i) }
      if (e.op === 'CMP' && !(isValue(e.a, loc) && isValue(e.b ?? '', loc))) bad(e, '比较操作数无效')
      if (e.op === 'PID') { if (!isValue(e.a, loc) || !isValue(e.b ?? '', loc)) bad(e, 'PID 的反馈或设定值无效'); if (!isWord(e.c ?? '', loc)) bad(e, 'PID 输出应为 MW、MD 或 AQW 地址'); if (!pidGain(e.cmp)) bad(e, `PID 参数“${e.cmp}”无效，写法为 比例,积分时间，例如 1.5,4s，可再加微分时间`) }
      if (e.op === 'GET' || e.op === 'PUT') {
        if (!/^PLC[1-4]$/.test(e.a)) bad(e, `${e.op} 的对方“${e.a}”无效，应为 PLC1 至 PLC4`)
        if (!isValue(e.b ?? '', loc)) bad(e, `${e.op} 的来源地址无效`)
        if (!isWord(e.c ?? '', loc)) bad(e, `${e.op} 的目标应为 MW、MD 或 AQW 地址`)
        else if (e.op === 'PUT' && e.c![0] !== 'M') bad(e, 'PUT 只能写对方的 MW 或 MD')
      }
      if (['MOVE', 'ADD', 'SUB', 'MUL', 'DIV'].includes(e.op)) { if (!isValue(e.a, loc) || (e.op !== 'MOVE' && !isValue(e.b ?? '', loc))) bad(e, `${e.op} 输入无效`); if (!isWord(e.c ?? '', loc)) bad(e, `${e.op} 输出应为 MW、MD 或 AQW 地址`) }
      if (['MOVE', 'ADD', 'SUB', 'MUL', 'DIV', 'PID', 'GET'].includes(e.op) && inputs(e.c)) bad(e, `${e.c} 是块的输入，不能写值`)
      if (loc && (uses.get(loc.name) ?? 0) > 1 && (/^(T|CT)/.test(e.op) || COILS.includes(e.op)) && e.a[0] !== '#' && (isBitRef(e.a))) bad(e, `${loc.name} 被调用多次，每次都会改写同一个 ${e.a}，建议改用块内变量`, 'warn')
      if (e.op === 'CALL') {
        const b = names.get(e.a); if (!b) { bad(e, e.a ? `没有名为“${e.a}”的程序块` : '还没有选择要调用的块'); continue }
        if (b.kind === 'FB') { const n = e.b ?? ''; if (!goodName(n)) bad(e, `背景数据名“${n}”无效`); else if (insts.has(n)) bad(e, insts.get(n) === e.a ? `背景数据 ${n} 被用了两次，两处会共用同一份数据` : `背景数据 ${n} 已经给 ${insts.get(n)} 用了`, insts.get(n) === e.a ? 'warn' : 'error'); insts.set(n, e.a) }
        for (const v of b.vars) { const a = e.args?.[v.name]; if (v.dir === 'var') continue; if (!a) { if (v.dir === 'in') bad(e, `${b.name} 的输入 ${v.name} 没有填，按 0 处理`, 'warn') } else if (!isArg(v, a, loc)) bad(e, `${b.name} 的${v.dir === 'in' ? '输入' : '输出'} ${v.name} 不能填“${a}”`) }
      }
    }
    if (nw.outs.length && !nw.logic.items.length) bad(nw, '线圈直接接在左母线上，将始终接通', 'warn')
  }) }
  return out
}

type Counters = Record<string, { cv: number; in: boolean; q: boolean }>
/** 块的一份数据：变量、定时器、计数器 */
interface Frame { blk: string; v: Record<string, number>; T: Record<string, TimerSt>; C: Counters }
/** 自整定：让输出在中间值上下跳变，测出被控对象自己的摆动，再换算参数 */
export interface Tune {
  state: 'run' | 'ok' | 'fail'; msg: string
  /** 跳变的中间值与幅度 */ base: number; d: number; hi: boolean
  t: number; since: number; max: number; min: number; up: number
  cycles: { T: number; a: number }[]
  /** 摆动幅度（刻度）、周期（毫秒）与建议参数 */
  amp?: number; Tu?: number; pi?: string; pid?: string
}
const TUNE_H = 80, TUNE_MAX = 300000
const sec = (ms: number) => ms >= 10000 ? `${Math.round(ms / 1000)}s` : ms >= 1000 ? `${Math.round(ms / 100) / 10}s` : `${Math.max(10, Math.round(ms / 10) * 10)}ms`
const gainText = (k: number) => String(+Math.max(0.05, Math.min(50, k)).toPrecision(2))
export interface TimerSt { et: number; q: boolean; in: boolean; run: boolean }
/** 运行时。实例只依赖程序与输入，可脱离电路单独测试。 */
export class PlcRuntime {
  mem = { I: new Uint8Array(8), Q: new Uint8Array(8), M: new Uint8Array(256) }
  /** 模拟量通道，0 至 10V 对应 0 至 27648 */
  A = { AI: new Int16Array(4), AQ: new Int16Array(2) }
  T: Record<string, TimerSt> = {}
  C: Counters = {}
  /** 功能块、子程序的数据，键为调用路径 */
  private frames = new Map<string, Frame>()
  private cx?: Frame
  private path = ''
  private depth = 0
  private prog?: Program
  /** PID 的积分、上次反馈值和微分项，按指令保存 */
  private pid = new Map<string, { i: number; pv: number; d: number }>()
  /** 自整定的过程与结果，键与 pid 相同 */
  tunes = new Map<string, Tune>()
  private peer?: (tag: string) => PlcRuntime | undefined
  private edge = new Map<string, boolean>()
  /** 上一周期各元件的能流输出，用于监控显示 */
  flow = new Map<string, boolean>()
  force: Record<string, boolean> = {}
  scans = 0

  bit(s: string): boolean {
    const a = parseAddr(s)
    if (a?.bit !== undefined) return !!(this.mem[a.area as 'M'][a.byte] >> a.bit & 1)
    if (s[0] === '#' && this.cx && Object.hasOwn(this.cx.v, s.slice(1))) return !!this.cx.v[s.slice(1)]
    const { T, C, k } = this.store(s); return !!(T[k] ?? C[k])?.q
  }
  /** #T0 在块自己的数据里，T0 是全局的 */
  private store(s: string) { const own = s[0] === '#'; return { T: own ? this.cx?.T ?? {} : this.T, C: own ? this.cx?.C ?? {} : this.C, k: own ? s.slice(1) : s } }
  /** 从某一处调用的角度读变量和能流，path 为空表示主程序 */
  at(path = '') {
    const on = <R,>(f: () => R): R => { const o = [this.cx, this.path] as const; this.cx = this.frames.get(path); this.path = path; try { return f() } finally { [this.cx, this.path] = o } }
    return { bit: (s: string) => on(() => this.bit(s)), value: (s: string) => on(() => this.value(s)), setBit: (s: string, v: boolean) => on(() => this.setBit(s, v)), setValue: (s: string, v: number) => on(() => this.setValue(s, v)), flow: (id: string) => !!this.flow.get(path + id), /** 上一周期有没有执行到这里 */ ran: !path || !!this.flow.get(path) }
  }
  setBit(s: string, v: boolean) { if (s[0] === '#') { if (this.cx) this.cx.v[s.slice(1)] = +v; return } const a = parseAddr(s); if (a?.bit === undefined) return; const m = this.mem[a.area as 'M']; if (v) m[a.byte] |= 1 << a.bit; else m[a.byte] &= ~(1 << a.bit) }
  value(s: string): number {
    if (/^-?\d+$/.test(s)) return +s
    if (s.endsWith('.ET')) { const { T, k } = this.store(s.slice(0, -3)); return T[k]?.et ?? 0 }
    if (s.endsWith('.CV')) { const { C, k } = this.store(s.slice(0, -3)); return C[k]?.cv ?? 0 }
    if (s[0] === '#') return this.cx?.v[s.slice(1)] ?? 0
    const a = parseAddr(s); if (!a?.size) return 0
    if (a.area !== 'M') return this.A[a.area as 'AI'][a.byte / 2]
    const d = new DataView(this.mem.M.buffer); return a.size === 2 ? d.getInt16(a.byte) : d.getInt32(a.byte)
  }
  setValue(s: string, v: number) { if (s[0] === '#') { if (this.cx) this.cx.v[s.slice(1)] = v | 0; return } const a = parseAddr(s); if (!a?.size) return; if (a.area !== 'M') { if (a.area === 'AQ') this.A.AQ[a.byte / 2] = Math.max(0, Math.min(27648, v)); return } const d = new DataView(this.mem.M.buffer); if (a.size === 2) d.setInt16(a.byte, v); else d.setInt32(a.byte, v) }

  scan(p: Program, input: (addr: string) => boolean, ms: number, peer?: (tag: string) => PlcRuntime | undefined) {
    this.peer = peer
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const s = `I${y}.${x}`; this.setBit(s, this.force[s] ?? input(s)) }
    this.flow.clear(); this.prog = p; this.cx = undefined; this.path = ''; this.depth = 0
    this.run(p.networks, ms)
    this.scans++
  }
  private run(nets: Network[], ms: number) { for (const nw of nets) { const r = this.series(nw.logic, true, ms); for (const o of nw.outs) this.elem(o, r, ms) } }
  private call(e: Elem, ms: number): boolean {
    const b = this.prog?.blocks?.find(q => q.name === e.a); if (!b || this.depth >= MAX_DEPTH) return false
    const path = this.path + subPath(e, b), args = e.args ?? {}, old = [this.cx, this.path] as const
    let f = this.frames.get(path)
    if (!f || f.blk !== b.id || b.kind === 'SUB') this.frames.set(path, f = { blk: b.id, v: {}, T: {}, C: {} })
    for (const v of b.vars) { if (v.dir !== 'in') { f.v[v.name] ??= 0; continue } const s = args[v.name] ?? '0'; f.v[v.name] = v.type === 'BOOL' ? +(s === '1' || (s !== '0' && this.bit(s))) : parseTime(s) ?? this.value(s) }
    this.cx = f; this.path = path; this.depth++; this.flow.set(path, true)
    this.run(b.networks, ms)
    ;[this.cx, this.path] = old; this.depth--
    for (const v of b.vars) { const s = args[v.name]; if (v.dir === 'out' && s) { if (v.type === 'BOOL') this.setBit(s, !!f.v[v.name]); else this.setValue(s, f.v[v.name]) } }
    return true
  }
  /** 对一条正在运行的 PID 指令开始自整定，key 为调用路径加指令编号；从当前输出附近开始试探 */
  tune(key: string, out: number) { this.tunes.set(key, { state: 'run', msg: '', base: out, d: 2765, hi: true, t: 0, since: 0, max: -1e9, min: 1e9, up: 0, cycles: [] }) }
  tuneStop(key: string, msg = '已取消') { const u = this.tunes.get(key); if (u?.state === 'run') { u.state = 'fail'; u.msg = msg } }
  /** 返回本周期的输出 */
  private tuning(u: Tune, sp: number, pv: number, ms: number, dir: 1 | -1): number {
    if (dir < 0) { sp = -sp; pv = -pv } // 反作用：把测量值倒过来看，其余完全一样
    u.t += ms; u.since += ms; u.max = Math.max(u.max, pv); u.min = Math.min(u.min, pv)
    const flip = u.hi ? pv > sp + TUNE_H : pv < sp - TUNE_H
    if (flip) {
      if (u.hi) u.up = u.since
      else {
        // 一高一低为一个周期；高低时间不等说明中间值偏了，往对的方向挪
        const T = u.up + u.since; if (u.up) { u.cycles.push({ T, a: (u.max - u.min) / 2 }); u.base += u.d * 0.8 * (u.up - u.since) / T }
        u.max = u.min = pv
      }
      u.hi = !u.hi; u.since = 0
      const [a, b] = u.cycles.slice(-2)
      if (u.hi && u.cycles.length >= 4 && Math.abs(a.T - b.T) < b.T * 0.1 && Math.abs(a.a - b.a) < b.a * 0.1) {
        const Tu = (a.T + b.T) / 2, amp = (a.a + b.a) / 2, Ku = 4 * u.d / (Math.PI * amp)
        Object.assign(u, { state: 'ok', amp, Tu, pi: `${dir < 0 ? '-' : ''}${gainText(Ku / 3.2)},${sec(2.2 * Tu)}`, pid: `${dir < 0 ? '-' : ''}${gainText(Ku / 2.2)},${sec(2.2 * Tu)},${sec(Tu / 6.3)}` } satisfies Partial<Tune>)
      }
    } else if (u.since >= 10000) { u.base += u.hi ? u.d : -u.d; u.since = 0; u.up = 0 } // 推不过设定值，挪动中间值
    u.base = Math.max(u.d, Math.min(27648 - u.d, u.base))
    if (u.state === 'run' && u.t > TUNE_MAX) { u.state = 'fail'; u.msg = '5 分钟内没有测到稳定的摆动。检查反馈是否接通，设定值是否在能达到的范围内' }
    return u.base + (u.hi ? u.d : -u.d)
  }
  stop() { for (const k of this.tunes.keys()) this.tuneStop(k, 'PLC 停止运行，自整定中断'); this.mem.Q.fill(0); this.A.AQ.fill(0); this.flow.clear() }

  private series(s: Series, pin: boolean, ms: number): boolean {
    for (const i of s.items) {
      if (i.t === 'E') pin = this.elem(i, pin, ms)
      else { let o = false; for (const b of i.items) { const r = this.series(b, pin, ms); if (b.items.length && r) o = true } pin = o }
    }
    return pin
  }
  private rise(id: string, v: boolean) { const old = this.edge.get(id); this.edge.set(id, v); return { up: old === false && v, down: old === true && !v } }
  private elem(e: Elem, pin: boolean, ms: number): boolean {
    let q = false
    const key = this.path + e.id
    switch (e.op) {
      case 'NO': q = pin && this.bit(e.a); break
      case 'NC': q = pin && !this.bit(e.a); break
      case 'P': q = this.rise(key, this.bit(e.a)).up && pin; break
      case 'N': q = this.rise(key, this.bit(e.a)).down && pin; break
      case 'COIL': this.setBit(e.a, pin); q = pin; break
      case 'SET': if (pin) this.setBit(e.a, true); q = pin; break
      case 'RESET': if (pin) this.setBit(e.a, false); q = pin; break
      case 'TON': case 'TOF': case 'TP': {
        const { T, k } = this.store(e.a), t = T[k] ??= { et: 0, q: false, in: false, run: false }, pt = parseTime(e.b) ?? Math.max(0, this.value(e.b ?? '0'))
        if (e.op === 'TON') { t.et = pin ? Math.min(pt, t.in ? t.et + ms : 0) : 0; t.q = pin && t.et >= pt }
        else if (e.op === 'TOF') { if (pin) { t.et = 0; t.q = true } else if (t.q) { t.et = t.in ? 0 : Math.min(pt, t.et + ms); if (t.et >= pt) t.q = false } }
        else { if (pin && !t.in && !t.run) { t.run = true; t.et = 0 } else if (t.run) t.et = Math.min(pt, t.et + ms); if (t.run && t.et >= pt && !pin) { t.run = false; t.et = 0 } t.q = t.run && t.et < pt }
        t.in = pin; q = t.q; break
      }
      case 'CTU': case 'CTD': {
        const { C, k } = this.store(e.a), c = C[k] ??= { cv: 0, in: true, q: false }, pv = this.value(e.b ?? '0'), r = this.bit(e.c ?? '')
        if (e.op === 'CTU') { if (r) c.cv = 0; else if (pin && !c.in) c.cv = Math.min(32767, c.cv + 1); c.q = c.cv >= pv }
        else { if (r) c.cv = pv; else if (pin && !c.in) c.cv = Math.max(-32768, c.cv - 1); c.q = c.cv <= 0 }
        c.in = pin; q = c.q; break
      }
      case 'PID': {
        const g = pidGain(e.cmp); if (!g) break
        if (!pin) { this.pid.delete(key); this.tuneStop(key, 'PID 的能流断开，自整定中断'); break }
        const u = this.tunes.get(key)
        if (u?.state === 'run') { const v = this.value(e.a); this.setValue(e.c ?? '', Math.round(this.tuning(u, this.value(e.b ?? '0'), v, ms, g[0] < 0 ? -1 : 1))); this.pid.set(key, { i: u.base, pv: v, d: 0 }); q = true; break }
        const pv = this.value(e.a), z = this.pid.get(key) ?? { i: 0, pv, d: 0 }, p = g[0] * (this.value(e.b ?? '0') - pv), i = Math.max(0, Math.min(27648, z.i + p * ms / g[1]))
        // 微分带一阶滤波，避免把采样台阶放大成抖动
        const d = g[2] ? z.d + (-g[0] * g[2] * (pv - z.pv) / ms - z.d) * ms / (ms + g[2] / 8) : 0, out = Math.max(0, Math.min(27648, p + i + d))
        this.pid.set(key, { i, pv, d }); this.setValue(e.c ?? '', Math.round(out)); q = true; break
      }
      case 'GET': case 'PUT': {
        const o = pin ? this.peer?.(e.a) : undefined; if (!o) break
        if (e.op === 'GET') this.setValue(e.c ?? '', o.value(e.b ?? '0')); else o.setValue(e.c ?? '', this.value(e.b ?? '0'))
        q = true; break
      }
      case 'CALL': q = pin && this.call(e, ms); break
      case 'CMP': { const a = this.value(e.a), b = this.value(e.b ?? '0'); q = pin && ({ '==': a === b, '<>': a !== b, '>': a > b, '>=': a >= b, '<': a < b, '<=': a <= b }[e.cmp ?? '=='] ?? false); break }
      default: {
        if (!pin) break
        const a = this.value(e.a), b = this.value(e.b ?? '0')
        if (e.op === 'DIV' && b === 0) break
        this.setValue(e.c ?? '', e.op === 'MOVE' ? a : e.op === 'ADD' ? a + b : e.op === 'SUB' ? a - b : e.op === 'MUL' ? a * b : Math.trunc(a / b)); q = true
      }
    }
    this.flow.set(key, q)
    return q
  }
}

/**
 * 紧凑文本写法，供参考程序与测试使用，每行一个网络：
 *   注释 | (I0.0 / Q0.0) !I0.1 [TON T0 10s] = Q0.0 S:M0.0 R:M0.1
 * 程序块写在主程序前面，用 @MAIN 回到主程序。括号里依次是输入、输出、内部变量，不写类型就是 BOOL：
 *   @FB 电机 (启动 停止 延时:INT) (运行) (自锁)
 * 调用写作 [CALL 电机 M1 启动=I0.0 运行=Q0.0]，子程序没有背景数据名，用 - 代替。
 */
export function parseLadder(text: string, symbols: Record<string, string> = {}): Program {
  const blocks: Block[] = [], main: Network[] = []
  let into = main
  for (const line of text.trim().split('\n')) {
    const hd = /^@(FB|SUB) (\S+)((?: \([^)]*\))*)$/.exec(line.trim())
    if (hd) { const gs = [...hd[3].matchAll(/\(([^)]*)\)/g)], vars = gs.flatMap((g, k) => g[1].split(/\s+/).filter(Boolean).map(w => { const [name, ty] = w.split(':'); return { name, dir: (['in', 'out', 'var'] as const)[k], type: ty === 'INT' ? 'INT' as const : 'BOOL' as const } })); const b: Block = { id: uid(), kind: hd[1] as Block['kind'], name: hd[2], note: '', vars, networks: [] }; blocks.push(b); into = b.networks; continue }
    if (line.trim() === '@MAIN') { into = main; continue }
    const [cm, body] = line.split('|').map(s => s.trim()), [lhs, rhs = ''] = body.split(' = ')
    const tk = lhs.match(/\[[^\]]+\]|[()/]|[^\s()/[\]]+/g) ?? []
    let i = 0
    const ser = (): Series => {
      const s = series()
      while (i < tk.length && tk[i] !== ')' && tk[i] !== '/') {
        const w = tk[i++]
        if (w === '(') { const p: Par = { t: 'P', id: uid(), items: [ser()] }; while (tk[i] === '/') { i++; p.items.push(ser()) } i++; s.items.push(p) }
        else if (w[0] === '[') {
          const a = w.slice(1, -1).split(/\s+/)
          if (/^(==|<>|>=?|<=?)$/.test(a[1])) s.items.push(elem('CMP', { a: a[0], cmp: a[1], b: a[2] }))
          else if (a[0] === 'PID') s.items.push(elem('PID', { a: a[1], b: a[2], c: a[3], cmp: a[4] }))
          else if (a[0] === 'CALL') s.items.push(elem('CALL', { a: a[1], b: a[2] === '-' ? '' : a[2], args: Object.fromEntries(a.slice(3).map(q => q.split('=') as [string, string])) }))
          else if (a[0] === 'MOVE') s.items.push(elem('MOVE', { a: a[1], c: a[2] }))
          else s.items.push(elem(a[0] as Op, { a: a[1], b: a[2], c: a[3] }))
        } else s.items.push(w[0] === '!' ? elem('NC', { a: w.slice(1) }) : w[0] === '^' ? elem('P', { a: w.slice(1) }) : w[0] === '~' ? elem('N', { a: w.slice(1) }) : elem('NO', { a: w }))
      }
      return s
    }
    const nw: Network = { id: uid(), comment: cm, logic: ser(), outs: [] }
    nw.outs = rhs.split(/\s+/).filter(Boolean).map(o => o.startsWith('S:') ? elem('SET', { a: o.slice(2) }) : o.startsWith('R:') ? elem('RESET', { a: o.slice(2) }) : elem('COIL', { a: o }))
    into.push(nw)
  }
  return { ...(blocks.length && { blocks }), networks: main, symbols: Object.fromEntries(Object.entries(symbols).map(([k, v]) => [k, { name: v, note: '' }])), watch: [] }
}
