import { expect, test } from '@playwright/test'
import { at, game, orderDoc, ORDERS, pin, unlockAll } from './helpers'
const shot = (n: string) => ({ path: `tests/shots/${n}.png` })
const home = '主菜单'

test('采购、工具、技能、成就、临时报修、库存换件与结算', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await unlockAll(page)
  await page.evaluate(() => (window as any).__game.setState((s: any) => ({ profile: { ...s.profile, coin: 3000, exp: 1000 } })))
  await page.getByRole('button', { name: /采购与工具/ }).click()
  await page.locator('[data-buy="fuse"]').click(); await page.locator('[data-tool="clamp"]').click(); await page.locator('[data-tool="logger"]').click()
  await expect(page.locator('[data-stock="fuse"]')).toHaveText('1'); expect(await game(page, 's.profile.coin')).toBe(3000 - 12 - 700 - 450)
  await page.screenshot(shot('shop')); await page.getByRole('button', { name: home }).click()
  await page.getByRole('button', { name: /职业履历/ }).click(); await page.getByRole('button', { name: '技能', exact: true }).click()
  const pts = Number(await page.getByTestId('points').textContent()); await page.locator('[data-skill="talk"]').click(); await expect(page.getByTestId('points')).toHaveText(String(pts - 1)); await page.screenshot(shot('skills'))
  await page.getByRole('button', { name: '成就', exact: true }).click(); await page.screenshot(shot('achievements'))
  await page.getByRole('button', { name: home }).click(); await page.getByRole('button', { name: /维修订单/ }).click()
  await expect(page.locator('[data-testid=board] [data-order]')).toHaveCount(3, { timeout: 60000 }); await page.screenshot(shot('orders'))
  await page.locator('[data-order="f-fuse"]').click(); await page.waitForSelector('.canvas')
  const [x, y] = await at(page, 'FU1', 6, 60); await page.mouse.click(x, y)
  await page.getByRole('button', { name: /更换新件（库存 1）/ }).click(); expect(await game(page, 's.profile.stock.fuse')).toBe(0); expect(await game(page, 's.stats.bill')).toBe(0)
  // 再换一次没有库存，临时调货并计入账单
  await page.getByRole('button', { name: /临时调货更换 ¥16/ }).click(); expect(await game(page, 's.stats.bill')).toBe(16)
  await page.getByTestId('meter').click(); await page.locator('[data-mode="OHM"]').click({ force: true })
  for (const r of ['FU1:1', 'FU1:2']) { const [u, v] = await pin(page, r); await page.mouse.click(u, v) }
  await expect(page.locator('.past li')).toHaveCount(1)
  const coin = await game(page, 's.profile.coin'); await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true'); await expect(page.getByText(/客户评价 \d 星/)).toBeVisible(); await page.screenshot(shot('settle'))
  expect(await game(page, 's.profile.coin')).toBe(coin + await game(page, 's.report.reward.coin') - 16)
  await page.getByRole('button', { name: '返回列表' }).click(); await page.getByRole('button', { name: home }).click(); await page.getByRole('button', { name: /职业履历/ }).click(); await page.getByRole('button', { name: '结算', exact: true }).click(); await expect(page.getByText(/维修 一号排风机/)).toBeVisible()
  await page.waitForTimeout(600); await page.reload(); await page.waitForSelector('[data-testid=start]'); expect(await game(page, 's.profile.log.length')).toBe(1); expect(errs).toEqual([])
})

test('厂房：行走、靠近工位、合闸运行、进柜接线再返回、维修', async ({ page }) => {
  test.setTimeout(180000)
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await unlockAll(page)
  // 预先放入一份玩家完成的自锁接线
  const done = orderDoc({ ...ORDERS[0], apply: () => {} })
  await page.evaluate(d => new Promise<void>(res => { const q = indexedDB.open('engineer-simulator', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(d, 'level:latch'); t.oncomplete = () => res() } }), done as any)
  await page.getByRole('button', { name: /走进厂房/ }).click(); await page.waitForTimeout(2500); await page.screenshot(shot('factory-entry'))
  await page.keyboard.down('KeyW'); await expect(page.getByTestId('nearby')).toBeVisible({ timeout: 30000 }); await page.keyboard.up('KeyW')
  await expect(page.getByTestId('nearby').getByRole('heading')).toContainText('接触器自锁'); await expect(page.getByTestId('nearby')).toContainText('报修')
  await page.getByTestId('energize').click()
  const b = (await page.locator('[data-door="SB2"]').boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height * .5); await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up()
  await expect(page.getByTestId('nearby')).toContainText(/正转 1[0-4]\d\d r/, { timeout: 40000 }); await page.screenshot(shot('factory-latch'))
  // 走到隔壁，自锁工位继续运行；回来时不需要重新合闸
  await page.getByLabel('前往工位').selectOption('3'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText('两地启停', { timeout: 20000 }); await expect(page.getByTestId('stop-floor')).toContainText('1 个')
  await page.waitForTimeout(1500); await page.keyboard.down('KeyQ'); await page.waitForTimeout(500); await page.keyboard.up('KeyQ'); await page.waitForTimeout(800); await page.screenshot(shot('factory-running'))
  await page.getByLabel('前往工位').selectOption('2'); await expect(page.getByTestId('nearby')).toContainText(/正转 1[0-4]\d\d r/, { timeout: 20000 }); await expect(page.getByTestId('stop-floor')).toHaveCount(0)
  await page.getByLabel('前往工位').selectOption('3'); await page.getByTestId('stop-floor').click({ timeout: 20000 }); await page.getByLabel('前往工位').selectOption('2'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText('接触器自锁', { timeout: 20000 }); await expect(page.getByTestId('nearby')).toContainText(/停|静止/, { timeout: 20000 }); await expect(page.getByTestId('energize')).toContainText('合闸送电', { timeout: 20000 })
  await page.getByTestId('open-cabinet').click(); await page.waitForSelector('.canvas'); expect(await game(page, 's.level.id')).toBe('latch'); expect(await game(page, 's.doc.wires.length')).toBe(done.wires.length)
  await page.getByRole('button', { name: '返回' }).click(); await expect(page.getByTestId('nearby')).toBeVisible({ timeout: 20000 })
  await page.getByLabel('前往工位').selectOption('14'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText('机械手', { timeout: 20000 }); await page.waitForTimeout(1500); await page.screenshot(shot('factory-arm'))
  await page.getByLabel('前往工位').selectOption('17'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText('电梯', { timeout: 20000 }); await page.waitForTimeout(1500); await page.screenshot(shot('factory-lift'))
  await page.getByLabel('前往工位').selectOption('2'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText('自锁', { timeout: 20000 })
  
  // 有随机报修时列表本来就展开，再点会收起
  const fuse = page.getByTestId('nearby').locator('[data-order="f-fuse"]')
  await expect(async () => { if (!await fuse.isVisible()) await page.getByText(/报修 \d+ 张/).click(); await expect(fuse).toBeVisible({ timeout: 500 }) }).toPass({ timeout: 10000 }); await fuse.click(); await page.waitForSelector('.canvas'); expect(await game(page, 's.mode')).toBe('order'); await page.getByRole('button', { name: '返回' }).click(); await expect(page.getByTestId('floor')).toBeVisible()
  expect(errs).toEqual([])
})
