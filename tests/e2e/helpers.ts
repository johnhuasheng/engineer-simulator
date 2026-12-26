import { expect, type Page } from '@playwright/test'
import { LEVELS } from '../../src/game/levels'
import { orderDoc, ORDERS } from '../../src/game/orders'
export { LEVELS, ORDERS, orderDoc }

/** 全部通过真实鼠标事件操作，不直接改写游戏数据 */
export const game = (page: Page, f: string) => page.evaluate(`(()=>{const s=window.__game.getState();return (${f})})()`) as Promise<any>
export async function pin(page: Page, ref: string) {
  const [c, t] = ref.split(':')
  const b = await page.locator(`.canvas [data-comp="${c}"] [data-t="${t}"] [data-pin]`).first().boundingBox()
  if (!b) throw new Error('找不到端子 ' + ref)
  return [b.x + b.width / 2, b.y + b.height / 2] as const
}
export async function wire(page: Page, a: string, b: string, drag = false) {
  const n = await game(page, 's.doc.wires.length')
  const [x, y] = await pin(page, a), [u, v] = await pin(page, b)
  await page.mouse.move(x, y); await page.mouse.down()
  if (drag) { await page.mouse.move((x + u) / 2, (y + v) / 2, { steps: 4 }); await page.mouse.move(u, v); await page.mouse.up() }
  else { await page.mouse.up(); await page.mouse.move(u, v, { steps: 3 }); await page.mouse.down(); await page.mouse.up() }
  await expect.poll(() => game(page, 's.doc.wires.length'), { message: `${a} -> ${b}` }).toBeGreaterThan(n)
}
/** 从元件柜拖到柜内坐标（1400×888 图纸坐标） */
export async function install(page: Page, type: string, wx: number, wy: number) {
  await page.locator(`[data-lib="${type}"]`).scrollIntoViewIfNeeded(); const b = (await page.locator(`[data-lib="${type}"]`).boundingBox())!
  await page.mouse.move(b.x + 40, b.y + 25); await page.mouse.down()
  const [x, y] = await toScreen(page, wx, wy)
  await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up()
}
export async function toScreen(page: Page, wx: number, wy: number) {
  return page.evaluate(([wx, wy]) => { const el = document.querySelector('.canvas')!, r = el.getBoundingClientRect(), [x, y, w, h] = el.getAttribute('data-vb')!.split(',').map(Number); return [r.left + (wx - x) / w * r.width, r.top + (wy - y) / h * r.height] }, [wx, wy])
}
export async function at(page: Page, id: string, lx: number, ly: number) {
  const c = await game(page, `s.doc.comps.find(c=>c.id==='${id}')`)
  const { compY } = await import('../../src/library/geometry')
  return toScreen(page, c.x + lx, compY(c) + ly)
}
export async function press(page: Page, id: string, ms = 250, lx = 36, ly = 80) { const [x, y] = await at(page, id, lx, ly); await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up() }
export async function enter(page: Page, id: string) { await page.goto('/'); await page.getByRole('button', { name: /关卡任务/ }).click(); await page.locator(`[data-level="${id}"]`).click(); await page.waitForSelector('.canvas') }
export const refWires = (id: string) => LEVELS.find(l => l.id === id)!.reference.wires.split(/\s+/).map(w => w.split('-') as [string, string])
export async function unlockAll(page: Page) {
  await page.goto('/'); await page.waitForSelector('[data-testid=start]')
  await page.evaluate(ids => (window as any).__game.setState((s: any) => ({ profile: { ...s.profile, levels: Object.fromEntries(ids.map(i => [i, { stars: 1, score: 60, time: 1 }])) } })), LEVELS.map(l => l.id))
}
