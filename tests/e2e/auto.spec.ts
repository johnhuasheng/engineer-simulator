import { expect, test, type Page } from '@playwright/test'
import type { HmiItem } from '../../src/engine/hmi'
import { game, press, refWires, unlockAll, wire } from './helpers'
import { load, lv, on, pt, shot, tap, widget } from './hmiHelpers'
async function open(page: Page, id: string) { await unlockAll(page); await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click(); for (const [a, b] of refWires(id)) await wire(page, a, b) }

test('触摸屏：拖入控件、绑定、运行，传送带计数通关', async ({ page }) => {
  test.setTimeout(120000)
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await open(page, 'count'); await load(page, 'count')
  await page.getByTestId('hmi-tab').click(); for (const i of lv('count').reference.hmi!.items) await widget(page, i)
  await page.locator('[data-widget=btn]').click(); await page.locator('#h-a').fill('Q0.0'); await expect(page.getByText('触摸屏按钮只能写 M 区')).toBeVisible(); await page.keyboard.press('Tab'); await page.screenshot(shot('hmi-edit'))
  await page.getByRole('button', { name: '删除' }).click()
  await on(page); await press(page, 'SB1'); await page.getByTestId('site-tab').click()
  await expect.poll(() => game(page, 's.sim.st.CV1.n'), { timeout: 50000 }).toBeGreaterThan(2); await page.waitForTimeout(800); await page.screenshot(shot('site-conveyor'))
  await page.getByTestId('hmi-tab').click(); await page.getByTestId('hmi-mode-run').click(); await expect(page.getByTestId('hmi-status')).toContainText('已连接'); await page.screenshot(shot('hmi-run'))
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true'); expect(errs).toEqual([])
})
test('机械手：触摸屏手动、自动、单步，验收通过', async ({ page }) => {
  test.setTimeout(120000)
  await open(page, 'arm'); await load(page, 'arm'); await on(page); await page.screenshot(shot('arm-panel')); await page.getByTestId('site-tab').click(); await page.waitForTimeout(1500)
  await tap(page, '下降', 500); const y = await game(page, 's.sim.st.AR1.y'); expect(y).toBeGreaterThan(0.1); await page.waitForTimeout(300); expect(await game(page, 's.sim.st.AR1.y')).toBeCloseTo(y, 1)
  await tap(page, '复位'); await expect.poll(() => game(page, 's.sim.st.AR1.y'), { timeout: 30000 }).toBeLessThan(0.05); await page.waitForTimeout(500)
  await tap(page, '自动'); await tap(page, '启动'); await expect.poll(() => game(page, 's.sim.st.AR1.part && s.sim.st.AR1.x > 0.3'), { timeout: 40000 }).toBe(true); await page.screenshot(shot('site-arm'))
  await expect.poll(() => game(page, 's.sim.st.AR1.n'), { timeout: 40000 }).toBeGreaterThan(0)
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true')
})
for (const id of ['cylinder', 'tank', 'sort', 'lift']) test('现场与验收：' + id, async ({ page }) => {
  await open(page, id); await load(page, id)
  if (lv(id).reference.hmi) { await page.getByTestId('hmi-tab').click(); for (const i of lv(id).reference.hmi!.items.filter(q => q.t !== 'alarm').slice(0, 5)) await widget(page, i) }
  await on(page); await press(page, id === 'lift' ? 'SB3' : 'SB1'); await page.screenshot(shot(id + '-panel')); await page.getByTestId('site-tab').click(); await page.waitForTimeout(6000); await page.screenshot(shot('site-' + id))
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true')
})
test('触摸屏：数字输入、趋势、报警、缩放控件与撤销', async ({ page }) => {
  await open(page, 'count'); await page.getByTestId('hmi-tab').click()
  const I = (p: Partial<HmiItem>) => ({ id: '', w: 200, h: 80, label: '', a: '', x: 20, y: 20, ...p }) as HmiItem
  await widget(page, I({ t: 'input', label: '设定', a: 'MW40' })); await widget(page, I({ t: 'num', label: '读数', a: 'MW40', y: 120 })); await widget(page, I({ t: 'trend', label: '曲线', a: 'MW40', x: 300, w: 400, h: 200 })); await widget(page, I({ t: 'alarm', label: '报警', x: 300, y: 250, w: 400, h: 150 }))
  await page.getByLabel('报警 1 变量').fill('M41.0')
  const [x, y] = await pt(page, 701, 401); await page.mouse.move(x, y); await page.mouse.down(); const [u, v] = await pt(page, 751, 451); await page.mouse.move(u, v, { steps: 4 }); await page.mouse.up()
  expect(await game(page, "s.doc.comps.find(c=>c.type==='hmi').hmi.items[3].w")).toBe(450); await page.getByRole('button', { name: '撤销' }).click(); expect(await game(page, "s.doc.comps.find(c=>c.type==='hmi').hmi.items[3].w")).toBe(400)
  await on(page); await page.getByTestId('hmi-tab').click(); await page.getByTestId('hmi-mode-run').click()
  await page.locator('[data-hmit=input]').click(); await page.getByRole('button', { name: '7', exact: true }).click(); await page.getByRole('button', { name: '7', exact: true }).click(); await page.getByRole('button', { name: '确定' }).click()
  await expect(page.locator('[data-hmit=num]')).toContainText('77'); await expect(page.locator('[data-hmit=alarm]')).toContainText('设备故障'); await page.waitForTimeout(1200); await page.screenshot(shot('hmi-misc'))
})
