import { expect, test, type Browser, type Page } from '@playwright/test'
import { GEO, SHEET, zoneTop } from '../../src/library/geometry'
import { at, game, LEVELS, pin, refWires, toScreen, unlockAll } from './helpers'
import { load, pt } from './hmiHelpers'
const shot = (n: string) => ({ path: `tests/shots/${n}.png` })
const port = { width: 393, height: 780 }, land = { width: 852, height: 345 }
async function phone(browser: Browser, viewport = port) { const cx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2, baseURL: 'http://localhost:4173' }), page = await cx.newPage(), errs: string[] = []; page.on('pageerror', e => errs.push(e.message)); await unlockAll(page); return { cx, page, errs } }
const level = async (page: Page, id: string) => { await page.getByRole('button', { name: /关卡任务/ }).tap(); await page.locator(`[data-level="${id}"]`).tap(); await page.waitForSelector('.canvas') }
/** 全图时点一下放大，再点一下选中端子 */
async function tapPin(page: Page, ref: string) {
  await page.getByRole('button', { name: '全图' }).tap(); await page.touchscreen.tap(...(await pin(page, ref) as [number, number])); await page.waitForTimeout(60); await page.touchscreen.tap(...(await pin(page, ref) as [number, number])); await page.waitForTimeout(40)
}
const hold = async (page: Page, x: number, y: number, ms: number) => { const c = await page.context().newCDPSession(page); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.waitForTimeout(ms); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) }

test('手机触摸：第 3 关从装元件到验收', async ({ browser }) => {
  test.setTimeout(150000); const { cx, page, errs } = await phone(browser); await level(page, 'latch')
  for (const c of LEVELS.find(l => l.id === 'latch')!.reference.comps) {
    await page.getByRole('button', { name: '元件柜' }).tap(); await page.locator(`[data-lib=${c.type}]`).scrollIntoViewIfNeeded(); await page.locator(`[data-lib=${c.type}]`).tap()
    const n = await game(page, 's.doc.comps.length'), [x, y] = await toScreen(page, c.x + GEO[c.type].w / 2, zoneTop(c.row) + SHEET.zoneH / 2); await page.touchscreen.tap(x, y); await expect.poll(() => game(page, 's.doc.comps.length')).toBe(n + 1)
  }
  for (const [a, b] of refWires('latch')) { const k = await game(page, 's.doc.wires.length'); await tapPin(page, a); expect(await game(page, 's.from'), a).toBe(a); await tapPin(page, b); expect(await game(page, 's.doc.wires.length'), `${a} -> ${b}`).toBe(k + 1) }
  await page.getByRole('button', { name: '全图' }).tap(); await page.getByTestId('power').tap(); await page.waitForTimeout(200)
  await page.touchscreen.tap(...(await at(page, 'QF1', 54, 80) as [number, number])); await page.waitForTimeout(200); expect(await game(page, 's.sim.st.QF1.on')).toBe(true)
  await hold(page, ...(await at(page, 'SB2', 36, 80) as [number, number]), 300); await expect.poll(() => game(page, 's.sim.st.M1.w'), { timeout: 15000 }).toBeGreaterThan(0.8); await page.screenshot(shot('t-latch'))
  // 双击空白处放大，再双击回到全图
  const vw = async () => Number((await page.locator('.canvas').getAttribute('data-vb'))!.split(',')[2]), full = await vw(), [bx, by] = await toScreen(page, 1150, 760)
  for (const f of [(w: number) => w < full / 2, (w: number) => Math.abs(w - full) < 2]) { await page.touchscreen.tap(bx, by); await page.touchscreen.tap(bx, by); await page.waitForTimeout(100); expect(f(await vw())).toBe(true); await page.waitForTimeout(400) }
  await page.getByTestId('submit').tap(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true', { timeout: 30000 }); expect(errs).toEqual([]); await cx.close()
})
for (const [n, vp] of [['port', port], ['land', land]] as const) test('手机触摸：万用表不出屏，点端子测电压 ' + n, async ({ browser }) => {
  const { cx, page, errs } = await phone(browser, vp); await level(page, 'plclamp'); await page.getByTestId('power').tap()
  await page.getByRole('button', { name: '万用表' }).tap(); const m = (await page.getByTestId('meter-panel').boundingBox())!, bar = (await page.locator('.bar').boundingBox())!
  expect(m.y).toBeGreaterThanOrEqual(bar.y + bar.height); expect(m.y + m.height).toBeLessThanOrEqual(vp.height); expect(m.x + m.width).toBeLessThanOrEqual(vp.width)
  await page.locator('[data-mode=ACV]').tap(); await tapPin(page, 'PS1:L1'); await tapPin(page, 'PS1:L2'); await page.waitForTimeout(300); await page.screenshot(shot('t-meter-' + n)); await expect(page.getByTestId('reading')).toHaveText(/^3[78]\d/); expect(errs).toEqual([]); await cx.close()
})
test('手机触摸：放置和拖动触摸屏控件，填属性，运行时按下', async ({ browser }) => {
  test.setTimeout(90000); const { cx, page, errs } = await phone(browser); await level(page, 'arm'); await load(page, 'arm'); await page.getByTestId('hmi-tab').tap()
  await page.getByTestId('m-lib').tap(); await page.locator('[data-widget]').first().tap(); await expect(page.locator('#h-a')).toBeVisible(); await page.locator('#h-label').fill('启动'); await page.locator('#h-a').fill('m10.0'); await page.locator('#h-mode').selectOption({ index: 0 })
  const it = () => game(page, "s.doc.comps.find(c=>c.type==='hmi').hmi.items.at(-1)"), a = await it(); expect(a.a).toBe('M10.0'); await page.getByTestId('m-info').tap()
  const [x, y] = await pt(page, a.x + a.w / 2, a.y + a.h / 2), [u, v] = await pt(page, 500, 300), c = await cx.newCDPSession(page)
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 6; i++) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (u - x) * i / 6, y: y + (v - y) * i / 6 }] }); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(150); const b = await it(); expect(Math.abs(b.x + b.w / 2 - 500)).toBeLessThan(12); expect(Math.abs(b.y + b.h / 2 - 300)).toBeLessThan(12); await page.screenshot(shot('t-hmi')); expect(errs).toEqual([]); await cx.close()
})
for (const [n, vp] of [['port', port], ['land', land]] as const) test('手机触摸：厂房里选工位、合闸、按启动 ' + n, async ({ browser }) => {
  test.setTimeout(150000); const { cx, page, errs } = await phone(browser, vp); await page.getByRole('button', { name: /走进厂房/ }).tap(); await page.getByLabel('前往工位').selectOption('19'); await expect(page.getByTestId('nearby')).toBeVisible({ timeout: 30000 }); await page.waitForTimeout(500)
  const hmi = (await page.locator('.nearby .bezel').boundingBox())!, door = (await page.locator('.nearby .doorrow').boundingBox())!; expect(hmi.y + hmi.height).toBeLessThanOrEqual(door.y); expect(hmi.width / hmi.height).toBeLessThan(2)
  await page.getByTestId('energize').tap(); await expect(page.getByTestId('energize')).toContainText('已合闸'); await page.waitForTimeout(500); await page.locator('.nearby .doorrow').scrollIntoViewIfNeeded(); await page.screenshot(shot('t-factory-' + n)); await page.locator('[data-door=SB1]').tap(); expect(errs).toEqual([]); await cx.close()
})
/** 不看参考答案，只跟着引导高亮的位置点，必须能走到验收通过 */
for (const [id, n, vp] of [['lamp', 'port', port], ['lamp', 'land', land], ['latch', 'port', port]] as const) test(`手机触摸：跟着边做边学完成 ${id} ${n}`, async ({ browser }) => {
  test.setTimeout(150000); const { cx, page, errs } = await phone(browser, vp); await page.getByRole('button', { name: /新手教程/ }).tap(); await page.locator(`[data-lesson=${id}]`).tap(); await expect(page.getByTestId('coach')).toBeVisible(); await page.screenshot(shot(`t-coach-${id}-${n}`))
  const parts = [...LEVELS.find(l => l.id === id)!.reference.comps], center = async (s: string) => { const b = (await page.locator(s).first().boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as [number, number] }; let done = false
  for (let i = 0; i < 160 && !done; i++) {
    const ui = await page.evaluate(() => document.documentElement.dataset.coach ?? '')
    if (ui === 'lib') await page.getByRole('button', { name: '元件柜' }).tap()
    else if (ui.startsWith('part-')) { const c = parts.splice(parts.findIndex(q => q.type === ui.slice(5)), 1)[0]; await page.locator(`[data-lib=${c.type}]`).scrollIntoViewIfNeeded(); await page.locator(`[data-lib=${c.type}]`).tap(); await page.touchscreen.tap(...(await toScreen(page, c.x + GEO[c.type].w / 2, zoneTop(c.row) + SHEET.zoneH / 2) as [number, number])) }
    else if (ui === 'power') { await page.getByRole('button', { name: '全图' }).tap(); await page.getByTestId('power').tap() }
    else if (ui === 'submit') { await page.getByTestId('submit').tap(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true', { timeout: 30000 }); done = true }
    else if (await page.locator('rect.pulse').count()) { await hold(page, ...await center('rect.pulse'), 250); await page.waitForTimeout(id === 'latch' ? 2500 : 500) }
    else if (await page.locator('circle.pulse').count()) { await page.getByRole('button', { name: '全图' }).tap(); await page.touchscreen.tap(...await center('circle.pulse')); await page.waitForTimeout(80); await page.touchscreen.tap(...await center('circle.pulse')) }
    await page.waitForTimeout(120); if (i === 6) await page.screenshot(shot(`t-coach-${id}-${n}-2`))
  }
  expect(done).toBe(true); if (n === 'port' && id === 'lamp') { // 再练一次并中途退出，原来的接线还在
    await page.getByRole('button', { name: '返回列表' }).tap(); await page.getByRole('button', { name: '主菜单' }).tap(); await page.getByRole('button', { name: /新手教程/ }).tap(); await page.locator('[data-lesson=lamp]').tap(); await expect(page.getByTestId('coach')).toBeVisible(); expect(await game(page, 's.doc.wires.length')).toBeLessThan(4)
    await page.getByRole('button', { name: '元件柜' }).tap(); await page.locator('[data-lib=qf1]').tap(); await page.touchscreen.tap(...(await toScreen(page, 330, zoneTop(0) + SHEET.zoneH / 2) as [number, number])); await page.waitForTimeout(700); await page.getByRole('button', { name: '返回', exact: true }).tap(); await page.locator('[data-level=lamp]').tap(); await page.waitForSelector('.canvas'); expect(await game(page, 's.doc.wires.length')).toBeGreaterThanOrEqual(4)
  } await expect(page.getByTestId('coach')).toHaveCount(0); expect(errs).toEqual([]); await cx.close()
})
for (const [n, vp] of [['port', port], ['land', land]] as const) test('手机触摸：触摸屏用户权限、登录和弹出窗口 ' + n, async ({ browser }) => {
  test.setTimeout(90000); const { cx, page, errs } = await phone(browser, vp); await level(page, 'arm'); await load(page, 'arm'); await page.evaluate(() => { const s = (window as any).__game.getState(); s.sim.setPower(true); for (const c of s.doc.comps) if (/^qf/.test(c.type)) s.sim.st[c.id].on = true }); await page.getByTestId('hmi-tab').tap()
  await page.getByTestId('m-info').tap(); await page.getByTestId('add-user').scrollIntoViewIfNeeded(); await page.getByTestId('add-user').tap(); await page.getByLabel('用户 1 密码').fill('2580'); await page.screenshot(shot('t-hmi-users-' + n)); await page.getByTestId('m-info').tap()
  await page.getByTestId('add-page').tap(); await page.getByTestId('page-pop').tap(); await expect(page.getByTestId('page-pop')).toBeChecked()
  await page.locator('[data-page="0"]').tap(); await page.getByTestId('m-lib').tap(); await page.locator('[data-widget=page]').scrollIntoViewIfNeeded(); await page.locator('[data-widget=page]').tap()
  await page.locator('#h-to').selectOption('1'); await page.locator('#h-lv').selectOption('1'); await page.getByTestId('m-info').tap()
  await expect.poll(() => game(page, "s.sim.st[s.doc.comps.find(c=>c.type==='hmi').id].pw")).toBe(1); await page.getByTestId('hmi-mode-run').tap(); const run = page.getByTestId('hmi-run'), dlg = page.getByRole('dialog', { name: '登录' })
  await run.locator('[data-hmit=page]').tap(); await expect(dlg).toBeVisible(); await page.waitForTimeout(200); await expect(page.locator('#login-pin')).toHaveValue(''); await page.screenshot(shot('t-hmi-login-' + n)); for (const k of '2580') await dlg.getByRole('button', { name: k, exact: true }).tap(); await dlg.getByRole('button', { name: '登录' }).tap(); await expect(dlg).toHaveCount(0)
  await run.locator('[data-hmit=page]').tap(); await expect(run.locator('[data-pop]')).toBeVisible(); await page.screenshot(shot('t-hmi-popup-' + n)); const b = (await run.locator('[data-popclose]').boundingBox())!; expect(Math.min(b.width, b.height)).toBeGreaterThan(32)
  await run.locator('[data-popclose]').tap(); await expect(run.locator('[data-pop]')).toHaveCount(0); expect(errs).toEqual([]); await cx.close()
})
