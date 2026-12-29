/**
 * 内核唯一的可编辑输入：seed 只记录参数，不记录派生结果——
 * 颜色锚点 / 语义族 / 墨块 alpha / 圆角基座 / 字体栈 / 光源参数 / 动效步长。
 * 档位值由 `buildCore` 派生。
 *
 * 读取顺序：项目 JSON（JSONC）→ `resolveSeed` 深合并默认值 → 派生。
 * `seedHash` 是 manifest 的可复现指纹；同一输入必须逐字节相同。
 */

export type ThemeMode = 'light' | 'dark'
export type OnSide = 'light' | 'dark'

export interface ContrastAllow {
  /** 配对名，如 `ink.secondary @ surface.raised` */
  pair: string
  /** 放行到的最低对比度 */
  min: number
  reason: string
  owner: string
  reviewBy: string
}

/** 中性渗色彩度上限（两侧同 hue，极点沿包络自动收）。 */
export const NEUTRAL_TINT_CHROMA_MAX = 0.02

/** 可选中性渗色：全局一组参数，缺省（或 chroma 0）= 真中性。 */
export interface NeutralTintSeed {
  /** 渗色色相（OKLCH hue 0–360）。 */
  hue: number
  /** 渗色彩度 0–0.02。 */
  chroma: number
}

/** 可锁定槽位：品牌把个别槽位固定为输入值，派生不再改写（清单 additive 扩展）。 */
export const LOCK_SLOTS = ['tone.primary.solid.fill', 'tone.primary.solid.foreground', 'ink.primary'] as const

export type LockSlot = (typeof LOCK_SLOTS)[number]

export interface AccentSeed {
  /** 包络后的彩度下限（品牌 / 语义族，中性不套，0–1）。 */
  chromaFloor: number
  /** 主色与语义色最小色相距离；只报告，不旋转 */
  hueSeparation: number
}

export interface SemanticSeed {
  /** OKLCH 色相。 */
  hue: number
  /** 浅深切换中点（CIE L*）；实心面取中点 ±7 L*；缺省 60。 */
  mid?: number
  /** 族色彩度系数（彩度 = 色域上限 × 系数）；缺省与色轴同源。 */
  chromaFactor?: number
}

/** 墨块三档 alpha（浅 / 深各自声明；分块手段，不承诺对比度）。 */
export interface BlockAlpha {
  block: number
  blockLight: number
  blockStrong: number
}

export interface SurfaceSeed {
  /** 墨块三档 alpha；面阶 / 浮层 / 凹陷由极点阶梯派生，不进 seed。 */
  alpha: { light: BlockAlpha; dark: BlockAlpha }
  /** 遮罩 alpha；单值，不随模式。 */
  scrimAlpha: number
}

export interface ColorSeed {
  /** 品牌色相（OKLCH hue）。 */
  primaryHue: number
  /** 锚点明度（OKLCH tone 0–1）。 */
  lightness: number
  chromaRatio: number
  /** 前景方向：按模式声明，浅色模式通常为 light，深色模式通常为 dark */
  onSide: { light: OnSide; dark: OnSide }
  onColors: { light: string; dark: string }
  /** 启用的模式；单侧项目只审启用侧 */
  modes: ThemeMode[]
  /** 项目登记的颜色例外 */
  contrastAllow: ContrastAllow[]
  /** 可选：中性轴渗色（全局一组；省略 / null / chroma 0 = 真中性，不落 resolved seed）。 */
  neutralTint?: NeutralTintSeed | null
  /** 可选：锁定槽位，值为不透明 sRGB hex（省略 / 空对象 = 全部由派生解算，不落 resolved seed）。 */
  locks?: Partial<Record<LockSlot, string>> | null
  accent: AccentSeed
  semantics: Record<string, number | SemanticSeed>
  surface: SurfaceSeed
}

export interface SkeletonSeed {
  radius: { base: number; levels: number }
  /** 字号 = base + steps[n]；档数固定 9，steps 只能整体替换 */
  fontSize: { base: number; steps: number[] }
  font: { family: string | string[]; mono: string | string[] }
}

export interface LightSeed {
  /** 全局光源角度：0° 正上，顺时针；一个预设值 */
  angle: number
  blurBase: number
  blurRatio: number
  /** 墨量单位（百分比） */
  inkUnit: number
  /** 环境色（hex）；null = 继承中性墨 */
  ambientColor: string | null
  /** 主光色（hex）；null = 纯白 */
  lightColor: string | null
  /** 环境高光环 alpha；方向边线必须有环境底 */
  ambientAlpha: number
  /** 受光 / 背光边 alpha，按模式分别给 */
  key: {
    light: { highlight: number; shade: number }
    dark: { highlight: number; shade: number }
  }
}

export interface MotionSeed {
  duration: { unit: number; count: number }
  loop: { base: number; ratio: number; count: number }
  delay: { base: number; ratio: number; count: number }
  easing: { t: number } | { standard: number[]; decelerate: number[]; accelerate: number[] }
}

export interface CoreSeed {
  color: ColorSeed
  skeleton: SkeletonSeed
  light: LightSeed
  motion: MotionSeed
}

/** 深可选：项目只写要改的项；数组整体替换。 */
export type DeepPartial<T> = T extends (infer U)[] ? U[] : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T

export type SeedInput = DeepPartial<CoreSeed>

export const DEFAULT_SEED: CoreSeed = {
  color: {
    primaryHue: 265,
    lightness: 0.67,
    chromaRatio: 0,
    onSide: { light: 'light', dark: 'dark' },
    onColors: { light: '#FFFFFF', dark: '#000000' },
    modes: ['light', 'dark'],
    contrastAllow: [],
    accent: {
      chromaFloor: 0.05,
      hueSeparation: 25,
    },
    semantics: {
      danger: { hue: 29, mid: 52 },
      warning: { hue: 74, mid: 64, chromaFactor: 0.95 },
      success: { hue: 142, mid: 62 },
    },
    surface: {
      alpha: {
        light: { block: 0.08, blockLight: 0.04, blockStrong: 0.12 },
        dark: { block: 0.35, blockLight: 0.22, blockStrong: 0.45 },
      },
      scrimAlpha: 0.42,
    },
  },
  skeleton: {
    radius: { base: 4, levels: 9 },
    fontSize: { base: 10, steps: [0, 2, 4, 6, 8, 10, 14, 22, 30] },
    font: {
      family: 'system-ui, "PingFang SC", sans-serif',
      mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    },
  },
  light: {
    angle: 0,
    blurBase: 8,
    blurRatio: 2,
    inkUnit: 4,
    ambientColor: null,
    lightColor: null,
    ambientAlpha: 0.058,
    key: {
      light: { highlight: 0.2, shade: 0.14 },
      dark: { highlight: 0.14, shade: 0.2 },
    },
  },
  motion: {
    duration: { unit: 100, count: 6 },
    loop: { base: 1000, ratio: 2, count: 3 },
    delay: { base: 50, ratio: 2, count: 3 },
    easing: { t: 0.42 },
  },
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/** 递归合并：数组整体替换，`null` 视为显式值（允许关闭可选项）。 */
function merge<T>(base: T, patch: unknown): T {
  if (patch === undefined) return base
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch as T
  const out: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(patch)) {
    out[key] = merge((base as Record<string, unknown>)[key], value)
  }
  return out as T
}

/** 退役键 → 迁移提示；写错直接报错，不静默迁移。 */
const RETIRED_COLOR_KEYS: Record<string, string> = {
  canvasLight: 'color.surface.canvasLight 已在 3.0 退役：画布由极点阶梯产出',
  canvasDark: 'color.surface.canvasDark 已在 3.0 退役：画布由极点阶梯产出',
  canvasSymmetry: 'color.surface.canvasSymmetry 已在 3.0 退役：两端对称由极点阶梯保证',
  faceContrast: 'color.surface.faceContrast 已在 3.0 退役：面阶改极点阶梯（级比 1.125）',
  tintLight: 'color.surface.tintLight 已在 3.0 退役：偏色轴由下游 deriveNeutralAxis(tint) 派生',
  tintDark: 'color.surface.tintDark 已在 3.0 退役：偏色轴由下游 deriveNeutralAxis(tint) 派生',
  themeMix: 'color.surface.themeMix 已在 3.0 退役：面阶不再按主题混色',
}

const RETIRED_ALPHA_KEYS = new Set(['card', 'float', 'sunken'])

/** 合并后的 seed：唯一入口；构建 / 契约 / 配置器共用。 */
export function resolveSeed(input: SeedInput = {}): CoreSeed {
  const rawLight = (input as Record<string, unknown>).light as Record<string, unknown> | undefined
  if (rawLight && typeof rawLight === 'object') {
    for (const key of ['azimuthAngle', 'altitudeAngle']) {
      if (key in rawLight) {
        throw new Error(`light.${key} 已在 1.0 移除；改用 light.angle（0° 正上，顺时针）`)
      }
    }
  }
  const rawColor = (input as Record<string, unknown>).color as Record<string, unknown> | undefined
  if (rawColor && 'solidTarget' in rawColor) {
    throw new Error('color.solidTarget 已在 3.0 退役：配对前景按角色定档（品牌 / 中性 4.5、语义 3.0）')
  }
  const rawNeutral = rawColor?.neutral
  if (rawNeutral !== undefined) {
    throw new Error(
      'color.neutral 已在 3.0 退役：官方中性轴不带偏色；下游用 deriveNeutralAxis(tint) 或产物 color-mix 派生',
    )
  }
  const rawSurface = rawColor?.surface as Record<string, unknown> | undefined
  if (rawSurface && typeof rawSurface === 'object') {
    for (const key of Object.keys(rawSurface)) {
      const retired = RETIRED_COLOR_KEYS[key]
      if (retired) throw new Error(retired)
    }
    const rawAlpha = rawSurface.alpha as Record<string, unknown> | undefined
    for (const mode of ['light', 'dark']) {
      const alpha = rawAlpha?.[mode] as Record<string, unknown> | undefined
      if (alpha && typeof alpha === 'object') {
        for (const key of Object.keys(alpha)) {
          if (RETIRED_ALPHA_KEYS.has(key)) {
            throw new Error(
              `color.surface.alpha.${mode}.${key} 已在 3.0 退役：面阶载体由极点阶梯派生，seed 只保留墨块三档`,
            )
          }
        }
      }
      if (alpha && 'overlay' in alpha) {
        throw new Error(`color.surface.alpha.${mode}.overlay 已在 1.0 改为 float`)
      }
    }
  }
  const seed = merge(DEFAULT_SEED, input)
  if (typeof seed.light.angle !== 'number' || !Number.isFinite(seed.light.angle)) {
    throw new Error('light.angle 必须是有限数字')
  }
  seed.light.angle = ((seed.light.angle % 360) + 360) % 360
  /* 语义色允许写成数字（只给色相）；归一成对象，派生不分支。 */
  seed.color.semantics = Object.fromEntries(
    Object.entries(seed.color.semantics).map(([name, value]) => [
      name,
      typeof value === 'number' ? { hue: value } : value,
    ]),
  )
  const rawAccent = rawColor?.accent as Record<string, unknown> | undefined
  if (rawAccent && typeof rawAccent === 'object') {
    for (const key of ['pull', 'identityBudget', 'stateSteps']) {
      if (key in rawAccent) {
        throw new Error(
          `color.accent.${key} 已在 3.0 退役：色相不随品牌偏移、状态统一叠墨，品牌只保留 chromaFloor / hueSeparation`,
        )
      }
    }
  }

  /* 锁定槽位与中性渗色：可选输入；校验后归一（hex 大写、未启用整体删除，不影响 seed 指纹）。 */
  const rawTint = rawColor?.neutralTint
  if (rawTint !== undefined && rawTint !== null && !isPlainObject(rawTint)) {
    throw new Error('color.neutralTint 必须是 { hue, chroma } 对象或 null')
  }
  const tint = seed.color.neutralTint
  if (tint != null) {
    if (typeof tint.hue !== 'number' || !Number.isFinite(tint.hue) || tint.hue < 0 || tint.hue > 360) {
      throw new Error('color.neutralTint.hue 必须是 0–360 的有限数字')
    }
    if (
      typeof tint.chroma !== 'number' ||
      !Number.isFinite(tint.chroma) ||
      tint.chroma < 0 ||
      tint.chroma > NEUTRAL_TINT_CHROMA_MAX
    ) {
      throw new Error(`color.neutralTint.chroma 必须是 0–${NEUTRAL_TINT_CHROMA_MAX} 的有限数字`)
    }
    if (tint.chroma === 0) {
      delete seed.color.neutralTint
    }
  }
  const rawLocks = rawColor?.locks
  if (rawLocks !== undefined && rawLocks !== null && !isPlainObject(rawLocks)) {
    throw new Error('color.locks 必须是「槽位 → #RRGGBB」对象或 null')
  }
  /* 显式 null = 关闭：从 resolved seed 删除，指纹与缺省一致。 */
  if (seed.color.neutralTint === null) delete seed.color.neutralTint
  if (seed.color.locks === null) delete seed.color.locks
  const locks = seed.color.locks
  if (locks != null) {
    const entries = Object.entries(locks)
    for (const [slot, hex] of entries) {
      if (!LOCK_SLOTS.includes(slot as LockSlot)) {
        throw new Error(`color.locks["${slot}"] 不是可锁定槽位（可用：${LOCK_SLOTS.join(' / ')}）`)
      }
      if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) {
        throw new Error(`color.locks["${slot}"] 必须是 #RRGGBB 不透明 sRGB hex`)
      }
    }
    if (!entries.length) {
      delete seed.color.locks
    } else {
      seed.color.locks = Object.fromEntries(entries.map(([slot, hex]) => [slot, (hex as string).toUpperCase()]))
    }
  }
  return seed
}

/** 稳定序列化：键排序、无空白，用于 seed 指纹。 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`
}

/** FNV-1a 32 位：短、确定、零依赖；只用于 manifest 指纹，不做安全用途。 */
export function seedHash(seed: CoreSeed): string {
  const text = stableStringify(seed)
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

/** 读 JSONC：允许行注释与块注释（seed 模板要能写说明）。 */
export function readJsonc(raw: string): unknown {
  let out = ''
  let inStr = false
  let esc = false
  let inLine = false
  let inBlock = false
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    const next = raw[i + 1]
    if (inLine) {
      if (ch === '\n') {
        inLine = false
        out += ch
      }
      continue
    }
    if (inBlock) {
      if (ch === '*' && next === '/') {
        inBlock = false
        i++
      }
      continue
    }
    if (inStr) {
      out += ch
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') {
      inStr = true
      out += ch
      continue
    }
    if (ch === '/' && next === '/') {
      inLine = true
      i++
      continue
    }
    if (ch === '/' && next === '*') {
      inBlock = true
      i++
      continue
    }
    out += ch
  }
  return JSON.parse(out)
}
