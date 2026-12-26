import { expect, test, type Page } from '@playwright/test'
import { at, game, press, refWires, unlockAll, wire } from './helpers'
const shot = (n: string) => ({ path: `tests/shots/${n}.png` })
const prog = (page: Page) => game(page, "s.doc.comps.find(c=>c.type==='plc').program")
const slot = async (page: Page, sid: string, i: number, net = 0) => page.locator(`[data-slot="${net}|${sid}|${i}"]`).last().click({ force: true })
const add = async (page: Page, op: string, a?: string) => { await page.locator(`[data-insert="${op}"]`).click(); if (a) await page.locator('#p-a').fill(a) }

test('用鼠标新建功能块和子程序，调用、监控、改名、撤销', async ({ page }) => {
  test.setTimeout(120000); const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await unlockAll(page); await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator('[data-level="plclamp"]').click()
  for (const [a, b] of refWires('plclamp')) await wire(page, a, b)
  await page.getByTestId('plc-tab').click()

  // 示例功能块，主程序里调用两次
  await page.getByTestId('add-example').click(); await expect(page.getByTestId('block-head')).toBeVisible()
  await page.locator('[data-block=main]').click()
  const root = (await prog(page)).networks[0].logic.id
  await slot(page, root, 0); await add(page, 'CALL')
  await expect(page.locator('#p-block')).toHaveValue('电机启停'); await expect(page.locator('#p-b')).toHaveValue('DB1')
  await page.locator('#p-b').fill('一号泵'); await page.locator('#arg-启动').fill('I0.0'); await page.locator('#arg-停止').fill('M9.0'); await page.locator('#arg-延时').fill('I0.1')
  await expect(page.locator('.diag .error')).toHaveCount(1); await page.locator('#arg-延时').fill('600ms'); await page.locator('#arg-运行').fill('Q0.0'); await expect(page.locator('.diag .error')).toHaveCount(0)
  await page.getByTestId('addnet').click(); await add(page, 'CALL'); await expect(page.locator('#p-b')).toHaveValue('DB1')
  await page.locator('#arg-启动').fill('M9.1'); await page.locator('#arg-停止').fill('M9.0'); await page.locator('#arg-延时').fill('1s'); await page.locator('#arg-运行').fill('M9.2')

  // 子程序：自己加变量并编写
  await page.getByTestId('add-sub').click(); await page.getByLabel('块名').fill('取反'); await page.getByLabel('块名').press('Enter')
  await page.locator('[data-addvar=in]').click(); await page.locator('[data-addvar=out]').click()
  await page.getByLabel('输入1 名称').fill('原值'); await page.getByLabel('输入1 名称').press('Enter')
  await page.getByLabel('输出1 名称').fill('T1'); await page.getByLabel('输出1 名称').press('Enter'); await expect(page.locator('[data-var=输出1]')).toBeVisible()
  await page.locator('[data-net="0"] header b').click(); await add(page, 'NC', '#原值'); await add(page, 'COIL', '#原值'); await expect(page.locator('.diag .error')).toContainText('是块的输入'); await page.locator('#p-a').fill('#输出1')
  await page.locator('[data-block=main]').click(); await page.getByTestId('addnet').click(); await add(page, 'CALL'); await page.locator('#p-block').selectOption('取反'); await expect(page.locator('#p-b')).toHaveCount(0)
  await page.locator('#arg-原值').fill('Q0.0'); await page.locator('#arg-输出1').fill('M9.3'); await expect(page.locator('.diag .error')).toHaveCount(0)

  // 送电运行：按一下按钮，延时后灯亮并保持；另一份数据不动
  await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click()
  for (const [q, x] of [['QF1', 54], ['QF2', 20]] as const) { const [u, v] = await at(page, q, x, 70); await page.mouse.click(u, v) }
  await page.waitForTimeout(300); expect(await game(page, "s.sim.st.PLC1.rt.bit('M9.3')")).toBe(true)
  await press(page, 'SB1'); await expect.poll(() => game(page, 's.sim.st.HL1.lum'), { timeout: 15000 }).toBeGreaterThan(0.7)
  expect(await game(page, "['M9.2','M9.3'].map(a=>s.sim.st.PLC1.rt.bit(a))")).toEqual([false, false])
  await page.getByTestId('plc-tab').click(); await page.waitForTimeout(300); await page.screenshot(shot('block-main'))
  await page.locator('[data-block=电机启停]').click(); await expect(page.locator('[data-live=运行]')).toHaveText('TRUE'); await page.screenshot(shot('block-fb'))
  // 监视表：从列表选、手工输入、写值；改名后跟着变
  await page.getByRole('button', { name: '监视表' }).click(); await page.locator('#watch-pick').selectOption('一号泵.运行'); await page.locator('#watch-add').fill('DB1.T0.ET'); await page.getByRole('button', { name: '添加' }).click(); await page.locator('#watch-pick').selectOption('DB1.请求'); await page.locator('#watch-pick').selectOption('一号泵.启动')
  await expect(page.locator('[data-watch="一号泵.运行"]')).toHaveText('TRUE'); await expect(page.locator('[data-watch="DB1.T0.ET"]')).toHaveText('0'); await expect(page.getByLabel('一号泵.启动 取反')).toHaveCount(0)
  await page.getByLabel('DB1.请求 取反').click(); await expect(page.locator('[data-watch="DB1.T0.ET"]')).toHaveText('1000'); await page.screenshot(shot('block-watch')); await page.getByLabel('DB1.请求 取反').click(); await expect(page.locator('[data-watch="DB1.T0.ET"]')).toHaveText('0')
  await page.locator('#site').selectOption({ label: 'DB1' }); await expect(page.locator('[data-live=运行]')).toHaveText('FALSE'); await expect(page.locator('[data-live=延时]')).toHaveText('1000')

  // 改名后调用处一起改，程序照常运行
  await page.getByLabel('启动 名称').fill('起动'); await page.getByLabel('启动 名称').press('Enter'); await page.getByLabel('块名').fill('泵控'); await page.getByLabel('块名').press('Enter')
  await expect(page.locator('[data-watch="一号泵.起动"]')).toHaveText('FALSE')
  const p = await prog(page); expect(p.networks[0].logic.items[0]).toMatchObject({ a: '泵控', b: '一号泵', args: { 起动: 'I0.0' } }); await expect(page.locator('.diag .error')).toHaveCount(0)
  await page.getByRole('button', { name: '参数', exact: true }).click(); await page.getByRole('button', { name: '删除块' }).click(); await expect(page.locator('.diag .error')).toHaveCount(2); await expect(page.getByTestId('plc-status')).toContainText('程序有错误')
  await page.keyboard.press('Control+z'); await expect(page.locator('.diag .error')).toHaveCount(0); await expect(page.locator('[data-block=泵控]')).toBeVisible()

  // 存取程序带着块
  await page.locator('#prog-name').fill('带块'); await page.getByRole('button', { name: '保存程序' }).click(); await expect(page.locator('#prog-load option')).toHaveCount(2)
  await page.locator('[data-block=取反]').click(); await page.getByRole('button', { name: '删除块' }).click(); await page.locator('#prog-load').selectOption('带块'); await expect(page.locator('[data-block=取反]')).toBeVisible()
  await page.setViewportSize({ width: 1366, height: 768 }); await page.locator('[data-block=泵控]').click(); await page.waitForTimeout(6000); const box = (l: string) => page.locator(l).boundingBox(), hd = (await box('.bhead'))!, foot = (await box('.bhead footer'))!, n1 = (await box('[data-net="0"]'))!; expect(foot.y + foot.height).toBeLessThanOrEqual(hd.y + hd.height + 1); expect(hd.y + hd.height).toBeLessThanOrEqual(n1.y); await page.screenshot(shot('block-1366'))
  expect(errs).toEqual([])
})
