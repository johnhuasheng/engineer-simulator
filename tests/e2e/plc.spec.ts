import { expect, test, type Page } from '@playwright/test'
import { COILS, parseLadder, type Elem, type Series } from '../../src/engine/plc'
import { at, game, LEVELS, press, refWires, unlockAll, wire } from './helpers'
const shot = (n: string) => ({ path: `tests/shots/${n}.png` })
const netOf = (page: Page, i: number) => game(page, `s.doc.comps.find(c=>c.type==='plc'&&c.id===(document.querySelector('#plc-pick')?.value??c.id)).program.networks[${i}]`)

async function params(page: Page, e: Elem) {
  if (e.op !== 'GET') await page.locator('#p-a').fill(e.a)
  if (/^(T|CT)/.test(e.op) || ['CMP', 'ADD'].includes(e.op)) await page.locator('#p-b').fill(e.b!)
  if (e.op === 'GET') { await page.locator('#p-peer').selectOption(e.a); await page.locator('#p-b').fill(e.b!); await page.locator('#p-c').fill(e.c!); return }
  if (e.op === 'CMP') await page.locator('#p-cmp').selectOption(e.cmp!)
  if (['CTU', 'CTD', 'ADD', 'MOVE'].includes(e.op)) await page.locator('#p-c').fill(e.c!)
}
/** 完全用鼠标键盘把参考程序敲进编辑器 */
async function fill(page: Page, net: number, src: Series, sid: string, start = 0) {
  let pos = start
  for (const it of src.items) {
    const put = async (e: Elem, i: number) => { await page.locator(`[data-slot="${net}|${sid}|${i}"]`).last().click({ force: true }); await page.locator(`[data-insert="${e.op}"]`).click(); await params(page, e) }
    if (it.t === 'E') { await put(it, pos++); continue }
    const first = it.items[0].items as Elem[]
    for (let k = 0; k < first.length; k++) await put(first[k], pos + k)
    if (first.length > 1) { const ids = (await find(page, net, sid)).items.slice(pos, pos + first.length).map((q: any) => q.id); await page.locator(`[data-elem="${ids[0]}"]`).click(); await page.keyboard.down('Shift'); await page.locator(`[data-elem="${ids[ids.length - 1]}"]`).click(); await page.keyboard.up('Shift') }
    for (const b of it.items.slice(1)) {
      await page.getByTestId('branch').click()
      const par = (await find(page, net, sid)).items[pos]; const nb = par.items[par.items.length - 1].id
      await fill(page, net, b, nb)
    }
    pos++
  }
}
async function find(page: Page, net: number, sid: string): Promise<any> { const n = await netOf(page, net); const f = (s: any): any => s.id === sid ? s : s.items.filter((q: any) => q.t === 'P').flatMap((q: any) => q.items).map(f).find(Boolean); return f(n.logic) }
async function program(page: Page, text: string) {
  const p = parseLadder(text)
  for (let i = 0; i < p.networks.length; i++) {
    if (i) await page.getByTestId('addnet').click()
    await page.getByLabel(`网络 ${i + 1} 注释`).fill(p.networks[i].comment)
    await fill(page, i, p.networks[i].logic, (await netOf(page, i)).logic.id)
    for (const o of p.networks[i].outs) { await page.locator(`[data-net="${i}"] header b`).click(); await page.locator(`[data-insert="${o.op}"]`).click(); await params(page, o) }
  }
}
const open = async (page: Page, id: string) => { await unlockAll(page); await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click(); for (const [a, b] of refWires(id)) await wire(page, a, b) }

for (const id of ['plclamp', 'three', 'sequence', 'cycle', 'traffic', 'carwash']) test('用鼠标接线并编程：' + id, async ({ page }) => {
  test.setTimeout(120000); const errs: string[] = []; page.on('pageerror', e => errs.push(e.message))
  await open(page, id); await page.screenshot(shot(id + '-panel'))
  await page.getByTestId('plc-tab').click()
  await program(page, LEVELS.find(l => l.id === id)!.reference.program!)
  await expect(page.getByText('没有发现问题。')).toBeVisible()
  await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click()
  for (const [q, x] of [['QF1', 54], ['QF2', 20]] as const) { const [u, v] = await at(page, q, x, 70); await page.mouse.click(u, v) }
  await page.waitForTimeout(300)
  if (id === 'carwash') { const [u, v] = await at(page, 'BG1', 55, 66); await page.mouse.click(u, v) } else await press(page, 'SB1')
  await page.getByTestId('plc-tab').click(); await page.waitForTimeout(1200); await expect(page.getByTestId('plc-status')).toContainText('运行中'); await page.screenshot(shot(id + '-plc'))
  if (id === 'cycle') { expect(await game(page, 's.sim.st.M1.w')).toBeGreaterThan(0.5); await expect.poll(() => game(page, 's.sim.st.M2.w'), { timeout: 20000 }).toBeGreaterThan(0.8); expect(await game(page, 's.sim.st.KM1.want')).toBe(false); await page.getByRole('button', { name: '控制柜' }).click(); await page.waitForTimeout(300); await page.screenshot(shot('cycle-running')) }
  if (id === 'sequence') await expect.poll(() => game(page, 's.sim.st.M3.w'), { timeout: 40000 }).toBeGreaterThan(0.8)
  if (id === 'traffic') { await expect.poll(() => game(page, "s.doc.comps.filter(c=>c.type==='lamp'&&s.sim.st[c.id].lum>0.7).length"), { timeout: 20000 }).toBe(2); await page.getByRole('button', { name: '控制柜' }).click(); await page.waitForTimeout(300); await page.screenshot(shot('traffic-running')) }
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true')
  expect(errs).toEqual([])
})

test('拖放指令、单步扫描、强制输入、监视表、程序存取、撤销', async ({ page }) => {
  await open(page, 'plclamp'); await page.getByTestId('plc-tab').click()
  const root = (await netOf(page, 0)).logic.id
  const b = (await page.locator('[data-insert=NO]').boundingBox())!, t = (await page.locator(`[data-slot="0|${root}|0"]`).boundingBox())!
  await page.mouse.move(b.x + 20, b.y + 15); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 5 }); await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 3 }); await page.mouse.up()
  await page.locator('#p-a').fill('I0.0'); await page.locator('[data-insert=COIL]').click(); await page.locator('#p-a').fill('Q0.0')
  await page.locator('#p-a').fill('Z9'); await expect(page.locator('.diag .error')).toHaveCount(1); await page.locator('#p-a').fill('Q0.0')
  await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click()
  for (const [q, x] of [['QF1', 54], ['QF2', 20]] as const) { const [u, v] = await at(page, q, x, 70); await page.mouse.click(u, v) }
  await page.getByTestId('plc-tab').click()
  await page.getByRole('button', { name: '停止', exact: true }).click(); await page.getByRole('button', { name: '变量与 I/O' }).click(); await page.locator('[data-force="I0.0"]').click()
  await page.waitForTimeout(200); expect(await game(page, 's.sim.st.PLC1.Q')).toBe(0)
  await page.getByTestId('step').click(); await expect.poll(() => game(page, 's.sim.st.PLC1.Q')).toBe(1)
  await expect.poll(() => game(page, 's.sim.st.HL1.lum')).toBeGreaterThan(0.7); await page.screenshot(shot('plc-vars'))
  await page.getByRole('button', { name: '监视表' }).click(); await page.locator('#watch-add').fill('Q0.0'); await page.getByRole('button', { name: '添加' }).click(); await expect(page.locator('[data-watch="Q0.0"]')).toHaveText('TRUE')
  await page.locator('#prog-name').fill('测试'); await page.getByRole('button', { name: '保存程序' }).click(); await expect(page.locator('#prog-load option')).toHaveCount(2)
  await page.locator('[data-op=NO]').click(); await page.keyboard.press('Delete'); expect((await netOf(page, 0)).logic.items.length).toBe(0)
  await page.keyboard.press('Control+z'); expect((await netOf(page, 0)).logic.items.length).toBe(1)
  await page.keyboard.press('Control+y'); await page.locator('#prog-load').selectOption('测试'); await expect.poll(async () => (await netOf(page, 0)).logic.items.length).toBe(1)
})

for (const id of ['remote', 'relaybelt']) test('两台 PLC 联网：鼠标接线，分别编程，验收：' + id, async ({ page }) => {
  test.setTimeout(150000); const errs: string[] = []; page.on('pageerror', e => errs.push(e.message)); const ref = LEVELS.find(l => l.id === id)!.reference
  await open(page, id); await page.screenshot(shot(id + '-panel')); await page.getByTestId('plc-tab').click()
  await page.locator('#plc-pick').selectOption('PLC1'); await program(page, ref.program!); await expect(page.getByText('没有发现问题。')).toBeVisible()
  await page.locator('#plc-pick').selectOption('PLC2'); await program(page, ref.programs!.PLC2.program); await expect(page.getByText('没有发现问题。')).toBeVisible()
  await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click()
  for (const [q, x] of [['QF1', 54], ['QF2', 20], ['QF3', 20]] as const) { const [u, v] = await at(page, q, x, 70); await page.mouse.click(u, v) }
  await page.waitForTimeout(400); await press(page, 'SB1'); await expect.poll(() => game(page, 's.sim.st.M1.w'), { timeout: 20000 }).toBeGreaterThan(0.8)
  await page.screenshot(shot(id + '-running')); await page.getByTestId('plc-tab').click(); await page.waitForTimeout(500); await page.screenshot(shot(id + '-plc')); await page.getByRole('button', { name: '控制柜' }).click()
  // 断开 PLC2 的断路器：通信中断，电动机停下
  { const [u, v] = await at(page, 'QF3', 20, 70); await page.mouse.click(u, v) } await expect.poll(() => game(page, 's.sim.st.KM1.want')).toBe(false)
  if (id === 'remote') { await expect.poll(() => game(page, 's.sim.st.HL2.lum')).toBeGreaterThan(0.7); await page.screenshot(shot('remote-lost')) }
  await page.getByTestId('submit').click(); await expect(page.getByTestId('report')).toHaveAttribute('data-pass', 'true', { timeout: 20000 }); await page.screenshot(shot(id + '-report')); expect(errs).toEqual([])
})
