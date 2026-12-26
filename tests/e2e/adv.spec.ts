import { expect, test, type Page } from '@playwright/test'
import { at, game, install, press, refWires, unlockAll, wire } from './helpers'
import { load, lv, on, shot, tap, type, widget } from './hmiHelpers'

async function open(page: Page, id: string) { await unlockAll(page); await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click(); await page.waitForSelector('.canvas') }
async function build(page: Page, id: string) { await open(page, id); for (const [a, b] of refWires(id)) await wire(page, a, b); await load(page, id); await page.getByTestId('hmi-tab').click(); for (const i of lv(id).reference.hmi!.items.filter(q => q.t !== 'alarm')) await widget(page, i) }
const passed = async (page: Page) => { await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true', { timeout: 60000 }) }
const site = async (page: Page) => { await page.getByTestId('site-tab').click(); await page.waitForTimeout(1500) }

test('变频器调速：接线、升速、验收', async ({ page }) => {
  test.setTimeout(150000); await build(page, 'vfd'); await on(page); await press(page, 'SB2')
  await expect.poll(() => game(page, 's.sim.st.VF1.f'), { timeout: 40000 }).toBeCloseTo(0.9, 2); await page.screenshot(shot('vfd-panel'))
  await page.getByTestId('plc-tab').click(); await page.waitForTimeout(500); await page.screenshot(shot('vfd-plc')); await page.getByRole('button', { name: '原理图' }).click(); await page.screenshot(shot('vfd-schem')); await passed(page)
})
test('恒压供水：触摸屏改设定压力，验收', async ({ page }) => {
  test.setTimeout(300000); await build(page, 'pid'); await on(page); await press(page, 'SB1'); await site(page)
  await expect.poll(() => game(page, 'Math.abs(s.sim.st.WS1.p-0.4)<0.02'), { timeout: 90000 }).toBe(true); await type(page, '设定压力', '300')
  await expect.poll(() => game(page, 'Math.abs(s.sim.st.WS1.p-0.3)<0.02'), { timeout: 90000 }).toBe(true); await page.screenshot(shot('site-pid'))
  // 自整定：在线测出参数，采用后通过验收
  await page.getByTestId('plc-tab').click(); await page.getByText('PID 1.5,4s', { exact: true }).first().click({ force: true }); await page.screenshot(shot('pid-plc')); await page.getByTestId('tune-go').click(); await expect(page.locator('[data-tune=run]')).toBeVisible(); await page.waitForTimeout(2000); await page.screenshot(shot('pid-tune-run'))
  await expect(page.locator('[data-tune=ok]')).toBeVisible({ timeout: 90000 }); await page.locator('[data-use=PI]').click(); await expect(page.locator('[data-use=PI]')).toBeDisabled(); await expect(page.locator('#p-cmp')).not.toHaveValue('1.5,4s'); await page.screenshot(shot('pid-tune-ok'))
  await expect.poll(() => game(page, 'Math.abs(s.sim.st.WS1.p-0.3)<0.01'), { timeout: 60000 }).toBe(true); await passed(page)
})
test('多工位加工线：连续加工，验收', async ({ page }) => {
  test.setTimeout(180000); await build(page, 'line'); await on(page); await press(page, 'SB1'); await page.screenshot(shot('line-panel')); await site(page)
  await expect.poll(() => game(page, 's.sim.st.RT1.good + s.sim.st.RT1.bad'), { timeout: 120000 }).toBeGreaterThan(0); await page.screenshot(shot('site-line')); await passed(page)
})
test('自动化仓库：输入货位并入库，验收', async ({ page }) => {
  test.setTimeout(180000); await build(page, 'store'); await on(page); await page.screenshot(shot('store-panel')); await site(page); await type(page, '目标列', '2'); await type(page, '目标层', '2'); await tap(page, '入库')
  await expect.poll(() => game(page, 's.sim.st.SR1.x'), { timeout: 60000 }).toBeGreaterThan(1.2); await page.screenshot(shot('site-store'))
  await expect.poll(() => game(page, 's.sim.st.SR1.slots[1][1]'), { timeout: 60000 }).toBe(true); await passed(page)
})
test('综合故障：更换元件、紧固导线、改程序和画面', async ({ page }) => {
  test.setTimeout(120000); await open(page, 'mixed'); await page.getByTestId('hint').click(); await expect(page.locator('.hint')).toContainText('QF1')
  for (const [q, x, y] of [['QF1', 105, 46], ['ST1', 8, 90]] as const) { const [u, v] = await at(page, q, x, y); await page.mouse.click(u, v); await page.getByRole('button', { name: '更换新件' }).click(); expect(await game(page, `s.doc.comps.find(c=>c.id==='${q}').fault`)).toBeFalsy() }
  await page.screenshot(shot('mixed-panel'))
  const w = await game(page, "s.doc.wires.find(w=>w.fault).id"); await page.locator(`[data-wire="${w}"]`).first().dispatchEvent('pointerdown'); await page.evaluate(id => (window as any).__game.setState({ sel: { kind: 'wire', id } }), w); await page.getByRole('button', { name: '更换并紧固导线' }).click(); expect(await game(page, 's.doc.wires.some(w=>w.fault)')).toBe(false)
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'false'); await page.getByRole('button', { name: '返回修改' }).click()
  await load(page, 'mixed'); await page.getByTestId('hmi-tab').click(); await page.locator('.hmisvg [data-hmi]', { hasText: '白色件' }).click(); await page.locator('#h-a').fill('MW22'); await passed(page)
})
test('独立设计工厂：全部元件自己安装、接线、画面，验收', async ({ page }) => {
  test.setTimeout(240000); await open(page, 'free'); const r = lv('free').reference
  for (const c of r.comps) { const { GEO, zoneTop } = await import('../../src/library/geometry'); await install(page, c.type, c.x + GEO[c.type].w / 2, zoneTop(c.row) + 80); await expect.poll(() => game(page, `s.doc.comps.some(c=>c.id==='${c.id}')`), { message: c.id }).toBe(true); for (const k of ['coil', 'U']) if (c.props[k] && k in c.props) await page.locator('#prop-' + k).selectOption(String(c.props[k])) }
  for (const [a, b] of r.wires.split(/\s+/).filter(Boolean).map(w => /^([^-]+)-(.+)$/.exec(w)!.slice(1))) await wire(page, a, b)
  await load(page, 'free'); await page.getByTestId('hmi-tab').click(); for (const i of r.hmi!.items) await widget(page, i)
  await on(page); await page.screenshot(shot('free-panel')); await site(page); await tap(page, '启动'); await expect.poll(() => game(page, 's.sim.st.CV1.n'), { timeout: 90000 }).toBeGreaterThan(1); await page.screenshot(shot('site-free')); await passed(page); await page.screenshot(shot('free-report'))
})
test('制作关卡：从接线台制作、保存、试玩、导出', async ({ page }) => {
  test.setTimeout(120000); const { referenceDoc } = await import('../../src/game/levels'), d = referenceDoc(lv('latch')), a = d.comps.find(c => c.type === 'btnNO')!.id, b = d.comps.find(c => c.type === 'btnNC')!.id
  await page.goto('/'); await page.getByRole('button', { name: /自由接线台/ }).click(); await page.getByRole('button', { name: '保存与导入' }).click(); await page.locator('#json-text').fill(JSON.stringify(d)); await page.getByRole('button', { name: '导入下方内容' }).click()
  await page.getByTestId('build').click(); await page.locator('#cl-title').fill('我的自锁'); await page.locator('#cl-back').fill('练习用')
  const step = async (kind: string, id?: string, what?: string) => { await page.locator('#st-kind').selectOption(kind); if (id) await page.locator('#st-id').selectOption(id); if (what) await page.locator('#st-what').selectOption(what); await page.getByTestId('add-step').click() }
  await step('press', a); await step('wait'); await step('is', 'M1', '反转'); await page.getByTestId('save-level').click(); await expect(page.getByText('你自己的电路没有通过')).toBeVisible(); await page.screenshot(shot('builder'))
  await page.getByRole('button', { name: '删除第 3 步' }).click(); await step('is', 'M1', '正转'); await step('press', b); await step('wait'); await step('is', 'M1', '停止'); await page.getByTestId('save-level').click(); await expect(page.getByText('检查通过，关卡已保存')).toBeVisible()
  await page.locator('.builder').getByRole('button', { name: '关闭', exact: true }).click(); await page.getByRole('button', { name: '返回' }).click(); await page.reload(); await page.getByRole('button', { name: /关卡任务/ }).click(); await expect(page.getByText('第四章 高级自动化')).toBeVisible()
  const dl = page.waitForEvent('download'); await page.getByTestId('customs').getByRole('button', { name: '导出' }).click(); const file = await (await dl).path()
  await page.locator('[data-testid=customs] input[type=file]').setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer: (await import('node:fs')).readFileSync(file) }); await expect(page.locator('[data-custom]')).toHaveCount(2); await page.screenshot({ ...shot('levels-custom'), fullPage: true })
  await page.locator('[data-custom]').first().click(); await expect(page.locator('[data-lib=contactor]')).toBeVisible(); expect(await game(page, 's.doc.wires.length')).toBe(0); await page.screenshot(shot('custom-play'))
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'false')
})
test('自由接线台：每一种元件都能拖出并安装', async ({ page }) => {
  test.setTimeout(150000); const errs: string[] = []; page.on('pageerror', e => errs.push(e.message)); const { COMP_LIST } = await import('../../src/engine/catalog')
  await page.goto('/'); await page.getByRole('button', { name: /自由接线台/ }).click(); await page.waitForSelector('.canvas')
  for (const d of COMP_LIST) { await page.evaluate(() => (window as any).__game.getState().doc.comps.length && (window as any).__game.setState({ sel: null })); await install(page, d.type, d.mount === 'door' ? 1150 : 480, d.mount === 'field' ? 780 : 340); await expect.poll(() => game(page, `s.doc.comps.some(c=>c.type==='${d.type}'&&c.id!=='PS1')||'${d.type}'==='power3'`), { message: d.name }).toBe(true); await page.keyboard.press('Delete') }
  await page.screenshot(shot('sandbox-all')); expect(errs).toEqual([])
})
