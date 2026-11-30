/**
 * 状态叠墨：材料 + 统一 alpha + 按底选墨。
 * 官方产物按同侧统一（浅色黑墨 / 深色白墨）；下游遇到深浅混合的底时用 deriveState 按底选墨，
 * 与文字「按底选色」同一规则：底的实际 CIE L* ≥ 50 用黑墨，否则白墨。
 */

import { composite, lstar } from './math'
import { STATE_ALPHA, STATE_INK, type StateStep } from './targets'

export interface StateOverlay {
  /** 选中的墨色（#000000 / #FFFFFF）。 */
  ink: string
  /** 该状态的统一 alpha。 */
  alpha: number
  /** 实色读数：墨叠底后的合成结果。 */
  solid: string
  /** 下游可直接写的 CSS 叠墨配方。 */
  mix: string
}

/** 按底选墨：与文字同规则，只由底的实际明度决定。 */
export function deriveState(base: string, state: StateStep): StateOverlay {
  const ink = lstar(base) >= 50 ? STATE_INK.dark : STATE_INK.light
  const alpha = STATE_ALPHA[state]
  return {
    ink,
    alpha,
    solid: composite(ink, alpha, base),
    mix: `color-mix(in oklab, ${ink} ${+(alpha * 100).toFixed(2)}%, transparent)`,
  }
}
