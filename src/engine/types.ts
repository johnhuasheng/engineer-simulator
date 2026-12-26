import type { HmiProject } from './hmi'
import type { Program } from './plc'

/** 工程文档：原理图与控制柜两种视图共享的唯一数据源。 */
export type TermRef = string // "元件id:端子"
export type PropValue = number | string | boolean

export interface Comp {
  id: string
  type: string
  tag: string
  /** 控制柜视图：所在安装行与横坐标 */
  row: number
  x: number
  /** 原理图视图：各符号（线圈、主触点、辅助触点分开）的坐标 */
  parts: Record<string, { x: number; y: number }>
  props: Record<string, PropValue>
  fault?: string
  /** PLC 用户程序 */
  program?: Program
  /** 触摸屏画面 */
  hmi?: HmiProject
  /** 关卡预装元件，不允许删除 */
  locked?: boolean
}

export interface Wire {
  id: string
  a: TermRef
  b: TermRef
  color: string
  no: string
  fault?: 'open' | 'loose'
  /** 控制柜视图的手工走线：从起点端子竖直引出后，依次为横段纵坐标、竖段横坐标、横段纵坐标……个数为奇数。缺省时自动沿线槽走线 */
  path?: number[]
}

export interface CircuitDoc {
  version: 1
  comps: Comp[]
  wires: Wire[]
  /** 为真时导轨也是元件，要先装导轨才能装柜内元件；缺省表示三排导轨都已装好 */
  bare?: boolean
}

/** 交流相量（re, im，有效值）与直流分量分别求解。 */
export interface Phasor { re: number; im: number; dc: number }

export interface Branch {
  a: string
  b: string
  /** 电导 S；0 表示断开 */
  g: number
  /** 电动势：使 V(a)-V(b) 趋于 e */
  e?: Phasor
  /** 电动势随时间变化（模拟量信号），需要参与重新求解判断 */
  vary?: boolean
  /** 用于读取电流 */
  key: string
}

export type DeviceState = Record<string, any>

export interface SimEvent {
  id: number
  t: number
  kind: 'trip' | 'blow' | 'burn' | 'crash' | 'pull' | 'drop' | 'click' | 'info' | 'warn'
  comp?: string
  msg: string
}

export const splitRef = (r: TermRef): [string, string] => {
  const i = r.indexOf(':')
  return [r.slice(0, i), r.slice(i + 1)]
}
