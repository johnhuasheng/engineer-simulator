import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { LEVELS, referenceDoc } from '../../src/game/levels'
import { at, game, press } from '../e2e/helpers'

/** 在真正的桌面版里走一遍较新的功能，截图放在 test-results/desktop */
const OUT = 'test-results/desktop', errs: string[] = []
let app: ElectronApplication, page: Page
const shot = (n: string) => page.screenshot({ path: `${OUT}/${n}.png` })
const home = async () => { await page.getByRole('button', { name: '返回', exact: true }).click(); const b = page.getByRole('button', { name: '主菜单' }); if (await b.count()) await b.click(); await page.waitForSelector('[data-testid=start]') }
const level = async (id: string) => { await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click(); await page.waitForSelector('.canvas') }
const power = async (...q: [string, number][]) => { await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click(); for (const [id, x] of q) { const [u, v] = await at(page, id, x, 70); await page.mouse.click(u, v) } await page.waitForTimeout(500) }

test.describe.configure({ mode: 'default' })
test.beforeAll(async () => {
  mkdirSync(OUT, { recursive: true }); const env = { ...process.env } as Record<string, string>; delete env.ELECTRON_RUN_AS_NODE
  app = await _electron.launch({ args: ['.', '--user-data-dir=' + mkdtempSync(path.join(tmpdir(), 'engsim-')), '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows'], env })
  page = await app.firstWindow(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()) }); await page.waitForSelector('[data-testid=start]')
})
test.afterAll(async () => { await app.close() })

test('桌面版：边做边学、功能块、PID 自整定、PLC 联网、触摸屏权限与弹窗、厂房', async () => {
  test.setTimeout(240000)
  // 第一次玩，点“开始上班”直接进入引导
  await page.getByTestId('start').click(); await expect(page.getByTestId('coach')).toBeVisible(); await shot('边做边学'); await home()

  const docs = LEVELS.map(l => ['level:' + l.id, referenceDoc(l)])
  await page.evaluate(d => new Promise<void>(res => { const q = indexedDB.open('engineer-simulator', 1); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); for (const [k, v] of d) t.objectStore('kv').put(v, k as string); t.oncomplete = () => res() } }), docs as any)
  await page.evaluate(ids => (window as any).__game.setState((s: any) => ({ profile: { ...s.profile, levels: Object.fromEntries(ids.map(i => [i, { stars: 1, score: 60, time: 1 }])) } })), LEVELS.map(l => l.id))

  // 功能块：用示例块代替原来的程序，按一下按钮，延时后灯亮并保持
  await level('plclamp'); await page.getByTestId('plc-tab').click(); await page.getByTestId('add-example').click(); await page.locator('[data-block=main]').click()
  await page.evaluate(() => { const g = (window as any).__game, s = g.getState(), doc = structuredClone(s.doc), p = doc.comps.find((c: any) => c.type === 'plc').program; p.networks = [{ ...p.networks[0], logic: { ...p.networks[0].logic, items: [] }, outs: [] }]; s.sim.setDoc(doc); g.setState({ doc }) })
  const root = await game(page, "s.doc.comps.find(c=>c.type==='plc').program.networks[0].logic.id"); await page.locator(`[data-slot="0|${root}|0"]`).last().click({ force: true }); await page.locator('[data-insert="CALL"]').click()
  for (const [k, v] of [['启动', 'I0.0'], ['停止', 'M9.0'], ['延时', '600ms'], ['运行', 'Q0.0']]) await page.locator('#arg-' + k).fill(v)
  await expect(page.locator('.diag .error')).toHaveCount(0); await power(['QF1', 54], ['QF2', 20]); await press(page, 'SB1'); await expect.poll(() => game(page, 's.sim.st.HL1.lum'), { timeout: 15000 }).toBeGreaterThan(0.7)
  await page.getByTestId('plc-tab').click(); await page.locator('[data-block=电机启停]').click(); await expect(page.locator('[data-live=运行]')).toHaveText('TRUE'); await shot('功能块'); await home()

  // PID 自整定
  await level('pid'); await power(['QF1', 54], ['QF2', 20]); await press(page, 'SB1'); await expect.poll(() => game(page, 'Math.abs(s.sim.st.WS1.p-0.4)<0.02'), { timeout: 90000 }).toBe(true)
  await page.getByTestId('plc-tab').click(); await page.getByText('PID 1.5,4s', { exact: true }).first().click({ force: true }); await page.getByTestId('tune-go').click(); await expect(page.locator('[data-tune=ok]')).toBeVisible({ timeout: 90000 }); await shot('PID自整定'); await home()

  // 两台 PLC 联网：断开 PLC2 后风机停、报警灯亮
  await level('remote'); await power(['QF1', 54], ['QF2', 20], ['QF3', 20]); await press(page, 'SB1'); await expect.poll(() => game(page, 's.sim.st.M1.w'), { timeout: 20000 }).toBeGreaterThan(0.8); await shot('联网-运行')
  { const [u, v] = await at(page, 'QF3', 20, 70); await page.mouse.click(u, v) } await expect.poll(() => game(page, 's.sim.st.HL2.lum')).toBeGreaterThan(0.7); await shot('联网-中断'); await home()

  // 触摸屏：设用户、把画面改成弹窗、登录后打开
  await level('free'); await page.getByTestId('hmi-tab').click(); await page.getByTestId('add-user').click(); await page.getByLabel('用户 1 密码').fill('2580'); await page.getByTestId('add-page').click(); await page.locator('#page-name').fill('确认停机'); await page.getByTestId('page-pop').check()
  await page.locator('[data-page="0"]').click(); await page.locator('[data-widget=page]').click(); await page.locator('#h-to').selectOption('1'); await page.locator('#h-lv').selectOption('1'); await page.locator('#h-x').fill('620'); await page.locator('#h-y').fill('420'); await page.keyboard.press('Tab')
  await power(['QF1', 54], ['QF2', 20]); await page.getByTestId('hmi-tab').click(); await page.getByTestId('hmi-mode-run').click(); const run = page.getByTestId('hmi-run'), dlg = page.getByRole('dialog', { name: '登录' })
  await run.locator('[data-hmit=page]').click(); await page.locator('#login-pin').fill('2580'); await shot('触摸屏-登录'); await dlg.getByRole('button', { name: '登录' }).click(); await run.locator('[data-hmit=page]').click(); await expect(run.locator('[data-pop]')).toBeVisible(); await shot('触摸屏-弹窗'); await run.locator('[data-popclose]').click(); await expect(run.locator('[data-pop]')).toHaveCount(0); await home()

  // 厂房：第 3 关工位开着，走到别的工位后它继续运行；声音听不到，只确认合成时没有报错
  await page.getByRole('button', { name: /走进厂房/ }).click(); await page.getByLabel('前往工位').selectOption('2'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText(LEVELS[2].title, { timeout: 20000 }); await page.getByTestId('energize').click(); await page.waitForTimeout(500)
  { const b = (await page.locator('[data-door=SB2]').boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.up() } await expect.poll(() => game(page, 's.sim.st.M1.w'), { timeout: 15000 }).toBeGreaterThan(0.8)
  await page.getByLabel('前往工位').selectOption('3'); await expect(page.getByTestId('nearby').getByRole('heading')).toContainText(LEVELS[3].title, { timeout: 20000 }); await page.waitForTimeout(1500); await shot('厂房'); expect(errs).toEqual([])
})
