/**
 * 对比目标（单一来源）：derive 用它反解，合同用它核验，两处引用同一份数字。
 * 官方只保留 WCAG 2.x：target 是设计目标，gate 是允许的最低值；
 * 求解器取「不小于 target 的第一格」，复核面只要求 gate。
 */

/** 一个目标档：官方设计目标 + 最低门槛。缺省 gate = target。 */
export interface ContrastTarget {
  target: number
  gate?: number
}

/**
 * 中性墨四档：target / gate 针对最不利面；其余声明面按 gate 复核。
 * primary 7 / secondary 4.5 / tertiary 3 / disabled 2。
 */
export const INK_TARGETS = {
  primary: { target: 7, gate: 4.5 },
  secondary: { target: 4.5, gate: 4.5 },
  tertiary: { target: 3, gate: 3 },
  disabled: { target: 2, gate: 2 },
} as const

/** 描边三档：锚定平台面。结构 / 控件线允许在画布作装饰分隔。 */
export const LINE_TARGETS = {
  structure: { target: 1.16, gate: 1.16 },
  control: { target: 1.45, gate: 1.45 },
  strong: { target: 3, gate: 3 },
} as const

export type LineStep = keyof typeof LINE_TARGETS

/** 族墨三档（soft 底，WCAG 目标与门槛同值）。 */
export const FAMILY_INK_TARGETS = { strong: 7, base: 4.5, weak: 3 } as const

/** 配对前景门槛（实心面）：品牌 / 中性 4.5、语义 3.0。 */
export const PAIR_FOREGROUND = { brand: 4.5, semantic: 3.0 } as const

/**
 * 状态叠墨统一 alpha 阶梯（浅深同比例，不承诺对比度）：
 * disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%，步进 3%。
 */
export const STATE_ALPHA = {
  disabled: 0.035,
  hover: 0.065,
  selected: 0.095,
  pressed: 0.125,
} as const

export type StateStep = keyof typeof STATE_ALPHA

/** 状态墨材料：按墨自身明暗命名；dark = 黑墨（浅底），light = 白墨（深底）。 */
export const STATE_INK = { dark: '#000000', light: '#FFFFFF' } as const
