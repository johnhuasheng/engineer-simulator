import { defineConfig } from '@playwright/test'
// Windows 上默认用系统自带的 Edge 和真实显卡；其他环境（云端没有显卡）用软件渲染。E2E_SOFTWARE=1 可强制软件渲染
const win = process.platform === 'win32', soft = !win || process.env.E2E_SOFTWARE === '1'
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, fullyParallel: true, workers: 3, reporter: 'line',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 1920, height: 1080 }, launchOptions: { executablePath: process.env.CHROME_PATH || undefined, args: soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [] }, channel: win && !process.env.CHROME_PATH ? 'msedge' : undefined },
  webServer: { command: 'npx vite preview --port 4173', port: 4173, reuseExistingServer: true },
})
