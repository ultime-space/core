/**
 * 颜色派生：seed → 面阶 / 墨 / 线 / 状态 / 色族矩阵 / 报告。
 * 模式成对输出：同一名字在 light / dark 下两个值。
 * 本文件只产出平台无关的颜色值；载体语法在 exporters。
 */

import type { ColorSeed } from '../../seed'
import { color, mode, type ColorValue, type ModeValue } from '../../tree'
import { cam16DeltaE, cam16FromHex, cam16Ucs, hueDelta } from './cam16'
import { solveHue } from './correct'
import { CONTRAST, clamp, composite, contrast, lstar, relLum } from './math'
import { chromaMax, fromOklch, oklchToHex, toOklch } from './oklch'
import {
  AXIS_CHROMA_FACTOR,
  AXIS_L,
  chromaEnvelope,
  chromaRatioAt,
  createTintAt,
  deriveRoleAxes,
  okL,
  toneForLstar,
  toneLstar,
  type AxisRole,
} from './axis'
import { FACE_LEVEL_RATIO, FACE_RATIO_BAND, deriveFaces, POLE_DARK_LSTAR, type FaceCarrier, type FaceSet } from './face'
import { neutralAxisPath, solveFill, solveInk, type AxisPath } from './solve'
import {
  FAMILY_INK_TARGETS,
  INK_TARGETS,
  LINE_TARGETS,
  PAIR_FOREGROUND,
  STATE_ALPHA,
  STATE_INK,
  type ContrastTarget,
  type LineStep,
  type StateStep,
} from './targets'
function toneColor(tone: number, hue: number, chromaRatio: number): string {
  const max = chromaMax(tone, hue)
  return oklchToHex(tone, Math.min(chromaRatio * max, max), hue)
}

/** 族锚点的 CAM16 色相角；锚点本身按 OKLCH 计算后再量。 */
function anchorHue(hue: number, chromaRatio: number, tone: number): number {
  const max = chromaMax(tone, hue)
  return cam16FromHex(oklchToHex(tone, Math.min(chromaRatio * max, max), hue)).h
}

/** 轴逐档校正：保每档的目标 CIE L*，只改 OKLCH H。 */
function correctAxis(hexes: string[], targetH: number | null, factor: number): string[] {
  if (targetH == null) return hexes
  return hexes.map((hex, index) => {
    const start = toOklch(hex)
    if (start.chroma < 1e-4) return hex
    const result = solveHue({
      targetH,
      startHue: start.hue,
      originalHex: hex,
      atHue: (hue) => {
        const lstar = AXIS_L[index]
        const ratio = chromaRatioAt(lstar, factor)
        const tone = toneForLstar(lstar, hue, ratio)
        const max = chromaMax(tone, hue)
        return { hex: oklchToHex(tone, Math.min(ratio * max, max), hue) }
      },
    })
    return result.hex
  })
}

/**
 * 色族矩阵（底 solid / soft / bare × 用途 fill / ink / line）：
 * fill 按配对前景目标反解、图元 3:1（对画布）随扫描满足；soft = 主色 15% 叠平台面，
 * 柔和前景 = 族墨 base 档；族墨三档 / bare 墨线 = ceiling 反解的实色；
 * 状态不进族矩阵（统一叠墨，见 state 段）。
 */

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
  /** 自动前景选择结果（仅锁定填充、未锁前景时存在）：两端端点是否满足配对目标。 */
  autoForegroundOk?: boolean
}

export interface Family {
  name: string
  light: FamilyMode
  dark: FamilyMode
  meta: { hue: number; chromaRatio: number }
  /** 锁定槽位状态（seed.color.locks）；未锁定任何槽位时省略。 */
  locked?: { fill: boolean; foreground: boolean }
}

const FAMILY_CHROMA_FACTOR = AXIS_CHROMA_FACTOR

/** 族求解路径：色相 / 彩度系数与轴同源；域延到黑极（族墨 90 Lc 在 soft 底可能低于角色轴下端）。 */
function familyAxisPath(hue: number, chromaFactor: number, chromaFloor: number): AxisPath {
  return {
    top: AXIS_L[0],
    bottom: POLE_DARK_LSTAR,
    at: (lstar) => toneColor(okL(clamp(lstar, 0, 100)), hue, chromaRatioAt(lstar, chromaFactor, chromaFloor)),
  }
}

function deriveFamily({
  name,
  role,
  hue,
  chromaRatio,
  anchor,
  anchorLstar,
  pairTarget,
  onSide,
  onColors,
  faces,
  worstInkFace,
  extremeFace,
  lineAnchor,
  neutralFill,
  chromaFloor = 0,
  targetH = null,
  onHue,
  lockedFill = null,
  lockedForeground = null,
}: {
  name: string
  role: 'brand' | 'neutral' | 'semantic'
  hue: number
  chromaRatio: number
  /** 锚点明度（OKLCH tone；品牌 = seed 锚点）；语义族改用 `anchorLstar`。 */
  anchor: { light: number | null; dark: number | null }
  /** 锚点 CIE L*（语义族 = 中点 ±7）；给定时优先于 `anchor`。 */
  anchorLstar?: { light: number | null; dark: number | null }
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
  /** 族锚点的 CAM16 H；null = 中性 / 不校正（primary 的 chromaRatio = 0）。 */
  targetH?: number | null
  /** 色相审计收集器；只收校正范围内的值。 */
  onHue?: (entry: HueAuditEntry) => void
  /** 锁定填充：原样输出，跳过求解、色相校正与白极回退。 */
  lockedFill?: string | null
  /** 锁定配对前景：原样输出（配对审计仍按实际值）。 */
  lockedForeground?: string | null
}): { family: Family; solved: { light: boolean; dark: boolean } } {
  const baseFactor = role === 'neutral' ? 0 : clamp(chromaRatio, 0, 1)
  const floor = role === 'neutral' ? 0 : clamp(chromaFloor, 0, 1)
  const perMode = (mode: 'light' | 'dark'): { mode: FamilyMode; solved: boolean } => {
    const side = onSide[mode]
    const onColor = onColors[side]
    const set = faces[mode]
    const platform = set.raised.reading
    const dir = mode === 'light' ? ('dark' as const) : ('light' as const)

    /* 实心填充：配对前景目标反解 + 图元 3:1（对画布）；有 CAM16 目标时按 H 复解。 */
    const fillAt = (candidateHue: number) => {
      const preferredTone =
        anchorLstar?.[mode] != null
          ? toneForLstar(anchorLstar[mode]!, candidateHue, chromaRatioAt(anchorLstar[mode]!, baseFactor, floor))
          : anchor[mode]
      return solveFill({
        hue: candidateHue,
        chromaRatio: baseFactor,
        chromaAt: (tone) => chromaRatioAt(toneLstar(tone), baseFactor, floor),
        onSide: side,
        onColor,
        target: pairTarget,
        preferredTone,
        verify: [{ face: set.canvas, wcag: CONTRAST.graphic }],
      })
    }

    let fill: string
    let solved = true
    let autoForegroundOk: boolean | undefined
    if (lockedFill != null) {
      /* 锁定填充：原样输出；依赖槽位按实际值重算，不走求解与色相校正。 */
      fill = lockedFill
    } else if (role === 'neutral' && neutralFill) {
      fill = neutralFill[mode]
    } else if (targetH != null) {
      const baseFill = fillAt(hue)
      const result = solveHue({
        targetH,
        startHue: hue,
        originalHex: baseFill.hex,
        atHue: (candidateHue) => ({ hex: fillAt(candidateHue).hex }),
      })
      fill = result.hex
      solved = result.hex === baseFill.hex ? baseFill.solved : fillAt(result.hue).solved
      onHue?.({
        token: `color.tone.${name}.solid.fill`,
        mode,
        targetH,
        beforeHex: baseFill.hex,
        afterHex: fill,
        corrected: result.corrected,
        skipped: result.skipped,
      })
    } else {
      const result = fillAt(hue)
      fill = result.hex
      solved = result.solved
    }

    /* 前景：锁定 > 自动（仅锁定填充时）> 同侧端点。自动取两端点中对比更高者。 */
    let foreground = onColor
    if (lockedForeground != null) {
      foreground = lockedForeground
    } else if (lockedFill != null) {
      const first = contrast(onColors.light, fill)
      const second = contrast(onColors.dark, fill)
      foreground = first >= second ? onColors.light : onColors.dark
      autoForegroundOk = Math.max(first, second) >= pairTarget
    }

    /* 柔和底 = 主色 15% 叠平台面（实色合成）。 */
    const soft = composite(fill, 0.15, platform)
    if (targetH != null) {
      onHue?.({
        token: `color.tone.${name}.soft.fill`,
        mode,
        targetH,
        beforeHex: soft,
        afterHex: soft,
        corrected: false,
        skipped: false,
        reason: '由 solid.fill 合成，不单独校正',
      })
    }

    const inkAt = (
      candidateHue: number,
      face: string,
      target: ContrastTarget,
      verify: Array<{ face: string; wcag: number }>,
      bestEffort: boolean,
    ): string => {
      const path = familyAxisPath(candidateHue, baseFactor, floor)
      return solveInk({ face, target, path, dir, verify, bestEffort })
    }
    const solveInkValue = (
      token: string,
      face: string,
      target: ContrastTarget,
      verify: Array<{ face: string; wcag: number }>,
    ): string => {
      const base = inkAt(hue, face, target, verify, false)
      if (targetH == null) return base
      const result = solveHue({
        targetH,
        startHue: hue,
        originalHex: base,
        atHue: (candidateHue) => ({ hex: inkAt(candidateHue, face, target, verify, true) }),
      })
      onHue?.({
        token: `color.tone.${name}.${token}`,
        mode,
        targetH,
        beforeHex: base,
        afterHex: result.hex,
        corrected: result.corrected,
        skipped: result.skipped,
      })
      return result.hex
    }

    /* 族墨三档：soft 底 7 / 4.5 / 3（WCAG）；中性最不利面同套三档。 */
    const inkTrio = (face: string, verify: Array<{ face: string; wcag: number }>, prefix: string) => ({
      strong: solveInkValue(`${prefix}.strong`, face, { target: FAMILY_INK_TARGETS.strong, gate: 4.5 }, verify),
      base: solveInkValue(`${prefix}.base`, face, { target: FAMILY_INK_TARGETS.base, gate: 4.5 }, verify),
      weak: solveInkValue(`${prefix}.weak`, face, { target: FAMILY_INK_TARGETS.weak, gate: 3 }, verify),
    })

    return {
      solved,
      mode: {
        side,
        fill,
        foreground,
        soft,
        ink: inkTrio(soft, [], 'soft.ink'),
        bareInk: inkTrio(worstInkFace[mode], [{ face: extremeFace[mode], wcag: 4.5 }], 'bare.ink'),
        bareLine: {
          weak: solveInkValue('bare.line.weak', lineAnchor[mode], LINE_TARGETS.structure, []),
          base: solveInkValue('bare.line.base', lineAnchor[mode], LINE_TARGETS.control, []),
          strong: solveInkValue('bare.line.strong', lineAnchor[mode], LINE_TARGETS.strong, []),
        },
        ...(autoForegroundOk === undefined ? {} : { autoForegroundOk }),
      },
    }
  }
  const light = perMode('light')
  const dark = perMode('dark')
  return {
    family: {
      name,
      light: light.mode,
      dark: dark.mode,
      meta: { hue, chromaRatio: baseFactor },
      ...(lockedFill != null || lockedForeground != null
        ? { locked: { fill: lockedFill != null, foreground: lockedForeground != null } }
        : {}),
    },
    solved: { light: light.solved, dark: dark.solved },
  }
}

/* ==========================================================================
   矩阵与报告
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

export interface StateValues {
  /** 墨材料：黑墨 / 白墨（单值，下游按底选墨时取用）。 */
  ink: { dark: ColorValue; light: ColorValue }
  /** 统一 alpha 阶梯：disabled / hover / selected / pressed。 */
  amount: Record<StateStep, number>
  /** 官方同侧载体：浅色黑墨、深色白墨。 */
  hover: ModeValue<ColorValue>
  selected: ModeValue<ColorValue>
  pressed: ModeValue<ColorValue>
  disabled: ModeValue<ColorValue>
}

export type AuditMetric = 'contrast' | 'hue' | 'gamut' | 'chroma'

export interface AuditLevelCount {
  pass: number
  warn: number
  deviation: number
}

export interface AuditCoverage {
  expected: number
  actual: number
  missing: number
}

export interface HueAuditIssue {
  code?: string
  token: string
  mode: 'light' | 'dark' | 'both'
  targetH: number
  actualH: number
  deltaH: number
  deltaE: number
  corrected: boolean
  reason?: string
}

export interface GamutAuditIssue {
  code?: string
  token: string
  mode: 'light' | 'dark' | 'both'
  requested: { tone: number; chroma: number; hue: number }
  mapped: string
  deltaE: number
}

export interface ChromaAuditIssue {
  token: string
  family: string
  mode: 'light' | 'dark'
  tone: number
  axisC: number
  familyC: number
  delta: number
  reason?: string
}

export interface ColorAudit {
  summary: Record<AuditMetric, AuditLevelCount>
  coverage: Record<AuditMetric, AuditCoverage>
  issues: {
    hue: HueAuditIssue[]
    gamut: GamutAuditIssue[]
    chroma: ChromaAuditIssue[]
    contrast: ColorReportRow[]
  }
}

interface HueAuditEntry {
  token: string
  mode: 'light' | 'dark' | 'both'
  targetH: number
  beforeHex: string
  afterHex: string
  corrected: boolean
  skipped: boolean
  reason?: string
}

export interface ColorResult {
  tree: {
    surface: SurfaceValues
    ink: Record<'primary' | 'secondary' | 'tertiary' | 'disabled', ModeValue<ColorValue>>
    line: Record<LineStep, ModeValue<ColorValue>>
    tone: Record<string, Record<string, unknown>>
    state: StateValues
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
  audit: ColorAudit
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

function buildAudit({
  seed,
  families,
  report,
  hueEntries,
  gamutValues,
}: {
  seed: ColorSeed
  families: Record<string, Family>
  report: ColorReportRow[]
  hueEntries: HueAuditEntry[]
  gamutValues: Array<{ token: string; mode: 'light' | 'dark' | 'both'; hex: string }>
}): ColorAudit {
  const hueIssues: HueAuditIssue[] = []
  let huePass = 0
  let hueWarn = 0
  let hueDeviation = 0
  let hueActual = 0
  for (const entry of hueEntries) {
    const before = cam16FromHex(entry.beforeHex)
    const after = cam16FromHex(entry.afterHex)
    if (after.C < 8) continue
    hueActual++
    const deltaH = hueDelta(after.h, entry.targetH)
    const deltaE = cam16DeltaE(cam16Ucs(before), cam16Ucs(after))
    if (deltaH <= 1 + 1e-6) {
      huePass++
      continue
    }
    if (deltaH <= 2 + 1e-6 || entry.reason) hueWarn++
    else hueDeviation++
    hueIssues.push({
      code: deltaH > 2 && !entry.reason ? 'color.hue-unreachable' : undefined,
      token: entry.token,
      mode: entry.mode,
      targetH: +entry.targetH.toFixed(2),
      actualH: +after.h.toFixed(2),
      deltaH: +deltaH.toFixed(2),
      deltaE: +deltaE.toFixed(3),
      corrected: entry.corrected,
      reason: entry.reason,
    })
  }
  hueIssues.sort((a, b) => a.token.localeCompare(b.token) || a.mode.localeCompare(b.mode))

  const chromaIssues: ChromaAuditIssue[] = []
  let chromaPass = 0
  let chromaWarn = 0
  let chromaExpected = 0
  for (const family of Object.values(families)) {
    if (family.meta.chromaRatio <= 0) continue
    for (const mode of ['light', 'dark'] as const) {
      const values: Array<[string, string]> = [
        ['solid.fill', family[mode].fill],
        ...Object.entries(family[mode].ink).map(([key, value]) => [`soft.ink.${key}`, value] as [string, string]),
        ...Object.entries(family[mode].bareInk).map(([key, value]) => [`bare.ink.${key}`, value] as [string, string]),
        ...Object.entries(family[mode].bareLine).map(([key, value]) => [`bare.line.${key}`, value] as [string, string]),
      ]
      for (const [slot, hex] of values) {
        chromaExpected++
        const ok = toOklch(hex)
        const tone = lstar(hex)
        const max = chromaMax(ok.tone, ok.hue)
        const factor = family.meta.chromaRatio
        const floor = seed.accent.chromaFloor
        const axisC = chromaRatioAt(tone, factor, floor) * max
        const delta = ok.chroma - axisC
        const tolerance = Math.max(0.005, 0.02 * max)
        if (Math.abs(delta) <= tolerance) {
          chromaPass++
          continue
        }
        chromaWarn++
        chromaIssues.push({
          token: `color.tone.${family.name}.${slot}`,
          family: family.name,
          mode,
          tone: +tone.toFixed(2),
          axisC: +axisC.toFixed(4),
          familyC: +ok.chroma.toFixed(4),
          delta: +delta.toFixed(4),
          reason: factor * chromaEnvelope(tone) < floor ? 'chromaFloor 生效' : undefined,
        })
      }
    }
  }
  chromaIssues.sort((a, b) => a.family.localeCompare(b.family) || a.tone - b.tone || a.mode.localeCompare(b.mode))

  const gamutIssues: GamutAuditIssue[] = []
  let gamutPass = 0
  let gamutWarn = 0
  for (const item of gamutValues) {
    const ok = toOklch(item.hex)
    const max = chromaMax(ok.tone, ok.hue)
    if (ok.chroma <= max + 1e-6) {
      gamutPass++
      continue
    }
    gamutWarn++
    gamutIssues.push({
      code: 'color.gamut-deviation',
      token: item.token,
      mode: item.mode,
      requested: { tone: +ok.tone.toFixed(2), chroma: +ok.chroma.toFixed(4), hue: +ok.hue.toFixed(2) },
      mapped: item.hex,
      deltaE: 0,
    })
  }
  gamutIssues.sort((a, b) => a.token.localeCompare(b.token) || a.mode.localeCompare(b.mode))

  const contrast: AuditLevelCount = { pass: 0, warn: 0, deviation: 0 }
  for (const row of report) {
    if (row.level === 'pass') contrast.pass++
    else if (row.level === 'warn') contrast.warn++
    else if (row.level === 'deviation') contrast.deviation++
  }

  return {
    summary: {
      contrast,
      hue: { pass: huePass, warn: hueWarn, deviation: hueDeviation },
      gamut: { pass: gamutPass, warn: gamutWarn, deviation: 0 },
      chroma: { pass: chromaPass, warn: chromaWarn, deviation: 0 },
    },
    coverage: {
      contrast: { expected: report.length, actual: report.length, missing: 0 },
      hue: { expected: hueEntries.length, actual: hueActual, missing: hueEntries.length - hueActual },
      gamut: { expected: gamutValues.length, actual: gamutValues.length, missing: 0 },
      chroma: { expected: chromaExpected, actual: chromaExpected, missing: 0 },
    },
    issues: {
      hue: hueIssues,
      gamut: gamutIssues,
      chroma: chromaIssues,
      contrast: [],
    },
  }
}

/** 主入口。 */
export function deriveColor(seed: ColorSeed, ambientColor: string | null = null): ColorResult {
  const surfaceSeed = seed.surface
  if (typeof seed.onSide !== 'object' || !seed.onSide.light || !seed.onSide.dark) {
    throw new Error('color.onSide 必须是 { light, dark }；0.4.0 起不再接受字符串 / auto')
  }

  /* 可选输入：中性渗色（全局一组）与锁定槽位。缺省走原有路径，输出不变。 */
  const tint = seed.neutralTint && seed.neutralTint.chroma > 0 ? seed.neutralTint : null
  const tintAt = tint ? createTintAt(tint.hue, tint.chroma) : null
  const locks = seed.locks ?? {}
  const slot = (name: Exclude<keyof typeof locks, undefined>): string | null => {
    const value = locks[name]
    return typeof value === 'string' ? value : null
  }
  const inkLocked = slot('ink.primary')
  const lockedFill = slot('tone.primary.solid.fill')
  const lockedForeground = slot('tone.primary.solid.foreground')

  /* seed 色相按 OKLCH hue；品牌锚点明度 = lightness × 100。 */
  const accentTone = clamp(seed.lightness * 100, 0, 100)
  const accentHue = seed.primaryHue

  /* 色轴：五角色全量预生成（accent 由原色驱动，default = 中性轴可选渗色）；再按 CAM16 锚点校正。 */
  const hueEntries: HueAuditEntry[] = []
  const rawAxes = deriveRoleAxes({ accentHue, semantics: seed.semantics, tint })
  const accentAxisTarget = anchorHue(accentHue, AXIS_CHROMA_FACTOR, accentTone)
  const semanticTargets: Record<string, { axis: number; family: number }> = {}
  for (const [name, semantic] of Object.entries(seed.semantics)) {
    const hue = typeof semantic === 'number' ? semantic : semantic.hue
    const mid = (typeof semantic === 'number' ? null : semantic.mid) ?? 60
    const factor = typeof semantic === 'number' ? null : semantic.chromaFactor
    semanticTargets[name] = {
      axis: anchorHue(hue, AXIS_CHROMA_FACTOR, okL(mid)),
      family: anchorHue(hue, factor ?? FAMILY_CHROMA_FACTOR, okL(mid)),
    }
  }
  const axes = { ...rawAxes }
  for (const role of ['accent', 'success', 'warning', 'danger'] as const) {
    const target = role === 'accent' ? accentAxisTarget : (semanticTargets[role]?.axis ?? null)
    axes[role] = correctAxis(rawAxes[role], target, AXIS_CHROMA_FACTOR)
    if (target == null) continue
    rawAxes[role].forEach((before, index) => {
      const after = axes[role][index]
      hueEntries.push({
        token: `color.axis.${role}.${index + 1}`,
        mode: 'both',
        targetH: target,
        beforeHex: before,
        afterHex: after,
        corrected: after !== before,
        skipped: cam16FromHex(after).C < 8,
      })
    })
  }
  const primaryTargetH =
    seed.chromaRatio > 0 ? anchorHue(accentHue, Math.max(seed.chromaRatio, seed.accent.chromaFloor), accentTone) : null

  const onSide = seed.onSide
  const familyWarnings: Array<{ name: string; mode: 'light' | 'dark'; reason: string }> = []
  const collect = (name: string, result: { family: Family; solved: { light: boolean; dark: boolean } }): Family => {
    if (!result.solved.light) familyWarnings.push({ name, mode: 'light', reason: '填充目标不可达' })
    if (!result.solved.dark) familyWarnings.push({ name, mode: 'dark', reason: '填充目标不可达' })
    return result.family
  }

  const faceSet = deriveFaces(tintAt)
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

  /* 墨：对最不利面反解；门槛在实测极值面上复核（按实际面栈取最暗 / 最亮）。 */
  const inkPath = neutralAxisPath(tint ? { tintHue: tint.hue, tintChroma: tint.chroma } : {})
  const ink = Object.fromEntries(
    (['primary', 'secondary', 'tertiary', 'disabled'] as const).map((level) => {
      const solved = {
        light: solveInk({
          face: worstInkFace.light,
          target: INK_TARGETS[level],
          path: inkPath,
          dir: 'dark',
          verify: [{ face: extremeFace.light, wcag: INK_TARGETS[level].gate }],
        }),
        dark: solveInk({
          face: worstInkFace.dark,
          target: INK_TARGETS[level],
          path: inkPath,
          dir: 'light',
          verify: [{ face: extremeFace.dark, wcag: INK_TARGETS[level].gate }],
        }),
      }
      const pick = (mode: 'light' | 'dark'): string => (level === 'primary' && inkLocked ? inkLocked : solved[mode])
      return [level, mode(color(pick('light')), color(pick('dark')))]
    }),
  ) as Record<'primary' | 'secondary' | 'tertiary' | 'disabled', ModeValue<ColorValue>>

  /* 线：锚定平台面，感知目标反解。 */
  const line = Object.fromEntries(
    (['structure', 'control', 'strong'] as const).map((step) => [
      step,
      mode(
        color(solveInk({ face: lineAnchor.light, target: LINE_TARGETS[step], path: inkPath, dir: 'dark' })),
        color(solveInk({ face: lineAnchor.dark, target: LINE_TARGETS[step], path: inkPath, dir: 'light' })),
      ),
    ]),
  ) as Record<LineStep, ModeValue<ColorValue>>

  /* 色族：中性族填充 = 中性轴墨值；语义锚点 = 浅深切换中点 ±7 L*。 */
  const familyContext = {
    onSide,
    onColors: seed.onColors,
    faces: faceSet,
    worstInkFace,
    extremeFace,
    lineAnchor,
  }
  const primary =
    seed.chromaRatio > 0 || lockedFill != null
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
            targetH: primaryTargetH,
            onHue: (entry) => hueEntries.push(entry),
            ...familyContext,
            neutralFill: null,
            lockedFill,
            lockedForeground,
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
            lockedForeground,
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
        anchor: { light: null, dark: null },
        anchorLstar: { light: mid - 7, dark: mid + 7 },
        pairTarget: PAIR_FOREGROUND.semantic,
        chromaFloor: seed.accent.chromaFloor,
        targetH: semanticTargets[name]?.family ?? null,
        onHue: (entry) => hueEntries.push(entry),
        ...familyContext,
        neutralFill: null,
      }),
    )
  }

  /* 状态 = 材料 + 统一 alpha：官方同侧统一（浅色黑墨 / 深色白墨），下游按底选墨用 deriveState。 */
  const stateCarrier = (step: StateStep): ModeValue<ColorValue> =>
    mode(rgbaValue(STATE_INK.dark, STATE_ALPHA[step]), rgbaValue(STATE_INK.light, STATE_ALPHA[step]))
  const state: StateValues = {
    ink: { dark: rgbaValue(STATE_INK.dark, 1), light: rgbaValue(STATE_INK.light, 1) },
    amount: { ...STATE_ALPHA },
    hover: stateCarrier('hover'),
    selected: stateCarrier('selected'),
    pressed: stateCarrier('pressed'),
    disabled: stateCarrier('disabled'),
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

  /* 对比行：实测对 target；低于 target 但过 gate 记 warn，低于 gate 记 deviation。
   * 锁定槽位的行不进入 deviation：低于 target 时记 warn 并带固定槽位原因。 */
  const pushPerceptual = (row: {
    id: string
    token: string
    against: string
    hex: string
    bg: string
    target: { target: number; gate?: number }
    mode: 'light' | 'dark'
    locked?: { reason: string }
  }) => {
    const ratio = +contrast(row.hex, row.bg).toFixed(2)
    const gate = row.target.gate ?? row.target.target
    let level: ReportLevel = classifyContrast(ratio, row.target.target, gate)
    let reason: string | undefined
    if (row.locked && level !== 'pass') {
      level = 'warn'
      reason = row.locked.reason
    }
    report.push({
      id: row.id,
      token: row.token,
      against: row.against,
      ratio,
      need: gate,
      target: row.target.target,
      floor: gate,
      level,
      mode: row.mode,
      pair: `${row.token} @ ${row.against}`,
      ...(reason ? { reason } : {}),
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
      /* 族墨三档：soft 底 7 / 4.5 / 3（WCAG）。 */
      for (const [key, target] of [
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
          target: { target },
          mode,
        })
      }
      /* 配对前景：实心面按角色门槛（品牌 / 中性 4.5、语义 3.0）；锁定槽位只 warn。 */
      const pairTarget = name === 'primary' ? PAIR_FOREGROUND.brand : PAIR_FOREGROUND.semantic
      const fgLocked =
        name === 'primary' && family.locked
          ? {
              reason: family.locked.foreground ? '固定槽位：配对前景为声明固定值' : '固定槽位：自动前景未达配对目标',
            }
          : undefined
      pushPerceptual({
        id: 'tone-foreground',
        token: `tone.${name}.solid.foreground`,
        against: `tone.${name}.solid.fill`,
        hex: f.foreground,
        bg: f.fill,
        target: { target: pairTarget },
        mode,
        locked: fgLocked,
      })
      /* 填充作为图元对画布 ≥3:1；锁定填充只 warn。 */
      pushPerceptual({
        id: 'tone-fill-graphic',
        token: `tone.${name}.solid.fill`,
        against: 'surface.canvas',
        hex: f.fill,
        bg: mode === 'light' ? faceSet.light.canvas : faceSet.dark.canvas,
        target: { target: CONTRAST.graphic },
        mode,
        locked: name === 'primary' && family.locked?.fill ? { reason: '固定槽位：填充为声明固定值' } : undefined,
      })
    }
  }

  /* 状态叠墨最坏态：叠墨后配对前景只报告、不承诺。 */
  for (const mode of ['light', 'dark'] as const) {
    if (!enabled.has(mode)) continue
    const stateInk = mode === 'light' ? STATE_INK.dark : STATE_INK.light
    const stateBases: Array<[string, string, string]> = [
      ['surface.canvas', faceSet[mode].canvas, mode === 'light' ? ink.primary.light.hex : ink.primary.dark.hex],
      ['surface.raised', faceSet[mode].raised.reading, mode === 'light' ? ink.primary.light.hex : ink.primary.dark.hex],
      ...Object.entries(families).map(
        ([name, family]) =>
          [`tone.${name}.solid.fill`, family[mode].fill, family[mode].foreground] as [string, string, string],
      ),
    ]
    for (const [key, alpha] of Object.entries(STATE_ALPHA)) {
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

  if (seed.chromaRatio > 0 && primaryTargetH != null) {
    for (const family of Object.values(families)) {
      if (family.name === 'primary') continue
      const semanticHueCam = semanticTargets[family.name]?.family
      if (semanticHueCam == null) continue
      const separation = hueDelta(semanticHueCam, primaryTargetH)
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

  const gamutValues: Array<{ token: string; mode: 'light' | 'dark' | 'both'; hex: string }> = []
  for (const [role, hexes] of Object.entries(axes)) {
    hexes.forEach((hex, index) => gamutValues.push({ token: `color.axis.${role}.${index + 1}`, mode: 'both', hex }))
  }
  for (const family of Object.values(families)) {
    for (const mode of ['light', 'dark'] as const) {
      const value = family[mode]
      gamutValues.push(
        { token: `color.tone.${family.name}.solid.fill`, mode, hex: value.fill },
        { token: `color.tone.${family.name}.solid.foreground`, mode, hex: value.foreground },
        { token: `color.tone.${family.name}.soft.fill`, mode, hex: value.soft },
      )
      for (const [key, hex] of Object.entries(value.ink)) {
        gamutValues.push({ token: `color.tone.${family.name}.soft.ink.${key}`, mode, hex })
      }
      for (const [key, hex] of Object.entries(value.bareInk)) {
        gamutValues.push({ token: `color.tone.${family.name}.bare.ink.${key}`, mode, hex })
      }
      for (const [key, hex] of Object.entries(value.bareLine)) {
        gamutValues.push({ token: `color.tone.${family.name}.bare.line.${key}`, mode, hex })
      }
    }
  }
  for (const mode of ['light', 'dark'] as const) {
    gamutValues.push(
      { token: 'color.surface.canvas', mode, hex: surface.canvas[mode].hex },
      { token: 'color.surface.paper', mode, hex: surface.paper[mode].hex },
      { token: 'color.surface.raised.solid', mode, hex: surface.raised.solid[mode].hex },
      { token: 'color.surface.float.solid', mode, hex: surface.float.solid[mode].hex },
      { token: 'color.surface.inset.solid', mode, hex: surface.inset.solid[mode].hex },
    )
    for (const [key, value] of Object.entries(ink)) {
      gamutValues.push({ token: `color.ink.${key}`, mode, hex: value[mode].hex })
    }
    for (const [key, value] of Object.entries(line)) {
      gamutValues.push({ token: `color.line.${key}`, mode, hex: value[mode].hex })
    }
  }
  gamutValues.push({ token: 'color.shadow.ink', mode: 'both', hex: shadowInk.hex })

  const audit = buildAudit({ seed, families, report, hueEntries, gamutValues })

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
    audit,
  }
}
