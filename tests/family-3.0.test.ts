import { describe, expect, it } from 'vite-plus/test'

import { buildCore, type CoreResult } from '../src/build'
import { composite } from '../src/model/color/math'
import { apcaLc } from '../src/model/color/solve'
import { contrast } from '../src/model/color/math'
import { toOklch } from '../src/model/color/oklch'

const toneOf = (result: CoreResult, name: string) =>
  (result.tree.color as Record<string, any>).tone[name] as Record<string, any>

describe('core 3.0 · 色族、语义色与状态（§4.4）', () => {
  const result = buildCore()
  const tone = result.tree.color as Record<string, any>
  const faces = (result.tree.color as Record<string, any>).surface

  it('语义三色相固定为 29 / 74 / 142，不随品牌偏移', () => {
    for (const [name, hue] of [
      ['danger', 29],
      ['warning', 74],
      ['success', 142],
    ] as const) {
      for (const mode of ['light', 'dark'] as const) {
        const fill = toneOf(result, name).solid.fill.$value[mode].hex
        const ok = toOklch(fill)
        const delta = Math.abs(((ok.hue - hue + 540) % 360) - 180)
        expect(delta).toBeLessThanOrEqual(1)
      }
    }
  })

  it('实心面锚点 = 浅深切换中点 ±7 L*（语义），配对前景达角色门槛', () => {
    const midpoints = { danger: 52, warning: 64, success: 62 } as const
    for (const [name, mid] of Object.entries(midpoints)) {
      for (const mode of ['light', 'dark'] as const) {
        const fill = toneOf(result, name).solid.fill.$value[mode].hex
        const ok = toOklch(fill)
        const lstar = (ok.tone / 100) * 116 - 16
        const anchor = mode === 'light' ? mid - 7 : mid + 7
        expect(Math.abs(lstar - anchor)).toBeLessThanOrEqual(3)
        const fg = toneOf(result, name).solid.foreground.$value[mode].hex
        expect(contrast(fg, fill)).toBeGreaterThanOrEqual(3)
      }
    }
    /* 品牌 / 中性实心面配对前景 4.5。 */
    const primary = toneOf(result, 'primary')
    for (const mode of ['light', 'dark'] as const) {
      expect(
        contrast(primary.solid.foreground.$value[mode].hex, primary.solid.fill.$value[mode].hex),
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('填充作为图元对画布 ≥3:1', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const fill = toneOf(result, name).solid.fill.$value[mode].hex
        const canvas = faces.canvas.$value[mode].hex
        expect(contrast(fill, canvas)).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('柔和底 = 主色 15% 叠所在表面（平台面），柔和前景 ≥75 Lc', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const f = toneOf(result, name)
        const platform = faces.raised.solid.$value[mode].hex
        expect(f.soft.fill.$value[mode].hex).toBe(composite(f.solid.fill.$value[mode].hex, 0.15, platform))
        const base = f.soft.ink.base.$value[mode].hex
        expect(apcaLc(base, f.soft.fill.$value[mode].hex)).toBeGreaterThanOrEqual(75)
        expect(contrast(base, f.soft.fill.$value[mode].hex)).toBeGreaterThanOrEqual(4.5)
        expect(apcaLc(f.soft.ink.weak.$value[mode].hex, f.soft.fill.$value[mode].hex)).toBeGreaterThanOrEqual(60)
      }
    }
  })

  it('族墨三档（bare）：90 / 75 / 60 Lc 对最不利面，门槛 4.5 过实测极值面', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const f = toneOf(result, name)
        const worst = mode === 'light' ? faces.canvas.$value.light.hex : faces.float.solid.$value.dark.hex
        for (const [key, lc] of [
          ['strong', 90],
          ['base', 75],
          ['weak', 60],
        ] as const) {
          const hex = f.bare.ink[key].$value[mode].hex
          expect(apcaLc(hex, worst)).toBeGreaterThanOrEqual(lc)
          expect(contrast(hex, worst)).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('族线三档（bare）：锚定平台面 15 / 30 / 45 Lc，强档另 ≥3:1', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const f = toneOf(result, name)
        const platform = faces.raised.solid.$value[mode].hex
        for (const [key, lc] of [
          ['weak', 15],
          ['base', 30],
          ['strong', 45],
        ] as const) {
          const hex = f.bare.line[key].$value[mode].hex
          expect(apcaLc(hex, platform)).toBeGreaterThanOrEqual(lc)
        }
        expect(contrast(f.bare.line.strong.$value[mode].hex, platform)).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('状态 = 统一叠墨固定梯度，最坏态只报告（state-overlay 行）', () => {
    const rows = result.color.report.filter((row) => row.id === 'state-overlay')
    expect(rows.length).toBeGreaterThan(0)
    /* 叠墨行含族实心面（叠墨后配对前景），全部 pass（不承诺、仅报告）。 */
    expect(rows.some((row) => row.token.startsWith('state.') && row.against.startsWith('tone.'))).toBe(true)
    expect(rows.every((row) => row.level === 'pass')).toBe(true)
  })

  it('报告：族墨 / 配对前景 / 图元行无 deviation', () => {
    const rows = result.color.report.filter((row) =>
      ['tone-ink', 'tone-foreground', 'tone-fill-graphic'].includes(row.id),
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.level !== 'deviation')).toBe(true)
  })
})
