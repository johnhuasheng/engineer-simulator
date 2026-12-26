import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { at, game, LEVELS, pin, refWires, toScreen, unlockAll } from './helpers'
const shot = (n: string) => ({ path: `tests/shots/${n}.png` })
const swipe = async (page: Page, x: number, y: number, dx: number, dy: number) => { const c = await page.context().newCDPSession(page); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 8; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 8, y: y + dy * i / 8 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(150) }

/** 双指平移 */
const pan2 = async (c: CDPSession, x: number, y: number, dx: number, dy: number) => { const at = (k: number) => [-40, 40].map((o, id) => ({ x: x + o + dx * k, y: y + dy * k, id })); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0).slice(0, 1) }); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) }); for (let i = 1; i <= 6; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 6) }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }

/** 全程只用手指点按，不用鼠标 */
for (const [n, viewport] of [['port', { width: 393, height: 780 }], ['land', { width: 852, height: 345 }]] as const) test('手机触摸：安装、接线、编程、送电、验收 ' + n, async ({ browser }) => {
  test.setTimeout(150000)
  const cx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, baseURL: 'http://localhost:4173' }), page = await cx.newPage(), errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await unlockAll(page); await page.getByRole('button', { name: /关卡任务/ }).tap(); await page.locator('[data-level="plclamp"]').tap(); await page.waitForSelector('.canvas')
  await expect(page.getByTestId('submit')).toBeInViewport(); await expect(page.getByTestId('plc-tab')).toBeInViewport()
  // 放大后接线
  const cdp = await cx.newCDPSession(page)
  for (const [a, b] of refWires('plclamp')) {
    const k = await game(page, 's.doc.wires.length')
    for (const r of [a, b]) {
      await page.getByRole('button', { name: '全图' }).tap(); for (let i = 0; i < (n === 'port' ? 4 : 3); i++) await page.getByRole('button', { name: '放大' }).tap()
      const box = (await page.locator('.canvas').boundingBox())!
      for (let i = 0; i < 12; i++) { const [x, y] = await pin(page, r), dx = box.x + box.width / 2 - x, dy = box.y + box.height * .5 - y; if (Math.abs(dx) < 70 && Math.abs(dy) < 40) break; const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v)); await pan2(cdp, box.x + box.width / 2, box.y + box.height / 2, lim(dx, box.width * .35), lim(dy, box.height * .45)) }
      const [x, y] = await pin(page, r); await page.touchscreen.tap(x, y)
    }
    expect(await game(page, 's.doc.wires.length'), `${a} -> ${b}`).toBe(k + 1)
  }
  await page.getByRole('button', { name: '全图' }).tap()
  // 编程：I0.0 置位 Q0.0，I0.1 复位 Q0.0（后执行，停止优先）
  await page.getByTestId('plc-tab').tap()
  for (const [i, a, op] of [[0, 'I0.0', 'SET'], [1, 'I0.1', 'RESET']] as const) {
    if (i) await page.getByTestId('addnet').tap()
    await page.locator(`[data-net="${i}"] [data-slot]`).first().tap(); await page.getByTestId('m-lib').tap(); await page.locator('[data-insert=NO]').tap()
    await expect(page.locator('#p-a')).toBeVisible(); await page.locator('#p-a').fill(a)
    await page.getByTestId('m-lib').tap(); await page.locator(`[data-insert=${op}]`).tap(); await page.locator('#p-a').fill('Q0.0')
  }
  await expect(page.getByTestId('m-info')).toHaveText('参数 Q0.0'); await expect(page.locator('[data-op=RESET]')).toBeVisible(); await page.screenshot(shot('m-plc-' + n))
  // 上下滑动指令栏只滚动，不插入
  await page.getByTestId('m-lib').tap(); const q = (await page.locator('[data-insert=NC]').boundingBox())!; await swipe(page, q.x + 20, q.y + 20, 0, -90)
  expect(await page.locator('.ops .liblist').evaluate(e => e.scrollTop)).toBeGreaterThan(20); expect(await game(page, "s.doc.comps.find(c=>c.type==='plc').program.networks[0].logic.items.length")).toBe(1)
  await page.waitForTimeout(1200) // 惯性滚动时浏览器会吃掉第一次点按
  await page.getByTestId('power').tap(); await expect(page.getByTestId('power')).toContainText('已送电'); await page.getByRole('button', { name: '控制柜' }).tap(); await page.waitForTimeout(200)
  for (const [c, x] of [['QF1', 54], ['QF2', 20]] as const) { const [u, v] = await at(page, c, x, 70); await page.touchscreen.tap(u, v) }
  await page.waitForTimeout(300); await expect(page.getByTestId('power')).toContainText('已送电'); await page.waitForTimeout(300); await page.screenshot(shot('m-panel-' + n))
  expect((await game(page, 's.doc.wires')).map((w: any) => [w.a, w.b].sort().join('-')).sort()).toEqual(expect.arrayContaining(refWires('plclamp').map(w => [...w].sort().join('-'))))
  await page.getByTestId('submit').tap(); await page.waitForTimeout(500); await page.screenshot(shot('m-report-' + n)); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true'); expect(errs).toEqual([]); await cx.close()
})

test('手机触摸：滑动元件柜，点选元件再点安装位', async ({ browser }) => {
  const cx = await browser.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' }), page = await cx.newPage(); void LEVELS
  await page.goto('/'); await page.getByRole('button', { name: /自由接线台/ }).tap(); await page.waitForSelector('.canvas'); const k = await game(page, 's.doc.comps.length')
  await page.getByRole('button', { name: '元件柜' }).tap(); const b = (await page.locator('[data-lib]').nth(3).boundingBox())!; await swipe(page, b.x + 60, b.y + 20, 0, -150)
  expect(await page.locator('.lib .liblist').evaluate(e => e.scrollTop)).toBeGreaterThan(60); expect(await game(page, 's.placing')).toBeNull()
  await page.locator('[data-lib=contactor]').scrollIntoViewIfNeeded(); await page.locator('[data-lib=contactor]').tap(); expect(await game(page, 's.placing')).toBe('contactor'); expect(await game(page, 's.doc.comps.length')).toBe(k)
  // 双指张开放大，两指中间的位置不动
  const cdp = await cx.newCDPSession(page), two = (d: number) => [{ x: 196 - d, y: 400, id: 1 }, { x: 196 + d, y: 400, id: 2 }], vb = async () => (await page.locator('.canvas').getAttribute('data-vb'))!.split(',').map(Number)
  await page.evaluate(() => (window as any).__game.setState({ placing: null, drawer: null })); const v0 = await vb(), mid = (v: number[]) => v[0] + v[2] / 2
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(40) }); for (let d = 45; d <= 120; d += 5) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(150)
  const v1 = await vb(); expect(v0[2] / v1[2]).toBeCloseTo(3, 0); expect(Math.abs(mid(v1) - mid(v0))).toBeLessThan(15); expect(await game(page, 's.from')).toBeNull(); await page.getByRole('button', { name: '全图' }).tap()
  await page.getByRole('button', { name: '元件柜' }).tap(); await page.locator('[data-lib=contactor]').tap()
  const [x, y] = await toScreen(page, 600, 400); await page.touchscreen.tap(x, y); expect(await game(page, 's.doc.comps.length')).toBe(k + 1); await cx.close()
})
