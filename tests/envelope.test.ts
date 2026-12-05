import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build'
import { AXIS_CHROMA_FACTOR, AXIS_L, chromaEnvelope, chromaRatioAt } from '../src/model/color/axis.ts'
import { chromaMax, toOklch } from '../src/model/color/oklch.ts'

describe('core 3.1 · L* 彩度包络', () => {
  it('包络控制点保留 3.0 的浅端 / 中段 / 深端值', () => {
    expect(chromaEnvelope(96)).toBeCloseTo(0.45, 6)
    expect(chromaEnvelope(66.5)).toBeCloseTo(0.95, 6)
    expect(chromaEnvelope(26)).toBeCloseTo(0.825, 6)
    expect(chromaEnvelope(3)).toBeCloseTo(0.825, 6)
    expect(chromaEnvelope(100)).toBeCloseTo(0.45, 6)
  })

  it('轴彩度 = 色域上限 × 系数 × 包络(L*)', () => {
    const result = buildCore()
    for (const [index, hex] of result.color.axes.accent.entries()) {
      const ok = toOklch(hex)
      const ratio = chromaRatioAt(AXIS_L[index], AXIS_CHROMA_FACTOR)
      expect(ok.chroma).toBeCloseTo(ratio * chromaMax(ok.tone, ok.hue), 2)
    }
  })

  it('chromaFloor 在包络之后生效', () => {
    expect(chromaRatioAt(96, 0.02, 0.1)).toBeCloseTo(0.1, 6)
    expect(chromaRatioAt(96, 0.8, 0.1)).toBeCloseTo(0.36, 6)
    expect(chromaRatioAt(66.5, 0.8, 0.1)).toBeCloseTo(0.76, 6)
  })

  it('默认 seed 的 accent 轴仍有彩度，primary 族为中性', () => {
    const result = buildCore()
    const accent = result.color.axes.accent.map((hex) => toOklch(hex).chroma)
    expect(Math.max(...accent)).toBeGreaterThan(0.02)
    for (const mode of ['light', 'dark'] as const) {
      expect(toOklch(result.color.families.primary[mode].fill).chroma).toBeLessThan(1e-4)
    }
  })

  it('自定义彩度 seed 的 primary 族仍为有彩色', () => {
    const result = buildCore({ color: { chromaRatio: 0.6 } })
    const fill = result.color.families.primary.light.fill
    expect(toOklch(fill).chroma).toBeGreaterThan(0.02)
  })
})
