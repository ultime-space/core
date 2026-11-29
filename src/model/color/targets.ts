/**
 * 对比目标（单一来源）：derive 用它反解，合同用它核验，两处引用同一份数字。
 * 感知目标 = APCA Lc，门槛 = WCAG 比值，两者一起交求解器（双锁）；
 * 目标是最低值——反解取不小于目标的第一格，实测可以高于目标。
 */

/**
 * 中性墨四档：lc / wcag 是最不利面的目标与双锁；floor 是其余声明面复核时的门槛。
 */
export const INK_TARGETS = {
  primary: { lc: 90, wcag: 7, floor: 4.5 },
  secondary: { lc: 75, wcag: 7, floor: 4.5 },
  tertiary: { lc: 60, wcag: 3, floor: 3 },
  disabled: { lc: null, wcag: 2, floor: 2 },
} as const

/** 描边三档：锚定平台面。结构 / 控件线允许在画布作装饰分隔。 */
export const LINE_TARGETS = {
  structure: { lc: 15, wcag: 0 },
  control: { lc: 30, wcag: 0 },
  strong: { lc: 45, wcag: 3 },
} as const

export type LineStep = keyof typeof LINE_TARGETS

/** 族墨三档（soft 底，WCAG 门槛 4.5）。 */
export const FAMILY_INK_TARGETS = { strong: 90, base: 75, weak: 60 } as const

/** 配对前景门槛（实心面）：品牌 / 中性 4.5、语义 3.0。 */
export const PAIR_FOREGROUND = { brand: 4.5, semantic: 3.0 } as const

/** 状态叠墨固定梯度：浅黑墨 / 深白墨，不承诺对比度（最坏态只报告）。 */
export const STATE_OVERLAY = {
  light: { hover: 0.08, pressed: 0.12, selected: 0.1, disabled: 0.04 },
  dark: { hover: 0.06, pressed: 0.1, selected: 0.08, disabled: 0.03 },
} as const
