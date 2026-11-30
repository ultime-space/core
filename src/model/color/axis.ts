/**
 * 色轴：core 只承载原色值（色相 / 锚点明度 / 彩度系数 / tint 偏色），
 * 每族 10 档由派生函数生成——不手写 hex、不存常量轴、不把解出的值写回 seed。
 * 角色轴明度走 AXIS_L 曲线（浅侧小步、深侧大步，深端只轻收彩度）；
 * 中性轴在极点之间等 L*，文字墨 / 线 / 面值从它取。
 * tint 偏色是参数不是第二个函数：两侧同 hue、彩度沿包络、极点自动收。
 */

import { DEFAULT_SEED, type ColorSeed } from '../../seed'
import { POLE_DARK_LSTAR } from './face'
import { clamp, lstar } from './math'
import { chromaEnvelope, chromaMax, fromOklch, oklchToHex } from './oklch'

/** 角色轴明度曲线（CIE L*）：浅侧小步、深侧大步，深端不压到近黑。 */
export const AXIS_L = [96, 91.5, 87, 82.5, 74.5, 66.5, 58.5, 47.5, 36.5, 26] as const

export const AXIS_STEPS = 10

/** tint 偏色彩度上限（两侧同 hue，极点沿包络自动收）。 */
export const TINT_CHROMA_MAX = 0.02

/** 角色彩度系数：彩度 = 色域上限 × 系数，深端不发黑优先。 */
export const AXIS_CHROMA_FACTOR = 0.8

/** CIE L* → OKLab tone（0–100）；对中性色精确。 */
export const okL = (lstar: number): number => ((lstar + 16) / 116) * 100

/**
 * 在给定色相 / 彩度系数下，求使实际 CIE L* = target 的 OKLCH tone。
 * 中性色走精确映射；彩色按实际相对亮度二分（OKLCH L 与 CIE L* 不等价）。
 */
export function toneForLstar(target: number, hue: number, chromaRatio: number): number {
  const goal = clamp(target, 0, 100)
  if (chromaRatio <= 0) return okL(goal)
  const at = (tone: number) => {
    const max = chromaMax(tone, hue)
    return oklchToHex(tone, Math.min(chromaRatio * max, max), hue)
  }
  let lo = 0
  let hi = 100
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (lstar(at(mid)) < goal) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** 语义族色相：seed 是唯一真源，缺省时回落到默认 seed。 */
function semanticHue(semantics: ColorSeed['semantics'], name: 'danger' | 'warning' | 'success'): number {
  const value = semantics[name] ?? DEFAULT_SEED.color.semantics[name]
  return typeof value === 'number' ? value : value.hue
}

/** 一条角色轴：明度按 AXIS_L 曲线（实际 CIE L*），彩度 = 色域上限 × 系数 × 包络。 */
export function deriveAxis({ hue, chromaFactor }: { hue: number; chromaFactor: number }): string[] {
  return AXIS_L.map((target, i) => {
    const ratio = chromaFactor * chromaEnvelope(i / (AXIS_STEPS - 1))
    const tone = toneForLstar(target, hue, ratio)
    const max = chromaMax(tone, hue)
    return oklchToHex(tone, Math.min(ratio * max, max), hue)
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
    const target = top - (top - bottom) * t
    const tone = okL(target)
    const c = chroma > 0 ? Math.min(chroma * chromaEnvelope(t), chromaMax(tone, hue)) : 0
    return fromOklch(tone, c, hue)
  })
}

export type AxisRole = 'accent' | 'default' | 'success' | 'warning' | 'danger'

/** 五角色轴：accent 由原色驱动、default = 官方中性轴（无偏色）、语义三色取 seed 色相。 */
export function deriveRoleAxes({
  accentHue,
  accentChromaFactor = AXIS_CHROMA_FACTOR,
  semantics = DEFAULT_SEED.color.semantics,
}: {
  accentHue: number
  accentChromaFactor?: number
  semantics?: ColorSeed['semantics']
}): Record<AxisRole, string[]> {
  return {
    accent: deriveAxis({ hue: accentHue, chromaFactor: accentChromaFactor }),
    default: deriveNeutralAxis(),
    success: deriveAxis({ hue: semanticHue(semantics, 'success'), chromaFactor: AXIS_CHROMA_FACTOR }),
    warning: deriveAxis({ hue: semanticHue(semantics, 'warning'), chromaFactor: AXIS_CHROMA_FACTOR }),
    danger: deriveAxis({ hue: semanticHue(semantics, 'danger'), chromaFactor: AXIS_CHROMA_FACTOR }),
  }
}
