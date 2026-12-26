import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { useGame } from './game/store'
import './style.css'

createRoot(document.getElementById('root')!).render(<App />)
// 供自动化测试读取仿真状态（只读用途）
;(window as any).__game = useGame
