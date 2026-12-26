import { defineConfig } from '@playwright/test'
// 真机检查：启动真正的桌面版（Electron），记录帧率、缩放与报错。先运行 npm run build:single
export default defineConfig({ testDir: 'tests/desktop', timeout: 300_000, workers: 1, reporter: 'line' })
