import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build'
import {
  AXIS_CHROMA_FACTOR,
  AXIS_L,
  AXIS_STEPS,
  TINT_CHROMA_MAX,
  deriveAxis,
  deriveNeutralAxis,
  deriveRoleAxes,
} from '../src/model/color/axis'
import { chromaMax, toOklch } from '../src/model/color/oklch'
import { lstar } from '../src/model/color/math'

const hueDelta = (hue: number, target: number): number => Math.abs(((hue - target + 540) % 360) - 180)

describe('core 3.0 · 色轴与派生函数', () => {
  it('档数 10，角色轴明度曲线浅侧小步、深侧大步', () => {
    expect(AXIS_STEPS).toBe(10)
    expect(AXIS_L).toEqual([96, 91.5, 87, 82.5, 74.5, 66.5, 58.5, 47.5, 36.5, 26])
    expect(AXIS_CHROMA_FACTOR).toBe(0.8)
    expect(TINT_CHROMA_MAX).toBe(0.02)
  })

  it('语义三色色相以 seed 为唯一真源（默认 29 / 74 / 142）', () => {
    const axes = deriveRoleAxes({ accentHue: 265 })
    for (const [name, hue] of [
      ['danger', 29],
      ['warning', 74],
      ['success', 142],
    ] as const) {
      expect(hueDelta(toOklch(axes[name][4]).hue, hue)).toBeLessThanOrEqual(1)
    }
    const custom = buildCore({ color: { semantics: { danger: { hue: 20 } } } })
    expect(hueDelta(toOklch(custom.color.axes.danger[4]).hue, 20)).toBeLessThanOrEqual(1)
    expect(hueDelta(toOklch(custom.color.families.danger.light.fill).hue, 20)).toBeLessThanOrEqual(1)
  })

  it('中性轴：极点之间等 L*，无 tint 时为纯中性灰', () => {
    const axis = deriveNeutralAxis()
    expect(axis).toHaveLength(10)
    const tones = axis.map((hex) => toOklch(hex).tone)
    for (let i = 1; i < tones.length; i++) expect(tones[i]).toBeLessThan(tones[i - 1])
    for (const hex of axis) expect(toOklch(hex).chroma).toBeLessThan(1e-4)
    expect(tones[0]).toBeCloseTo(((96 + 16) / 116) * 100, 0)
    expect(tones[9]).toBeCloseTo(((3 + 16) / 116) * 100, 0)
  })

  it('tint 偏色：两侧同 hue、彩度 ≤ 0.02、沿明度曲线极点收', () => {
    const axis = deriveNeutralAxis({ tintHue: 250, tintChroma: 0.02 })
    const readings = axis.map((hex) => toOklch(hex))
    for (const ok of readings) expect(ok.chroma).toBeLessThanOrEqual(TINT_CHROMA_MAX + 1e-6)
    /* 色相按设计值全程设定；低彩度档的 hex 量化带来实测色相噪声（±8° 内），只验同侧不翻 hue。 */
    for (const ok of readings) {
      if (ok.chroma >= 0.005) expect(hueDelta(ok.hue, 250)).toBeLessThanOrEqual(8)
    }
    /* 极点收：两端彩度低于中段 */
    expect(readings[0].chroma).toBeLessThan(readings[4].chroma)
    expect(readings[9].chroma).toBeLessThan(readings[4].chroma)
  })

  it('角色轴：彩度 = 色域上限 × 系数 × 包络，色相全程保持', () => {
    const axis = deriveAxis({ hue: 265, chromaFactor: 0.8 })
    expect(axis).toHaveLength(10)
    for (const hex of axis) {
      const ok = toOklch(hex)
      /* 近中性档的 hex 量化会带来色相噪声，只在彩度有意义时验色相。 */
      if (ok.chroma >= 0.02) expect(hueDelta(ok.hue, 265)).toBeLessThanOrEqual(5)
      expect(ok.chroma).toBeLessThanOrEqual(0.8 * chromaMax(ok.tone, 265) + 1e-6)
    }
  })

  it('角色轴 10 档的实际 CIE L* 对齐 AXIS_L', () => {
    const axes = buildCore().color.axes
    for (const role of ['accent', 'success', 'warning', 'danger'] as const) {
      axes[role].forEach((hex, i) => {
        expect(Math.abs(lstar(hex) - AXIS_L[i])).toBeLessThanOrEqual(0.6)
      })
    }
  })

  it('五角色轴：accent 由原色驱动、default 为官方中性轴、语义三色固定色相', () => {
    const axes = deriveRoleAxes({ accentHue: 265 })
    expect(Object.keys(axes).sort()).toEqual(['accent', 'danger', 'default', 'success', 'warning'])
    expect(hueDelta(toOklch(axes.accent[4]).hue, 265)).toBeLessThanOrEqual(1)
    expect(hueDelta(toOklch(axes.warning[4]).hue, 74)).toBeLessThanOrEqual(1)
    expect(hueDelta(toOklch(axes.success[4]).hue, 142)).toBeLessThanOrEqual(1)
    expect(hueDelta(toOklch(axes.danger[4]).hue, 29)).toBeLessThanOrEqual(1)
    expect(axes.default).toEqual(deriveNeutralAxis())
  })

  it('官方产物五轴全量预生成（档位段 5 × 10）', () => {
    const result = buildCore()
    const axis = (result.tree.color as Record<string, any>).axis
    for (const role of ['accent', 'default', 'success', 'warning', 'danger']) {
      expect(Object.keys(axis[role])).toHaveLength(10)
      expect(Object.keys(axis[role])[0]).toBe('1')
      for (let n = 1; n <= 10; n++) {
        expect(axis[role][String(n)].$value.hex).toMatch(/^#[0-9A-F]{6}$/)
      }
    }
  })

  it('旧档差与旧中性配方 seed 键在 3.0 报错', () => {
    expect(() => buildCore({ color: { neutral: { preset: 'paper-night' } } } as any)).toThrow(/退役/)
    expect(() => buildCore({ color: { neutral: { stepRatio: 'band-geo' } } } as any)).toThrow(/退役/)
    expect(() => buildCore({ color: { surface: { faceContrast: { card: 1.2 } } } } as any)).toThrow(/退役/)
    expect(() => buildCore({ color: { surface: { canvasSymmetry: { light: 1.12, dark: 1.28 } } } } as any)).toThrow(
      /退役/,
    )
    expect(() => buildCore({ color: { surface: { alpha: { light: { card: 0.6 } } } } } as any)).toThrow(/退役/)
  })
})
