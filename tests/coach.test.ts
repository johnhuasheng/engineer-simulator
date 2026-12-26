import { describe, expect, it } from 'vitest'
import { coachStep, LESSONS, nextGap } from '../src/game/coach'
import { LEVELS, presetDoc, referenceDoc } from '../src/game/levels'
import { Sim } from '../src/engine/sim'

const UI = { from: null, placing: null, triple: false, lib: true, phone: false }
describe('边做边学', () => {
  for (const l of LESSONS) it(l.title + '：照着每一步做，能走到提交', () => {
    const doc = presetDoc(l), log: string[] = []; let sim = new Sim(doc), phase = 0, last = -1
    for (let i = 0; i < 80; i++) {
      const s = coachStep(l, doc, sim, UI, phase); log.push(s.text); expect(s.done, log.slice(-2).join(' / ')).toBeGreaterThanOrEqual(last); last = s.done; expect(s.done).toBeLessThan(s.total)
      if (s.next) { phase++; continue }
      if (s.ui === 'submit') { expect(s.done).toBe(s.total - 1); expect(phase).toBe(2); return }
      if (s.ui?.startsWith('part-')) { doc.comps.push(structuredClone(l.reference.comps.find(c => c.type === s.ui!.slice(5) && !doc.comps.some(q => q.id === c.id))!)); sim = new Sim(doc) }
      else if (s.terms.length === 2) { doc.wires.push({ id: 'w' + i, a: s.terms[0], b: s.terms[1], color: 'black', no: '' }); sim = new Sim(doc) }
      else if (s.ui === 'power') { sim.setPower(true); sim.run(0.5) }
      else if (/SB/.test(s.comp ?? '')) { sim.st[s.comp!].on = true; sim.run(0.4); sim.st[s.comp!].on = false; sim.run(3) }
      else { sim.st[s.comp!].on = !sim.st[s.comp!].on; sim.run(0.5) }
    }
    throw new Error('没有走完：' + log.slice(-3).join(' / '))
  })
  it('带电缺线时先让断电；引错端子时提示取消', () => {
    const l = LESSONS[0], doc = referenceDoc(l); doc.wires.pop(); const sim = new Sim(doc); sim.setPower(true); expect(coachStep(l, doc, sim, UI, 0).ui).toBe('power')
    sim.setPower(false); expect(coachStep(l, doc, sim, { ...UI, from: 'SA1:1' }, 0).text).toContain('取消')
  })
  it('换一种走线方式但已经连通，不会要求重接', () => {
    const l = LEVELS.find(q => q.id === 'latch')!, doc = referenceDoc(l), w = doc.wires.find(q => q.a === 'QF1:2' && q.b === 'FU1:1')!; w.a = 'KM1:L1'; expect(nextGap(l, doc).wire).toBeUndefined()
  })
})
