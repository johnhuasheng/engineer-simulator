// 下载桌面版运行环境（Electron）。先试国内镜像，再试 GitHub，并显示进度。
// 无论来自哪里，文件都用 npm 包自带的 SHA256 校验，内容不符会被丢弃。
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { downloadArtifact } from '@electron/get'

const require = createRequire(import.meta.url), dir = path.dirname(require.resolve('electron/package.json')), { version } = require('electron/package.json')
const platform = process.env.ELECTRON_INSTALL_PLATFORM || process.platform, arch = process.env.ELECTRON_INSTALL_ARCH || process.arch
const ready = () => existsSync(path.join(dir, 'path.txt')) && existsSync(path.join(dir, 'dist', readFileSync(path.join(dir, 'path.txt'), 'utf8')))
const SOURCES = [['国内镜像 npmmirror.com', 'https://npmmirror.com/mirrors/electron/'], ['GitHub', '']]
/** 连续这么久收不到数据就换下一个来源 */
const STALL = 45_000

async function fetchFrom(mirror, cacheOnly = false) {
  if (mirror) process.env.ELECTRON_MIRROR = mirror; else delete process.env.ELECTRON_MIRROR
  const stop = new AbortController(), t0 = Date.now(); let seen = Date.now(), shown = 0
  const watch = setInterval(() => { if (Date.now() - seen > STALL) stop.abort(new Error('长时间没有收到数据')) }, 1000)
  try {
    await downloadArtifact({
      ...(cacheOnly && { downloader: { download: async () => { throw new Error('缓存里没有') } } }),
      version, artifactName: 'electron', platform, arch, cacheRoot: process.env.electron_config_cache, checksums: require('electron/checksums.json'),
      downloadOptions: {
        quiet: true, signal: stop.signal,
        getProgressCallback: async p => {
          seen = Date.now(); if (seen - shown < 1000 && p.percent < 1) return
          shown = seen
          const s = Math.max(1, (seen - t0) / 1000), v = p.transferred / s, left = p.total ? Math.ceil((p.total - p.transferred) / v / 60) : 0
          process.stdout.write(`\r  ${(p.percent * 100).toFixed(0).padStart(3)}%  ${(p.transferred / 1048576).toFixed(1)} MB${p.total ? ' / ' + (p.total / 1048576).toFixed(0) + ' MB' : ''}  ${(v / 1024).toFixed(0)} KB/s  约剩 ${left} 分钟      `)
        },
      },
    })
    if (shown) process.stdout.write('\n')
  } catch (e) { if (shown) process.stdout.write('\n'); throw e } finally { clearInterval(watch) }
}

if (ready()) { console.log('桌面版运行环境已经装好。'); process.exit(0) }
/** 文件已在缓存中，由 electron 自带的脚本解压；它按 ELECTRON_MIRROR 找到同一份缓存 */
const unpack = () => spawnSync(process.execPath, [path.join(dir, 'install.js')], { stdio: 'inherit' }).status === 0 && ready()
// 缓存目录按下载地址区分，所以每个来源都要查一遍，免得换了来源就重新下载
for (const [, mirror] of SOURCES) {
  try { await fetchFrom(mirror, true) } catch { continue }
  if (unpack()) { console.log('桌面版运行环境已从本机缓存安装。'); process.exit(0) }
}
console.log(`正在下载桌面版运行环境 Electron ${version}（一百多 MB，网速慢时可能要几十分钟）。`)
for (const [name, mirror] of SOURCES) {
  console.log(`来源：${name}`)
  try {
    await fetchFrom(mirror)
    if (unpack()) { console.log('桌面版运行环境安装完成。'); process.exit(0) }
    console.log('解压没有成功，换下一个来源。')
  } catch (e) { console.log(`  没有成功：${e.message}${e.cause?.message ? '，' + e.cause.message : ''}`) }
}
console.log('桌面版运行环境没有下载成功。游戏仍可用“浏览器启动.bat”打开。')
process.exit(1)
