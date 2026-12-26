import { expect, test } from '@playwright/test'
import { at, enter, game, install, LEVELS, ORDERS, pin, press, refWires, unlockAll, wire } from './helpers'
const shot = (n: string) => ({ path: `tests/shots/${n}.png` })

test('里程碑：亲手安装、接线、启动，电机靠自锁持续运行', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  await page.goto('/'); await page.waitForTimeout(1500); await page.screenshot(shot('menu'))
  await enter(page, 'latch')
  await install(page, 'qf3', 354, 126); await install(page, 'fuse', 490, 126); await install(page, 'contactor', 350, 338); await install(page, 'thermal', 355, 550)
  expect(await game(page, 's.doc.comps.length')).toBe(8)
  await page.getByTestId('triple').click()
  for (const [a, b] of [['PS1:L1', 'QF1:1'], ['QF1:2', 'KM1:L1'], ['KM1:T1', 'FR1:L1'], ['FR1:T1', 'M1:U']]) await wire(page, a, b)
  await page.getByTestId('triple').click()
  expect(await game(page, 's.doc.wires.length')).toBe(12)
  let k = 0
  for (const [a, b] of refWires('latch').slice(12)) await wire(page, a, b, k++ % 2 === 0)
  await page.screenshot(shot('latch-wired'))
  await page.getByTestId('power').click()
  { const [x, y] = await at(page, 'QF1', 54, 70); await page.mouse.click(x, y) }
  await page.waitForTimeout(300)
  expect(await game(page, 's.sim.st.M1.w')).toBe(0)
  await press(page, 'SB2')
  await expect(page.getByTestId('motor-state')).toContainText(/1[34]\d\d r\/min/, { timeout: 15000 })
  await page.waitForTimeout(1500)
  expect(await game(page, 's.sim.st.SB2.on')).toBe(false)
  expect(await game(page, 's.sim.st.KM1.want')).toBe(true)
  await page.screenshot(shot('latch-running'))
  await page.getByRole('button', { name: '原理图' }).click(); await page.waitForTimeout(400); await page.screenshot(shot('latch-schematic'))
  await page.getByRole('button', { name: '控制柜' }).click()
  await press(page, 'SB1'); await expect(page.getByTestId('motor-state')).toContainText('静止', { timeout: 20000 })
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true'); await page.screenshot(shot('latch-report'))
  expect(errs).toEqual([])
})

for (const id of ['lamp', 'jog', 'twoplace', 'reverse', 'stardelta']) test('用鼠标完成关卡：' + id, async ({ page }) => {
  await unlockAll(page); await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click()
  const lv = LEVELS.find(l => l.id === id)!
  for (const c of lv.reference.comps) await install(page, c.type, c.x + 60, c.row * 212 + 126)
  if (id === 'stardelta') { // 按铭牌整定
    const set = async (cid: string, key: string, v: string) => { const [x, y] = await at(page, cid, cid === 'QF1' ? 37 : 6, cid === 'QF1' ? 118 : 60); await page.mouse.click(x, y); const el = page.locator('#prop-' + key); if (key === 'In') await el.selectOption(v); else await el.fill(v) }
    await set('QF1', 'In', '32'); await set('FR1', 'Iset', '15.4')
  }
  for (const [a, b] of refWires(id)) await wire(page, a, b)
  await page.screenshot(shot(id))
  if (id === 'reverse' || id === 'stardelta') { await page.getByRole('button', { name: '原理图' }).click(); await page.waitForTimeout(200); await page.screenshot(shot(id + '-schematic')) }
  await page.getByTestId('submit').click()
  await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true')
})

test('原理图视图可接线；带电禁止接线；撤销重做；空电路不通过', async ({ page }) => {
  await enter(page, 'lamp')
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'false'); await page.screenshot(shot('fail-report')); await page.getByRole('button', { name: '返回修改' }).click()
  await install(page, 'qf1', 320, 126)
  await page.getByRole('button', { name: '原理图' }).click()
  for (const [a, b] of refWires('lamp')) await wire(page, a, b)
  await page.keyboard.press('Control+z'); expect(await game(page, 's.doc.wires.length')).toBe(3)
  await page.keyboard.press('Control+y'); expect(await game(page, 's.doc.wires.length')).toBe(4)
  await page.getByTestId('power').click()
  const [x, y] = await pin(page, 'PS1:L'); await page.mouse.click(x, y)
  await expect(page.getByText('进线带电，禁止拆装和接线')).toBeVisible()
  expect(await game(page, 's.doc.wires.length')).toBe(4)
})

test('维修订单：万用表定位熔断器并更换', async ({ page }) => {
  await unlockAll(page); await page.getByRole('button', { name: /维修订单/ }).click(); await page.screenshot(shot('orders')); await page.locator(`[data-order="${ORDERS[0].id}"]`).click()
  await page.getByTestId('power').click(); await press(page, 'SB2'); expect(await game(page, 's.sim.st.KM1.want')).toBe(false)
  await page.getByTestId('meter').click(); await page.locator('[data-mode=ACV]').click()
  const probe = async (a: string, b: string) => { for (const t of [a, b]) { const [x, y] = await pin(page, t); await page.mouse.click(x, y) } await page.waitForTimeout(400); return page.getByTestId('reading').innerText() }
  expect(Number(await probe('FU1:1', 'PS1:N'))).toBeCloseTo(220, -1)
  expect(Number(await probe('FU1:2', 'PS1:N'))).toBe(0)
  await page.screenshot(shot('meter'))
  await page.getByTestId('power').click(); await page.locator('[data-mode=BEEP]').click(); expect(await probe('FU1:1', 'FU1:2')).toBe('OL')
  await page.getByRole('button', { name: '收起' }).last().click()
  const [x, y] = await at(page, 'FU1', 4, 100); await page.mouse.click(x, y); await page.getByRole('button', { name: /临时调货更换/ }).click()
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true'); await page.screenshot(shot('order-report'))
})

test('手机横屏与竖屏布局', async ({ browser }) => {
  for (const [n, w, h] of [['land', 860, 390], ['port', 390, 844]] as const) {
    const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' })
    await p.goto('/'); await p.waitForTimeout(800); await p.screenshot(shot('m-' + n + '-menu')); await p.getByTestId('start').tap(); await p.waitForTimeout(600); await p.screenshot(shot('m-' + n)); await p.getByRole('button', { name: '元件柜' }).tap(); await p.screenshot(shot('m-' + n + '-lib')); await p.close()
  }
})
