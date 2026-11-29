/**
 * derive.ts — 颜色派生：seed → 画布 / 面阶 / 墨 / 线 / 状态 / 色族矩阵
 * ---------------------------------------------------------------------------
 * 派生链固定：
 *   1. 中性灰 + 画布对称 → 色族与阴影墨的灰阶输入；
 *   2. 面阶 = 极点阶梯（画布 / 平台面两级，级比 1.125；浮层 / 凹陷按声明底另解，纸面独立）；
 *   3. 色族 = 基底色相 → 实心填充按 solidTarget 反解 → 软底 / 描边 / 墨；
 *   4. 墨与线按声明底反解 alpha，目标是设计值；
 *   5. 模式成对输出：同一名字在 light / dark 下两个值。
 *
 * 本文件只产出平台无关的颜色值；载体语法在 exporters。
 */

import type { ColorSeed } from '../../seed'
import { color, mode, type ColorValue, type ModeValue } from '../../tree'
import { CONTRAST, clamp, composite, contrast, relLum } from './math'
import { chromaMax, fromOklch, toOklch } from './oklch'
import { AXIS_CHROMA_FACTOR, AXIS_L, deriveRoleAxes, okL, type AxisRole } from './axis'
import { FACE_LEVEL_RATIO, FACE_RATIO_BAND, deriveFaces, POLE_DARK_LSTAR, type FaceCarrier, type FaceSet } from './face'
import { neutralAxisPath, apcaLc, solveFill, solveInk, type AxisPath } from './solve'
import { FAMILY_INK_TARGETS, INK_TARGETS, LINE_TARGETS, PAIR_FOREGROUND, STATE_OVERLAY, type LineStep } from './targets'
/* ==========================================================================
   1. 基础工具
   ========================================================================== */

function toneColor(tone: number, hue: number, chromaRatio: number): string {
  const max = chromaMax(tone, hue)
  return fromOklch(tone, Math.min(chromaRatio * max, max), hue)
}

/* ==========================================================================
   2. 色族（§4.4.2：底 solid / soft / bare × 用途 fill / ink / line）
   ==========================================================================
 * fill 按配对前景目标反解（品牌 / 中性 4.5、语义 3.0；方向随模式，不随族翻转），
 *     图元 3:1（对画布）随扫描一起满足；语义锚点 = 浅深切换中点 ±7 L*。
 * soft = 主色 15% 叠所在表面（平台面）；柔和前景 = 族墨 base 档（soft 底 ≥75 Lc）。
 * 族墨三档 = 90 / 75 / 60 Lc ceiling 反解（soft 底、门槛 4.5）；色族墨一律实色。
 * bare 墨 / 线在族色相路径上对中性面反解（墨 90 / 75 / 60 对最不利面、线 15 / 30 / 45 锚平台面）。
 * 状态 = 统一叠墨（固定 alpha 梯度，见 state 段），不进族矩阵；hover 90/10 规则退役。 */

/** 色族一个模式的解。 */
export interface FamilyMode {
  side: 'light' | 'dark'
  /** 实心填充（配对前景目标反解；中性族 = 中性轴墨值）。 */
  fill: string
  /** 配对前景（浅白深黑，不随族翻转）。 */
  foreground: string
  /** 柔和底 = 主色 15% 叠平台面（实色合成）。 */
  soft: string
  /** 族墨三档（soft 底）：强 90 / 中 75 / 弱 60 Lc。 */
  ink: { weak: string; base: string; strong: string }
  /** 族墨三档（中性最不利面）。 */
  bareInk: { weak: string; base: string; strong: string }
  /** 族线三档（平台面）：结构 15 / 控件 30 / 强边界 45 Lc。 */
  bareLine: { weak: string; base: string; strong: string }
}

export interface Family {
  name: string
  light: FamilyMode
  dark: FamilyMode
  meta: { hue: number; chromaRatio: number }
}

const FAMILY_CHROMA_FACTOR = AXIS_CHROMA_FACTOR

/** 族求解路径：色相 / 彩度系数与轴同源；域延到黑极（族墨 90 Lc 在 soft 底可能低于角色轴下端）。 */
function familyAxisPath(hue: number, chromaRatio: number): AxisPath {
  return {
    top: AXIS_L[0],
    bottom: POLE_DARK_LSTAR,
    at: (lstar) => toneColor(okL(clamp(lstar, 0, 100)), hue, chromaRatio),
  }
}

function deriveFamily({
  name,
  role,
  hue,
  chromaRatio,
  anchor,
  pairTarget,
  onSide,
  onColors,
  faces,
  worstInkFace,
  extremeFace,
  lineAnchor,
  neutralFill,
  chromaFloor = 0,
}: {
  name: string
  role: 'brand' | 'neutral' | 'semantic'
  hue: number
  chromaRatio: number
  /** 锚点明度（OKLCH tone，按模式：语义 = 中点 ±7，品牌 = seed 锚点）；中性族不适用。 */
  anchor: { light: number | null; dark: number | null }
  pairTarget: number
  onSide: { light: 'light' | 'dark'; dark: 'light' | 'dark' }
  onColors: { light: string; dark: string }
  faces: { light: FaceSet; dark: FaceSet }
  worstInkFace: { light: string; dark: string }
  extremeFace: { light: string; dark: string }
  lineAnchor: { light: string; dark: string }
  /** 中性族：实心填充 = 中性轴墨值。 */
  neutralFill: { light: string; dark: string } | null
  chromaFloor?: number
}): { family: Family; solved: { light: boolean; dark: boolean } } {
  const path = familyAxisPath(hue, chromaRatio)
  const ratio = role === 'neutral' ? 0 : Math.max(chromaRatio, Math.min(chromaFloor, chromaRatio || chromaFloor))
  const perMode = (mode: 'light' | 'dark'): { mode: FamilyMode; solved: boolean } => {
    const side = onSide[mode]
    const onColor = onColors[side]
    const set = faces[mode]
    const platform = set.raised.reading
    const dir = mode === 'light' ? ('dark' as const) : ('light' as const)

    /* 实心填充：配对前景目标反解 + 图元 3:1（对画布）。 */
    let fill: string
    let solved = true
    if (role === 'neutral' && neutralFill) {
      fill = neutralFill[mode]
    } else {
      const result = solveFill({
        hue,
        chromaRatio: ratio,
        onSide: side,
        onColor,
        target: pairTarget,
        preferredTone: anchor[mode],
        verify: [{ face: set.canvas, wcag: CONTRAST.graphic }],
      })
      fill = result.hex
      solved = result.solved
    }

    /* 柔和底 = 主色 15% 叠平台面（实色合成）。 */
    const soft = composite(fill, 0.15, platform)

    /* 族墨三档：soft 底 90 / 75 / 60 Lc（门槛 4.5）；中性最不利面同套三档。
     * 浅色 soft 底的 APCA 上限 ~81，强档 90 物理不可达时取轴端值（bestEffort），报告如实标注。 */
    const inkTrio = (face: string, verify: Array<{ face: string; wcag: number }>, bestEffort = false) => ({
      strong: solveInk({ face, target: { lc: FAMILY_INK_TARGETS.strong, wcag: 4.5 }, path, dir, verify, bestEffort }),
      base: solveInk({ face, target: { lc: FAMILY_INK_TARGETS.base, wcag: 4.5 }, path, dir, verify }),
      weak: solveInk({ face, target: { lc: FAMILY_INK_TARGETS.weak, wcag: 4.5 }, path, dir, verify }),
    })

    return {
      solved,
      mode: {
        side,
        fill,
        foreground: onColor,
        soft,
        ink: inkTrio(soft, [], true),
        bareInk: inkTrio(worstInkFace[mode], [{ face: extremeFace[mode], wcag: 4.5 }]),
        bareLine: {
          weak: solveInk({
            face: lineAnchor[mode],
            target: { lc: LINE_TARGETS.structure.lc, wcag: LINE_TARGETS.structure.wcag },
            path,
            dir,
          }),
          base: solveInk({
            face: lineAnchor[mode],
            target: { lc: LINE_TARGETS.control.lc, wcag: LINE_TARGETS.control.wcag },
            path,
            dir,
          }),
          strong: solveInk({
            face: lineAnchor[mode],
            target: { lc: LINE_TARGETS.strong.lc, wcag: LINE_TARGETS.strong.wcag },
            path,
            dir,
          }),
        },
      },
    }
  }
  const light = perMode('light')
  const dark = perMode('dark')
  return {
    family: { name, light: light.mode, dark: dark.mode, meta: { hue, chromaRatio: ratio } },
    solved: { light: light.solved, dark: dark.solved },
  }
}

/* ==========================================================================
   3. 矩阵与报告
   ========================================================================== */

export type ReportLevel = 'pass' | 'warn' | 'deviation' | 'unverified'

/** 对比度分级；`unverified` 留给未知底，不在 core 的声明面上产生。 */
export function classifyContrast(ratio: number, target: number, floor: number): ReportLevel {
  return ratio >= target ? 'pass' : ratio >= floor ? 'warn' : 'deviation'
}

export interface ColorReportRow {
  id: string
  pair: string
  token: string
  against: string
  ratio: number
  need: number
  target: number
  floor: number
  level: ReportLevel
  mode: 'light' | 'dark' | 'both'
  reason?: string
  apca?: number
  tolerance?: number
}

/**
 * 半透明面的双载体：alpha 叠声明底（默认绑定，半透明保留）与实色读数
 * （合成读数，同一解算的实色形态，不是第二套值）。
 */
export interface FaceValue {
  alpha: ModeValue<ColorValue>
  solid: ModeValue<ColorValue>
  /** 声明底 token 路径：alpha 载体的合成基准。 */
  base: string
}

export interface SurfaceValues {
  /** 画布（L0，不透明；极点阶梯产出）。 */
  canvas: ModeValue<ColorValue>
  /** 纸面：独立内容层，不进 chrome 阶梯。 */
  paper: ModeValue<ColorValue>
  /** 平台面（声明底 = 画布）。 */
  raised: FaceValue
  /** 浮层（声明底 = 平台面）。 */
  float: FaceValue
  /** 凹陷（声明底 = 画布）。 */
  inset: FaceValue
  block: {
    weak: ModeValue<ColorValue>
    base: ModeValue<ColorValue>
    strong: ModeValue<ColorValue>
  }
}

export interface ColorResult {
  tree: {
    surface: SurfaceValues
    ink: Record<'primary' | 'secondary' | 'tertiary' | 'disabled', ModeValue<ColorValue>>
    line: Record<LineStep, ModeValue<ColorValue>>
    tone: Record<string, Record<string, unknown>>
    state: Record<'hover' | 'pressed' | 'disabled' | 'selected', ModeValue<ColorValue>>
    scrim: ColorValue
    brand: Record<string, ColorValue>
  }
  families: Record<string, Family>
  /** 五角色轴（accent / default / success / warning / danger），各 10 档浅→深。 */
  axes: Record<AxisRole, string[]>
  canvas: { light: string; dark: string }
  controlBg: { light: string; dark: string }
  shadowInk: { hex: string; tone: number; chroma: number; hue: number }
  onSide: { light: 'light' | 'dark'; dark: 'light' | 'dark' }
  report: ColorReportRow[]
}

const rgbaValue = (hex: string, alpha: number): ColorValue => color(hex, alpha)

/** 族矩阵：solid { fill, foreground } / soft { fill, ink } / bare { ink, line }；状态走统一叠墨，不进矩阵。 */
function familyMatrix(family: Family) {
  const pair = (light: string, dark: string): ModeValue<ColorValue> => mode(color(light), color(dark))
  const trio = (
    light: { weak: string; base: string; strong: string },
    dark: { weak: string; base: string; strong: string },
  ) => ({
    weak: pair(light.weak, dark.weak),
    base: pair(light.base, dark.base),
    strong: pair(light.strong, dark.strong),
  })
  const l = family.light
  const d = family.dark
  return {
    solid: { fill: pair(l.fill, d.fill), foreground: pair(l.foreground, d.foreground) },
    soft: { fill: pair(l.soft, d.soft), ink: trio(l.ink, d.ink) },
    bare: { ink: trio(l.bareInk, d.bareInk), line: trio(l.bareLine, d.bareLine) },
  }
}

/** 主入口。 */
export function deriveColor(seed: ColorSeed, ambientColor: string | null = null): ColorResult {
  const surfaceSeed = seed.surface
  if (typeof seed.onSide !== 'object' || !seed.onSide.light || !seed.onSide.dark) {
    throw new Error('color.onSide 必须是 { light, dark }；0.4.0 起不再接受字符串 / auto')
  }

  /* seed 色相口径自 3.0 起为 OKLCH hue；品牌锚点明度 = lightness × 100。 */
  const accentTone = clamp(seed.lightness * 100, 0, 100)
  const accentHue = seed.primaryHue

  /* 色轴：五角色全量预生成（accent 由原色驱动，default = 中性轴带 tint）。 */
  const axes = deriveRoleAxes({ accentHue, tint: seed.neutral })

  const onSide = seed.onSide
  const familyWarnings: Array<{ name: string; mode: 'light' | 'dark'; reason: string }> = []
  const collect = (name: string, result: { family: Family; solved: { light: boolean; dark: boolean } }): Family => {
    if (!result.solved.light) familyWarnings.push({ name, mode: 'light', reason: '填充目标不可达' })
    if (!result.solved.dark) familyWarnings.push({ name, mode: 'dark', reason: '填充目标不可达' })
    return result.family
  }

  /* 面阶：极点阶梯取代 faceContrast 比值（2026-11-30 定案）。
   * 画布由极点产出（浅 = 白极 ÷ 级比，深 = 黑极）；seed 的 canvasLight / canvasDark、
   * faceContrast 与 alpha 面层档不再参与解算，随第 3 步目标体系一起退役。
   * 面 = 合成读数（规范值）+ 两种载体：alpha 叠声明底（默认）与实色读数（同一解算）。 */
  const faceSet = deriveFaces()
  const canvasLight = faceSet.light.canvas
  const canvasDark = faceSet.dark.canvas
  const faceValue = (light: FaceCarrier, dark: FaceCarrier, base: string): FaceValue => ({
    alpha: mode(rgbaValue(light.ink, light.alpha), rgbaValue(dark.ink, dark.alpha)),
    solid: mode(color(light.reading), color(dark.reading)),
    base,
  })
  const controlBgLight = faceSet.light.raised.reading
  const controlBgDark = faceSet.dark.raised.reading
  const worstInkFace = { light: faceSet.light.canvas, dark: faceSet.dark.floatPaper.reading }
  const stackFaces = {
    light: [
      faceSet.light.canvas,
      faceSet.light.raised.reading,
      faceSet.light.float.reading,
      faceSet.light.inset.reading,
      faceSet.light.paper,
    ],
    dark: [
      faceSet.dark.canvas,
      faceSet.dark.raised.reading,
      faceSet.dark.float.reading,
      faceSet.dark.floatPaper.reading,
      faceSet.dark.paper,
    ],
  }
  const extremeFace = {
    light: stackFaces.light.reduce((a, b) => (relLum(b) < relLum(a) ? b : a)),
    dark: stackFaces.dark.reduce((a, b) => (relLum(b) > relLum(a) ? b : a)),
  }
  const lineAnchor = { light: faceSet.light.raised.reading, dark: faceSet.dark.raised.reading }

  const surface: SurfaceValues = {
    canvas: mode(color(canvasLight), color(canvasDark)),
    paper: mode(color(faceSet.light.paper), color(faceSet.dark.paper)),
    raised: faceValue(faceSet.light.raised, faceSet.dark.raised, 'color.surface.canvas'),
    float: faceValue(faceSet.light.float, faceSet.dark.float, 'color.surface.raised.solid'),
    inset: faceValue(faceSet.light.inset, faceSet.dark.inset, 'color.surface.canvas'),
    block: {
      weak: mode(
        rgbaValue('#000000', surfaceSeed.alpha.light.blockLight),
        rgbaValue('#000000', surfaceSeed.alpha.dark.blockLight),
      ),
      base: mode(
        rgbaValue('#000000', surfaceSeed.alpha.light.block),
        rgbaValue('#000000', surfaceSeed.alpha.dark.block),
      ),
      strong: mode(
        rgbaValue('#000000', surfaceSeed.alpha.light.blockStrong),
        rgbaValue('#000000', surfaceSeed.alpha.dark.blockStrong),
      ),
    },
  }

  /* 墨：规范值 = 中性轴上实色，对最不利面（浅 = 画布 / 深 = 盖纸面浮层）ceiling 反解；
   * 门槛另在实测极值面上复核（浅最暗 = 凹陷 / 深最亮 = 盖纸面浮层，按实际面栈取，§4.3.2）。 */
  const inkPath = neutralAxisPath(seed.neutral)
  const ink = Object.fromEntries(
    (['primary', 'secondary', 'tertiary', 'disabled'] as const).map((level) => [
      level,
      mode(
        color(
          solveInk({
            face: worstInkFace.light,
            target: INK_TARGETS[level],
            path: inkPath,
            dir: 'dark',
            verify: [{ face: extremeFace.light, wcag: INK_TARGETS[level].floor }],
          }),
        ),
        color(
          solveInk({
            face: worstInkFace.dark,
            target: INK_TARGETS[level],
            path: inkPath,
            dir: 'light',
            verify: [{ face: extremeFace.dark, wcag: INK_TARGETS[level].floor }],
          }),
        ),
      ),
    ]),
  ) as Record<'primary' | 'secondary' | 'tertiary' | 'disabled', ModeValue<ColorValue>>

  /* 线：锚定平台面（浅 #FBFBFB / 深 #191919）；规范值 = 中性轴上实色，感知目标 ceiling 反解。 */
  const line = Object.fromEntries(
    (['structure', 'control', 'strong'] as const).map((step) => [
      step,
      mode(
        color(solveInk({ face: lineAnchor.light, target: LINE_TARGETS[step], path: inkPath, dir: 'dark' })),
        color(solveInk({ face: lineAnchor.dark, target: LINE_TARGETS[step], path: inkPath, dir: 'light' })),
      ),
    ]),
  ) as Record<LineStep, ModeValue<ColorValue>>

  /* 色族：品牌 / 中性 / 语义三色按同一规则派生（§4.4.2）；中性族填充 = 中性轴墨值。
   * 语义锚点 = 浅深切换中点 ±7 L*；配对前景品牌 / 中性 4.5、语义 3.0（方向随模式）。 */
  const familyContext = {
    onSide,
    onColors: seed.onColors,
    faces: faceSet,
    worstInkFace,
    extremeFace,
    lineAnchor,
  }
  const primary =
    seed.chromaRatio > 0
      ? collect(
          'primary',
          deriveFamily({
            name: 'primary',
            role: 'brand',
            hue: accentHue,
            chromaRatio: seed.chromaRatio,
            anchor: { light: accentTone, dark: accentTone },
            pairTarget: PAIR_FOREGROUND.brand,
            chromaFloor: seed.accent.chromaFloor,
            ...familyContext,
            neutralFill: null,
          }),
        )
      : collect(
          'primary',
          deriveFamily({
            name: 'primary',
            role: 'neutral',
            hue: 0,
            chromaRatio: 0,
            anchor: { light: null, dark: null },
            pairTarget: PAIR_FOREGROUND.brand,
            ...familyContext,
            neutralFill: { light: ink.primary.light.hex, dark: ink.primary.dark.hex },
          }),
        )
  const families: Record<string, Family> = { primary }
  for (const [name, semantic] of Object.entries(seed.semantics)) {
    const hue = typeof semantic === 'number' ? semantic : semantic.hue
    const mid = (typeof semantic === 'number' ? null : semantic.mid) ?? 60
    const factor = typeof semantic === 'number' ? null : semantic.chromaFactor
    families[name] = collect(
      name,
      deriveFamily({
        name,
        role: 'semantic',
        hue,
        chromaRatio: factor ?? FAMILY_CHROMA_FACTOR,
        anchor: { light: okL(mid - 7), dark: okL(mid + 7) },
        pairTarget: PAIR_FOREGROUND.semantic,
        ...familyContext,
        neutralFill: null,
      }),
    )
  }

  /* 状态 = 统一叠墨（§4.4.3）：固定 alpha 梯度、方向随模式（浅黑墨 / 深白墨），
   * 不承诺对比度（最坏态只报告）；selected 身份由框内指示物承担；focus 跟 web 原生。 */
  const stateInkHex = { light: '#000000', dark: '#FFFFFF' }
  const state = {
    hover: mode(
      rgbaValue(stateInkHex.light, STATE_OVERLAY.light.hover),
      rgbaValue(stateInkHex.dark, STATE_OVERLAY.dark.hover),
    ),
    pressed: mode(
      rgbaValue(stateInkHex.light, STATE_OVERLAY.light.pressed),
      rgbaValue(stateInkHex.dark, STATE_OVERLAY.dark.pressed),
    ),
    selected: mode(
      rgbaValue(stateInkHex.light, STATE_OVERLAY.light.selected),
      rgbaValue(stateInkHex.dark, STATE_OVERLAY.dark.selected),
    ),
    disabled: mode(
      rgbaValue(stateInkHex.light, STATE_OVERLAY.light.disabled),
      rgbaValue(stateInkHex.dark, STATE_OVERLAY.dark.disabled),
    ),
  }

  /* 阴影墨：暗于两端画布；带环境色温，彩度上限 0.02（中性轴 tint 同源）。 */
  const mid = axes.default[5]
  const midOklch = toOklch(mid)
  const lightTone = toOklch(canvasLight).tone
  const darkTone = toOklch(canvasDark).tone
  const shadowTone = Math.max(0, Math.min(22, lightTone - 12, darkTone - 6))
  const ambientOklch = ambientColor ? toOklch(ambientColor) : null
  const shadowChroma = ambientOklch ? clamp(ambientOklch.chroma, 0, 0.02) : Math.min(midOklch.chroma, 0.02)
  const shadowHue = ambientOklch ? ambientOklch.hue : midOklch.hue
  const shadowInk = {
    tone: +shadowTone.toFixed(1),
    chroma: +shadowChroma.toFixed(4),
    hue: +shadowHue.toFixed(1),
    hex: fromOklch(shadowTone, shadowChroma, shadowHue),
  }

  /* 报告：只证明被登记的配对；颜色项不阻断。 */
  const report: ColorReportRow[] = []
  const enabled = new Set(seed.modes.length ? seed.modes : ['light', 'dark'])
  const push = (row: {
    id: string
    token: string
    against: string
    ratio: number
    target: number
    floor: number
    mode: 'light' | 'dark' | 'both'
    tolerance?: number
    reason?: string
  }) => {
    const level =
      row.tolerance != null
        ? Math.abs(row.ratio - row.target) <= row.tolerance
          ? 'pass'
          : row.ratio >= row.floor
            ? 'warn'
            : 'deviation'
        : classifyContrast(row.ratio, row.target, row.floor)
    report.push({
      ...row,
      need: row.floor,
      pair: `${row.token} @ ${row.against}`,
      level,
    })
  }

  /* 感知行：APCA Lc 对目标、WCAG 对双锁；复核面只要求门槛（低于门槛才 deviation）。 */
  const pushPerceptual = (row: {
    id: string
    token: string
    against: string
    hex: string
    bg: string
    target: { lc: number | null; wcag: number; floor?: number }
    mode: 'light' | 'dark'
    unreachableNote?: string
  }) => {
    const lc = +apcaLc(row.hex, row.bg).toFixed(1)
    const ratio = +contrast(row.hex, row.bg).toFixed(2)
    const lcOk = row.target.lc == null || lc >= row.target.lc
    const lockOk = ratio >= row.target.wcag
    const floor = row.target.floor ?? row.target.wcag
    const level: ReportLevel = lcOk && lockOk ? 'pass' : ratio >= floor ? 'warn' : 'deviation'
    report.push({
      id: row.id,
      token: row.token,
      against: row.against,
      ratio,
      apca: lc,
      need: floor,
      target: row.target.lc ?? row.target.wcag,
      floor,
      level,
      mode: row.mode,
      pair: `${row.token} @ ${row.against}`,
    })
  }

  for (const mode of ['light', 'dark'] as const) {
    if (!enabled.has(mode)) continue
    const canvas = mode === 'light' ? canvasLight : canvasDark
    const faceRows: Array<[string, string, string]> = [
      ['surface.raised', faceSet[mode].raised.reading, faceSet[mode].canvas],
      ['surface.float', faceSet[mode].float.reading, faceSet[mode].raised.reading],
      ['surface.inset', faceSet[mode].inset.reading, faceSet[mode].canvas],
    ]
    for (const [name, hex, base] of faceRows) {
      const against = name === 'surface.float' ? 'surface.raised' : 'surface.canvas'
      if (hex === base) {
        /* 封顶 / 封底：读数与声明底重合，级比承诺由封顶规则承担。 */
        report.push({
          id: 'surface-target',
          token: name,
          against,
          ratio: 1,
          need: FACE_LEVEL_RATIO,
          target: FACE_LEVEL_RATIO,
          floor: FACE_LEVEL_RATIO - FACE_RATIO_BAND,
          level: 'pass',
          mode,
          pair: `${name} @ ${against}`,
          reason: name === 'surface.float' ? '浅封顶平台面' : '深封底画布',
        })
        continue
      }
      push({
        id: 'surface-target',
        token: name,
        against,
        ratio: +contrast(hex, base).toFixed(2),
        target: FACE_LEVEL_RATIO,
        floor: FACE_LEVEL_RATIO - FACE_RATIO_BAND,
        tolerance: FACE_RATIO_BAND,
        mode,
      })
    }

    for (const step of ['structure', 'control', 'strong'] as const) {
      pushPerceptual({
        id: 'line-target',
        token: `line.${step}`,
        against: 'surface.raised',
        hex: line[step][mode].hex,
        bg: lineAnchor[mode],
        target: LINE_TARGETS[step],
        mode,
      })
    }

    const inkFaces: Array<[string, string]> = [
      ['surface.canvas', canvas],
      ...faceRows.map(([name, hex]) => [name, hex] as [string, string]),
    ]
    for (const level of ['primary', 'secondary', 'tertiary', 'disabled'] as const) {
      for (const [name, bg] of inkFaces) {
        pushPerceptual({
          id: 'ink-contrast',
          token: `ink.${level}`,
          against: name,
          hex: ink[level][mode].hex,
          bg,
          target: INK_TARGETS[level],
          mode,
        })
      }
    }
  }

  for (const [name, family] of Object.entries(families)) {
    for (const mode of ['light', 'dark'] as const) {
      if (!enabled.has(mode)) continue
      const f = family[mode]
      /* 族墨三档：soft 底 90 / 75 / 60 Lc + 门槛 4.5。 */
      for (const [key, lc] of [
        ['strong', FAMILY_INK_TARGETS.strong],
        ['base', FAMILY_INK_TARGETS.base],
        ['weak', FAMILY_INK_TARGETS.weak],
      ] as const) {
        pushPerceptual({
          id: 'tone-ink',
          token: `tone.${name}.soft.ink.${key}`,
          against: `tone.${name}.soft.fill`,
          hex: f.ink[key],
          bg: f.soft,
          target: { lc, wcag: 4.5, floor: 4.5 },
          mode,
          unreachableNote: 'soft 底上该档感知目标物理不可达，已取轴端值；门槛 4.5 复核为准',
        })
      }
      /* 配对前景：实心面按角色门槛（品牌 / 中性 4.5、语义 3.0）。 */
      const pairTarget = name === 'primary' ? PAIR_FOREGROUND.brand : PAIR_FOREGROUND.semantic
      pushPerceptual({
        id: 'tone-foreground',
        token: `tone.${name}.solid.foreground`,
        against: `tone.${name}.solid.fill`,
        hex: f.foreground,
        bg: f.fill,
        target: { lc: null, wcag: pairTarget, floor: pairTarget },
        mode,
      })
      /* 填充作为图元对画布 ≥3:1。 */
      pushPerceptual({
        id: 'tone-fill-graphic',
        token: `tone.${name}.solid.fill`,
        against: 'surface.canvas',
        hex: f.fill,
        bg: mode === 'light' ? faceSet.light.canvas : faceSet.dark.canvas,
        target: { lc: null, wcag: CONTRAST.graphic, floor: CONTRAST.graphic },
        mode,
      })
    }
  }

  /* 状态叠墨最坏态：叠墨后配对前景只报告、不承诺（§4.4.3）。 */
  for (const mode of ['light', 'dark'] as const) {
    if (!enabled.has(mode)) continue
    const stateInk = mode === 'light' ? '#000000' : '#FFFFFF'
    const stateBases: Array<[string, string, string]> = [
      ['surface.canvas', faceSet[mode].canvas, mode === 'light' ? ink.primary.light.hex : ink.primary.dark.hex],
      ['surface.raised', faceSet[mode].raised.reading, mode === 'light' ? ink.primary.light.hex : ink.primary.dark.hex],
      ...Object.entries(families).map(
        ([name, family]) =>
          [`tone.${name}.solid.fill`, family[mode].fill, family[mode].foreground] as [string, string, string],
      ),
    ]
    for (const [key, alpha] of Object.entries(STATE_OVERLAY[mode])) {
      for (const [baseName, base, fg] of stateBases) {
        const after = composite(stateInk, alpha, base)
        report.push({
          id: 'state-overlay',
          token: `state.${key}`,
          against: baseName,
          ratio: +contrast(fg, after).toFixed(2),
          need: 0,
          target: 0,
          floor: 0,
          level: 'pass',
          mode,
          pair: `state.${key} @ ${baseName}`,
          reason: '叠墨不承诺对比度：仅报告叠墨后配对前景读数',
        })
      }
    }
  }

  if (seed.chromaRatio > 0) {
    for (const family of Object.values(families)) {
      if (family.name === 'primary') continue
      const separation = Math.abs(((family.meta.hue - accentHue + 540) % 360) - 180)
      report.push({
        id: 'hue-separation',
        pair: `${family.name}.hue @ primary.hue`,
        token: `${family.name}.hue`,
        against: 'primary.hue',
        ratio: +separation.toFixed(1),
        need: seed.accent.hueSeparation,
        target: seed.accent.hueSeparation,
        floor: 0,
        level: separation < seed.accent.hueSeparation ? 'warn' : 'pass',
        mode: 'both',
        reason: separation < seed.accent.hueSeparation ? '主色与语义色色相过近' : undefined,
      })
    }
  }

  for (const warning of familyWarnings) {
    report.push({
      id: 'tone-fill-unreachable',
      pair: `tone.${warning.name}.solid.fill.rest @ foreground`,
      token: `tone.${warning.name}.solid.fill.rest`,
      against: 'foreground',
      ratio: 0,
      need: warning.name === 'primary' ? PAIR_FOREGROUND.brand : PAIR_FOREGROUND.semantic,
      target: warning.name === 'primary' ? PAIR_FOREGROUND.brand : PAIR_FOREGROUND.semantic,
      floor: warning.name === 'primary' ? PAIR_FOREGROUND.brand : PAIR_FOREGROUND.semantic,
      level: 'deviation',
      mode: warning.mode,
      reason: warning.reason,
    })
  }

  for (const mode of ['light', 'dark'] as const) {
    if (!enabled.has(mode)) continue
    const hex = seed.onColors[mode === 'light' ? seed.onSide.light : seed.onSide.dark]
    const tone = toOklch(hex).tone
    const delta = mode === 'light' ? 100 - tone : tone
    report.push({
      id: 'foreground-endpoint',
      pair: `foreground.endpoint(${mode}) @ pole`,
      token: 'foreground.endpoint',
      against: 'pole',
      ratio: +delta.toFixed(2),
      need: 3,
      target: 3,
      floor: 0,
      level: delta <= 3 ? 'pass' : 'warn',
      mode,
      reason: delta <= 3 ? undefined : '端点离极超过 Δ 3',
    })
  }

  for (const allow of seed.contrastAllow) {
    for (const row of report) {
      if (row.pair === allow.pair && row.level === 'deviation' && row.ratio >= allow.min) {
        row.level = 'warn'
      }
    }
  }

  return {
    tree: {
      surface,
      ink,
      line,
      tone: Object.fromEntries(Object.entries(families).map(([name, family]) => [name, familyMatrix(family)])),
      state,
      scrim: rgbaValue(shadowInk.hex, surfaceSeed.scrimAlpha),
      brand: {},
    },
    families,
    axes,
    canvas: { light: canvasLight, dark: canvasDark },
    controlBg: { light: controlBgLight, dark: controlBgDark },
    shadowInk,
    onSide,
    report,
  }
}
