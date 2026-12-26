import { expect, test, type Page } from '@playwright/test'
import { at, game, install, toScreen, wire } from './helpers'
import { on, shot } from './hmiHelpers'

const sandbox = async (page: Page) => { await page.goto('/'); await page.getByRole('button', { name: /自由接线台/ }).click(); await page.waitForSelector('.canvas') }
const clickAt = async (page: Page, x: number, y: number) => { const [u, v] = await toScreen(page, x, y); await page.mouse.click(u, v) }
const drag = async (page: Page, a: readonly [number, number], b: readonly [number, number]) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(...b, { steps: 4 }); await page.mouse.up() }

test('导轨：拆下后装不了元件，重新安装后恢复', async ({ page }) => {
  await sandbox(page); const n = () => game(page, "s.doc.comps.filter(c=>c.type==='rail').length"); expect(await n()).toBe(3)
  await clickAt(page, 700, 340); await expect(page.getByText('已固定，可以安装元件')).toBeVisible(); await page.getByRole('button', { name: '拆除元件' }).click(); expect(await n()).toBe(2)
  await page.screenshot(shot('rail-off')); await install(page, 'contactor', 300, 345); expect(await game(page, "s.doc.comps.find(c=>c.type==='contactor').row")).not.toBe(1); await page.keyboard.press('Delete')
  await clickAt(page, 700, 126); await page.keyboard.press('Delete'); await expect(page.getByText('导轨上还有元件')).toBeVisible(); expect(await n()).toBe(2)
  await install(page, 'rail', 400, 340); expect(await n()).toBe(3); await install(page, 'contactor', 300, 345); expect(await game(page, "s.doc.comps.find(c=>c.type==='contactor').row")).toBe(1)
})
test('机械联锁件：安装、送电后顶住另一侧', async ({ page }) => {
  await sandbox(page)
  await install(page, 'contactor', 270, 340); await install(page, 'mlock', 354, 340); await install(page, 'contactor', 438, 340)
  await install(page, 'selector', 1000, 340); await install(page, 'selector', 1100, 340)
  for (const [a, b] of [['PS1:L1', 'SA1:3'], ['PS1:L1', 'SA2:3'], ['SA1:4', 'KM1:A1'], ['SA2:4', 'KM2:A1'], ['KM1:A2', 'PS1:N'], ['KM2:A2', 'PS1:N']]) await wire(page, a, b)
  await page.getByTestId('power').click(); for (const q of ['SA1', 'SA2']) { const [x, y] = await at(page, q, 40, 80); await page.mouse.click(x, y); await page.waitForTimeout(400) }
  await expect.poll(() => game(page, '[s.sim.st.KM1.pos>.7,s.sim.st.KM2.pos>.7,s.sim.st.KM2.jam]')).toEqual([true, false, true])
  await expect(page.locator('[data-comp=KM2]').first()).toContainText('被联锁顶住'); await page.screenshot(shot('mlock-panel'))
  const [x, y] = await at(page, 'ML1', 8, 60); await page.mouse.click(x, y); await expect(page.getByText('联锁有效：KM1 与 KM2')).toBeVisible()
  await page.getByRole('button', { name: '原理图' }).click(); await page.screenshot(shot('mlock-schem'))
})
test('手工走线：拖动、折弯、恢复自动', async ({ page }) => {
  await sandbox(page); await install(page, 'contactor', 300, 340); await wire(page, 'PS1:L1', 'KM1:A1')
  const id = await game(page, 's.doc.wires[0].id'), path = () => game(page, 's.doc.wires[0].path'), d = () => page.locator(`[data-wire="${id}"] path`).nth(1).getAttribute('d')
  const b = await page.evaluate(id => { const p = document.querySelector(`[data-wire="${id}"] path`) as SVGPathElement, q = p.getPointAtLength(p.getTotalLength() / 2), m = p.getScreenCTM()!; return [q.x * m.a + m.e, q.y * m.d + m.f] }, id)
  await page.mouse.click(b[0], b[1]); await expect(page.getByText('导线 1')).toBeVisible(); const h = page.locator('[data-seg]').first(), r = (await h.boundingBox())!, before = await d()
  await drag(page, [r.x + r.width / 2, r.y + r.height / 2], [r.x + r.width / 2, r.y + r.height / 2 + 30]); expect((await path()).length).toBeGreaterThan(0); expect(await d()).not.toBe(before)
  const n = (await path()).length; await page.getByTestId('bend').click(); expect((await path()).length).toBe(n + 2); await page.screenshot(shot('wire-bend'))
  await page.keyboard.press('Control+z'); expect((await path()).length).toBe(n); await page.locator('[data-wire]').first().dispatchEvent('pointerdown'); await page.evaluate(id => (window as any).__game.setState({ sel: { kind: 'wire', id } }), id)
  await page.getByTestId('auto-route').click(); expect(await path()).toBeUndefined(); expect(await d()).toBe(before)
})
test('触摸屏多画面与梯形图剪贴板', async ({ page }) => {
  test.setTimeout(120000); const { referenceDoc } = await import('../../src/game/levels'), { LEVELS } = await import('./helpers'); await sandbox(page)
  await page.getByRole('button', { name: '保存与导入' }).click(); await page.locator('#json-text').fill(JSON.stringify(referenceDoc(LEVELS.find(l => l.id === 'free')!))); await page.getByRole('button', { name: '导入下方内容' }).click()
  const hmi = (k: string) => game(page, `s.doc.comps.find(c=>c.type==='hmi').hmi.${k}`)
  await page.getByTestId('hmi-tab').click(); await page.getByTestId('add-page').click(); await page.locator('#page-name').fill('参数'); await page.locator('[data-widget=num]').click(); await page.locator('#h-label').fill('第二页件数'); await page.locator('#h-a').fill('MW22'); await expect(page.getByTestId('hmi-status')).toContainText('没有翻页按钮能到“参数”')
  await page.locator('[data-page="0"]').click(); await page.locator('[data-widget=page]').click(); await page.locator('#h-to').selectOption('1'); await page.locator('#h-label').fill('参数页'); await expect(page.getByTestId('hmi-status')).not.toContainText('没有翻页按钮')
  await page.locator('#h-y').fill('420'); await page.locator('#h-x').fill('620'); await page.keyboard.press('Tab')
  await page.locator('.hmisvg [data-hmit=page]').click(); await page.evaluate(() => (document.activeElement as HTMLElement)?.blur()); await page.keyboard.press('Control+c'); await page.locator('[data-page="1"]').click(); await page.keyboard.press('Control+v'); await page.locator('#h-to').selectOption('0'); await page.locator('#h-label').fill('返回'); expect(await hmi('items.filter(i=>i.page===1).length')).toBe(2); await page.screenshot(shot('hmi-pages'))
  await on(page); await page.getByTestId('hmi-tab').click(); await page.getByTestId('hmi-mode-run').click(); const run = page.getByTestId('hmi-run'); await expect(run).toContainText('包装车间总控'); await run.locator('[data-hmit=page]').click(); await expect(run).toContainText('第二页件数'); await page.screenshot(shot('hmi-page2')); await run.locator('[data-hmit=page]').click(); await expect(run).toContainText('包装车间总控')
  await page.getByTestId('plc-tab').click(); const nets = () => game(page, "s.doc.comps.find(c=>c.type==='plc').program.networks.length"), n = await nets()
  await page.locator('[data-net="0"] header b').click(); await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); expect(await nets()).toBe(n + 1)
  await page.locator('[data-net="2"] [data-elem]').first().click(); await page.getByTestId('lad-cut').click(); await page.locator('[data-net="0"] header b').click(); await page.getByTestId('lad-paste').click(); await page.waitForTimeout(300); await page.screenshot(shot('plc-paste'))
})

test('触摸屏登录权限与弹出窗口', async ({ page }) => {
  test.setTimeout(120000); const { referenceDoc } = await import('../../src/game/levels'), { LEVELS } = await import('./helpers'); await sandbox(page)
  await page.getByRole('button', { name: '保存与导入' }).click(); await page.locator('#json-text').fill(JSON.stringify(referenceDoc(LEVELS.find(l => l.id === 'free')!))); await page.getByRole('button', { name: '导入下方内容' }).click()
  await page.getByTestId('hmi-tab').click(); await page.getByTestId('add-user').click(); await page.getByLabel('用户 1 权限').selectOption('2'); await page.getByLabel('用户 1 密码').fill('2580'); await page.screenshot(shot('hmi-users'))
  await page.getByTestId('add-page').click(); await page.locator('#page-name').fill('确认停机'); await page.getByTestId('page-pop').check()
  await page.locator('[data-widget=btn]').click(); await page.locator('#h-label').fill('确认'); await page.locator('#h-a').fill('M90.0'); await page.locator('#h-mode').selectOption('set'); await page.locator('#h-shut').check(); await page.screenshot(shot('hmi-popup-edit'))
  await page.locator('[data-page="0"]').click(); await page.locator('[data-widget=page]').click(); await page.locator('#h-to').selectOption('1'); await page.locator('#h-label').fill('停机窗口'); await page.locator('#h-lv').selectOption('2'); await page.locator('#h-x').fill('620'); await page.locator('#h-y').fill('420'); await page.keyboard.press('Tab')
  await on(page); await page.getByTestId('hmi-tab').click(); await page.getByTestId('hmi-mode-run').click(); const run = page.getByTestId('hmi-run'), dlg = page.getByRole('dialog', { name: '登录' })
  await run.locator('[data-hmit=page]').click(); await page.locator('#login-pin').fill('1'); await dlg.getByRole('button', { name: '登录' }).click(); await expect(dlg.getByRole('alert')).toBeVisible(); await page.screenshot(shot('hmi-login'))
  for (const k of '2580') await dlg.getByRole('button', { name: k, exact: true }).click(); await dlg.getByRole('button', { name: '登录' }).click(); await expect(dlg).toHaveCount(0)
  await run.locator('[data-hmit=page]').click(); await expect(run.locator('[data-pop]')).toBeVisible(); await page.screenshot(shot('hmi-popup'))
  await run.locator('[data-popclose]').click(); await expect(run.locator('[data-pop]')).toHaveCount(0); await run.locator('[data-hmit=page]').click(); await run.locator('[data-hmit=btn]', { hasText: '确认' }).click(); await expect(run.locator('[data-pop]')).toHaveCount(0)
  await expect.poll(() => game(page, "s.sim.st[s.doc.comps.find(c=>c.type==='plc').id].rt.bit('M90.0')")).toBe(true)
})
