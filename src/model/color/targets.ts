/**
 * targets.ts — 对比目标（单一来源；invariants 对比目标总表）
 * ---------------------------------------------------------------------------
 * 感知目标 = APCA Lc（15 倍数阶梯），门槛 = WCAG 比值；两者一起交求解器（双锁内建）。
 * 目标是最低值：反解取「不小于目标的第一格」，实测可以高于目标，不要求恰为 15 的倍数。
 * derive 用它反解，合同用它核验；两处引用同一份，避免各写一套数字。
 */

/**
 * 中性墨四档。lc / wcag = 最不利面的感知目标与双锁（浅 = 画布 / 深 = 盖纸面浮层）；
 * floor = invariants 门槛列——其余声明面按声明底复核时只要求门槛（主 / 次 4.5、辅 3.0、禁用 2.0），
 * 且门槛必须在实测最暗 / 最亮面上成立（color §4.3.2「按实际面栈重取最不利面」）。
 */
export const INK_TARGETS = {
  primary: { lc: 90, wcag: 7, floor: 4.5 },
  secondary: { lc: 75, wcag: 7, floor: 4.5 },
  tertiary: { lc: 60, wcag: 3, floor: 3 },
  disabled: { lc: null, wcag: 2, floor: 2 },
} as const

/** 描边三档：锚定平台面（浅 `#FBFBFB` / 深 `#191919`）；结构 / 控件线允许在画布作装饰分隔。 */
export const LINE_TARGETS = {
  structure: { lc: 15, wcag: 0 },
  control: { lc: 30, wcag: 0 },
  strong: { lc: 45, wcag: 3 },
} as const

export type LineStep = keyof typeof LINE_TARGETS

/**
 * 旧族内目标（soft / border / text 混合规则与 4.5 前景目标）——仍被现行色族矩阵消费，
 * 随第 4 步「色族、语义色与状态」重造后退役；新代码不得引用。
 */
export const TONE_TARGETS = { soft: 1.1, border: 1.38, text: 6.0 } as const
export const FOREGROUND_TARGET = 4.5

/** 族墨三档（soft 底、WCAG 门槛 4.5）——色族矩阵（第 4 步）接线用。 */
export const FAMILY_INK_TARGETS = { strong: 90, base: 75, weak: 60 } as const

/** 配对前景门槛（实心面）：品牌 / 中性 4.5、语义 3.0——色族矩阵（第 4 步）接线用。 */
export const PAIR_FOREGROUND = { brand: 4.5, semantic: 3.0 } as const

/**
 * 状态叠墨固定梯度（2026-11-30 定案，§4.4.3）：统一叠墨、方向随模式（浅黑墨 / 深白墨），
 * 不承诺对比度（最坏态只报告）；selected 身份由框内指示物承担；focus 跟 web 原生。
 */
export const STATE_OVERLAY = {
  light: { hover: 0.08, pressed: 0.12, selected: 0.1, disabled: 0.04 },
  dark: { hover: 0.06, pressed: 0.1, selected: 0.08, disabled: 0.03 },
} as const

/**
 * 旧状态目标的初值参考：3.0 起状态走固定梯度（上表），本表不再是求解输入；
 * 仅作梯度选档时的对照（旧目标在画布上解出的 alpha 落在 3.5–5.8% 小数，印证固定梯度的必要）。
 */
export const STATE_TARGETS = { hover: 1.08, pressed: 1.12, disabled: 1.03 } as const
