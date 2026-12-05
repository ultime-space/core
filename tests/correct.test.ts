import { describe, expect, it } from 'vite-plus/test'

import { cam16FromHex, hueDelta } from '../src/model/color/cam16.ts'
import { solveHue } from '../src/model/color/correct.ts'
import { fromOklch, toOklch } from '../src/model/color/oklch.ts'

describe('CAM16 色相校正', () => {
  it('固定 tone / chroma 下把 OKLCH H 解到目标 CAM16 h', () => {
    const source = fromOklch(65, 0.16, 282)
    const targetH = cam16FromHex(source).h
    const result = solveHue({
      targetH,
      startHue: 265,
      atHue: (hue) => ({ hex: fromOklch(65, 0.16, hue) }),
    })
    expect(result.reachable).toBe(true)
    expect(result.corrected).toBe(true)
    expect(hueDelta(cam16FromHex(result.hex).h, targetH)).toBeLessThanOrEqual(1)
    expect(hueDelta(toOklch(result.hex).hue, 282)).toBeLessThanOrEqual(1.5)
  })

  it('未超触发阈值时保持原值', () => {
    const hex = fromOklch(65, 0.16, 265)
    const current = cam16FromHex(hex).h
    const result = solveHue({
      targetH: current + 0.5,
      startHue: toOklch(hex).hue,
      atHue: (hue) => ({ hex: fromOklch(65, 0.16, hue) }),
    })
    expect(result.corrected).toBe(false)
    expect(result.hex).toBe(hex)
    expect(result.deltaH).toBeCloseTo(0.5, 6)
  })

  it('不可达时返回最佳解并标记', () => {
    const result = solveHue({
      targetH: 100,
      startHue: 265,
      atHue: () => ({ hex: fromOklch(65, 0.16, 265) }),
    })
    expect(result.reachable).toBe(false)
    expect(result.corrected).toBe(false)
    expect(result.deltaH).toBeGreaterThan(1)
  })
})
