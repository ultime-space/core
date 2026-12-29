/**
 * `@ultime/core/utils` 的对比度导出面。
 * 实现唯一真源在 `model/color`（math / gradient）；这里只 re-export，
 * 供下游在构建外复用与内核审计同一份的对比计算。
 */

export { CONTRAST, composite, contrast, lstar, relLum } from '../model/color/math'
export { sampleGradientContrast, GRADIENT_CONTRAST_SAMPLES } from '../model/color/gradient'
export type { GradientContrastInput, GradientContrastPoint, GradientContrastResult } from '../model/color/gradient'
