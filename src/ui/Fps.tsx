import { useEffect, useState } from 'react'

/** 渲染信息：显卡名称由浏览器内核报告，软件渲染时会如实显示 */
export const NO_GL = '不支持三维显示'
let gpu: string | null = null
export function gpuName() {
  if (gpu !== null) return gpu
  try {
    const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info')
    gpu = !g ? NO_GL : String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER))
    g?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { gpu = '无法读取' }
  return gpu
}
export const softGpu = () => /swiftshader|llvmpipe|software|basic render/i.test(gpuName())

/** 画面帧率：每半秒统计一次实际刷新次数和最慢一帧 */
export function Fps() {
  const [t, setT] = useState('')
  useEffect(() => {
    let id = 0, n = 0, from = performance.now(), last = from, worst = 0
    const f = (now: number) => {
      n++; worst = Math.max(worst, now - last); last = now
      if (now - from >= 500) { setT(`${Math.round(n * 1000 / (now - from))} 帧/秒　最慢 ${worst.toFixed(0)}ms　${Math.round(innerWidth * devicePixelRatio)}×${Math.round(innerHeight * devicePixelRatio)}`); n = 0; from = now; worst = 0 }
      id = requestAnimationFrame(f)
    }
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id)
  }, [])
  return <output className="fps" data-testid="fps">{t}</output>
}
