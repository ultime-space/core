/**
 * 感知反解：文字墨 / 线的规范值 = 中性轴上实色——沿轴路径按 8-bit 格扫描，
 * 取「不小于目标的第一格」（ceiling，靠近声明底的一侧）。
 * 双锁内建：感知目标（APCA Lc）与 WCAG 门槛都满足才算到位；
 * 等价 alpha 配方（模式墨 + α）是同一解算的另一种载体，由消费方按需换算。
 * 只在中性轴上反解，不存解出的 hex 常量表。
 */

import { calcAPCA } from 'apca-w3'
import { chromaEnvelope, okL, AXIS_L, TINT_CHROMA_MAX } from './axis'
import { POLE_DARK_LSTAR } from './face'
import { clamp, contrast } from './math'
import { chromaMax, fromOklch } from './oklch'

/** APCA Lc（取绝对值：目标按量级比较，方向由声明底与候选的明度关系决定）。 */
export const apcaLc = (text: string, bg: string): number => Math.abs(calcAPCA(text, bg))

/** 轴路径：明度域（CIE L*）+ 取值函数；求解沿它扫描 8-bit 格。 */
export interface AxisPath {
  top: number
  bottom: number
  at: (lstar: number) => string
}

/** 中性轴路径：极点之间等 L*，tint 偏色沿包络。 */
export function neutralAxisPath(tint: { tintHue?: number | null; tintChroma?: number } = {}): AxisPath {
  const top = AXIS_L[0]
  const bottom = POLE_DARK_LSTAR
  const hue = tint.tintHue ?? 0
  const chroma = clamp(tint.tintChroma ?? 0, 0, TINT_CHROMA_MAX)
  return {
    top,
    bottom,
    at: (lstar) => {
      const t = (top - lstar) / (top - bottom)
      const c = chroma > 0 ? Math.min(chroma * chromaEnvelope(t), chromaMax(okL(lstar), hue)) : 0
      return fromOklch(okL(lstar), c, hue)
    },
  }
}

/** 一个感知档位：APCA Lc 目标（纯比值档传 null）+ WCAG 双锁 + 复核门槛。 */
export interface InkTarget {
  lc: number | null
  wcag: number
  /** 复核门槛（其余声明面只要求它）。缺省 = wcag。 */
  floor?: number
}

const CIE_LSTAR_MIN_Y = 216 / 24389
const lstarOf = (y: number): number => (y > CIE_LSTAR_MIN_Y ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27)

const relLumChannel = (c: number): number => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

const lstarOfHex = (hex: string): number => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16))
  const y = 0.2126 * relLumChannel(r) + 0.7152 * relLumChannel(g) + 0.0722 * relLumChannel(b)
  return lstarOf(y)
}

const meets = (
  candidate: string,
  face: string,
  target: InkTarget,
  verify: Array<{ face: string; wcag: number }>,
): boolean => {
  if (contrast(candidate, face) < target.wcag) return false
  if (target.lc == null) return verify.every((item) => contrast(candidate, item.face) >= item.wcag)
  if (apcaLc(candidate, face) < target.lc) return false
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
  const faceLstar = clamp(lstarOfHex(face), path.bottom, path.top)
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
 */
export function solveFill({
  hue,
  chromaRatio,
  onSide,
  onColor,
  target,
  preferredTone = null,
  verify = [],
}: {
  hue: number
  chromaRatio: number
  onSide: 'light' | 'dark'
  onColor: string
  target: number
  preferredTone?: number | null
  verify?: Array<{ face: string; wcag: number }>
}): { tone: number; hex: string; solved: boolean } {
  const light = onSide === 'light'
  const dir = light ? -1 : 1
  const start = light ? 100 : 0
  const at = (tone: number) => fromOklch(tone, Math.min(chromaRatio * chromaMax(tone, hue), chromaMax(tone, hue)), hue)
  const feasible = (tone: number): boolean =>
    contrast(onColor, at(tone)) >= target && verify.every((item) => contrast(at(tone), item.face) >= item.wcag)
  let limit: number | null = null
  for (let i = 0; i <= 200; i++) {
    const tone = start + dir * i * 0.5
    if (feasible(tone)) {
      limit = tone
      break
    }
  }
  if (limit == null) return { tone: light ? 0 : 100, hex: at(light ? 0 : 100), solved: false }
  if (preferredTone == null) return { tone: limit, hex: at(limit), solved: true }
  const tone = light ? Math.min(preferredTone, limit) : Math.max(preferredTone, limit)
  return { tone, hex: at(tone), solved: true }
}
