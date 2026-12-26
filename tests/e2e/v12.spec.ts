import { expect, test } from '@playwright/test'
import { parseLadder } from '../../src/engine/plc'
import { referenceDoc } from '../../src/game/levels'
import { makeComp } from '../../src/game/docs'
import { game, refWires, unlockAll, wire } from './helpers'
import { lv, shot } from './hmiHelpers'

test('设置：画质、帧率、显卡信息，重新打开后保留', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await page.goto('/'); await page.getByRole('button', { name: /^设置/ }).click()
  await expect(page.getByTestId('gpu')).not.toBeEmpty(); await page.locator('#quality').selectOption('low'); await page.locator('#show-fps').check()
  await expect(page.getByTestId('fps')).toContainText('1920×1080'); await page.screenshot(shot('settings'))
  await page.reload(); await expect(page.getByTestId('fps')).toContainText('帧/秒'); await page.waitForTimeout(1500); await page.screenshot(shot('menu-low'))
  const c = page.locator('canvas').first(); expect(await c.evaluate((q: HTMLCanvasElement) => q.width / q.clientWidth)).toBeCloseTo(0.75, 1)
  await page.getByRole('button', { name: /^设置/ }).click(); await expect(page.locator('#quality')).toHaveValue('low'); await page.locator('#show-fps').uncheck(); await expect(page.getByTestId('fps')).toHaveCount(0); expect(errs).toEqual([])
})
test('两台 PLC：切换编程对象，用鼠标插入 GET，数据传到本机', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  const d = referenceDoc(lv('plclamp')), a = d.comps.find(c => c.type === 'plc')!; a.program = parseLadder('点灯 | [MW40 == 77] = Q0.0')
  d.comps.push({ ...makeComp('PLC2', 'plc', 1, 900), program: parseLadder('发数 | !M200.0 [MOVE 77 MW30]') }); for (const t of ['L', 'N']) d.wires.push({ id: 'n' + t, a: a.id + ':' + t, b: 'PLC2:' + t, color: 'black', no: '' })
  await page.goto('/'); await page.getByRole('button', { name: /自由接线台/ }).click(); await page.getByRole('button', { name: '保存与导入' }).click(); await page.locator('#json-text').fill(JSON.stringify(d)); await page.getByRole('button', { name: '导入下方内容' }).click()
  await page.getByTestId('plc-tab').click(); await page.locator('#plc-pick').selectOption('PLC2'); await expect(page.locator('[data-op=MOVE]')).toBeVisible(); await page.locator('#plc-pick').selectOption(a.id); await expect(page.locator('[data-op=CMP]')).toBeVisible()
  await page.getByTestId('addnet').click(); await page.locator('[data-insert=NC]').click(); await page.locator('#p-a').fill('M200.0'); await page.locator('[data-insert=GET]').click()
  await page.locator('#p-peer').selectOption('PLC2'); await page.locator('#p-b').fill('MW30'); await page.locator('#p-c').fill('MW40'); await expect(page.getByText('没有发现问题。')).toBeVisible()
  await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click(); for (const q of ['QF1', 'QF2']) await page.evaluate(q => { (window as any).__game.getState().sim.st[q].on = true }, q)
  await expect.poll(() => game(page, 's.sim.st.HL1.lum')).toBeGreaterThan(0.7); await page.screenshot(shot('two-plc')); await page.getByTestId('plc-tab').click(); await page.waitForTimeout(300); await page.screenshot(shot('two-plc-get')); expect(errs).toEqual([])
})
test('从厂房进柜接线，接完马上返回厂房，进度不丢失', async ({ page }) => {
  test.setTimeout(90000); await unlockAll(page); await page.getByRole('button', { name: /走进厂房/ }).click(); await page.getByLabel('前往工位').selectOption('6'); await page.getByTestId('open-cabinet').click({ timeout: 30000 }); await page.waitForSelector('.canvas')
  const [a, b] = refWires('plclamp')[0], n = await game(page, 's.doc.wires.length'); await wire(page, a, b)
  await page.evaluate(() => [...document.querySelectorAll('button')].find(q => q.textContent === '返回')!.click()); await page.waitForTimeout(1500)
  const saved = await page.evaluate(() => new Promise<any>(res => { const q = indexedDB.open('engineer-simulator', 1); q.onsuccess = () => { const r = q.result.transaction('kv').objectStore('kv').get('level:plclamp'); r.onsuccess = () => res(r.result) } })); expect(saved.wires.length).toBe(n + 1)
})
test('没有三维显示功能时，仍能进入关卡接线', async ({ page }) => {
  const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await page.addInitScript(() => { const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: any[]) { return /webgl/.test(k) ? null : (f as any).call(this, k, ...a) } as any })
  await unlockAll(page); await expect(page.getByTestId('no3d')).toBeVisible(); await page.screenshot(shot('no3d'))
  await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator('[data-level="plclamp"]').click(); const [a, b] = refWires('plclamp')[0]; await wire(page, a, b); expect(errs).toEqual([])
})
