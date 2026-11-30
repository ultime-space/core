import { describe, expect, it } from 'vite-plus/test'

import { buildCore, type CoreResult } from '../src/build'
import { composite, lstar } from '../src/model/color/math'
import { contrast } from '../src/model/color/math'
import { toOklch } from '../src/model/color/oklch'

const toneOf = (result: CoreResult, name: string) =>
  (result.tree.color as Record<string, any>).tone[name] as Record<string, any>

describe('core 3.0 · 色族、语义色与状态', () => {
  const result = buildCore()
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
        const anchor = mode === 'light' ? mid - 7 : mid + 7
        expect(Math.abs(lstar(fill) - anchor)).toBeLessThanOrEqual(1)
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

  it('chromaFloor 是彩度下限：低彩度 seed 下主色被抬到下限', () => {
    const low = buildCore({ color: { chromaRatio: 0.02, accent: { chromaFloor: 0 } } })
    const floored = buildCore({ color: { chromaRatio: 0.02, accent: { chromaFloor: 0.1 } } })
    const chroma = (hex: string) => toOklch(hex).chroma
    expect(chroma(floored.color.families.primary.light.fill)).toBeGreaterThan(
      chroma(low.color.families.primary.light.fill) * 4,
    )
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

  it('柔和底 = 主色 15% 叠所在表面（平台面），族墨 7 / 4.5 / 3', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const f = toneOf(result, name)
        const platform = faces.raised.solid.$value[mode].hex
        expect(f.soft.fill.$value[mode].hex).toBe(composite(f.solid.fill.$value[mode].hex, 0.15, platform))
        const soft = f.soft.fill.$value[mode].hex
        expect(contrast(f.soft.ink.strong.$value[mode].hex, soft)).toBeGreaterThanOrEqual(7)
        expect(contrast(f.soft.ink.base.$value[mode].hex, soft)).toBeGreaterThanOrEqual(4.5)
        expect(contrast(f.soft.ink.weak.$value[mode].hex, soft)).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('族墨三档（bare）：7 / 4.5 / 3 对最不利面', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const f = toneOf(result, name)
        const worst = mode === 'light' ? faces.canvas.$value.light.hex : faces.float.solid.$value.dark.hex
        for (const [key, target] of [
          ['strong', 7],
          ['base', 4.5],
          ['weak', 3],
        ] as const) {
          const hex = f.bare.ink[key].$value[mode].hex
          expect(contrast(hex, worst)).toBeGreaterThanOrEqual(target)
        }
      }
    }
  })

  it('族线三档（bare）：锚定平台面 1.16 / 1.45 / 3', () => {
    for (const name of ['primary', 'danger', 'warning', 'success']) {
      for (const mode of ['light', 'dark'] as const) {
        const f = toneOf(result, name)
        const platform = faces.raised.solid.$value[mode].hex
        for (const [key, target] of [
          ['weak', 1.16],
          ['base', 1.45],
          ['strong', 3],
        ] as const) {
          const hex = f.bare.line[key].$value[mode].hex
          expect(contrast(hex, platform)).toBeGreaterThanOrEqual(target)
        }
      }
    }
  })

  it('状态 = 材料 + 统一 alpha，官方同侧统一；最坏态只报告', () => {
    const state = (result.tree.color as Record<string, any>).state
    expect(state.ink.dark.$value.hex).toBe('#000000')
    expect(state.ink.light.$value.hex).toBe('#FFFFFF')
    expect(state.amount.hover.$value).toBeCloseTo(0.065, 3)
    expect(state.amount.selected.$value).toBeCloseTo(0.095, 3)
    expect(state.amount.pressed.$value).toBeCloseTo(0.125, 3)
    expect(state.amount.disabled.$value).toBeCloseTo(0.035, 3)
    expect(state.hover.$value.light.hex).toBe('#000000')
    expect(state.hover.$value.dark.hex).toBe('#FFFFFF')
    expect(state.hover.$value.light.alpha).toBeCloseTo(0.065, 3)
    expect(state.hover.$value.dark.alpha).toBeCloseTo(0.065, 3)
    const rows = result.color.report.filter((row) => row.id === 'state-overlay')
    expect(rows.length).toBeGreaterThan(0)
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
