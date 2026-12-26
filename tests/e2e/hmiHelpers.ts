import { expect, type Page } from '@playwright/test'
import type { HmiItem } from '../../src/engine/hmi'
import { parseLadder } from '../../src/engine/plc'
import { at, game, LEVELS } from './helpers'

export const shot = (n: string) => ({ path: `tests/shots/${n}.png` })
export const lv = (id: string) => LEVELS.find(l => l.id === id)!
/** 梯形图的键鼠录入已由 plc.spec 覆盖，这里直接装入参考程序，只验证触摸屏与现场 */
export async function load(page: Page, id: string) { const p = parseLadder(lv(id).reference.program!, { ...lv(id).symbols, ...lv(id).reference.symbols }); await page.evaluate(p => { const g = (window as any).__game, s = g.getState(), doc = { ...s.doc, comps: s.doc.comps.map((c: any) => c.type === 'plc' ? { ...c, program: p } : c) }; s.sim.setDoc(doc); g.setState({ doc }) }, p as any) }
export async function on(page: Page) { await page.getByRole('button', { name: '控制柜' }).click(); await page.getByTestId('power').click(); for (const [q, x] of [['QF1', 54], ['QF2', 20]] as const) { const [u, v] = await at(page, q, x, 70); await page.mouse.click(u, v) } await page.waitForTimeout(500) }
export const pt = async (page: Page, x: number, y: number) => { const b = (await page.locator('.hmisvg').first().boundingBox())!, k = Math.min(b.width / 800, b.height / 480); return [b.x + (b.width - 800 * k) / 2 + x * k, b.y + (b.height - 480 * k) / 2 + y * k] as const }
/** 从控件栏拖到屏幕，再逐项填属性 */
export async function widget(page: Page, i: HmiItem) {
  const b = (await page.locator(`[data-widget="${i.t}"]`).boundingBox())!, n = await game(page, "s.doc.comps.find(c=>c.type==='hmi').hmi?.items.length??0")
  await page.mouse.move(b.x + 20, b.y + 12); await page.mouse.down(); const [x, y] = await pt(page, i.x + i.w / 2, i.y + i.h / 2); await page.mouse.move(x, y, { steps: 5 }); await page.mouse.up()
  await expect.poll(() => game(page, "s.doc.comps.find(c=>c.type==='hmi').hmi?.items.length??0")).toBe(n + 1)
  await page.locator('#h-label').fill(i.label); if (i.a) await page.locator('#h-a').fill(i.a)
  if (i.t === 'btn') await page.locator('#h-mode').selectOption(i.mode!)
  if (i.min !== undefined) await page.locator('#h-min').fill(String(i.min)); if (i.max !== undefined) await page.locator('#h-max').fill(String(i.max))
  for (const k of ['w', 'h', 'x', 'y'] as const) await page.locator('#h-' + k).fill(String(i[k]))
}
export const tap = async (page: Page, label: string, ms = 200) => { const b = (await page.locator('[data-testid=hmi-run] [data-hmit=btn]', { hasText: label }).first().boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up() }
export async function type(page: Page, label: string, v: string) { await page.locator('[data-testid=hmi-run] [data-hmit=input]', { hasText: label }).first().click(); for (const k of v) await page.getByRole('button', { name: k, exact: true }).click(); await page.getByRole('button', { name: '确定' }).click() }
