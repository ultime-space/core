/**
 * 中性偏色：seed 输入 `color.neutralTint`（全局一组，非按模式）。
 * 中性轴 / 墨 / 线 / 面 / 阴影墨同源渗色；纸面、alpha 载体、状态叠墨、墨块不染；
 * 求解与审计使用渗色后的实际值。
 */

import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build.ts'
import { deriveNeutralAxis } from '../src/model/color/axis.ts'
import { contrast } from '../src/model/color/math.ts'

const TINT = { hue: 286, chroma: 0.013 }
const TINTED = { color: { neutralTint: TINT } } as const

describe('core · 渗色中性轴', () => {
  it('fixture 期望值（含极点收彩度）', () => {
    expect(deriveNeutralAxis({ tintHue: TINT.hue, tintChroma: TINT.chroma })).toEqual([
      '#F3F3F7',
      '#D5D5DC',
      '#B9B9C1',
      '#9D9DA5',
      '#82828A',
      '#686870',
      '#4F4F56',
      '#38383E',
      '#222227',
      '#0E0D13',
    ])
  })

  it('无偏色时行为不变', () => {
    expect(deriveNeutralAxis()).toEqual(deriveNeutralAxis({}))
    expect(deriveNeutralAxis({ tintChroma: 0 })).toEqual(deriveNeutralAxis())
    expect(deriveNeutralAxis({ tintHue: 286, tintChroma: 0 })).toEqual(deriveNeutralAxis())
  })
})

describe('core · 渗色进入主链', () => {
  const result = buildCore(TINTED)
  const tree = result.tree.color as Record<string, any>

  it('面 / 墨 / 线同源渗色（fixture 期望值）', () => {
    expect(tree.surface.canvas.$value.light.hex).toBe('#EEEEF2')
    expect(tree.surface.canvas.$value.dark.hex).toBe('#0E0D13')
    expect(tree.ink.secondary.$value.light.hex).toBe('#63636B')
    expect(tree.ink.primary.$value.light.hex).toBe('#4F4F56')
    expect(tree.line.structure.$value.light.hex).toBe('#EAEAEF')
  })

  it('纸面保持中性', () => {
    expect(tree.surface.paper.$value.light.hex).toBe('#FFFFFF')
    expect(tree.surface.paper.$value.dark.hex).toBe('#303030')
  })

  it('alpha 载体保持黑白，数值与缺省一致', () => {
    const defaultResult = buildCore()
    for (const name of ['raised', 'float', 'inset'] as const) {
      const tinted = (tree.surface as Record<string, any>)[name]!.alpha.$value
      const base = (defaultResult.tree.color as Record<string, any>).surface[name]!.alpha.$value
      expect(tinted.light.hex).toBe(base.light.hex)
      expect(tinted.dark.hex).toBe(base.dark.hex)
      expect(tinted.light.alpha).toBe(base.light.alpha)
      expect(tinted.dark.alpha).toBe(base.dark.alpha)
    }
    expect(tree.surface.raised.alpha.$value.light.hex).toBe('#FFFFFF')
    expect(tree.surface.raised.alpha.$value.dark.hex).toBe('#FFFFFF')
  })

  it('状态叠墨与墨块不染', () => {
    expect(tree.state.hover.$value.light.hex).toBe('#000000')
    expect(tree.state.hover.$value.dark.hex).toBe('#FFFFFF')
    expect(tree.surface.block.base.$value.light.hex).toBe('#000000')
  })

  it('阴影墨跟随渗色中性中段（显式环境色仍覆盖）', () => {
    expect(result.color.shadowInk.hue).toBeGreaterThan(250)
    expect(result.color.shadowInk.hue).toBeLessThan(320)
    expect(result.color.shadowInk.chroma).toBeLessThanOrEqual(0.02)
    const ambient = buildCore({ ...TINTED, light: { ambientColor: '#FFE0B2' } })
    expect(ambient.color.shadowInk.hue).not.toBe(result.color.shadowInk.hue)
  })

  it('求解与审计使用渗色后的实际值', () => {
    const canvasRow = result.color.report.find(
      (row) =>
        row.id === 'ink-contrast' &&
        row.token === 'ink.primary' &&
        row.mode === 'light' &&
        row.against === 'surface.canvas',
    )!
    /* 行的读数必须等于渗色后实际 token 值的对比度，而不是先按纯灰解再染色的值。 */
    expect(canvasRow.ratio).toBe(
      +contrast(tree.ink.primary.$value.light.hex, tree.surface.canvas.$value.light.hex).toFixed(2),
    )
    /* 暗极端点 8-bit 量化可使级比小幅出带：如实记 deviation（不阻断），且只有这一行。 */
    const deviations = result.color.report.filter((row) => row.level === 'deviation')
    expect(deviations.map((row) => `${row.id}/${row.token}/${row.mode}`)).toEqual([
      'surface-target/surface.raised/dark',
    ])
    expect(deviations[0]!.ratio).toBeGreaterThan(1.05)
    expect(deviations[0]!.ratio).toBeLessThan(1.105)
  })

  it('缺省时与基线同源（无渗色）', () => {
    const defaultResult = buildCore()
    expect((defaultResult.tree.color as Record<string, any>).surface.canvas.$value.light.hex).toBe('#EEEEEE')
    expect((defaultResult.tree.color as Record<string, any>).ink.secondary.$value.light.hex).not.toBe('#63636B')
  })
})
