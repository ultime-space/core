/**
 * correct.ts — CAM16 色相校正
 * ---------------------------------------------------------------------------
 * 逐色把 OKLCH H 调到目标 CAM16 h；每次改 H 都通过调用方的 `atHue` 重新按
 * 原约束求解（轴保 L*、族 fill / 墨线保对比），不在校正后再补丁。
 * 只做一维搜索；不可达返回最佳解与差值，由审计报告，不抛错。
 */

import { cam16FromHex } from './cam16'

export interface HueCandidate {
  hex: string
}

export interface HueSolveOptions {
  /** 目标 CAM16 色相角（0–360）。 */
  targetH: number
  /** 当前 OKLCH 色相；只作为搜索起点。 */
  startHue: number
  /** 在给定 OKLCH 色相下按原约束复解出的颜色。 */
  atHue: (hue: number) => HueCandidate
  /** 原始颜色；跳过 / 未超阈值时原样返回，保证零漂移。 */
  originalHex?: string
  /** 超过此差值才校正；默认 1°，与验收阈值一致。 */
  trigger?: number
  /** 验收阈值；默认 1°。 */
  tolerance?: number
  /** 最多迭代次数；默认 24。 */
  maxIterations?: number
  /** 收敛容差；默认 0.05°。 */
  stepTolerance?: number
  /** CAM16 彩度低于此值视为近中性，跳过；默认 8。 */
  minChroma?: number
}

export interface HueSolveResult {
  hex: string
  /** 最终使用的 OKLCH H。 */
  hue: number
  /** 最终 CAM16 h。 */
  actualH: number
  /** 与目标的差值（绝对值）。 */
  deltaH: number
  /** 是否在校正步骤内改过值。 */
  corrected: boolean
  /** 是否达到验收阈值。 */
  reachable: boolean
  /** 近中性跳过。 */
  skipped: boolean
  iterations: number
}

const normalize = (hue: number): number => ((hue % 360) + 360) % 360

const shortest = (target: number, actual: number): number => ((target - actual + 540) % 360) - 180

export function solveHue({
  targetH,
  startHue,
  atHue,
  originalHex,
  trigger = 1,
  tolerance = 1,
  maxIterations = 24,
  stepTolerance = 0.05,
  minChroma = 8,
}: HueSolveOptions): HueSolveResult {
  const startHueNormalized = normalize(startHue)
  const startHex = originalHex ?? atHue(startHueNormalized).hex
  const startCam = cam16FromHex(startHex)
  const startActual = startCam.h
  const startDelta = Math.abs(shortest(targetH, startActual))
  if (startCam.C < minChroma) {
    return {
      hex: startHex,
      hue: startHueNormalized,
      actualH: startActual,
      deltaH: startDelta,
      corrected: false,
      reachable: true,
      skipped: true,
      iterations: 0,
    }
  }
  if (startDelta <= trigger) {
    return {
      hex: startHex,
      hue: startHueNormalized,
      actualH: startActual,
      deltaH: startDelta,
      corrected: false,
      reachable: true,
      skipped: false,
      iterations: 0,
    }
  }

  let best = {
    hex: startHex,
    hue: startHueNormalized,
    actualH: startActual,
    deltaH: startDelta,
  }
  const points = [{ hue: startHueNormalized, actual: startActual, hex: startHex }]
  let iterations = 0

  const evaluate = (hue: number): void => {
    const candidate = atHue(hue)
    const actual = measure(candidate.hex)
    const deltaH = Math.abs(shortest(targetH, actual))
    points.push({ hue, actual, hex: candidate.hex })
    if (points.length > 8) points.shift()
    if (deltaH < best.deltaH) best = { hex: candidate.hex, hue, actualH: actual, deltaH }
  }

  for (let index = 0; index < maxIterations; index++) {
    const current = points[points.length - 1]
    const delta = shortest(targetH, current.actual)
    if (Math.abs(delta) <= stepTolerance) break
    iterations = index + 1

    let nextHue = current.hue + delta
    const previous = points[points.length - 2]
    if (previous) {
      const dh = shortest(current.hue, previous.hue)
      const da = shortest(current.actual, previous.actual)
      if (Math.abs(dh) > 0.05 && Math.abs(da) > 0.01) {
        const slope = da / dh
        if (Math.abs(slope) > 0.05 && Math.abs(slope) < 20) nextHue = current.hue + delta / slope
      }
    }
    nextHue = normalize(nextHue)
    if (points.some((point) => Math.abs(shortest(point.hue, nextHue)) < 0.01)) {
      nextHue = normalize(current.hue + delta * 0.5)
    }
    evaluate(nextHue)
  }

  /* 近中性或斜率反转时固定点会卡住；在最佳点附近做一次局部扫描。 */
  if (best.deltaH > tolerance) {
    for (let offset = -20; offset <= 20; offset += 1) {
      const hue = normalize(best.hue + offset)
      if (points.some((point) => Math.abs(shortest(point.hue, hue)) < 0.01)) continue
      evaluate(hue)
    }
  }

  return {
    ...best,
    corrected: best.hex !== startHex,
    reachable: best.deltaH <= tolerance,
    skipped: false,
    iterations,
  }
}

/** 只测 CAM16 色相角；与派生共用同一观看条件。 */
function measure(hex: string): number {
  return cam16FromHex(hex).h
}
