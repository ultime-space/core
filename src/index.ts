/**
 * index.ts — core 公共入口
 * ---------------------------------------------------------------------------
 * 一个包、一棵树、一份快照：
 *   seed → buildCore → tree → exporters（CSS / JSON / DTCG）。
 * 语义表与组件层不在这个入口；core 只给档与生成参数。
 */

export * from './seed'
export * from './tree'
export * from './build'
export {
  GRADIENT_RULES,
  planGradient,
  sampleGradientContrast,
  GRADIENT_CONTRAST_SAMPLES,
  type GradientContrastInput,
  type GradientContrastPoint,
  type GradientContrastResult,
  type GradientInput,
  type GradientPlan,
  type GradientRules,
} from './model/color/gradient'
export {
  neutralAxisPath,
  solveAlphaInk,
  solveInk,
  solveLine,
  type AlphaInkEquivalent,
  type AxisInkInput,
  type AxisPath,
  type InkTarget,
} from './model/color/solve'
export { deriveNeutralAxis, TINT_CHROMA_MAX } from './model/color/axis'
export { deriveState, type StateOverlay } from './model/color/state'
export { STATE_ALPHA, STATE_INK, type StateStep } from './model/color/targets'
export type { LightColors, LightDepth, LightForm, LightSolveInput, LightSolveResult } from './model/light'
export * from './contracts'
export * from './exporters'
export * from './version'
