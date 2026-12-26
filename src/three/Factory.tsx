import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { View3D } from './View3D'
import type { Comp } from '../engine/types'
import { CATALOG } from '../engine/catalog'
import { LEVELS, type Level } from '../game/levels'
import { approach, floor, floorSound, HOLD, jobOrder, levelOpen, operate, OPERABLE, orderUnlocked, ORDERS, useGame, type Profile } from '../game/store'
import { Box, Lamp, siteLayout, st, VIEW } from './Machines'
import { Env, Mat, Motor3D } from './Scene'

/** 可行走车间：24 个工位。玩家身边的工位和离开时仍合着闸的工位都在仿真，其余断电静止，不播放任何假动作。 */
export const DX = 7, DZ = 9, ROWS = 4, COLS = 6, EYE = 1.65
/** 工位总数；之后的关卡只从关卡列表进入 */
export const STATIONS = ROWS * COLS
export const stationPos = (i: number): [number, number] => [(i % COLS - (COLS - 1) / 2) * DX, -Math.floor(i / COLS) * DZ]
const X1 = COLS * DX / 2 + 2, Z0 = 8.5, Z1 = -(ROWS - 1) * DZ - 5
/** 玩家位置在离开厂房后保留 */
export const player = { x: stationPos(2)[0], z: 6.5, yaw: 0, pitch: -0.08, goal: null as null | [number, number] }
export function standAt(i: number) { const [x, z] = stationPos(i); Object.assign(player, { x: x - 0.3, z: z + 4.1, yaw: 0, pitch: -0.1, goal: null }) }
export function nearest(): number {
  for (let i = 0; i < ROWS * COLS; i++) { const [x, z] = stationPos(i), d = player.z - z; if (d > 0 && d < 5 && Math.abs(player.x - x) < DX / 2) return i }
  return -1
}
const blocked = (x: number, z: number) => { for (let i = 0; i < ROWS * COLS; i++) { const [sx, sz] = stationPos(i); if (x > sx - 3.25 && x < sx + 3.25 && z > sz - 3.4 && z < sz + 1) return true } return x < -X1 + 0.5 || x > X1 - 0.5 || z > Z0 - 0.5 || z < Z1 + 0.5 }

const keys = new Set<string>()
function Walker() {
  const { camera, gl } = useThree(), last = useRef(0)
  useEffect(() => {
    const el = gl.domElement; let drag: [number, number] | null = null
    const dn = (e: PointerEvent) => { drag = [e.clientX, e.clientY] }, up = () => { drag = null }
    const mv = (e: PointerEvent) => { if (!drag) return; player.yaw += (e.clientX - drag[0]) * 0.0042; player.pitch = Math.max(-0.9, Math.min(0.9, player.pitch + (e.clientY - drag[1]) * 0.0036)); drag = [e.clientX, e.clientY] }
    const kd = (e: KeyboardEvent) => { if (/INPUT|SELECT|TEXTAREA/.test((e.target as Element).tagName)) return; keys.add(e.code); if (/^Arrow|Space/.test(e.code)) e.preventDefault() }, ku = (e: KeyboardEvent) => keys.delete(e.code), clear = () => keys.clear()
    el.addEventListener('pointerdown', dn); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('pointermove', mv); addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', clear)
    return () => { clear(); el.removeEventListener('pointerdown', dn); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('pointermove', mv); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', clear) }
  }, [gl])
  useFrame((_, dt0) => {
    const dt = Math.min(0.1, dt0), k = (...c: string[]) => c.some(q => keys.has(q)) ? 1 : 0
    player.yaw += (k('KeyQ', 'ArrowLeft') - k('KeyE', 'ArrowRight')) * 1.9 * dt
    const f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), s = k('KeyD') - k('KeyA'), v = (k('ShiftLeft', 'ShiftRight') ? 6.5 : 3.6) * dt
    let dx = -Math.sin(player.yaw) * f + Math.cos(player.yaw) * s, dz = -Math.cos(player.yaw) * f - Math.sin(player.yaw) * s
    if (f || s) player.goal = null
    else if (player.goal) { dx = player.goal[0] - player.x; dz = player.goal[1] - player.z; if (Math.hypot(dx, dz) < 0.12) { player.goal = null; dx = dz = 0 } }
    const n = Math.hypot(dx, dz)
    if (n > 0) {
      const step = Math.min(v, player.goal ? n : v), x = player.x + dx / n * step, z = player.z + dz / n * step, a = !blocked(x, player.z), b = !blocked(a ? x : player.x, z)
      if (a) player.x = x
      if (b) player.z = z
      if (!a && !b || player.goal && (!a || !b) && Math.hypot(dx, dz) < 0.6) player.goal = null
    }
    camera.position.set(player.x, EYE, player.z); camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    const t = performance.now(); if (t - last.current > 200) { last.current = t; floorSound(id => { const [x, z] = stationPos(LEVELS.findIndex(l => l.id === id)); return Math.hypot(player.x - x, player.z - z) }); const i = nearest(); void approach(i >= 0 && LEVELS[i] && levelOpen(i) ? LEVELS[i] : null) }
  })
  return null
}

function signTexture(a: string, b: string, bg: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d')!
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.font = '600 50px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif'; g.fillText(b, 300, 68, 400)
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 92, 128); g.fillStyle = '#fff'; g.fillText(a, 46, 68)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
function Sign({ a, b, bg, p, w = 2.4 }: { a: string; b: string; bg: string; p: [number, number, number]; w?: number }) {
  const t = useMemo(() => signTexture(a, b, bg), [a, b, bg]); useEffect(() => () => t.dispose(), [t])
  return <mesh position={p}><planeGeometry args={[w, w / 4]} /><meshBasicMaterial map={t} toneMapped={false} /></mesh>
}

const HUE: Record<string, string> = { red: '#c9342a', green: '#2f9a52', yellow: '#d9a21b', blue: '#2f6fb0', black: '#26292c' }
/** 柜门上的按钮和指示灯，读数与动作都接到仿真 */
function DoorPart({ c, x, y, live, k }: { c: Comp; x: number; y: number; live: boolean; /** 读取状态用的编号 */ k: string }) {
  const cap = useRef<THREE.Group>(null), color = HUE[String(c.props.color)] ?? (c.type === 'estop' ? '#c9342a' : '#8a9196')
  useFrame(() => { if (cap.current) cap.current.position.z = st(k).on ? -0.018 : 0 })
  if (c.type === 'hmi') return <group position={[x, y, 0]}><Box p={[0, 0, 0.01]} s={[0.36, 0.24, 0.03]} m="dark" /><mesh position={[0, 0, 0.028]}><planeGeometry args={[0.32, 0.2]} /><meshStandardMaterial color="#16242c" roughness={0.2} /></mesh><Lamp p={[0.15, -0.105, 0.028]} on={() => !!st(k).ok} c="#46d07a" r={0.007} /></group>
  if (c.type === 'lamp') return <Lamp p={[x, y, 0.015]} on={() => (st(k).lum ?? 0) > 0.5} c={color} r={0.036} />
  const press = (d: boolean) => (e: ThreeEvent<PointerEvent>) => { if (!live || !OPERABLE.has(c.type)) return; e.stopPropagation(); operate(c.id, d) }
  return <group position={[x, y, 0]} onPointerDown={press(true)} onPointerUp={HOLD.has(c.type) ? press(false) : undefined} onPointerOut={HOLD.has(c.type) ? e => { if (st(c.id).on) press(false)(e) } : undefined}>
    <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.046, 0.046, 0.02, 24]} /><Mat m="steel" /></mesh><group ref={cap}><mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[c.type === 'estop' ? 0.05 : 0.034, 0.034, 0.035, 24]} /><meshStandardMaterial color={color} roughness={0.35} /></mesh></group></group>
}

function Station({ i, level, open, done, repair }: { i: number; level?: Level; open: boolean; done: boolean; repair: boolean }) {
  const [x, z] = stationPos(i), live = useGame(s => !!level && s.level?.id === level.id && s.screen === 'factory'), back = useGame(s => !!level && !live && s.running.includes(level.id)), doc = useGame(s => live ? s.doc : back ? floor.get(level!.id)?.doc ?? null : null)
  const all = useMemo(() => doc?.comps ?? (level ? [...level.preset, ...level.reference.comps] : []), [doc, level]), L = useMemo(() => siteLayout(all), [all]), [near, setNear] = useState(false)
  const door = all.filter(c => CATALOG[c.type].mount === 'door'), sc = Math.min(1, 4 / Math.max(1, L.W)), beat = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(s => { const n = Math.hypot(player.x - x, player.z - z) < 17; if (n !== near) setNear(n); if (beat.current) beat.current.emissiveIntensity = repair ? (Math.sin(s.clock.elapsedTime * 5) > 0 ? 2.4 : 0.15) : 1.1 })
  const key = (id: string) => live ? id : back ? level!.id + '|' + id : 'off:' + id
  const go = (e: ThreeEvent<MouseEvent>) => { if (e.delta > 6) return; e.stopPropagation(); if (live) dispatchEvent(new CustomEvent('station-open')); else player.goal = [x - 0.3, z + 3.6] }
  return <group position={[x, 0, z]}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, -1.2]} receiveShadow><planeGeometry args={[6.5, 4.4]} /><meshStandardMaterial color={open ? '#8b918c' : '#7c807d'} roughness={0.75} /></mesh>
    {[[0, 0.95, 6.5, 0.08], [0, -3.35, 6.5, 0.08], [-3.21, -1.2, 0.08, 4.3], [3.21, -1.2, 0.08, 4.3]].map(([a, b, w, h], k) => <mesh key={k} rotation={[-Math.PI / 2, 0, 0]} position={[a, 0.012, b]}><planeGeometry args={[w, h]} /><meshStandardMaterial color="#d9a21b" roughness={0.8} /></mesh>)}
    <group position={[-2.3, 0, -1.7]} onClick={go}>
      <Box p={[0, 0.06, 0]} s={[1.24, 0.12, 0.62]} m="dark" /><Box p={[0, 1.12, 0]} s={[1.2, 2, 0.58]} c={open ? '#c3c8c5' : '#8f9596'} /><Box p={[0, 1.12, 0.3]} s={[1.12, 1.9, 0.02]} c={open ? '#d0d4d1' : '#989e9f'} /><Box p={[0.48, 1.1, 0.33]} s={[0.035, 0.24, 0.04]} m="dark" />
      <mesh position={[-0.42, 1.93, 0.313]}><circleGeometry args={[0.07, 3, Math.PI / 2]} /><meshStandardMaterial color="#e2b51d" /></mesh>
      {near && <group position={[0, 0, 0.315]}>{door.filter(c => c.type === 'hmi').slice(0, 1).map(c => <DoorPart key={c.id} c={c} live={live} k={key(c.id)} x={-0.2} y={1.12} />)}{door.filter(c => c.type !== 'hmi').slice(0, 15).map((c, k) => <DoorPart key={c.id} c={c} live={live} k={key(c.id)} x={-0.4 + k % 5 * 0.18} y={1.72 - Math.floor(k / 5) * 0.24} />)}</group>}
      <mesh position={[0.45, 2.22, 0]}><cylinderGeometry args={[0.05, 0.05, 0.2, 16]} /><meshStandardMaterial ref={beat} color="#444" emissive={repair ? '#ff3b26' : done ? '#35c266' : open ? '#ffb43c' : '#333'} /></mesh>
    </group>
    {near && level && <group position={[0.95, 0, -0.9]} scale={sc} onClick={go}><group position={[-L.W / 2, 0, 0]}>{L.ms.map(({ c, x }) => { const V = VIEW[c.type][0]; return <group key={c.id} position={[x, 0, 0]}><V id={key(c.id)} /></group> })}
      {L.motors.map(({ c, x, z }) => <group key={c.id} position={[x, 0.52, z]} scale={0.46}><Motor3D ang={() => st(key(c.id)).ang ?? 0} /><Box p={[0, -0.95, 0]} s={[3.2, 0.3, 1.5]} m="cast" /></group>)}</group></group>}
    <Sign p={[-2.3, 2.6, -1.4]} w={1.9} a={String(level?.no ?? i + 1)} b={level?.title ?? '筹建中'} bg={!open ? '#59636a' : done ? '#1d6b3b' : '#22394a'} />
  </group>
}
const needsRepair = (p: Profile, id: string) => p.board.some(j => j.level === id)
export const repairsAt = (p: Profile, id: string) => [...p.board.filter(j => j.level === id).map(jobOrder), ...ORDERS.filter(o => o.level === id && orderUnlocked(o) && !p.orders[o.id]?.stars)]

function Sun() {
  const l = useRef<THREE.DirectionalLight>(null), { scene } = useThree()
  useEffect(() => { const t = l.current!.target; scene.add(t); return () => { scene.remove(t) } }, [scene])
  useFrame(() => { l.current!.position.set(player.x + 4, 9, player.z + 4); l.current!.target.position.set(player.x, 0, player.z - 3) })
  return <directionalLight ref={l} intensity={1.9} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={11} shadow-camera-bottom={-11} shadow-camera-far={30} shadow-bias={-0.0005} />
}
const ZONES = ['电气控制区', 'PLC 控制区', '自动化产线区', '高级自动化区']
export function FactoryScene() {
  const p = useGame(s => s.profile), W = X1 * 2, D = Z0 - Z1, cz = (Z0 + Z1) / 2
  const walk = (e: ThreeEvent<MouseEvent>) => { if (e.delta <= 6) player.goal = [e.point.x, e.point.z] }
  return <View3D camera={{ fov: 62, near: 0.08, far: 90 }}>
    <color attach="background" args={['#8b959a']} /><fog attach="fog" args={['#8b959a', 16, 58]} /><Env /><ambientLight intensity={0.55} /><Sun /><Walker />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, cz]} receiveShadow onClick={walk}><planeGeometry args={[W, D]} /><meshStandardMaterial color="#6f7672" roughness={0.55} metalness={0.05} /></mesh>
    <Box p={[0, 3.5, Z1]} s={[W, 7, 0.2]} m="wall" /><Box p={[0, 3.5, Z0]} s={[W, 7, 0.2]} m="wall" /><Box p={[-X1, 3.5, cz]} s={[0.2, 7, D]} m="wall" /><Box p={[X1, 3.5, cz]} s={[0.2, 7, D]} m="wall" />
    <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 7, cz]}><planeGeometry args={[W, D]} /><meshStandardMaterial color="#5c666b" roughness={0.9} /></mesh>
    {Array.from({ length: ROWS + 1 }, (_, r) => { const z = 4.6 - r * DZ; return <group key={r}><Box p={[0, 6.6, z]} s={[W, 0.35, 0.16]} m="cast" />{[-X1 + 0.3, -DX, DX, X1 - 0.3].map(x => <Box key={x} p={[x, 6.8, z]} s={[0.3, 0.3, 0.3]} m="cast" />)}{Array.from({ length: COLS }, (_, c) => <mesh key={c} position={[stationPos(c)[0], 6.35, z - 1.5]}><boxGeometry args={[1.5, 0.08, 0.28]} /><meshBasicMaterial color="#f7fbff" toneMapped={false} /></mesh>)}</group> })}
    {ZONES.map((n, r) => <Sign key={n} p={[0, 5.4, -r * DZ - 1]} w={5} a={'ABCD'[r]} b={n} bg="#0b62b8" />)}
    {Array.from({ length: ROWS * COLS }, (_, i) => { const l = LEVELS[i]; return <Station key={i} i={i} level={l} open={!!l && levelOpen(i)} done={!!l && !!p.levels[l.id]?.stars} repair={!!l && needsRepair(p, l.id)} /> })}
  </View3D>
}
