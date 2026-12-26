import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { View3D } from './View3D'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CATALOG, MACHINES } from '../engine/catalog'
import { SORT } from '../engine/machines'
import type { Comp, DeviceState } from '../engine/types'
import { floor, useGame } from '../game/store'
import { Env, M, Mat, Motor3D } from './Scene'

/** 现场三维视图：每一帧都从仿真状态读取位置，这里没有任何时间轴动画。 */
type P3 = [number, number, number]
/** 编号写成“关卡|元件”时，读厂房后台仍在运行的工位 */
const simOf = (id: string) => { const k = id.indexOf('|'); return k < 0 ? { sim: useGame.getState().sim, id } : { sim: floor.get(id.slice(0, k)), id: id.slice(k + 1) } }
export const st = (id: string): DeviceState => { const q = simOf(id); return q.sim?.st[q.id] ?? {} }
const compOf = (id: string) => { const q = simOf(id); return q.sim?.doc.comps.find(c => c.id === q.id) }
export const Box = ({ p, s, m, c, r }: { p: P3; s: P3; m?: keyof typeof M; c?: string; r?: P3 }) => <mesh position={p} rotation={r} castShadow receiveShadow><boxGeometry args={s} />{c ? <meshStandardMaterial color={c} roughness={0.55} metalness={0.1} /> : <Mat m={m ?? 'grey'} />}</mesh>
/** 位置由回调给出的运动部件 */
export function Mover({ f, children }: { f: (g: THREE.Group) => void; children: React.ReactNode }) { const r = useRef<THREE.Group>(null); useFrame(() => r.current && f(r.current)); return <group ref={r}>{children}</group> }
/** 传感器指示灯 */
export function Lamp({ p, on, c = '#ffb43c', r = 0.045 }: { p: P3; on: () => boolean; c?: string; r?: number }) { const m = useRef<THREE.MeshStandardMaterial>(null); useFrame(() => { if (m.current) m.current.emissiveIntensity = on() ? 2.4 : 0 }); return <mesh position={p}><sphereGeometry args={[r, 16, 12]} /><meshStandardMaterial ref={m} color="#5a4a30" emissive={c} emissiveIntensity={0} /></mesh> }
/** 工件池：数量随仿真变化 */
function Pool({ n, put, size }: { n: number; put: (m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, k: number) => boolean; size: P3 }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => g.current?.children.forEach((c, k) => { c.visible = put(c as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, k) }))
  return <group ref={g}>{Array.from({ length: n }, (_, k) => <mesh key={k} castShadow visible={false}><boxGeometry args={size} /><meshStandardMaterial color="#b98a52" roughness={0.7} /></mesh>)}</group>
}
function beltTexture() { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d')!; g.fillStyle = '#2a2e31'; g.fillRect(0, 0, 64, 8); g.fillStyle = '#434a4f'; g.fillRect(0, 0, 5, 8); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t }
function BeltLine({ len, run }: { len: number; run: () => number }) {
  const t = useMemo(beltTexture, []); useEffect(() => () => t.dispose(), [t]); t.repeat.set(len * 4, 1)
  useFrame(() => { t.offset.x = -(run() * 4) % 1 })
  return <group><mesh position={[len / 2, 0.86, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[len, 0.5]} /><meshStandardMaterial map={t} roughness={0.85} /></mesh><Box p={[len / 2, 0.8, 0]} s={[len, 0.1, 0.5]} m="dark" />
    {[-0.29, 0.29].map(z => <Box key={z} p={[len / 2, 0.83, z]} s={[len + 0.1, 0.14, 0.05]} m="steel" />)}{[0, len].map(x => <mesh key={x} position={[x, 0.8, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.055, 0.055, 0.5, 20]} /><Mat m="steel" /></mesh>)}
    {[0.3, len - 0.3].map(x => [-0.24, 0.24].map(z => <Box key={x + '' + z} p={[x, 0.38, z]} s={[0.08, 0.76, 0.08]} m="yellow" />))}</group>
}
const Sensor = ({ x, z = 0.4, on }: { x: number; z?: number; on: () => boolean }) => <group position={[x, 0, z]}><Box p={[0, 0.72, 0]} s={[0.04, 0.6, 0.04]} m="steel" /><Box p={[0, 1.0, -0.02]} s={[0.07, 0.13, 0.12]} m="dark" /><Lamp p={[0, 1.08, 0]} on={on} r={0.03} /></group>

function Conveyor({ id }: { id: string }) {
  return <group position={[-1.4, 0, 0]}><BeltLine len={2} run={() => st(id).run ?? 0} />
    <Pool n={8} size={[0.2, 0.2, 0.26]} put={(m, k) => { const i = st(id).items?.[k]; if (i) m.position.set(i.p, 0.965, 0); return !!i }} />
    <Box p={[2.35, 0.03, 0]} s={[0.62, 0.06, 0.6]} m="cast" />{[[2.35, 0.25, 0.29, 0.6, 0.02], [2.35, 0.25, -0.29, 0.6, 0.02]].map(([x, y, z, w, d]) => <Box key={z} p={[x, y, z]} s={[w, 0.4, d]} c="#8fa9b8" />)}{[2.05, 2.65].map(x => <Box key={x} p={[x, 0.25, 0]} s={[0.02, 0.4, 0.58]} c="#8fa9b8" />)}
    <Pool n={8} size={[0.2, 0.2, 0.26]} put={(m, k) => { const n = st(id).box ?? 0; m.position.set(2.2 + (k % 2) * 0.28, 0.17 + Math.floor(k / 4) * 0.21, (Math.floor(k / 2) % 2 ? 0.14 : -0.14)); return k < n }} />
    <Sensor x={2.2} z={0.38} on={() => st(id).eye > 0} /></group>
}
const KC = ['#aebbc3', '#f1f1ec', '#26292c']
function Sorter({ id }: { id: string }) {
  return <group position={[-1.5, 0, 0]}><BeltLine len={SORT.len} run={() => st(id).run ?? 0} />
    <Pool n={12} size={[0.16, 0.14, 0.18]} put={(m, k) => { const i = st(id).items?.[k]; if (i) { m.position.set(i.p, 0.935 - i.side * i.side * 0.4, i.side * 0.52); m.material.color.set(KC[i.k]); m.material.metalness = i.k === 0 ? 0.8 : 0.05; m.material.roughness = i.k === 0 ? 0.3 : 0.6 } return !!i }} />
    {[SORT.p1, SORT.p2].map((x, j) => <group key={x}><Box p={[x, 0.95, -0.62]} s={[0.12, 0.12, 0.5]} m="steel" /><Mover f={g => { g.position.z = (st(id).a?.[j] ?? 0) * 0.42 }}><Box p={[x, 0.95, -0.32]} s={[0.04, 0.04, 0.3]} m="steel" /><Box p={[x, 0.95, -0.2]} s={[0.2, 0.12, 0.03]} m="yellow" /></Mover><Lamp p={[x, 1.06, -0.62]} on={() => !!st(id).Y?.[j]} c="#ff5b49" /><Box p={[x, 0.3, 0.68]} s={[0.4, 0.5, 0.5]} c={j ? '#d7dbd9' : '#7f8f99'} /></group>)}
    <Box p={[SORT.len + 0.3, 0.3, 0]} s={[0.4, 0.5, 0.5]} c="#3a3f43" />{[0.3, SORT.p1 - 0.12, SORT.p2 - 0.12, SORT.len - 0.1].map((x, i) => <Sensor key={x} x={x} z={i === 1 || i === 2 ? 0.36 : 0.38} on={() => !!st(id).S?.[i]} />)}</group>
}
function Tank({ id }: { id: string }) {
  return <group><mesh position={[0, 1.15, 0]}><cylinderGeometry args={[0.62, 0.62, 1.7, 48, 1, true]} /><meshStandardMaterial color="#cfe3ee" transparent opacity={0.28} roughness={0.08} metalness={0.1} side={THREE.DoubleSide} depthWrite={false} /></mesh>
    {[0.3, 2.0].map(y => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.62, 0.035, 12, 48]} /><Mat m="steel" /></mesh>)}<mesh position={[0, 0.28, 0]}><cylinderGeometry args={[0.64, 0.64, 0.05, 48]} /><Mat m="cast" /></mesh>
    {[0, 1, 2].map(k => <Box key={k} p={[Math.cos(k * 2.09) * 0.52, 0.13, Math.sin(k * 2.09) * 0.52]} s={[0.09, 0.26, 0.09]} m="cast" />)}
    <Mover f={g => { const l = Math.max(0.004, st(id).lv ?? 0); g.scale.y = l; g.position.y = 0.31 }}><mesh position={[0, 0.84, 0]}><cylinderGeometry args={[0.6, 0.6, 1.68, 48]} /><meshStandardMaterial color="#2f86c4" transparent opacity={0.72} roughness={0.12} /></mesh></Mover>
    {[0.25, 0.85, 0.95].map((l, i) => <group key={l}><Box p={[0.7, 0.31 + l * 1.68, 0]} s={[0.18, 0.05, 0.05]} m="dark" /><Lamp p={[0.81, 0.31 + l * 1.68, 0]} on={() => (st(id).lv ?? 0) > l && !(i === 1 && compOf(id)?.fault === 'lhDead')} /></group>)}
    <Box p={[-1.0, 1.1, 0]} s={[0.1, 1.9, 0.1]} m="steel" /><Box p={[-0.72, 2.08, 0]} s={[0.66, 0.1, 0.1]} m="steel" /><Mover f={g => { g.visible = (st(id).in ?? 0) > 0.004; const l = 0.31 + (st(id).lv ?? 0) * 1.68, h = Math.max(0.05, 2.05 - l); g.scale.y = h; g.position.y = l + h / 2 }}><mesh position={[-0.42, 0, 0]}><cylinderGeometry args={[0.035, 0.045, 1, 12]} /><meshStandardMaterial color="#6cb6e4" transparent opacity={0.8} /></mesh></Mover>
    <Box p={[0.85, 0.42, 0]} s={[0.5, 0.08, 0.08]} m="steel" /></group>
}
function Arm({ id }: { id: string }) {
  const X = (s: DeviceState) => -0.75 + (s.x ?? 0) * 1.5, Y = (s: DeviceState) => -(s.y ?? 0) * 0.46
  return <group>{[-1.35, 1.35].map(x => <Box key={x} p={[x, 1.05, -0.3]} s={[0.14, 2.1, 0.14]} m="cast" />)}<Box p={[0, 2.02, -0.3]} s={[2.84, 0.16, 0.16]} m="steel" /><Box p={[0, 0.03, 0]} s={[3, 0.06, 1.1]} m="cast" />
    {[-0.75, 0.75].map(x => <group key={x}><Box p={[x, 0.42, 0]} s={[0.5, 0.72, 0.5]} m="grey" /><Box p={[x, 0.79, 0]} s={[0.56, 0.03, 0.56]} m="steel" /></group>)}
    <Pool n={2} size={[0.2, 0.2, 0.2]} put={(m, k) => { const s = st(id); m.material.color.set('#d9a21b'); m.position.set(k ? 0.75 : -0.75, 0.905, 0); return k ? !!s.b : !!s.a }} />
    <Mover f={g => { g.position.x = X(st(id)) }}><Box p={[0, 2.02, -0.12]} s={[0.34, 0.26, 0.2]} c="#2f6fb0" /><Box p={[0, 1.95, 0.05]} s={[0.16, 0.42, 0.16]} m="steel" />
      <Mover f={g => { g.position.y = Y(st(id)) }}><mesh position={[0, 1.68, 0.05]}><cylinderGeometry args={[0.035, 0.035, 0.6, 16]} /><Mat m="steel" /></mesh><Box p={[0, 1.55, 0.02]} s={[0.4, 0.08, 0.2]} m="dark" />
        {[-1, 1].map(d => <Mover key={d} f={g => { g.position.x = d * (0.17 - (st(id).g ?? 0) * 0.055) }}><Box p={[0, 1.41, 0]} s={[0.035, 0.22, 0.14]} c="#d6451f" /></Mover>)}
        <Mover f={g => { g.visible = !!st(id).part }}><Box p={[0, 1.365, 0]} s={[0.2, 0.2, 0.2]} c="#d9a21b" /></Mover></Mover></Mover>
    {([[-0.95, 2.18, 'x', 0], [0.95, 2.18, 'x', 1]] as const).map(([x, y, , v]) => <Lamp key={x} p={[x, y, -0.3]} on={() => Math.abs((st(id).x ?? 0) - v) < 0.02} />)}</group>
}
function Lift({ id }: { id: string }) {
  const H = 0.95
  return <group>{[-0.55, 0.55].map(x => [-0.5, 0.42].map(z => <Box key={x + '' + z} p={[x, 2.05, z]} s={[0.07, 4.1, 0.07]} m="cast" />))}<Box p={[0, 4.14, 0]} s={[1.3, 0.1, 1.2]} m="cast" />
    {[0, 1, 2, 3].map(n => <group key={n}><Box p={[1.05, n * H + 0.02, 0.1]} s={[0.92, 0.06, 1.1]} m="wall" /><Box p={[0, n * H + 0.02, 0.62]} s={[1.17, 0.06, 0.14]} m="cast" /><Lamp p={[0.62, n * H + 0.6, 0.46]} on={() => Math.abs((st(id).pos ?? 0) - n) < 0.06} /></group>)}
    <Mover f={g => { g.position.y = 0.05 + (st(id).pos ?? 0) * H }}><Box p={[0, 0.03, -0.05]} s={[0.92, 0.05, 0.86]} m="dark" /><Box p={[0, 0.83, -0.05]} s={[0.92, 0.05, 0.86]} m="grey" /><Box p={[0, 0.43, -0.46]} s={[0.92, 0.76, 0.03]} m="grey" />{[-0.45, 0.45].map(x => <Box key={x} p={[x, 0.43, -0.05]} s={[0.03, 0.76, 0.86]} m="grey" />)}<pointLight position={[0, 0.7, 0]} intensity={0.6} distance={1.6} color="#ffe9b8" />
      {[-1, 1].map(d => <Mover key={d} f={g => { g.position.x = d * (0.225 + (st(id).door ?? 0) * 0.4) }}><Box p={[0, 0.43, 0.4]} s={[0.45, 0.74, 0.03]} m="steel" /></Mover>)}
      <Mover f={g => { const h = 4.05 - (st(id).pos ?? 0) * H - 0.9; g.scale.y = h; g.position.y = 0.86 + h / 2 }}><mesh><cylinderGeometry args={[0.012, 0.012, 1, 8]} /><Mat m="dark" /></mesh></Mover></Mover></group>
}
function Cylinder({ id }: { id: string }) {
  return <group position={[0, 0.8, 0]}><Box p={[0, -0.4, 0]} s={[2, 0.8, 0.5]} m="cast" /><mesh position={[-0.4, 0.2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.17, 0.17, 0.95, 32]} /><Mat m="steel" /></mesh>{[-0.9, 0.1].map(x => <Box key={x} p={[x, 0.2, 0]} s={[0.1, 0.4, 0.4]} m="dark" />)}
    <Mover f={g => { g.position.x = (st(id).pos ?? 0) * 0.6 }}><mesh position={[-0.05, 0.2, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.045, 0.045, 1.2, 20]} /><Mat m="steel" /></mesh><Box p={[0.56, 0.2, 0]} s={[0.06, 0.3, 0.3]} m="yellow" /></Mover>
    <Lamp p={[-0.75, 0.42, 0]} on={() => (st(id).pos ?? 0) < 0.03} /><Lamp p={[-0.05, 0.42, 0]} on={() => (st(id).pos ?? 0) > 0.97} /></group>
}
function Water({ id }: { id: string }) {
  return <group><Box p={[0, 0.35, 0]} s={[2.6, 0.14, 0.14]} c="#2f6fb0" />{[-0.9, 0.9].map(x => <Box key={x} p={[x, 0.14, 0]} s={[0.1, 0.28, 0.3]} m="cast" />)}
    <mesh position={[-0.1, 0.85, -0.1]} castShadow><cylinderGeometry args={[0.3, 0.3, 0.9, 32]} /><Mat m="steel" /></mesh>{[0.4, 1.3].map(y => <mesh key={y} position={[-0.1, y, -0.1]}><sphereGeometry args={[0.3, 32, 16, 0, Math.PI * 2, y > 1 ? 0 : Math.PI / 2, Math.PI / 2]} /><Mat m="steel" /></mesh>)}
    <Box p={[0.55, 0.62, 0]} s={[0.05, 0.42, 0.05]} m="steel" /><group position={[0.55, 1.0, 0.03]}><mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.24, 0.24, 0.07, 40]} /><Mat m="dark" /></mesh><mesh position={[0, 0, 0.038]}><circleGeometry args={[0.21, 40]} /><meshStandardMaterial color="#f5f5f0" /></mesh>{[0, 1, 2, 3, 4, 5].map(k => { const a = Math.PI * (1.25 - k * 0.3); return <mesh key={k} position={[Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.042]} rotation={[0, 0, a]}><planeGeometry args={[0.05, 0.012]} /><meshStandardMaterial color="#222" /></mesh> })}
      <Mover f={g => { g.rotation.z = Math.PI * (1.25 - 1.5 * Math.min(1, st(id).p ?? 0)) }}><mesh position={[0.07, 0, 0.046]}><planeGeometry args={[0.16, 0.014]} /><meshStandardMaterial color="#c9342a" /></mesh></Mover></group>
    {[0, 1, 2, 3].map(k => <group key={k} position={[0.72 + k * 0.15, 0, 0]}><Box p={[0, 0.36, 0.14]} s={[0.05, 0.05, 0.2]} m="steel" /><Mover f={g => { g.visible = (st(id).q ?? 0) > 0.02 && Number(compOf(id)?.props.use) > k * 25 }}><mesh position={[0, 0.17, 0.25]}><cylinderGeometry args={[0.015, 0.028, 0.34, 10]} /><meshStandardMaterial color="#6cb6e4" transparent opacity={0.8} /></mesh></Mover></group>)}<Box p={[0.95, 0.02, 0.25]} s={[0.7, 0.04, 0.3]} m="dark" /><Lamp p={[0.55, 1.3, 0]} on={() => (st(id).p ?? 0) > 0.6} c="#ff3b26" /></group>
}
function Cell({ id }: { id: string }) {
  const part = (k: number) => st(id).tab?.[k]
  return <group><mesh position={[0, 0.35, 0]} castShadow><cylinderGeometry args={[0.35, 0.5, 0.7, 40]} /><Mat m="cast" /></mesh>
    <Mover f={g => { const s = st(id); g.rotation.y = -((s.turn ? s.rot : 0) * Math.PI / 2) }}><mesh position={[0, 0.75, 0]} castShadow receiveShadow><cylinderGeometry args={[1, 1, 0.08, 64]} /><Mat m="steel" /></mesh>
      {[0, 1, 2, 3].map(k => { const a = Math.PI - k * Math.PI / 2; return <group key={k} position={[Math.cos(a) * 0.72, 0.79, Math.sin(a) * 0.72]}><Box p={[0, 0.03, 0]} s={[0.34, 0.06, 0.34]} m="dark" /><Mover f={g => { g.visible = !!part(k) }}><Box p={[0, 0.14, 0]} s={[0.22, 0.16, 0.22]} c="#c9a24a" /><Mover f={g => { const d = part(k)?.d ?? 0; g.scale.setScalar(Math.max(0.01, d)) }}><mesh position={[0, 0.222, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.06, 20]} /><meshStandardMaterial color="#111" /></mesh></Mover></Mover></group> })}</Mover>
    <Box p={[0, 1.1, -1.35]} s={[0.24, 2.2, 0.24]} m="paint" /><Box p={[0, 2.05, -1.02]} s={[0.24, 0.2, 0.7]} m="paint" />
    <Mover f={g => { g.position.y = -(st(id).d ?? 0) * 0.42 }}><Box p={[0, 1.75, -0.72]} s={[0.26, 0.36, 0.26]} c="#2f6fb0" /><mesh position={[0, 1.48, -0.72]}><cylinderGeometry args={[0.03, 0.02, 0.24, 12]} /><Mat m="steel" /></mesh><Lamp p={[0, 1.98, -0.72]} on={() => (st(id).sp ?? 0) > 0.6} c="#ff5b49" /></Mover>
    <Box p={[1.35, 0.75, 0]} s={[0.12, 1.5, 0.12]} m="cast" /><Box p={[1.08, 1.45, 0]} s={[0.6, 0.1, 0.12]} m="cast" /><Lamp p={[0.78, 1.34, 0]} on={() => { const s = st(id), p = s.tab?.[2]; return !s.turn && !!p && p.d > 0.97 && !p.f }} c="#46d07a" />
    <Mover f={g => { g.position.x = (st(id).p ?? 0) * 0.5 }}><Box p={[-0.75, 0.95, 0.72]} s={[0.6, 0.05, 0.05]} m="steel" /><Box p={[-0.43, 0.95, 0.72]} s={[0.05, 0.16, 0.24]} m="yellow" /></Mover><Box p={[-1.1, 0.55, 0.72]} s={[0.4, 1, 0.16]} m="cast" />
    <Box p={[0.62, 0.28, 1.32]} s={[0.55, 0.5, 0.42]} c="#3f8a57" /><Box p={[1.25, 0.28, 1.32]} s={[0.55, 0.5, 0.42]} c="#a92b22" /><Mover f={g => { g.rotation.z = -(st(id).gate ?? 0) * 0.7; g.position.set(0.45, 0.62, 1.05) }}><Box p={[0.25, 0, 0]} s={[0.5, 0.03, 0.4]} m="steel" /></Mover></group>
}
function Stacker({ id }: { id: string }) {
  const X = (v: number) => -1.7 + v * 0.8, Y = (v: number) => 0.35 + v * 0.7
  return <group>{[0.5, 1.5, 2.5, 3.5, 4.5].map((c, k) => [-0.62, -0.18].map(z => <Box key={k + '' + z} p={[X(c), 1.15, z]} s={[0.05, 2.3, 0.05]} c="#2f6fb0" />))}{[0, 1, 2].map(l => <Box key={l} p={[X(2.5), Y(l) - 0.06, -0.4]} s={[3.3, 0.05, 0.5]} c="#d6722a" />)}
    <Pool n={12} size={[0.44, 0.38, 0.4]} put={(m, k) => { const c = Math.floor(k / 3), l = k % 3; m.position.set(X(c + 1), Y(l) + 0.17, -0.4); return !!st(id).slots?.[c]?.[l] }} />
    <Box p={[X(0), 0.15, -0.4]} s={[0.7, 0.3, 0.6]} m="cast" /><Pool n={2} size={[0.44, 0.38, 0.4]} put={(m, k) => { m.position.set(X(0), Y(0) + 0.17, -0.4); if (k) m.material.color.set('#7fae5c'); return k ? (st(id).out ?? 0) > 0 : !!st(id).inb && !(st(id).out > 0) }} />
    <Box p={[X(2), 0.03, 0.35]} s={[4, 0.06, 0.12]} m="steel" /><Mover f={g => { g.position.x = X(st(id).x ?? 0) }}><Box p={[0, 1.25, 0.35]} s={[0.12, 2.4, 0.12]} m="yellow" /><Box p={[0, 0.12, 0.35]} s={[0.6, 0.14, 0.3]} m="dark" />
      <Mover f={g => { g.position.y = Y(st(id).z ?? 0) }}><Box p={[0, -0.03, 0.22]} s={[0.5, 0.06, 0.34]} m="paint" /><Mover f={g => { g.position.z = -(st(id).f ?? 0) * 0.6 }}><Box p={[0, 0, 0.18]} s={[0.3, 0.03, 0.4]} m="steel" /><Mover f={g => { g.visible = !!st(id).load }}><Box p={[0, 0.2, 0.2]} s={[0.44, 0.38, 0.4]} c="#b98a52" /></Mover></Mover></Mover></Mover></group>
}
export const VIEW: Record<string, [React.FC<{ id: string }>, number, number]> = { conveyor: [Conveyor, 3.2, 1], sorter: [Sorter, 3.8, 1], tank: [Tank, 2.4, 1.2], arm: [Arm, 3.4, 1.3], lift: [Lift, 3, 2.65], cylinder: [Cylinder, 2.4, 1], water: [Water, 3, 0.9], cell: [Cell, 3, 1.3], stacker: [Stacker, 4.8, 1.3] }
/** 现场布局：机构在前排，电动机在后排 */
export function siteLayout(comps: Comp[]) {
  let x = 0
  const ms = comps.filter(c => MACHINES.has(c.type)).map(c => { const w = VIEW[c.type][1], p = x + w / 2; x += w + 0.4; return { c, x: p } })
  const motors = comps.filter(c => /^motor/.test(c.type)), solo = !ms.length, W = Math.max(x - 0.4, solo ? motors.length * 2.2 : 0)
  return { W, ms, motors: motors.map((c, i) => ({ c, x: solo ? 1.1 + i * 2.2 : W / 2 + (i - (motors.length - 1) / 2) * 1.7 - (ms.some(q => q.c.type === 'tank' || q.c.type === 'lift') ? 1.5 : 0), z: solo ? 0 : -1.7 })), h: Math.max(0.7, ...ms.map(q => VIEW[q.c.type][2])) }
}
function Orbit({ at, d }: { at: P3; d: number }) {
  const { camera, gl } = useThree(), key = at.join() + d
  useEffect(() => { const o = new OrbitControls(camera, gl.domElement); camera.position.set(at[0] + d * 0.28, at[1] + d * 0.26, at[2] + d); o.target.set(...at); o.maxPolarAngle = 1.5; o.minDistance = 1.5; o.maxDistance = 16; o.update(); return () => o.dispose() }, [camera, gl, key])
  return null
}
export function SiteScene() {
  const comps = useGame(s => s.doc.comps), L = useMemo(() => siteLayout(comps), [comps]), aspect = innerWidth / innerHeight
  return <View3D camera={{ fov: 38 }}>
    <color attach="background" args={['#6d777d']} /><fog attach="fog" args={['#6d777d', 14, 34]} /><Env />
    <ambientLight intensity={0.4} /><directionalLight position={[4, 8, 6]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-5} />
    <Orbit at={[0, L.h * 0.85, -0.2]} d={Math.max(3.8, L.h * 3.1, L.W * (aspect > 1 ? 1.12 : 2.1))} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow ><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#777c78" roughness={0.6} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 1.35]}><planeGeometry args={[40, 0.09]} /><meshStandardMaterial color="#d9a21b" /></mesh>
    <Box p={[0, 3, -4]} s={[40, 6, 0.2]} m="wall" />{Array.from({ length: 9 }, (_, i) => <Box key={i} p={[-12 + i * 3, 3, -3.8]} s={[0.18, 6, 0.2]} m="cast" />)}
    <group position={[-L.W / 2, 0, 0]}>{L.ms.map(({ c, x }) => { const V = VIEW[c.type][0]; return <group key={c.id} position={[x, 0, 0]}><V id={c.id} /></group> })}
    {L.motors.map(({ c, x, z }) => <group key={c.id} position={[x, 0.52, z]} scale={0.46}><Motor3D ang={() => st(c.id).ang ?? 0} /><Box p={[0, -0.95, 0]} s={[3.2, 0.3, 1.5]} m="cast" /></group>)}</group>
  </View3D>
}
export const machineName = (c: Comp) => `${c.tag} ${CATALOG[c.type].name}`
