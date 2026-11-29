/**
 * 色轴：core 只承载原色值（色相 / 锚点明度 / 彩度系数 / tint 偏色），
 * 每族 10 档由派生函数生成——不手写 hex、不存常量轴、不把解出的值写回 seed。
 * 角色轴明度走 AXIS_L 曲线（浅侧小步、深侧大步，深端只轻收彩度）；
 * 中性轴在极点之间等 L*，文字墨 / 线 / 面值从它取。
 * tint 偏色是参数不是第二个函数：两侧同 hue、彩度沿包络、极点自动收。
 */

import { POLE_DARK_LSTAR } from './face'
import { clamp } from './math'
import { chromaMax, fromOklch } from './oklch'

/** 角色轴明度曲线（CIE L*）：浅侧小步、深侧大步，深端不压到近黑。 */
export const AXIS_L = [96, 91.5, 87, 82.5, 74.5, 66.5, 58.5, 47.5, 36.5, 26] as const

export const AXIS_STEPS = 10

/** tint 偏色彩度上限（两侧同 hue，极点沿包络自动收）。 */
export const TINT_CHROMA_MAX = 0.02

/** 角色彩度系数：彩度 = 色域上限 × 系数，深端不发黑优先。 */
export const AXIS_CHROMA_FACTOR = 0.8

/** 语义三色色相（OKLCH 整数）。 */
export const SEMANTIC_HUES = { danger: 29, warning: 74, success: 142 } as const

/** CIE L* → OKLab tone（0–100）。 */
export const okL = (lstar: number): number => ((lstar + 16) / 116) * 100

/** 彩度包络：中段到顶、深端只收到 0.75，避免深档发黑。 */
export function chromaEnvelope(t: number): number {
  const rise = Math.min(1, t / 0.5)
  const tail = 1 - 0.25 * Math.max(0, (t - 0.8) / 0.2)
  return 0.45 + 0.5 * rise * tail
}

/** 一条角色轴：明度按 AXIS_L 曲线，彩度 = 色域上限 × 系数 × 包络。 */
export function deriveAxis({ hue, chromaFactor }: { hue: number; chromaFactor: number }): string[] {
  return AXIS_L.map((lstar, i) => {
    const tone = okL(lstar)
    const max = chromaMax(tone, hue)
    const chroma = Math.min(max * chromaFactor * chromaEnvelope(i / (AXIS_STEPS - 1)), max)
    return fromOklch(tone, chroma, hue)
  })
}

/** 中性轴：极点之间等 L*，tint 为可选偏色。 */
export function deriveNeutralAxis(tint: { tintHue?: number | null; tintChroma?: number } = {}): string[] {
  const top = AXIS_L[0]
  const bottom = POLE_DARK_LSTAR
  const hue = tint.tintHue ?? 0
  const chroma = clamp(tint.tintChroma ?? 0, 0, TINT_CHROMA_MAX)
  return Array.from({ length: AXIS_STEPS }, (_, i) => {
    const t = i / (AXIS_STEPS - 1)
    const lstar = top - (top - bottom) * t
    const tone = okL(lstar)
    const c = chroma > 0 ? Math.min(chroma * chromaEnvelope(t), chromaMax(tone, hue)) : 0
    return fromOklch(tone, c, hue)
  })
}

export type AxisRole = 'accent' | 'default' | 'success' | 'warning' | 'danger'

/** 五角色轴：accent 由原色驱动、default = 中性轴（带 tint）、语义三色用固定整数色相。 */
export function deriveRoleAxes({
  accentHue,
  accentChromaFactor = AXIS_CHROMA_FACTOR,
  tint = {},
}: {
  accentHue: number
  accentChromaFactor?: number
  tint?: { tintHue?: number | null; tintChroma?: number }
}): Record<AxisRole, string[]> {
  return {
    accent: deriveAxis({ hue: accentHue, chromaFactor: accentChromaFactor }),
    default: deriveNeutralAxis(tint),
    success: deriveAxis({ hue: SEMANTIC_HUES.success, chromaFactor: AXIS_CHROMA_FACTOR }),
    warning: deriveAxis({ hue: SEMANTIC_HUES.warning, chromaFactor: AXIS_CHROMA_FACTOR }),
    danger: deriveAxis({ hue: SEMANTIC_HUES.danger, chromaFactor: AXIS_CHROMA_FACTOR }),
  }
}
