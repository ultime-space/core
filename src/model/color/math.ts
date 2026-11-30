/**
 * math.ts — 颜色数学（平台无关）
 * ---------------------------------------------------------------------------
 * 色彩空间转换、混合、WCAG 对比度、按目标反解。只有数学与判据，
 * 不产出 token 名、不拼载体字符串。
 */

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v))

/** '#RRGGBB' / '#RGB' → [r, g, b]（0–255）。 */
export function parseHex(hex: string): [number, number, number] {
  const v = String(hex).replace('#', '').trim()
  const full =
    v.length === 3
      ? v
          .split('')
          .map((c) => c + c)
          .join('')
      : v
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number]
}

export const toHex = (rgb: number[]): string =>
  '#' +
  rgb
    .map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()

/** 任意两色混合：weight = b 的占比。 */
export const mix = (a: string, b: string, weight: number): string => {
  const [ar, ag, ab] = parseHex(a)
  const [br, bg, bb] = parseHex(b)
  return toHex([ar * (1 - weight) + br * weight, ag * (1 - weight) + bg * weight, ab * (1 - weight) + bb * weight])
}

/** 半透明前景叠在实色底上的合成结果。 */
export function composite(hex: string, alpha: number, background: string): string {
  const [r, g, b] = parseHex(hex)
  const [br, bg, bb] = parseHex(background)
  return toHex([r * alpha + br * (1 - alpha), g * alpha + bg * (1 - alpha), b * alpha + bb * (1 - alpha)])
}

/* ==========================================================================
   对比度（WCAG 2.x）
   ========================================================================== */

export const CONTRAST = {
  /** 普通信息文字 */
  text: 4.5,
  /** 主文字（AAA） */
  textStrong: 7,
  /** 实心面文字 */
  solid: 4.5,
  /** 图元 / 描边 / 焦点环 */
  graphic: 3,
} as const

const srgbToLin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

export const relLum = (hex: string): number => {
  const [r, g, b] = parseHex(hex).map((c) => srgbToLin(c / 255))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const CIE_LSTAR_MIN_Y = 216 / 24389

/** 相对亮度 → CIE L*（0–100）。 */
export const lstarOf = (y: number): number => (y > CIE_LSTAR_MIN_Y ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27)

/** 颜色 → CIE L*（0–100）：明度定位的规范尺度。 */
export const lstar = (hex: string): number => lstarOf(relLum(hex))

export const contrast = (a: string, b: string): number => {
  const [x, y] = [relLum(a), relLum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
