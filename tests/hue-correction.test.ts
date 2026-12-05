import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build.ts'
import { AXIS_CHROMA_FACTOR, AXIS_L, okL } from '../src/model/color/axis.ts'
import { cam16FromHex, hueDelta } from '../src/model/color/cam16.ts'
import { lstar } from '../src/model/color/math.ts'
import { chromaMax, oklchToHex } from '../src/model/color/oklch.ts'

const anchorHue = (hue: number, ratio: number, tone: number): number => {
  const max = chromaMax(tone, hue)
  return cam16FromHex(oklchToHex(tone, Math.min(ratio * max, max), hue)).h
}

describe('core 3.1 · CAM16 色相校正', () => {
  const result = buildCore()

  it('4 个有彩色轴全档达到目标 CAM16 H', () => {
    const targets = {
      accent: anchorHue(265, AXIS_CHROMA_FACTOR, 67),
      danger: anchorHue(29, AXIS_CHROMA_FACTOR, okL(52)),
      warning: anchorHue(74, AXIS_CHROMA_FACTOR, okL(64)),
      success: anchorHue(142, AXIS_CHROMA_FACTOR, okL(62)),
    } as const
    const overTolerance: string[] = []
    for (const role of ['accent', 'danger', 'warning', 'success'] as const) {
      result.color.axes[role].forEach((hex, index) => {
        const cam = cam16FromHex(hex)
        if (cam.C < 8) return
        const delta = hueDelta(cam.h, targets[role])
        expect(delta).toBeLessThanOrEqual(1.5)
        if (delta > 1) overTolerance.push(`${role}.${index + 1}`)
      })
    }
    /* 8-bit sRGB 量化下限：accent 第 2 档的最小可达 ΔH 约 1.38°，属已登记例外。 */
    expect(overTolerance).toEqual(['accent.2'])
  })

  it('轴校正后仍对齐 AXIS_L', () => {
    for (const role of ['accent', 'danger', 'warning', 'success'] as const) {
      result.color.axes[role].forEach((hex, index) => {
        expect(Math.abs(lstar(hex) - AXIS_L[index])).toBeLessThanOrEqual(0.6)
      })
    }
  })

  it('族 fill / 墨 / 线达到目标 CAM16 H', () => {
    for (const [name, target] of Object.entries({
      danger: anchorHue(29, AXIS_CHROMA_FACTOR, okL(52)),
      warning: anchorHue(74, 0.95, okL(64)),
      success: anchorHue(142, AXIS_CHROMA_FACTOR, okL(62)),
    })) {
      for (const mode of ['light', 'dark'] as const) {
        const family = result.color.families[name][mode]
        const values = [
          family.fill,
          ...Object.values(family.ink),
          ...Object.values(family.bareInk),
          ...Object.values(family.bareLine),
        ]
        for (const hex of values) {
          const cam = cam16FromHex(hex)
          if (cam.C < 8) continue
          expect(hueDelta(cam.h, target)).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it('自定义品牌色时 primary 族达到目标 CAM16 H', () => {
    const custom = buildCore({ color: { chromaRatio: 0.7, primaryHue: 250 } })
    const target = anchorHue(250, 0.7, 67)
    for (const mode of ['light', 'dark'] as const) {
      const family = custom.color.families.primary[mode]
      for (const hex of [
        family.fill,
        ...Object.values(family.ink),
        ...Object.values(family.bareInk),
        ...Object.values(family.bareLine),
      ]) {
        const cam = cam16FromHex(hex)
        if (cam.C < 8) continue
        expect(hueDelta(cam.h, target)).toBeLessThanOrEqual(2)
      }
    }
  })
})
