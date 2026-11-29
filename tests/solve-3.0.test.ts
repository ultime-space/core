import { describe, expect, it } from 'vite-plus/test'

import { buildCore, type CoreResult } from '../src/build'
import { deriveFaces } from '../src/model/color/face'
import { apcaLc, neutralAxisPath, solveInk } from '../src/model/color/solve'
import { INK_TARGETS, LINE_TARGETS } from '../src/model/color/targets'
import { contrast } from '../src/model/color/math'

/* 对比度与描边 §3.1 定值：浅墨对画布 / 深墨对盖纸面浮层，线锚定平台面。 */
const OFFICIAL = {
  ink: {
    light: { primary: '#2E2E2E', secondary: '#4F4F4F', tertiary: '#797979' },
    dark: { primary: '#EFEFEF', secondary: '#D7D7D7', tertiary: '#BEBEBE' },
  },
  line: {
    light: { structure: '#DDDDDD', control: '#C2C2C2', strong: '#929292' },
    dark: { structure: '#565656', control: '#797979', strong: '#989898' },
  },
}

const faceOf = (result: CoreResult, name: string): { light: string; dark: string } => {
  const node = (result.tree.color as Record<string, any>).surface[name]
  /* 单值面（canvas / paper）直接是 token；半透明面取 solid 读数。 */
  const value = node.solid ? node.solid.$value : node.$value
  return { light: value.light.hex, dark: value.dark.hex }
}

describe('core 3.0 · 对比目标与解算（感知 ceiling + 双锁）', () => {
  const result = buildCore()
  const color = result.tree.color as Record<string, any>

  it('APCA 包络：官方定值逐格复现（含 loBoWoffset）', () => {
    expect(apcaLc('#2E2E2E', '#EEEEEE')).toBeCloseTo(90.0, 0)
    expect(apcaLc('#EFEFEF', '#383838')).toBeCloseTo(90.1, 0)
    expect(apcaLc('#929292', '#FBFBFB')).toBeCloseTo(55.7, 0)
  })

  it('文字墨：规范值 = 中性轴实色，与定值表一致（最不利面浅 = 画布 / 深 = 盖纸面浮层）', () => {
    for (const level of ['primary', 'secondary', 'tertiary'] as const) {
      expect(color.ink[level].$value.light.hex).toBe(OFFICIAL.ink.light[level])
      expect(color.ink[level].$value.dark.hex).toBe(OFFICIAL.ink.dark[level])
      expect(color.ink[level].$value.light.alpha).toBe(1)
    }
  })

  it('描边：锚定平台面反解，与定值表一致，档位改为结构 / 控件 / 强', () => {
    expect(Object.keys(color.line)).toEqual(['structure', 'control', 'strong'])
    for (const step of ['structure', 'control', 'strong'] as const) {
      expect(color.line[step].$value.light.hex).toBe(OFFICIAL.line.light[step])
      expect(color.line[step].$value.dark.hex).toBe(OFFICIAL.line.dark[step])
    }
  })

  it('双锁：墨四档在画布 / 平台面 / 浮层三种底上同时满足 Lc 与 WCAG', () => {
    const faces = {
      light: [faceOf(result, 'canvas').light, faceOf(result, 'raised').light, faceOf(result, 'float').light],
      dark: [faceOf(result, 'canvas').dark, faceOf(result, 'raised').dark, faceOf(result, 'float').dark],
    }
    for (const level of ['primary', 'secondary', 'tertiary', 'disabled'] as const) {
      const target = INK_TARGETS[level]
      for (const mode of ['light', 'dark'] as const) {
        const hex = color.ink[level].$value[mode].hex
        for (const bg of faces[mode]) {
          if (target.lc != null) expect(apcaLc(hex, bg)).toBeGreaterThanOrEqual(target.lc)
          expect(contrast(hex, bg)).toBeGreaterThanOrEqual(target.wcag)
        }
      }
    }
  })

  it('求解器逐底反解：6 目标 × 画布 / 平台面 / 浮层，直接求解都过双锁', () => {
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
          if (INK_TARGETS[level].lc != null) expect(apcaLc(hex, bg)).toBeGreaterThanOrEqual(INK_TARGETS[level].lc!)
          expect(contrast(hex, bg)).toBeGreaterThanOrEqual(INK_TARGETS[level].wcag)
        }
      }
    }
    for (const step of ['structure', 'control', 'strong'] as const) {
      for (const mode of ['light', 'dark'] as const) {
        for (const bg of bases[mode]) {
          const hex = solveInk({ face: bg, target: LINE_TARGETS[step], path, dir: mode === 'light' ? 'dark' : 'light' })
          expect(apcaLc(hex, bg)).toBeGreaterThanOrEqual(LINE_TARGETS[step].lc!)
          expect(contrast(hex, bg)).toBeGreaterThanOrEqual(LINE_TARGETS[step].wcag)
        }
      }
    }
  })

  it('ceiling：解比目标低一格即不达标（浅主墨 / 强边界抽查）', () => {
    const path = neutralAxisPath()
    const bump = (hex: string, delta: number): string => {
      const n = Math.max(0, parseInt(hex.slice(1), 16) + delta)
      return `#${n.toString(16).padStart(6, '0').toUpperCase()}`
    }
    /* 浅主墨 #2E2E2E：向画布方向浅一格（#2F2F2F）必须跌破 Lc 90 或 WCAG 7。 */
    const lighter = bump(OFFICIAL.ink.light.primary, 0x010101)
    expect(apcaLc(lighter, '#EEEEEE') < 90 || contrast(lighter, '#EEEEEE') < 7).toBe(true)
    /* 强边界浅侧由 3:1 比值锁咬住：#929292 浅一格比值跌破 3。 */
    const lighterStrong = bump(OFFICIAL.line.light.strong, 0x010101)
    expect(contrast(lighterStrong, '#FBFBFB')).toBeLessThan(3)
    expect(solveInk({ face: '#FBFBFB', target: LINE_TARGETS.strong, path, dir: 'dark' })).toBe('#929292')
  })

  it('禁用墨：纯比值档（门槛 2.0），不进 15 阶梯', () => {
    const target = INK_TARGETS.disabled
    expect(target.lc).toBeNull()
    expect(contrast(color.ink.disabled.$value.light.hex, faceOf(result, 'canvas').light)).toBeGreaterThanOrEqual(2)
    expect(contrast(color.ink.disabled.$value.dark.hex, faceOf(result, 'canvas').dark)).toBeGreaterThanOrEqual(2)
  })

  it('报告行带 APCA 读数：最不利面 pass，复核面允许 warn、不允许 deviation', () => {
    const inkRows = result.color.report.filter((row) => row.id === 'ink-contrast')
    expect(inkRows.length).toBeGreaterThan(0)
    expect(inkRows.every((row) => typeof row.apca === 'number')).toBe(true)
    expect(inkRows.every((row) => row.level !== 'deviation')).toBe(true)
    /* 最不利面（浅 = 画布 / 深 = 浮层）必须 pass；复核面（如浅凹陷）低于 Lc 目标但过门槛 → warn 是预期。 */
    const worstRows = inkRows.filter(
      (row) =>
        (row.mode === 'light' && row.against === 'surface.canvas') ||
        (row.mode === 'dark' && row.against === 'surface.float'),
    )
    expect(worstRows.length).toBeGreaterThan(0)
    expect(worstRows.every((row) => row.level === 'pass')).toBe(true)
    const lineRows = result.color.report.filter((row) => row.id === 'line-target')
    expect(lineRows.every((row) => row.level === 'pass')).toBe(true)
  })
})
