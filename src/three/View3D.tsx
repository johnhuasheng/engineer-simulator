import { Canvas, type CanvasProps } from '@react-three/fiber'
import { useGame } from '../game/store'
import { gpuName, NO_GL } from '../ui/Fps'

/** 三维画布。按画质设置像素倍率与阴影，改变画质时整个重建；没有三维能力的电脑显示说明，其余功能照常可用 */
export function View3D(p: CanvasProps) {
  const q = useGame(s => s.settings.quality), low = q === 'low'
  if (gpuName() === NO_GL) return <p className="no3d" data-testid="no3d">这台电脑没有可用的三维显示功能，这里的画面无法显示。请更新显卡驱动。接线、编程、触摸屏和验收不受影响，可以从“关卡任务”进入。</p>
  return <Canvas key={q} shadows={low ? false : 'percentage'} dpr={low ? 0.75 : q === 'mid' ? [1, 1.25] : [1, 2]} gl={{ antialias: !low, powerPreference: 'high-performance' }} {...p} />
}
