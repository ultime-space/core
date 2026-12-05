import { describe, expect, it } from 'vite-plus/test'

import fixtures from './fixtures/cam16.json'
import { cam16FromHex, cam16FromLinearSrgb, cam16Ucs, cam16DeltaE, hueDelta } from '../src/model/color/cam16.ts'
import { parseHex } from '../src/model/color/math.ts'

const linear = (hex: string): [number, number, number] =>
  parseHex(hex).map((value) => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]

const closeTo = (actual: number, expected: number, tolerance: number): void => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance)
}

describe('CAM16 度量', () => {
  it('sRGB 参考值与 Color.js 夹具一致', () => {
    for (const fixture of fixtures) {
      const cam = cam16FromHex(fixture.hex)
      closeTo(cam.J, fixture.J, 0.02)
      closeTo(cam.C, fixture.C, 0.02)
      closeTo(cam.M, fixture.M, 0.02)
      closeTo(cam.s, fixture.s, 0.02)
      closeTo(cam.h, fixture.h, 0.01)
      const ucs = cam16Ucs(cam)
      closeTo(ucs.Jp, fixture.ucs.Jp, 0.001)
      closeTo(ucs.ap, fixture.ucs.ap, 0.001)
      closeTo(ucs.bp, fixture.ucs.bp, 0.001)
    }
  })

  it('线性 sRGB 入口与 hex 入口同值', () => {
    const [r, g, b] = linear('#3366CC')
    const fromLinear = cam16FromLinearSrgb(r, g, b)
    const fromHex = cam16FromHex('#3366CC')
    closeTo(fromLinear.J, fromHex.J, 1e-9)
    closeTo(fromLinear.h, fromHex.h, 1e-9)
  })

  it('CAM16-UCS 色差：同色为 0，相邻色大于 0', () => {
    const a = cam16Ucs(cam16FromHex('#3366CC'))
    const b = cam16Ucs(cam16FromHex('#3366CD'))
    expect(cam16DeltaE(a, a)).toBe(0)
    expect(cam16DeltaE(a, b)).toBeGreaterThan(0)
  })

  it('色相最短差值跨 0°', () => {
    expect(hueDelta(359, 1)).toBe(2)
    expect(hueDelta(10, 350)).toBe(20)
    expect(hueDelta(180, 0)).toBe(180)
  })
})
