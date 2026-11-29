/**
 * face.ts — 面阶梯（2026-11-30 定案）
 * ---------------------------------------------------------------------------
 * 面阶两级（画布 / 平台面），级比 1.125（= 八分之九），极点余量取可用带的一半
 * （白纸带明度 97–100 取 1.5 → `#FBFBFB`；黑底带 0–6 取 3.0 → `#0B0B0B`）。
 * 派生公式（surface §7.1）：在对比度空间里（WCAG 相对亮度 + 0.05），
 * 浅 第 n 级 = 白极 ÷ 1.125^n，深 第 n 级 = 黑极 × 1.125^n，再反解为 sRGB。
 * 浮层 = 声明底 × 级比（浅封顶平台面）；凹陷 = 声明底 ÷ 级比（深封底画布）；
 * 平面 = 声明底；纸面独立，不进 chrome 阶梯。
 *
 * 面 = 合成读数（规范值）+ 两种载体：默认 alpha 叠声明底（半透明保留），
 * 实色读数是同一解算的另一种载体（语义组合层可改绑）——不发第二套实色值。
 *
 * 边界：本模块只存原色值（极点 / 纸面）与公式；解出的 hex 全部由函数产出，
 * 不写回 seed，也不格式化成常量表。
 */

import { clamp, parseHex, relLum, toHex } from './math'

/** 白极：可用带（明度 97–100，宽 3）取一半余量 1.5 → 明度 98.6 → `#FBFBFB`。 */
export const POLE_LIGHT = '#FBFBFB'
/** 黑极：可用带（明度 0–6，宽 6）取一半余量 3.0 → 明度 3.0 → `#0B0B0B`。 */
export const POLE_DARK = '#0B0B0B'
/** 黑极明度（轴与阶梯共用的极点策略值；hex 是量化后的第一格）。 */
export const POLE_DARK_LSTAR = 3
/** 面阶级比（= 八分之九）。 */
export const FACE_LEVEL_RATIO = 1.125
/** 纸面（浅）：独立内容层，明度 100 只留给纸面。 */
export const PAPER_LIGHT = '#FFFFFF'
/** 纸面（深）：独立内容层，不进 chrome 阶梯。 */
export const PAPER_DARK = '#303030'

/** 面间比值的 8-bit 量化带（对比度与描边 §2.2：目标 1.125，±0.02）。 */
export const FACE_RATIO_BAND = 0.02

/* -------------------------------------------------------------------------- */
/* 对比度空间（WCAG 相对亮度 + 0.05）                                          */
/* -------------------------------------------------------------------------- */

const linearToSrgb = (v: number): number => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
  return Math.round(clamp(c, 0, 1) * 255)
}

/** 对比度空间坐标：WCAG 相对亮度 + 0.05。 */
const w = (hex: string): number => relLum(hex) + 0.05

/** 对比度空间坐标 → 中性灰 hex。 */
const grayAt = (value: number): string => {
  const g = linearToSrgb(clamp(value - 0.05, 0, 1))
  return toHex([g, g, g])
}

/* -------------------------------------------------------------------------- */
/* 阶梯解算                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * 沿阶梯走一级：`up` 乘级比（抬升变亮），`down` 除（下沉变暗）。
 * 两端封在极点——chrome 面不触纯黑白（极点只留给纸面 / 黑底）；
 * 浅色受白极封顶，深色受黑极封底。
 */
function stepFace(base: string, dir: 'up' | 'down'): string {
  const top = w(POLE_LIGHT)
  const bottom = w(POLE_DARK)
  const value = dir === 'up' ? Math.min(w(base) * FACE_LEVEL_RATIO, top) : Math.max(w(base) / FACE_LEVEL_RATIO, bottom)
  return grayAt(value)
}

/* -------------------------------------------------------------------------- */
/* 双载体                                                                      */
/* -------------------------------------------------------------------------- */

/** 一个面的解算结果：合成读数 + alpha 载体（同一解算的两种形态）。 */
export interface FaceCarrier {
  /** 合成读数（规范值）：这个面应该读成什么。 */
  reading: string
  /** 声明底 hex：alpha 载体的合成基准。 */
  base: string
  /** alpha 载体墨色：浅端白墨、深端黑墨，按读数与声明底的相对明度取。 */
  ink: string
  /** alpha 载体 alpha：叠声明底后合成读数 = reading。 */
  alpha: number
}

/**
 * 由合成读数与声明底解 alpha 载体。
 * 读数与声明底重合（封顶 / 封底）时载体退化为实色（alpha 1），读数承诺不变。
 */
function solveCarrier(reading: string, base: string): FaceCarrier {
  const c = parseHex(reading)[0]
  const s = parseHex(base)[0]
  if (c === s) return { reading, base, ink: reading, alpha: 1 }
  if (c > s) return { reading, base, ink: '#FFFFFF', alpha: (c - s) / (255 - s) }
  return { reading, base, ink: '#000000', alpha: (s - c) / s }
}

/* -------------------------------------------------------------------------- */
/* 面集                                                                        */
/* -------------------------------------------------------------------------- */

/** 一个模式下的完整面集；全部值由极点 + 级比产出。 */
export interface FaceSet {
  /** 画布（L0，不透明；浅 = 白极 ÷ 级比，深 = 黑极）。 */
  canvas: string
  /** 平台面（画布 × 级比；浅端即白极）。 */
  raised: FaceCarrier
  /** 浮层（声明底 = 平台面；浅封顶平台面，深为平台面 × 级比）。 */
  float: FaceCarrier
  /** 盖纸面的浮层（声明底 = 纸面；深 `#383838`，是深色模式的最不利面）。 */
  floatPaper: FaceCarrier
  /** 凹陷（声明底 = 画布；浅为画布 ÷ 级比，深封底画布）。 */
  inset: FaceCarrier
  /** 纸面：独立内容层，不进 chrome 阶梯。 */
  paper: string
}

/** 面阶梯解算入口：两个模式各一套。 */
export function deriveFaces(): { light: FaceSet; dark: FaceSet } {
  const lightCanvas = grayAt(w(POLE_LIGHT) / FACE_LEVEL_RATIO)
  const darkCanvas = POLE_DARK
  const lightRaised = POLE_LIGHT
  const darkRaised = stepFace(darkCanvas, 'up')

  const light: FaceSet = {
    canvas: lightCanvas,
    raised: solveCarrier(lightRaised, lightCanvas),
    float: solveCarrier(stepFace(lightRaised, 'up'), lightRaised),
    floatPaper: solveCarrier(stepFace(PAPER_LIGHT, 'up'), PAPER_LIGHT),
    inset: solveCarrier(stepFace(lightCanvas, 'down'), lightCanvas),
    paper: PAPER_LIGHT,
  }
  const dark: FaceSet = {
    canvas: darkCanvas,
    raised: solveCarrier(darkRaised, darkCanvas),
    float: solveCarrier(stepFace(darkRaised, 'up'), darkRaised),
    floatPaper: solveCarrier(stepFace(PAPER_DARK, 'up'), PAPER_DARK),
    inset: solveCarrier(stepFace(darkCanvas, 'down'), darkCanvas),
    paper: PAPER_DARK,
  }
  return { light, dark }
}
