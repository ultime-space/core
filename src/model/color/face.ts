/**
 * 面阶梯：chrome 面两级（画布 / 平台面），级比 1.125，从极点派生——
 * 浅色第 n 级 = 白极 ÷ 级比^n，深色 = 黑极 × 级比^n，在对比度空间（WCAG 相对亮度 + 0.05）
 * 里解算后反解回 sRGB。浮层 = 声明底 × 级比（浅封顶平台面）、凹陷 = 声明底 ÷ 级比（深封底画布）、
 * 纸面独立不进阶梯。面 = 合成读数（规范值）+ alpha 载体（叠声明底），不发第二套实色值。
 *
 * 阶梯先在无彩灰上解算；`tintAt` 可选——把灰面的读数染成同 CIE L* 的渗色值，
 * alpha 载体的墨色与数值保持从灰值解出的结果（载体不染）。纸面不渗色。
 */

import { clamp, lstar, parseHex, relLum, toHex } from './math'

/** 白极：纸面可用带（明度 97–100）取一半余量。 */
export const POLE_LIGHT = '#FBFBFB'
/** 黑极：黑底可用带（明度 0–6）取一半余量。 */
export const POLE_DARK = '#0B0B0B'
/** 黑极明度：hex 是量化后的第一格，轴与阶梯共用这个策略值。 */
export const POLE_DARK_LSTAR = 3
export const FACE_LEVEL_RATIO = 1.125
/** 纸面：独立内容层，不进 chrome 阶梯。 */
export const PAPER_LIGHT = '#FFFFFF'
export const PAPER_DARK = '#303030'

/** 面间比值的 8-bit 量化容差。 */
export const FACE_RATIO_BAND = 0.02

const linearToSrgb = (v: number): number => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
  return Math.round(clamp(c, 0, 1) * 255)
}

/** 对比度空间坐标：WCAG 相对亮度 + 0.05。 */
const w = (hex: string): number => relLum(hex) + 0.05

const grayAt = (value: number): string => {
  const g = linearToSrgb(clamp(value - 0.05, 0, 1))
  return toHex([g, g, g])
}

/**
 * 沿阶梯走一级：`up` 乘级比、`down` 除。两端封在极点——
 * chrome 面不触纯黑白（极点只留给纸面 / 黑底）。
 */
function stepFace(base: string, dir: 'up' | 'down'): string {
  const top = w(POLE_LIGHT)
  const bottom = w(POLE_DARK)
  const value = dir === 'up' ? Math.min(w(base) * FACE_LEVEL_RATIO, top) : Math.max(w(base) / FACE_LEVEL_RATIO, bottom)
  return grayAt(value)
}

/** 一个面的解算结果：合成读数 + alpha 载体（同一解算的两种形态）。 */
export interface FaceCarrier {
  /** 合成读数（规范值）：这个面应该读成什么。 */
  reading: string
  /** 声明底 hex：alpha 载体的合成基准。 */
  base: string
  /** alpha 载体墨色：按读数与声明底的相对明度取白墨或黑墨。 */
  ink: string
  /** alpha 载体：叠声明底后合成读数 = reading。 */
  alpha: number
}

/**
 * 读数与声明底重合（封顶 / 封底）时载体退化为实色（alpha 1），读数承诺不变。
 * 面与等价 alpha 墨共用这条灰度载体解算。
 */
export function solveCarrier(reading: string, base: string): FaceCarrier {
  const c = parseHex(reading)[0]
  const s = parseHex(base)[0]
  if (c === s) return { reading, base, ink: reading, alpha: 1 }
  if (c > s) return { reading, base, ink: '#FFFFFF', alpha: (c - s) / (255 - s) }
  return { reading, base, ink: '#000000', alpha: (s - c) / s }
}

/** 一个模式下的完整面集；全部值由极点 + 级比产出。 */
export interface FaceSet {
  /** 画布（不透明）：浅 = 白极 ÷ 级比，深 = 黑极。 */
  canvas: string
  /** 平台面：画布 × 级比。 */
  raised: FaceCarrier
  /** 浮层：声明底 = 平台面。 */
  float: FaceCarrier
  /** 盖纸面的浮层：声明底 = 纸面；深色模式的最不利面。 */
  floatPaper: FaceCarrier
  /** 凹陷：声明底 = 画布。 */
  inset: FaceCarrier
  paper: string
}

export function deriveFaces(tintAt: ((lstar: number) => string) | null = null): {
  light: FaceSet
  dark: FaceSet
} {
  /* 阶梯先在对比度空间的无彩灰上解；tint 只染读数，不染载体与纸面。 */
  const tinted = (grayHex: string): string => (tintAt ? tintAt(lstar(grayHex)) : grayHex)
  const carrier = (readingGray: string, baseGray: string): FaceCarrier => {
    const solved = solveCarrier(readingGray, baseGray)
    const reading = tinted(readingGray)
    return reading === readingGray ? solved : { ...solved, reading }
  }

  const lightCanvas = grayAt(w(POLE_LIGHT) / FACE_LEVEL_RATIO)
  const lightRaised = POLE_LIGHT
  const lightFloat = stepFace(lightRaised, 'up')
  const lightInset = stepFace(lightCanvas, 'down')
  const darkCanvas = POLE_DARK
  const darkRaised = stepFace(darkCanvas, 'up')
  const darkFloat = stepFace(darkRaised, 'up')
  const darkInset = stepFace(darkCanvas, 'down')

  const light: FaceSet = {
    canvas: tinted(lightCanvas),
    raised: carrier(lightRaised, lightCanvas),
    float: carrier(lightFloat, lightRaised),
    floatPaper: carrier(stepFace(PAPER_LIGHT, 'up'), PAPER_LIGHT),
    inset: carrier(lightInset, lightCanvas),
    paper: PAPER_LIGHT,
  }
  const dark: FaceSet = {
    canvas: tinted(darkCanvas),
    raised: carrier(darkRaised, darkCanvas),
    float: carrier(darkFloat, darkRaised),
    floatPaper: carrier(stepFace(PAPER_DARK, 'up'), PAPER_DARK),
    inset: carrier(darkInset, darkCanvas),
    paper: PAPER_DARK,
  }
  return { light, dark }
}
