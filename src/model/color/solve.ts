/**
 * 感知反解：文字墨 / 线的规范值 = 中性轴上实色——沿轴路径按 8-bit 格扫描，
 * 取「不小于目标的第一格」（ceiling，靠近声明底的一侧）。
 * 官方只保留 WCAG 2.x：target 是设计目标，gate 是复核面门槛；
 * 等价 alpha 配方（模式墨 + α）是同一解算的另一种载体，由消费方按需换算。
 * 只在中性轴上反解，不存解出的 hex 常量表。
 */

import { okL, AXIS_L } from './axis'
import { POLE_DARK_LSTAR } from './face'
import { clamp, contrast, lstar } from './math'
import { chromaMax, oklchToHex } from './oklch'
import type { ContrastTarget } from './targets'

/** 轴路径：明度域（CIE L*）+ 取值函数；求解沿它扫描 8-bit 格。 */
export interface AxisPath {
  top: number
  bottom: number
  at: (lstar: number) => string
}

/** 中性轴路径：极点之间等 L*，官方无偏色；tint 轴由下游 `deriveNeutralAxis` 自行派生。 */
export function neutralAxisPath(): AxisPath {
  const top = AXIS_L[0]
  const bottom = POLE_DARK_LSTAR
  return {
    top,
    bottom,
    at: (lstar) => oklchToHex(okL(lstar), 0, 0),
  }
}

/** 一个目标档：WCAG 设计目标 + 复核门槛（缺省 gate = target）。 */
export type InkTarget = ContrastTarget

const meets = (
  candidate: string,
  face: string,
  target: InkTarget,
  verify: Array<{ face: string; wcag: number }>,
): boolean => {
  if (contrast(candidate, face) < target.target) return false
  return verify.every((item) => contrast(candidate, item.face) >= item.wcag)
}

export interface AxisInkInput {
  face: string
  target: InkTarget
  path: AxisPath
  /** `'dark'`：从声明底向黑极走（浅色模式墨 / 深色描边）；`'light'`：向白极走（深色模式墨）。 */
  dir: 'dark' | 'light'
  /** 复核面：按实际面栈取的极值面，候选在它们上也要过门槛。 */
  verify?: Array<{ face: string; wcag: number }>
  /** 轴域内无解时取轴端值（不抛错），由报告如实标注。 */
  bestEffort?: boolean
}

/** 沿轴路径向墨极扫描 8-bit 格，取第一个同时满足 Lc 与 WCAG 的值。起点夹在轴明度域内。 */
export function solveInk({ face, target, path, dir, verify = [], bestEffort = false }: AxisInkInput): string {
  const faceLstar = clamp(lstar(face), path.bottom, path.top)
  const step = (path.top - path.bottom) / 255
  const delta = dir === 'dark' ? -step : step
  const end = dir === 'dark' ? path.bottom : path.top
  let previous = ''
  for (let lstar = faceLstar; dir === 'dark' ? lstar >= end : lstar <= end; lstar += delta) {
    const candidate = path.at(lstar)
    if (candidate === previous) continue
    if (meets(candidate, face, target, verify)) return candidate
    previous = candidate
  }
  const pole = path.at(end)
  if (pole !== previous && meets(pole, face, target, verify)) return pole
  if (bestEffort) return pole
  throw new Error(`轴上不可达：目标 ${JSON.stringify(target)} 在声明底 ${face} 上无解（dir ${dir}）`)
}

/** 线：同一反解机制，锚定面与档位由调用方给。 */
export const solveLine = solveInk

/**
 * 实心填充：按配对前景目标反解 tone（方向随模式），色相 / 彩度系数保持；
 * `preferredTone` 是锚点，可行域内取离锚点最近的值；`verify` 的约束随扫描一起满足。
 * 0.5 步长与首解即停是结果契约；自定义 verify 不保证单调，不能改用二分而不改结果。
 */
export function solveFill({
  hue,
  chromaRatio,
  chromaAt,
  onSide,
  onColor,
  target,
  preferredTone = null,
  verify = [],
}: {
  hue: number
  chromaRatio: number
  /** 按 tone 取包络后的比例；省略时用固定 chromaRatio。 */
  chromaAt?: (tone: number) => number
  onSide: 'light' | 'dark'
  onColor: string
  target: number
  preferredTone?: number | null
  verify?: Array<{ face: string; wcag: number }>
}): { tone: number; hex: string; solved: boolean } {
  const light = onSide === 'light'
  const dir = light ? -1 : 1
  const start = light ? 100 : 0
  const at = (tone: number): string => {
    const ratio = clamp(chromaAt ? chromaAt(tone) : chromaRatio, 0, 1)
    const max = chromaMax(tone, hue)
    return oklchToHex(tone, Math.min(ratio * max, max), hue)
  }
  /* 同一个 tone 的换算结果在约束复核与最终返回里会用到多次，只算一次。 */
  const feasible = (hex: string): boolean =>
    contrast(onColor, hex) >= target && verify.every((item) => contrast(hex, item.face) >= item.wcag)
  let limit: number | null = null
  let limitHex = ''
  for (let i = 0; i <= 200; i++) {
    const tone = start + dir * i * 0.5
    const hex = at(tone)
    if (feasible(hex)) {
      limit = tone
      limitHex = hex
      break
    }
  }
  if (limit == null) {
    const pole = light ? 0 : 100
    return { tone: pole, hex: at(pole), solved: false }
  }
  if (preferredTone == null) return { tone: limit, hex: limitHex, solved: true }
  const preferred = light ? Math.min(preferredTone, limit) : Math.max(preferredTone, limit)
  /* 锚点只在可行域内取；不可达时退回边界，不输出未复核的值。 */
  const preferredHex = at(preferred)
  if (feasible(preferredHex)) return { tone: preferred, hex: preferredHex, solved: true }
  return { tone: limit, hex: limitHex, solved: true }
}
