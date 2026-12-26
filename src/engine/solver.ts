/**
 * 稀疏节点电压法求解器。
 * 所有阻抗都按纯电阻处理，因此电导矩阵为实数矩阵；交流实部、虚部与直流
 * 三组激励共用一次消元。每个节点有 1nS 对地泄漏，保证悬空节点可解。
 */
export interface NumBranch { a: number; b: number; g: number; re: number; im: number; dc: number }

export const GMIN = 1e-9

export function solveNodal(n: number, branches: NumBranch[]) {
  const rows: Map<number, number>[] = Array.from({ length: n }, () => new Map())
  const d = new Float64Array(n).fill(GMIN)
  const rhs = [new Float64Array(n), new Float64Array(n), new Float64Array(n)]
  for (const { a, b, g, re, im, dc } of branches) {
    if (g <= 0 || a === b) continue
    if (a >= 0) d[a] += g
    if (b >= 0) d[b] += g
    if (a >= 0 && b >= 0) {
      rows[a].set(b, (rows[a].get(b) ?? 0) - g)
      rows[b].set(a, (rows[b].get(a) ?? 0) - g)
    }
    const e = [re, im, dc]
    for (let k = 0; k < 3; k++) {
      if (!e[k]) continue
      if (a >= 0) rhs[k][a] += g * e[k]
      if (b >= 0) rhs[k][b] -= g * e[k]
    }
  }
  // 最小度消元
  const alive = new Uint8Array(n).fill(1)
  const order: number[] = []
  const saved: [number, number][][] = new Array(n)
  for (let step = 0; step < n; step++) {
    let k = -1, best = Infinity
    for (let i = 0; i < n; i++) if (alive[i] && rows[i].size < best) { best = rows[i].size; k = i; if (best <= 1) break }
    alive[k] = 0
    order.push(k)
    const nb = [...rows[k]]
    saved[k] = nb
    for (const [i, vi] of nb) {
      const f = vi / d[k]
      const ri = rows[i]
      ri.delete(k)
      d[i] -= f * vi
      for (const [j, vj] of nb) if (j !== i) ri.set(j, (ri.get(j) ?? 0) - f * vj)
      for (let s = 0; s < 3; s++) rhs[s][i] -= f * rhs[s][k]
    }
  }
  const x = [new Float64Array(n), new Float64Array(n), new Float64Array(n)]
  for (let q = n - 1; q >= 0; q--) {
    const k = order[q]
    for (let s = 0; s < 3; s++) {
      let v = rhs[s][k]
      for (const [j, vj] of saved[k]) v -= vj * x[s][j]
      x[s][k] = v / d[k]
    }
  }
  return { re: x[0], im: x[1], dc: x[2] }
}
