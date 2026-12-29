/**
 * css.ts — CSS 出口
 * ---------------------------------------------------------------------------
 * 树 → CSS 变量。单位口径固定：
 *   · space / size / radius / fs → rem（随根字号缩放）；
 *   · ls → em；lh → 无单位；
 *   · shadow / occlusion / highlight / shade / 描边 → px（不 rem 化）。
 *
 * 模式值写成一条 `light-dark(浅, 深)`：
 *   --color-surface-canvas: light-dark(#F2F2F2, #202020);
 * 颜色与光影只在颜色分量表达两端；不再输出 -light / -dark 值位与暗色重指块。
 *
 * reduce：duration → 0.01ms、delay → 0s；loop 不归零，由组件显式停。
 */

import type { CoreResult } from '../build'
import { fromOklch } from '../model/color/oklch'
import {
  isModeValue,
  isToken,
  parseHex,
  type ColorValue,
  type DimensionValue,
  type DurationValue,
  type Group,
  type ModeValue,
  type ShadowLayerValue,
  type ShadowValue,
  type Token,
} from '../tree'

const SCALABLE = new Set(['space', 'size', 'radius', 'fs'])

/** 颜色出口：现代 `oklch()`（默认）或 `hex` / `rgb()` / `hsl()` 编译目标。 */
export type ColorFormat = 'oklch' | 'hex' | 'rgb' | 'hsl'

export interface FlatToken {
  path: string[]
  token: Token
}

/** 深度优先展开（保持写入顺序）。 */
export function flatten(root: Group): FlatToken[] {
  const out: FlatToken[] = []
  const visit = (node: Group | Token, path: string[]): void => {
    if (isToken(node)) {
      out.push({ path, token: node })
      return
    }
    for (const [key, child] of Object.entries(node)) visit(child, [...path, key])
  }
  visit(root, [])
  return out
}

const cssVar = (path: string[]): string => `--${path.join('-')}`

const quoteFont = (name: string): string => {
  if (
    /^(system-ui|ui-monospace|ui-sans-serif|ui-serif|sans-serif|serif|monospace|cursive|fantasy|math|emoji)$/i.test(
      name,
    )
  )
    return name
  return /[\s"']/.test(name) ? `"${name.replace(/"/g, '\\"')}"` : name
}

const channelDelta = (a: string, b: string): number => {
  const [ar, ag, ab] = [0, 2, 4].map((i) => parseInt(a.replace('#', '').slice(i, i + 2), 16))
  const [br, bg, bb] = [0, 2, 4].map((i) => parseInt(b.replace('#', '').slice(i, i + 2), 16))
  return Math.max(Math.abs(ar - br), Math.abs(ag - bg), Math.abs(ab - bb))
}

/** oklch 文本；舍入后回读超出 1 个通道时返回 null，由调用方回退 hex。 */
function oklchText(value: ColorValue): string | null {
  const L = +value.l.toFixed(4)
  const C = +value.c.toFixed(4)
  const H = value.c < 1e-4 ? 0 : +value.h.toFixed(2)
  if (channelDelta(value.hex, fromOklch(L * 100, C, H)) > 1) return null
  const base = `oklch(${L.toFixed(4)} ${C.toFixed(4)} ${H.toFixed(2)}`
  return value.alpha >= 0.999 ? `${base})` : `${base} / ${+value.alpha.toFixed(4)})`
}

function cssHex(value: ColorValue, hexAlpha: boolean): string {
  if (value.alpha >= 0.999) return value.hex
  if (hexAlpha) {
    const alpha = Math.min(255, Math.max(0, Math.round(value.alpha * 255)))
    return `${value.hex}${alpha.toString(16).padStart(2, '0').toUpperCase()}`
  }
  const [r, g, b] = parseHex(value.hex)
  return `rgb(${r} ${g} ${b} / ${+value.alpha.toFixed(4)})`
}

function cssRgb(value: ColorValue): string {
  const [r, g, b] = parseHex(value.hex)
  return value.alpha >= 0.999 ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${+value.alpha.toFixed(4)})`
}

function cssHsl(value: ColorValue): string {
  const [r255, g255, b255] = parseHex(value.hex)
  const r = r255 / 255
  const g = g255 / 255
  const b = b255 / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const delta = max - min
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
    if (max === r) h = (g - b) / delta + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
    h /= 6
  }
  const base = `hsl(${+(h * 360).toFixed(1)} ${+(s * 100).toFixed(1)}% ${+(l * 100).toFixed(1)}%`
  return value.alpha >= 0.999 ? `${base})` : `${base} / ${+value.alpha.toFixed(4)})`
}

function cssColor(value: ColorValue, format: ColorFormat, hexAlpha = true): string {
  if (format === 'oklch') {
    const text = oklchText(value)
    if (text) return text
    return cssHex(value, hexAlpha)
  }
  if (format === 'rgb') return cssRgb(value)
  if (format === 'hsl') return cssHsl(value)
  return cssHex(value, hexAlpha)
}

/** 阴影墨走一枚 CSS 变量；其它颜色（highlight / shade）直接烘焙。 */
function shadowColor(value: ColorValue, format: ColorFormat, inkHex: string | undefined, hexAlpha: boolean): string {
  if (inkHex && value.hex === inkHex && value.alpha < 0.999) {
    return `rgb(var(--shadow-color-rgb) / ${+value.alpha.toFixed(4)})`
  }
  return cssColor(value, format, hexAlpha)
}

function cssShadow(
  layers: ShadowLayerValue[],
  format: ColorFormat,
  inkHex?: string,
  darkLayers?: ShadowLayerValue[],
  hexAlpha = true,
): string {
  if (!layers.length) return 'none'
  return layers
    .map((layer, index) => {
      const head = `${layer.inset ? 'inset ' : ''}${layer.offsetX.value}px ${layer.offsetY.value}px ${layer.blur.value}px ${layer.spread.value}px`
      const light = shadowColor(layer.color, format, inkHex, hexAlpha)
      const dark = darkLayers?.[index] ? shadowColor(darkLayers[index]!.color, format, inkHex, hexAlpha) : undefined
      return `${head} ${dark ? lightDark(light, dark) : light}`
    })
    .join(', ')
}

/** 阴影几何恒定；深浅只在颜色分量成对，结构不同视为设计错误。 */
function assertSameShadowGeometry(path: string[], light: ShadowValue, dark: ShadowValue): void {
  const name = `--${path.join('-')}`
  if (light.length !== dark.length) throw new Error(`${name}: 深浅阴影层数不同`)
  light.forEach((layer, index) => {
    const other = dark[index]!
    const same =
      layer.inset === other.inset &&
      layer.offsetX.value === other.offsetX.value &&
      layer.offsetY.value === other.offsetY.value &&
      layer.blur.value === other.blur.value &&
      layer.spread.value === other.spread.value
    if (!same) throw new Error(`${name}: 深浅阴影几何不同，模式差异只能存在于颜色分量`)
  })
}

function lightDark(light: string, dark: string): string {
  return `light-dark(${light}, ${dark})`
}

/** 模式值 → 一条 CSS 声明；`single` 给定时折叠为该侧单值（单模式出口），嵌套的 var() 保持原样。 */
function cssModeValue(
  path: string[],
  token: Token,
  pair: ModeValue<ColorValue | ShadowValue>,
  format: ColorFormat,
  inkHex?: string,
  hexAlpha = true,
  single?: 'light' | 'dark',
): string {
  if (token.$type === 'color') {
    if (single) return cssColor(pair[single] as ColorValue, format, hexAlpha)
    return lightDark(
      cssColor(pair.light as ColorValue, format, hexAlpha),
      cssColor(pair.dark as ColorValue, format, hexAlpha),
    )
  }
  if (token.$type === 'shadow') {
    const light = pair.light as ShadowValue
    const dark = pair.dark as ShadowValue
    assertSameShadowGeometry(path, light, dark)
    if (single) return cssShadow(light, format, inkHex, undefined, hexAlpha)
    return cssShadow(light, format, inkHex, dark, hexAlpha)
  }
  throw new Error(`--${path.join('-')}: ${token.$type} 不支持模式值`)
}

export interface CssValueOptions {
  shadowInkHex?: string
  colorFormat?: ColorFormat
  /** `colorFormat: 'hex'` 时 alpha 写成 `#RRGGBBAA`；JSON 快照沿用 `rgb()`。 */
  hexAlpha?: boolean
}

/** 单个 token 值 → CSS 文本。 */
export function cssValue(
  path: string[],
  token: Token,
  { shadowInkHex, colorFormat = 'oklch', hexAlpha = true }: CssValueOptions = {},
): string {
  const value = token.$value
  switch (token.$type) {
    case 'dimension': {
      const v = value as DimensionValue
      if (v.unit === 'em') return v.value === 0 ? '0' : `${v.value}em`
      if (SCALABLE.has(path[0])) return v.value === 0 ? '0' : `${+(v.value / 16).toFixed(5)}rem`
      return `${v.value}px`
    }
    case 'number':
      return String(value)
    case 'duration':
      return `${(value as DurationValue).value}ms`
    case 'color':
      return cssColor(value as ColorValue, colorFormat, hexAlpha)
    case 'cubicBezier': {
      const points = value as number[]
      if (points.join(',') === '0,0,1,1') return 'linear'
      return `cubic-bezier(${points.join(', ')})`
    }
    case 'fontFamily':
      return (value as string[]).map(quoteFont).join(', ')
    case 'shadow':
      return cssShadow(value as ShadowValue, colorFormat, shadowInkHex, undefined, hexAlpha)
    case 'string':
      return String(value)
    default:
      throw new Error(`未知 token：${JSON.stringify(token)}`)
  }
}

const SECTION_TITLES: Record<string, string> = {
  space: '间距',
  size: '尺寸（视觉高度）',
  radius: '圆角',
  fs: '字号',
  lh: '行高',
  ls: '字距',
  font: '字体栈',
  color: '颜色（模式值：light-dark 一条）',
  shadow: 'Scene 阴影（4 档 · 三槽位）',
  occlusion: '环境光遮蔽（4 档 · 单层）',
  highlight: '高光（key / ambient）',
  shade: '暗边（key）',
  motion: '动效（四轴）',
}

function header(colorFormat: ColorFormat, single?: 'light' | 'dark'): string {
  const modeLine =
    single === 'light'
      ? '模式：仅浅色（单值输出）；无双值取色与模式切换块。'
      : single === 'dark'
        ? '模式：仅深色（单值输出）；无双值取色与模式切换块。'
        : '模式：颜色与 highlight.key / shade.key 写成 light-dark(浅, 深)；无后缀变量就是唯一取值。'
  return `/* ============================================================================
   tokens.css — Ultime core
   ---------------------------------------------------------------------------
   生成物 · 勿手改 —— 由 seed 派生。
   改值改 seed（theme.example.json / 项目 seed），然后重跑构建。

   定位：平台无关的原料快照；语义名（gap.* / type.* / border.*）属于语义表，
        不在本文件。角色与编排归上层，core 不定义用途。
   单位：space / size / radius / fs → rem；ls → em；lh → 无单位；光影 → px。
   颜色：${
     colorFormat === 'oklch'
       ? 'oklch()（现代基线；舍入回读超差时回退 hex）'
       : colorFormat === 'hex'
         ? 'hex（含 #RRGGBBAA；旧基线编译目标）'
         : colorFormat === 'rgb'
           ? 'rgb()（兼容输出）'
           : 'hsl()（兼容输出，不用于派生）'
   }。
   ${modeLine}
   reduce：duration → 0.01ms、delay → 0s；loop 不归零，由组件显式停。
   ============================================================================ */`
}

function sectionFor(top: string): string {
  const title = SECTION_TITLES[top]
  return title ? `\n  /* ───── ${title} ───── */` : ''
}

export interface CssOptions {
  /** 只输出某个类别（配置器预览用）；省略 = 全量。 */
  include?: string[]
  /** 颜色编译目标：`oklch`（默认，基线支持时）或 `hex`（旧基线回退）。 */
  colorFormat?: ColorFormat
  /** 减动效块开关；缺省 `true` 保持现行输出，`false` 时不输出 `prefers-reduced-motion` 块。 */
  reducedMotion?: boolean
}

export function treeToCss(
  result: CoreResult,
  { include, colorFormat = 'oklch', reducedMotion = true }: CssOptions = {},
): string {
  const modes = result.seed.color.modes.length ? result.seed.color.modes : (['light', 'dark'] as const)
  const single = modes.length === 1 ? modes[0]! : undefined
  /* 声明底引用槽位（值为 token 路径的字符串元信息）不是合法 CSS 值；JSON / DTCG 保留。 */
  const isBareRef = (path: string[], token: Token): boolean =>
    token.$type === 'string' &&
    path[0] === 'color' &&
    path[1] === 'surface' &&
    (path[2] === 'raised' || path[2] === 'float' || path[2] === 'inset') &&
    path[3] === 'base'
  const flat = flatten(result.tree).filter(
    ({ path, token }) => !(include && !include.includes(path[0])) && !isBareRef(path, token),
  )
  const inkHex = result.color.shadowInk.hex
  const [inkR, inkG, inkB] = parseHex(inkHex)

  const rootLines: string[] = []
  let current = ''

  for (const { path, token } of flat) {
    if (path[0] !== current) {
      current = path[0]
      rootLines.push(sectionFor(current))
      if (current === 'shadow') rootLines.push(`  --shadow-color-rgb: ${inkR} ${inkG} ${inkB};`)
    }
    const name = cssVar(path)
    const value = token.$value
    if (isModeValue(value) && (token.$type === 'color' || token.$type === 'shadow')) {
      const pair = value as ModeValue<ColorValue | ShadowValue>
      rootLines.push(`  ${name}: ${cssModeValue(path, token, pair, colorFormat, inkHex, true, single)};`)
    } else {
      rootLines.push(`  ${name}: ${cssValue(path, token, { shadowInkHex: inkHex, colorFormat })};`)
    }
  }

  const reduced = flatten(result.tree)
    .filter(({ path }) => path[0] === 'motion' && (path[1] === 'duration' || path[1] === 'delay'))
    .map(({ path }) => {
      const name = cssVar(path)
      const reset = path[1] === 'duration' ? '0.01ms' : '0s'
      return `    ${name}: ${reset};`
    })

  const scheme = single ?? 'light dark'
  const modeBlocks =
    single === undefined
      ? `

/* 显式选择只改语境；light-dark() 的取值随 color-scheme 解析。 */
[data-color-mode="light"] {
  color-scheme: light;
}

[data-color-mode="dark"] {
  color-scheme: dark;
}`
      : ''
  const reducedBlock = reducedMotion
    ? `

/* 减少动效：时长与延迟瞬时切换；loop 不归零，循环由组件显式停。 */
@media (prefers-reduced-motion: reduce) {
  :root {
${reduced.join('\n')}
  }
}`
    : ''

  return `${header(colorFormat, single)}

:root {
  color-scheme: ${scheme};
${rootLines.join('\n')}
}${modeBlocks}${reducedBlock}
`
}
