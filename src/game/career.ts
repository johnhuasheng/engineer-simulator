import { CATALOG } from '../engine/catalog'
import { splitRef, type CircuitDoc } from '../engine/types'
import { LEVELS, referenceDoc, verifyLevel } from './levels'
import { ORDERS, type FaultOrder } from './orders'
import type { Profile } from './store'

/** 职业成长：全部是纯函数与数据，界面和存档都不在这里。 */

/* —— 职级 —— */
export const RANKS: [number, string][] = [[0, '实习电工'], [150, '初级电工'], [450, '维修电工'], [900, '电气技术员'], [1600, 'PLC调试员'], [2600, '自动化工程师'], [4000, '高级电气工程师'], [6000, '项目负责人'], [9000, '技术总监'], [13000, '自动化专家']]
export function rankOf(exp: number) { let i = 0; while (i + 1 < RANKS.length && exp >= RANKS[i + 1][0]) i++; return { lv: i + 1, name: RANKS[i][1], from: RANKS[i][0], next: RANKS[i + 1]?.[0] } }

/* —— 技能树 —— */
export interface Skill { id: string; branch: string; name: string; max: number; need?: string; effect: (n: number) => string }
export const SKILLS: Skill[] = [
  { id: 'diag', branch: '维修', name: '故障诊断', max: 3, effect: n => `使用提示的扣分减少 ${n * 20}%` },
  { id: 'speed', branch: '维修', name: '熟练操作', max: 3, need: 'diag', effect: n => `评分的参考用时放宽 ${n * 10}%` },
  { id: 'safe', branch: '维修', name: '安全意识', max: 2, need: 'diag', effect: n => `每次事故或违章少扣 ${n} 分` },
  { id: 'talk', branch: '经营', name: '客户沟通', max: 3, effect: n => `订单工钱提高 ${n * 5}%` },
  { id: 'bargain', branch: '经营', name: '采购议价', max: 3, effect: n => `采购价格降低 ${n * 5}%` },
  { id: 'spare', branch: '经营', name: '备件管理', max: 2, need: 'bargain', effect: n => `临时调货的加价从 30% 降到 ${30 - n * 10}%` },
  { id: 'prog', branch: '技术', name: '程序设计', max: 3, effect: n => `关卡任务经验提高 ${n * 5}%` },
  { id: 'teach', branch: '技术', name: '经验总结', max: 2, need: 'prog', effect: n => `重复完成任务的奖励从 20% 提高到 ${20 + n * 10}%` },
]
export const skill = (p: Profile, id: string) => p.skills[id] ?? 0
export const chaptersDone = (p: Profile) => [0, 1, 2, 3].filter(c => { const l = LEVELS.slice(c * 6, c * 6 + 6); return l.length === 6 && l.every(q => p.levels[q.id]?.stars) }).length
/** 技能点来自晋级、完成整章、每 4 项成就 */
export const pointsTotal = (p: Profile) => rankOf(p.exp).lv - 1 + chaptersDone(p) + Math.floor(Object.keys(p.ach).length / 4)
export const pointsLeft = (p: Profile) => pointsTotal(p) - Object.values(p.skills).reduce((a, b) => a + b, 0)
export function canLearn(p: Profile, s: Skill): string | null {
  if (skill(p, s.id) >= s.max) return '已学满'
  if (s.need && !skill(p, s.need)) return `需要先学“${SKILLS.find(q => q.id === s.need)!.name}”`
  return pointsLeft(p) > 0 ? null : '技能点不足'
}

/* —— 工具 —— */
export interface Tool { id: string; name: string; price: number; lv: number; desc: string }
export const TOOLS: Tool[] = [
  { id: 'loto', name: '挂锁与挂牌套装', price: 200, lv: 1, desc: '每单第一次带电违章会被挂锁挡住，不计入评分。' },
  { id: 'logger', name: '记录型万用表', price: 450, lv: 2, desc: '万用表面板保留最近 6 次读数，方便逐段对比。' },
  { id: 'clamp', name: '钳形电流表', price: 700, lv: 3, desc: '维修时不拆线，直接读出所选导线的电流。没有它，维修订单里看不到导线电流。' },
  { id: 'thermo', name: '红外热像仪', price: 1600, lv: 4, desc: '维修时选中带电导线，能看出端子是否异常发热，松动的端子很容易发现。' },
]
export const hasTool = (p: Profile, id: string) => p.tools.includes(id)

/* —— 采购与库存 —— */
/** 随职级开放的元件，职级 → 类型 */
const PART_LV: Record<string, number> = { plc: 4, plcext: 5, plcai: 6, hmi: 6, psu24: 3, valve: 3, cylinder: 3, prox: 3, photo: 3, motor6: 4, conveyor: 7, sorter: 7, tank: 7, arm: 7, lift: 8, vfd: 6, encoder: 6 }
export const partLv = (type: string) => PART_LV[type] ?? 1
export const buyPrice = (p: Profile, type: string) => Math.max(1, Math.round(CATALOG[type].price * (1 - skill(p, 'bargain') * 0.05)))
/** 库存没有时临时调货，加价 */
export const rushPrice = (p: Profile, type: string) => Math.round(CATALOG[type].price * (1.3 - skill(p, 'spare') * 0.1))

/* —— 客户评价 —— */
export const reputation = (p: Profile) => p.rep.length ? p.rep.reduce((a, b) => a + b, 0) / p.rep.length : 0
export const payFactor = (p: Profile) => (p.rep.length ? 0.85 + 0.075 * (reputation(p) - 1) : 1) * (1 + skill(p, 'talk') * 0.05)
export function rate(score: number, rows: { name: string; got: number; max: number }[]) {
  const slip = rows.some(r => r.max > 0 && r.got < r.max * 0.4), star = score >= 90 && !slip ? 5 : score >= 78 ? 4 : score >= 62 ? 3 : 2
  if (star === 5) return { star, text: '来得快，查得准，修完一次就好。下次还找你。' }
  const lost = [...rows].sort((a, b) => (b.max - b.got) - (a.max - a.got))[0].name
  const why = /用时/.test(lost) ? '就是修得有点久，生产线等了半天。' : /费用/.test(lost) ? '换下来的好件不少，花费偏高。' : /错误/.test(lost) ? '中间跳了几次闸，看着有点悬。' : /测量/.test(lost) ? '到处都测了一遍，思路可以再清楚些。' : /提示/.test(lost) ? '打了好几个电话问人才找到毛病。' : '总体还行。'
  return { star, text: '设备修好了。' + why }
}

/* —— 成就 —— */
export interface Ach { id: string; name: string; desc: string; ok: (p: Profile) => boolean }
const lv = (p: Profile, id: string) => p.levels[id]?.stars ?? 0, solved = (p: Profile) => Object.values(p.orders).filter(o => o.stars).length + p.n.rand
export const ACHS: Ach[] = [
  { id: 'first', name: '第一次合闸', desc: '完成任意一关', ok: p => Object.values(p.levels).some(l => l.stars) },
  { id: 'latch', name: '松手也在转', desc: '完成接触器自锁', ok: p => !!lv(p, 'latch') },
  { id: 'reverse', name: '互锁意识', desc: '完成电动机正反转', ok: p => !!lv(p, 'reverse') },
  { id: 'cycle', name: '三台电机', desc: '完成三台电机循环控制', ok: p => !!lv(p, 'cycle') },
  { id: 'arm', name: '取放自如', desc: '完成机械手自动搬运', ok: p => !!lv(p, 'arm') },
  { id: 'ch1', name: '基础扎实', desc: '完成第一章全部关卡', ok: p => LEVELS.slice(0, 6).every(l => lv(p, l.id)) },
  { id: 'ch2', name: '会写程序了', desc: '完成第二章全部关卡', ok: p => LEVELS.slice(6, 12).every(l => lv(p, l.id)) },
  { id: 'ch3', name: '产线工程师', desc: '完成第三章全部关卡', ok: p => LEVELS.slice(12, 18).every(l => lv(p, l.id)) },
  { id: 'three', name: '精益求精', desc: '6 个关卡拿到三星', ok: p => Object.values(p.levels).filter(l => l.stars === 3).length >= 6 },
  { id: 'fix1', name: '开张', desc: '修好第一张订单', ok: p => solved(p) >= 1 },
  { id: 'fix10', name: '老师傅', desc: '累计修好 10 张订单', ok: p => solved(p) >= 10 },
  { id: 'fix30', name: '厂里都认识你', desc: '累计修好 30 张订单', ok: p => solved(p) >= 30 },
  { id: 'clean5', name: '零事故', desc: '连续 5 次通过且没有事故和违章', ok: p => p.n.clean >= 5 },
  { id: 'nohint', name: '全凭自己', desc: '5 张订单不用提示修好', ok: p => p.n.nohint >= 5 },
  { id: 'meter', name: '表不离手', desc: '累计测量 100 次', ok: p => p.n.measure >= 100 },
  { id: 'rep', name: '口碑', desc: '至少 5 次评价，平均 4.5 星以上', ok: p => p.rep.length >= 5 && reputation(p) >= 4.5 },
  { id: 'tools', name: '装备齐全', desc: '买齐全部工具', ok: p => TOOLS.every(t => p.tools.includes(t.id)) },
  { id: 'rich', name: '小有积蓄', desc: '积蓄达到 ¥10000', ok: p => p.coin >= 10000 },
]
/** 返回新达成的成就，并给出更新后的存档 */
export function award(p: Profile, now: number): [Profile, Ach[]] { const got = ACHS.filter(a => !p.ach[a.id] && a.ok(p)); return got.length ? [{ ...p, ach: { ...p.ach, ...Object.fromEntries(got.map(a => [a.id, now])) } }, got] : [p, got] }

/* —— 随机维修订单 —— */
export type FaultSpec = { c: string; f: string } | { a: string; b: string; f: 'open' | 'loose' }
export interface JobSpec { id: string; level: string; client: string; symptom: string; hints: [string, string, string]; pay: number; exp: number; faults: FaultSpec[] }
const CLIENTS = ['一车间', '二车间', '包装车间', '动力站', '原料库', '装配线', '喷涂车间', '污水站', '冷冻机房', '成品库']
const inject = (d: CircuitDoc, fs: FaultSpec[]) => { for (const q of fs) if ('c' in q) { const c = d.comps.find(x => x.id === q.c); if (c) c.fault = q.f } else { const w = d.wires.find(x => x.a === q.a && x.b === q.b); if (w) w.fault = q.f } }
/** 在参考电路上随机注入故障，并实际跑一遍验收确认设备真的坏了。返回 null 表示这次抽到的故障不影响功能。 */
export function makeJob(levelId: string, two: boolean, id: string, rnd = Math.random): JobSpec | null {
  const level = LEVELS.find(l => l.id === levelId)!, d = referenceDoc(level), pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const comps = d.comps.filter(c => !c.type.startsWith('power') && Object.keys(CATALOG[c.type].faults).length), faults: FaultSpec[] = []
  for (let i = 0; i < (two ? 2 : 1); i++) {
    if (rnd() < 0.6) { const c = pick(comps); faults.push({ c: c.id, f: pick(Object.keys(CATALOG[c.type].faults)) }) } else { const w = pick(d.wires); faults.push({ a: w.a, b: w.b, f: rnd() < 0.7 ? 'open' : 'loose' }) }
  }
  // 每个故障都要单独影响功能，否则只算一个凑数的
  let bad = ''
  for (const f of faults) { const t = referenceDoc(level); inject(t, [f]); const it = verifyLevel(level, t).find(q => !q.ok); if (!it) return null; bad ||= it.name }
  const tag = (r: string) => { const [cid, t] = splitRef(r); return `${d.comps.find(c => c.id === cid)!.tag}:${t}` }
  const say = (f: FaultSpec) => { if ('c' in f) { const c = d.comps.find(q => q.id === f.c)!; return `${c.tag}（${CATALOG[c.type].name}）${CATALOG[c.type].faults[f.f]}，断电后更换` } return `${tag(f.a)} 到 ${tag(f.b)} 的导线${f.f === 'open' ? '内部断开' : '端子松动，时通时断'}，断电后更换并紧固` }
  const area = (f: FaultSpec) => 'c' in f ? `“${CATALOG[d.comps.find(q => q.id === f.c)!.type].cat}”类元件` : `${tag(f.a).split(':')[0]} 引出的导线`
  const base = 220 + level.no * 40, k = two ? 1.6 : 1
  return { id, level: levelId, client: `${pick(CLIENTS)}：${level.title.replace(/控制$/, '')}设备`, symptom: `设备有功能不正常，试机单上写着：“${bad}”这一项没有通过。${two ? '前面的人修过一次，没修好。' : ''}`,
    hints: [`从“${bad}”对应的回路查起，先看各元件的状态指示，再测电压。`, `可疑范围：${faults.map(area).join('，以及')}。`, faults.map(say).join('；') + '。'], pay: Math.round(base * k), exp: Math.round((60 + level.no * 10) * k), faults }
}
export const jobOrder = (j: JobSpec): FaultOrder => { const lv = LEVELS.find(l => l.id === j.level)!; return { id: j.id, no: 0, name: '临时报修', level: j.level, client: j.client, symptom: j.symptom, hints: j.hints, pay: j.pay, exp: j.exp, parTime: 300 + lv.no * 12, parMeasure: 6 * j.faults.length, apply: d => inject(d, j.faults), rand: true } }
/** 可以派单的关卡：已经通过的都行，第 23、24 关没有固定电路，除外 */
export const jobLevels = (p: Profile) => LEVELS.filter(l => p.levels[l.id]?.stars && l.no <= 22).map(l => l.id)
export const orderCount = ORDERS.length
