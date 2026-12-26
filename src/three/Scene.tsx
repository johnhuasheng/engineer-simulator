import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { View3D } from './View3D'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useGame } from '../game/store'

/** 3D 设备观察。转子角度、转速全部读取仿真状态，不含任何预设动画。 */
export function Env() {
  const { gl, scene } = useThree()
  useEffect(() => { const g = new THREE.PMREMGenerator(gl), t = g.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = t; scene.environmentIntensity = 0.5; return () => { scene.environment = null; t.dispose(); g.dispose() } }, [gl, scene])
  return null
}
export const M = {
  paint: { color: '#3d6379', metalness: 0.35, roughness: 0.42 }, steel: { color: '#c4c9cd', metalness: 0.95, roughness: 0.25 }, dark: { color: '#2a2f33', metalness: 0.3, roughness: 0.6 },
  cast: { color: '#59646b', metalness: 0.5, roughness: 0.55 }, yellow: { color: '#d9a21b', metalness: 0.2, roughness: 0.45 }, wall: { color: '#7d888c', metalness: 0.1, roughness: 0.8 }, grey: { color: '#b4bab7', metalness: 0.35, roughness: 0.5 },
}
export const Mat = ({ m }: { m: keyof typeof M }) => <meshStandardMaterial {...M[m]} />

/** ang(): 返回转子角（rad），由调用者从仿真读取 */
export function Motor3D({ ang }: { ang: () => number }) {
  const rotor = useRef<THREE.Group>(null), fan = useRef<THREE.Group>(null)
  useFrame(() => { const a = ang(); if (rotor.current) rotor.current.rotation.x = a; if (fan.current) fan.current.rotation.x = a })
  const fins = useMemo(() => Array.from({ length: 26 }, (_, i) => i * Math.PI * 2 / 26), [])
  return <group>
    <mesh rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.62, 0.62, 1.7, 48]} /><Mat m="paint" /></mesh>
    {fins.map(a => <mesh key={a} rotation={[a, 0, 0]} castShadow><boxGeometry args={[1.55, 1.44, 0.035]} /><Mat m="paint" /></mesh>)}
    {[-0.9, 0.9].map(x => <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.7, 0.7, 0.12, 48]} /><Mat m="cast" /></mesh>)}
    <mesh position={[-1.18, 0, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.68, 0.7, 0.46, 48, 1, true]} /><meshStandardMaterial {...M.dark} side={THREE.DoubleSide} /></mesh>
    <group ref={fan} position={[-1.3, 0, 0]}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} rotation={[i * Math.PI * 2 / 7, 0, 0]}><boxGeometry args={[0.16, 1.16, 0.05]} /><Mat m={i === 0 ? 'yellow' : 'grey'} /></mesh>)}</group>
    {[0.2, 0.36, 0.52, 0.66].map(r => <mesh key={r} position={[-1.42, 0, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[r, 0.012, 8, 40]} /><Mat m="dark" /></mesh>)}
    <mesh position={[0, 0.82, 0]} castShadow><boxGeometry args={[0.66, 0.32, 0.56]} /><Mat m="dark" /></mesh>
    {[-0.55, 0.55].map(x => <mesh key={x} position={[x, -0.7, 0]} castShadow><boxGeometry args={[0.24, 0.22, 1.24]} /><Mat m="cast" /></mesh>)}
    <group ref={rotor}>
      <mesh position={[1.3, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.11, 0.11, 0.8, 24]} /><Mat m="steel" /></mesh>
      <mesh position={[1.6, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.42, 0.42, 0.24, 40]} /><Mat m="steel" /></mesh>
      {Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return <mesh key={i} position={[1.73, Math.cos(a) * 0.29, Math.sin(a) * 0.29]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.045, 0.045, 0.05, 6]} /><Mat m={i === 0 ? 'yellow' : 'dark'} /></mesh> })}
      <mesh position={[1.73, 0.17, 0]}><boxGeometry args={[0.03, 0.3, 0.05]} /><meshStandardMaterial color="#d02d23" /></mesh>
    </group>
  </group>
}
function Lights() {
  return <><ambientLight intensity={0.35} /><directionalLight position={[4, 7, 5]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-4} /></>
}
function LookAt({ at }: { at: [number, number, number] }) { const { camera, size } = useThree(); useEffect(() => { camera.lookAt(...at) }, [camera, at, size]); return null }

export function DeviceView({ id }: { id: string }) {
  const ang = () => useGame.getState().sim.st[id]?.ang ?? 0
  return <View3D camera={{ position: [3.1, 1.7, 3.4], fov: 36 }}>
    <color attach="background" args={['#59636a']} /><fog attach="fog" args={['#59636a', 7, 16]} />
    <Env /><Lights /><LookAt at={[0.15, -0.05, 0]} />
    <Motor3D ang={ang} />
    <mesh position={[0, -0.92, 0]} receiveShadow castShadow><boxGeometry args={[3.4, 0.22, 1.7]} /><Mat m="cast" /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.03, 0]} receiveShadow><planeGeometry args={[40, 40]} /><meshStandardMaterial color="#8a8d8a" roughness={0.85} /></mesh>
  </View3D>
}

/** 主菜单车间场景：静止的停机设备，未送电时电动机不转。 */
export function MenuScene() {
  const box = (p: [number, number, number], s: [number, number, number], m: keyof typeof M, key?: number | string) => <mesh key={key} position={p} castShadow receiveShadow><boxGeometry args={s} /><Mat m={m} /></mesh>
  return <View3D frameloop="demand" camera={{ position: [3.4, 2.2, 8.6], fov: 40 }}>
    <color attach="background" args={['#6d777d']} /><fog attach="fog" args={['#6d777d', 10, 26]} />
    <Env /><Lights /><LookAt at={[0.15, 1.2, 0]} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#6f746f" roughness={0.5} metalness={0.05} /></mesh>
    {[-1.5, 2.7].map(z => <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, z]}><planeGeometry args={[40, 0.1]} /><meshStandardMaterial color="#d9a21b" /></mesh>)}
    {box([0, 3, -5], [40, 6, 0.2], 'wall')}{Array.from({ length: 14 }, (_, i) => box([-13 + i * 2, 3, -4.85], [0.06, 6, 0.08], 'cast', i))}
    {[-8, -2.5, 3, 8.5].map(x => <group key={x}>{box([x, 3, -4.5], [0.12, 6, 0.42], 'cast')}{box([x, 3, -4.5], [0.4, 6, 0.1], 'cast')}</group>)}
    {/* 控制柜 */}
    <group position={[1.1, 0, -1.1]}>
      {box([0, 0.08, 0], [1.9, 0.16, 0.8], 'dark')}{box([0, 1.36, 0], [1.86, 2.4, 0.76], 'grey')}{box([-0.46, 1.36, 0.39], [0.9, 2.32, 0.03], 'grey')}{box([0.46, 1.36, 0.39], [0.9, 2.32, 0.03], 'grey')}
      {box([-0.08, 1.35, 0.42], [0.04, 0.3, 0.05], 'dark')}{box([0.46, 1.95, 0.41], [0.5, 0.34, 0.03], 'dark')}
      <mesh position={[0.46, 1.95, 0.43]}><planeGeometry args={[0.44, 0.28]} /><meshStandardMaterial color="#16242c" roughness={0.15} metalness={0.4} /></mesh>
      {['#2f9a52', '#c9342a', '#d9a21b'].map((c, i) => <mesh key={c} position={[0.28 + i * 0.18, 1.55, 0.43]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.05, 0.055, 0.06, 24]} /><meshStandardMaterial color={c} roughness={0.35} /></mesh>)}
      <mesh position={[-0.46, 1.95, 0.41]} rotation={[0, 0, 0]}><circleGeometry args={[0.13, 3, Math.PI / 2]} /><meshStandardMaterial color="#e2b51d" /></mesh>
    </group>
    <group position={[3.2, 0.92, 0.3]} rotation={[0, -0.45, 0]} scale={0.78}><Motor3D ang={() => 0.6} />{box([0, -0.95, 0], [3.2, 0.24, 1.5], 'cast')}</group>
    {/* 输送机架 */}
    <group position={[-3.2, 0, -2.6]}>{box([0, 0.9, 0], [6, 0.08, 0.9], 'dark')}{[-0.48, 0.48].map(z => box([0, 0.88, z], [6, 0.18, 0.06], 'steel', z))}{[-2.6, 0, 2.6].map(x => box([x, 0.42, 0], [0.1, 0.84, 0.9], 'yellow', x))}</group>
  </View3D>
}
