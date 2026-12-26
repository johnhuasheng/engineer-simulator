const { app, BrowserWindow, Menu, screen, shell } = require('electron')
const path = require('node:path')

// 完全离线：只加载打包好的本地页面，禁用 Node 能力，外部链接交给系统浏览器。
function create() {
  const win = new BrowserWindow({
    width: 1600, height: 950, minWidth: 1024, minHeight: 640, backgroundColor: '#22394a', title: '电气工程师模拟器', show: false, icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  Menu.setApplicationMenu(null)
  win.once('ready-to-show', () => { win.maximize(); win.show() })
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', e => e.preventDefault())
  // 4K 屏没有设置系统缩放时，界面自动放大；Ctrl 加减号可以再调，Ctrl+0 还原
  let zoom = 1
  const fit = () => { const w = screen.getDisplayMatching(win.getBounds()).size.width; win.webContents.setZoomFactor((w >= 3400 ? 1.5 : 1) * zoom) }
  win.webContents.on('did-finish-load', fit)
  win.on('moved', fit); win.on('maximize', fit)
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return
    if (i.key === 'F11') win.setFullScreen(!win.isFullScreen())
    if (!i.control || !'=+-0'.includes(i.key)) return
    e.preventDefault(); zoom = i.key === '0' ? 1 : Math.min(2, Math.max(0.6, zoom * (i.key === '-' ? 1 / 1.1 : 1.1))); fit()
  })
  win.loadFile(path.join(__dirname, '..', 'dist-single', 'index.html'))
}
// 笔记本双显卡：优先使用独立显卡
app.commandLine.appendSwitch('force_high_performance_gpu')
app.whenReady().then(create)
app.on('window-all-closed', () => app.quit())
