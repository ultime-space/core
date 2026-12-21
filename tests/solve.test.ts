import { describe, expect, it } from 'vite-plus/test'

import { buildCore, type CoreResult } from '../src/build'
import { deriveFaces } from '../src/model/color/face'
import { neutralAxisPath, solveInk } from '../src/model/color/solve'
import { INK_TARGETS, LINE_TARGETS } from '../src/model/color/targets'
import { composite, contrast, lstar } from '../src/model/color/math'
import { solveAlphaInk } from '../src/index'

const faceOf = (result: CoreResult, name: string): { light: string; dark: string } => {
  const node = (result.tree.color as Record<string, any>).surface[name]
  /* 单值面（canvas / paper）直接是 token；半透明面取 solid 读数。 */
  const value = node.solid ? node.solid.$value : node.$value
  return { light: value.light.hex, dark: value.dark.hex }
}

describe('core 3.0 · WCAG 目标与解算（ceiling）', () => {
  const result = buildCore()
  const color = result.tree.color as Record<string, any>

  it('目标表只有 WCAG：target / gate，不再有 lc', () => {
    expect(INK_TARGETS.primary).toEqual({ target: 7, gate: 4.5 })
    expect(INK_TARGETS.secondary).toEqual({ target: 4.5, gate: 4.5 })
    expect(INK_TARGETS.tertiary).toEqual({ target: 3, gate: 3 })
    expect(INK_TARGETS.disabled).toEqual({ target: 2, gate: 2 })
    expect(LINE_TARGETS.structure).toEqual({ target: 1.16, gate: 1.16 })
    expect(LINE_TARGETS.control).toEqual({ target: 1.45, gate: 1.45 })
    expect(LINE_TARGETS.strong).toEqual({ target: 3, gate: 3 })
    expect('lc' in INK_TARGETS.primary).toBe(false)
  })

  it('文字墨：最不利面达到 target，实色 alpha 1', () => {
    const worst = { light: faceOf(result, 'canvas').light, dark: faceOf(result, 'float').dark }
    for (const level of ['primary', 'secondary', 'tertiary'] as const) {
      for (const mode of ['light', 'dark'] as const) {
        const hex = color.ink[level].$value[mode].hex
        expect(color.ink[level].$value[mode].alpha).toBe(1)
        expect(contrast(hex, worst[mode])).toBeGreaterThanOrEqual(INK_TARGETS[level].target)
      }
    }
  })

  it('墨四档：画布 / 平台面 / 浮层都 ≥ gate', () => {
    const faces = {
      light: [faceOf(result, 'canvas').light, faceOf(result, 'raised').light, faceOf(result, 'float').light],
      dark: [faceOf(result, 'canvas').dark, faceOf(result, 'raised').dark, faceOf(result, 'float').dark],
    }
    for (const level of ['primary', 'secondary', 'tertiary', 'disabled'] as const) {
      const gate = INK_TARGETS[level].gate
      for (const mode of ['light', 'dark'] as const) {
        const hex = color.ink[level].$value[mode].hex
        for (const bg of faces[mode]) expect(contrast(hex, bg)).toBeGreaterThanOrEqual(gate)
      }
    }
  })

  it('求解器逐底反解：墨与线都达到 target', () => {
    const path = neutralAxisPath()
    const set = deriveFaces()
    const bases = {
      light: [set.light.canvas, set.light.raised.reading, set.light.float.reading],
      dark: [set.dark.canvas, set.dark.raised.reading, set.dark.float.reading],
    }
    for (const level of ['primary', 'secondary', 'tertiary', 'disabled'] as const) {
      for (const mode of ['light', 'dark'] as const) {
        for (const bg of bases[mode]) {
          const hex = solveInk({ face: bg, target: INK_TARGETS[level], path, dir: mode === 'light' ? 'dark' : 'light' })
          expect(contrast(hex, bg)).toBeGreaterThanOrEqual(INK_TARGETS[level].target)
        }
      }
    }
    for (const step of ['structure', 'control', 'strong'] as const) {
      for (const mode of ['light', 'dark'] as const) {
        for (const bg of bases[mode]) {
          const hex = solveInk({ face: bg, target: LINE_TARGETS[step], path, dir: mode === 'light' ? 'dark' : 'light' })
          expect(contrast(hex, bg)).toBeGreaterThanOrEqual(LINE_TARGETS[step].target)
        }
      }
    }
  })

  it('ceiling：主墨向底方向退一格即跌破 target', () => {
    const path = neutralAxisPath()
    const grid = (path.top - path.bottom) / 255
    const hex = color.ink.primary.$value.light.hex
    const lighter = path.at(Math.min(path.top, lstar(hex) + grid * 1.01))
    expect(lighter).not.toBe(hex)
    expect(contrast(lighter, faceOf(result, 'canvas').light)).toBeLessThan(INK_TARGETS.primary.target)
  })

  it('描边三档锚定平台面，达到结构 / 控件 / 强边界目标', () => {
    expect(Object.keys(color.line)).toEqual(['structure', 'control', 'strong'])
    for (const step of ['structure', 'control', 'strong'] as const) {
      for (const mode of ['light', 'dark'] as const) {
        const platform = faceOf(result, 'raised')[mode]
        expect(contrast(color.line[step].$value[mode].hex, platform)).toBeGreaterThanOrEqual(LINE_TARGETS[step].target)
      }
    }
  })

  it('禁用墨：门槛 2.0', () => {
    expect(contrast(color.ink.disabled.$value.light.hex, faceOf(result, 'canvas').light)).toBeGreaterThanOrEqual(2)
    expect(contrast(color.ink.disabled.$value.dark.hex, faceOf(result, 'canvas').dark)).toBeGreaterThanOrEqual(2)
  })

  it('报告行不再带 APCA：最不利面 pass，所有行不是 deviation', () => {
    const inkRows = result.color.report.filter((row) => row.id === 'ink-contrast')
    expect(inkRows.length).toBeGreaterThan(0)
    expect(inkRows.every((row) => !('apca' in row))).toBe(true)
    expect(inkRows.every((row) => row.level !== 'deviation')).toBe(true)
    const worstRows = inkRows.filter(
      (row) => (row.mode === 'light' && row.against === 'surface.canvas') || row.mode === 'dark',
    )
    expect(worstRows.length).toBeGreaterThan(0)
    expect(worstRows.every((row) => row.level === 'pass')).toBe(true)
    const lineRows = result.color.report.filter((row) => row.id === 'line-target')
    expect(lineRows.every((row) => row.level === 'pass')).toBe(true)
  })
})

describe('solveAlphaInk · 中性实色墨的等价 alpha 载体', () => {
  const result = buildCore()
  const color = result.tree.color as Record<string, any>
  const faces = ['canvas', 'raised', 'float', 'inset', 'paper'] as const
  const levels = ['primary', 'secondary', 'tertiary', 'disabled'] as const

  it('在声明面上合成后的读数等于实色墨', () => {
    for (const mode of ['light', 'dark'] as const) {
      for (const level of levels) {
        for (const faceName of faces) {
          const solid = color.ink[level].$value[mode].hex
          const face = faceOf(result, faceName)[mode]
          const carrier = solveAlphaInk(solid, face)
          expect(carrier.ink).toBe(mode === 'light' ? '#000000' : '#FFFFFF')
          expect(carrier.reading).toBe(solid)
          expect(carrier.face).toBe(face)
          expect(composite(carrier.ink, carrier.alpha, face)).toBe(solid)
          expect(carrier.contrast).toBe(contrast(solid, face))
        }
      }
    }
  })

  it('墨与面同色时退化为 alpha 1，输入支持小写与缩写六位色', () => {
    expect(solveAlphaInk('#7a7a7a', '#7A7A7A')).toEqual({
      ink: '#7A7A7A',
      alpha: 1,
      reading: '#7A7A7A',
      face: '#7A7A7A',
      contrast: 1,
    })
    expect(solveAlphaInk('#fff', '#fff').reading).toBe('#FFFFFF')
  })

  it('只接受中性灰实色；彩色墨 / 面不能伪装成黑白 alpha 载体', () => {
    expect(() => solveAlphaInk('#4F4F4F', '#7A3B1A')).toThrow(/中性灰/)
    expect(() => solveAlphaInk('#4F4F4F', '#EEEEEE80')).toThrow(/实色/)
  })
})
