import { _electron, expect, test, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { LEVELS, referenceDoc } from '../../src/game/levels'

/** 用独立的临时存档目录，不影响玩家自己的进度 */
const OUT = 'test-results/desktop', MS = 5000
/** 只复测部分项目：ONLY_LEVELS=2,3,24（控制柜和工位都按关卡号筛选） */
const only = process.env.ONLY_LEVELS?.split(',').map(Number), pick = (no: number) => !only || only.includes(no)
const fps = (page: Page) => page.evaluate(ms => new Promise<any>(done => {
  const d: number[] = []; let last = 0, from = 0
  const f = (t: number) => {
    if (last) d.push(t - last); else from = t
    last = t
    if (t - from < ms) return void requestAnimationFrame(f)
    const o = [...d].sort((a, b) => a - b), w = o.slice(-Math.max(1, Math.ceil(o.length / 100)))
    done({ 帧率: +(d.length * 1000 / (last - from)).toFixed(1), 中位ms: +o[o.length >> 1].toFixed(2), 最慢百分之一ms: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2), 最慢ms: +o[o.length - 1].toFixed(2) })
  }
  requestAnimationFrame(f)
}), MS)

test('桌面版：启动、缩放、空白页对照、控制柜与三维工位帧率', async () => {
  mkdirSync(OUT, { recursive: true })
  const env = { ...process.env } as Record<string, string>; delete env.ELECTRON_RUN_AS_NODE
  const app = await _electron.launch({ args: ['.', '--user-data-dir=' + mkdtempSync(path.join(tmpdir(), 'engsim-')), '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows'], env })
  const errs: string[] = [], out: Record<string, any> = {}
  try {
    const page = await app.firstWindow(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
    await page.waitForSelector('[data-testid=start]')
    out.环境 = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2')!, e = g.getExtension('WEBGL_debug_renderer_info')!; return { 显卡: g.getParameter(e.UNMASKED_RENDERER_WEBGL), 像素比: devicePixelRatio, 视口: [innerWidth, innerHeight], 屏幕: [screen.width, screen.height] } })
    out.标题 = await page.title()

    // Ctrl 加减号与 Ctrl+0
    const zoom = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
    const key = (k: string) => app.evaluate(({ BrowserWindow }, k) => { const w = BrowserWindow.getAllWindows()[0].webContents; w.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers: ['control'] }); w.sendInputEvent({ type: 'keyUp', keyCode: k, modifiers: ['control'] }) }, k)
    const z0 = await zoom(); await key('='); await expect.poll(zoom).toBeGreaterThan(z0 * 1.05); const z1 = await zoom()
    await key('-'); await key('-'); await expect.poll(zoom).toBeLessThan(z0 * 0.95); const z2 = await zoom(); await key('0'); await expect.poll(zoom).toBeCloseTo(z0, 2)
    out.缩放 = { 初始: z0, 放大: z1, 缩小: z2 }

    // 放入全部关卡的参考接线，控制柜和工位都是接满线的状态
    const docs = LEVELS.map(l => ['level:' + l.id, referenceDoc(l)])
    await page.evaluate(d => new Promise<void>(res => { const q = indexedDB.open('engineer-simulator', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); for (const [k, v] of d) t.objectStore('kv').put(v, k as string); t.oncomplete = () => res() } }), docs as any)
    const open = () => page.evaluate(ids => (window as any).__game.setState((s: any) => ({ profile: { ...s.profile, levels: Object.fromEntries(ids.map(i => [i, { stars: 1, score: 60, time: 1 }])) } })), LEVELS.map(l => l.id))
    await open(); await page.waitForTimeout(2000)
    out.首页 = await fps(page); await page.screenshot({ path: OUT + '/首页.png' })

    for (const id of [LEVELS[2], LEVELS[20], LEVELS[23]].filter(l => pick(l.no)).map(l => l.id)) {
      await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click(); await page.waitForSelector('.canvas')
      const n = LEVELS.find(l => l.id === id)!, wires = await page.evaluate(() => (window as any).__game.getState().doc.wires.length)
      await page.waitForTimeout(1000); out[`控制柜 第${n.no}关 断电（${wires} 根线）`] = await fps(page)
      await page.getByTestId('power').click()
      await page.evaluate(() => { const s = (window as any).__game.getState(); for (const c of s.doc.comps) if (/^qf|breaker|mcb/i.test(c.type) || /^QF/.test(c.id)) s.sim.st[c.id].on = true }); await page.waitForTimeout(1500); out[`控制柜 第${n.no}关 送电（${wires} 根线）`] = await fps(page)
      await page.screenshot({ path: `${OUT}/控制柜-${n.no}.png` })
      await page.getByRole('button', { name: '返回' }).click()
      const home = page.getByRole('button', { name: '主菜单' }); if (await home.count()) await home.click()
      await page.waitForSelector('[data-testid=start]')
    }

    await page.getByRole('button', { name: /走进厂房/ }).click(); await page.waitForTimeout(3000)
    for (const l of LEVELS.filter(l => l.no <= 24 && pick(l.no))) {
      await page.getByLabel('前往工位').selectOption(String(l.no - 1)); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText(l.title, { timeout: 20000 })
      await page.getByTestId('energize').click(); await page.waitForTimeout(1200)
      out[`工位 ${l.no} ${l.title}`] = await fps(page)
      if ([3, 15, 21, 22].includes(l.no)) await page.screenshot({ path: `${OUT}/工位-${l.no}.png` })
    }
    // 同一个 Electron 窗口打开空白页作对照：若空白页也丢帧，就不是游戏代码引起的
    await page.goto('about:blank'); await page.waitForTimeout(2000)
    out.空白页对照 = await fps(page)
    expect(errs).toEqual([])
  } finally { out.报错 = errs; writeFileSync(OUT + '/结果.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); await app.close() }
})
