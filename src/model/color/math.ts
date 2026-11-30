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
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)]
}

/** 三通道 0–255 → '#RRGGBB'；逐通道四舍五入并裁到字节域。 */
export const toHex = (rgb: number[]): string => {
  const byte = (value: number): number => clamp(Math.round(value), 0, 255)
  const packed = (byte(rgb[0]) << 16) | (byte(rgb[1]) << 8) | byte(rgb[2])
  return `#${packed.toString(16).padStart(6, '0').toUpperCase()}`
}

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

/* 同一个面或候选色在一轮反解里会被反复求亮度；按原文缓存，输入不变则结果不变。
   长寿命进程反复换 seed 派生时色集合不受本模块控制，按插入顺序淘汰防止无界增长。 */
const LUMINANCE_CACHE_LIMIT = 10_000
const luminanceCache = new Map<string, number>()

export const relLum = (hex: string): number => {
  const cached = luminanceCache.get(hex)
  if (cached !== undefined) return cached
  const [r, g, b] = parseHex(hex).map((c) => srgbToLin(c / 255))
  const value = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (luminanceCache.size >= LUMINANCE_CACHE_LIMIT) {
    const oldest = luminanceCache.keys().next().value
    if (oldest !== undefined) luminanceCache.delete(oldest)
  }
  luminanceCache.set(hex, value)
  return value
}

const CIE_LSTAR_MIN_Y = 216 / 24389

/** 相对亮度 → CIE L*（0–100）。 */
export const lstarOf = (y: number): number => (y > CIE_LSTAR_MIN_Y ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27)

/** 颜色 → CIE L*（0–100）：明度定位的规范尺度。 */
export const lstar = (hex: string): number => lstarOf(relLum(hex))

export const contrast = (a: string, b: string): number => {
  const la = relLum(a)
  const lb = relLum(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
