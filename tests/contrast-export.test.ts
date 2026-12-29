/**
 * 对比能力导出：`@ultime/core/utils` 的对比纯函数导出面（与内核审计同一实现）；
 * `sampleGradientContrast` 渐变最不利点采样（按声明插值空间，判据见颜色语言 §4.8）。
 */

import { describe, expect, it } from 'vite-plus/test'

import * as contrastSurface from '../src/utils/contrast.ts'
import { sampleGradientContrast } from '../src/model/color/gradient.ts'
import { composite, contrast, lstar, relLum, CONTRAST } from '../src/model/color/math.ts'

describe('core · utils 对比导出面', () => {
  it('导出面与内核实现同一份', () => {
    expect(contrastSurface.contrast).toBe(contrast)
    expect(contrastSurface.relLum).toBe(relLum)
    expect(contrastSurface.lstar).toBe(lstar)
    expect(contrastSurface.composite).toBe(composite)
    expect(contrastSurface.CONTRAST).toBe(CONTRAST)
    expect(contrastSurface.sampleGradientContrast).toBe(sampleGradientContrast)
  })

  it('数值与 kernel 审计同源（同一对比函数）', () => {
    expect(contrastSurface.contrast('#213346', '#FFD645')).toBeCloseTo(9.19, 2)
    expect(contrastSurface.composite('#FFD645', 0.15, '#FBFBFB')).toBe(composite('#FFD645', 0.15, '#FBFBFB'))
  })
})

describe('core · sampleGradientContrast', () => {
  it('同色相、色域内：只验两端', () => {
    const result = sampleGradientContrast({ from: '#FFD645', to: '#FFD544', space: 'srgb' })
    expect(result.sampling).toBe('endpoints')
    expect(result.inGamut).toBe(true)
    expect(result.lightest.hex).toBe('#FFD645')
    expect(result.darkest.hex).toBe('#FFD544')
  })

  it('跨色相 sRGB：整段采样，取相对亮度极值点', () => {
    const result = sampleGradientContrast({ from: '#FFD645', to: '#213346', space: 'srgb' })
    expect(result.sampling).toBe('sample')
    expect(result.lightest.hex).toBe('#FFD645')
    expect(result.darkest.hex).toBe('#213346')
    /* 两端在极值集合内，中段不会比两端更极端（线性 sRGB 明度单调）。 */
    expect(result.lightest.position).toBe(0)
    expect(result.darkest.position).toBe(1)
  })

  it('跨色相 gamma sRGB 路径出现中段极值时如实返回', () => {
    const result = sampleGradientContrast({ from: '#0000FF', to: '#FF0000', space: 'srgb' })
    expect(result.sampling).toBe('sample')
    /* gamma 逐通道插值的蓝→红路径：中段比两端都暗（最不利点在路径中段）。 */
    expect(result.darkest.position).toBeGreaterThan(0)
    expect(result.darkest.position).toBeLessThan(1)
    expect(result.lightest.position).toBe(1)
    expect(result.darkest.relLum).toBeLessThan(result.points[0]!.relLum)
    expect(result.darkest.relLum).toBeLessThan(result.points[result.points.length - 1]!.relLum)
  })

  it('oklch 空间按声明插值并检查路径越界', () => {
    const result = sampleGradientContrast({ from: '#FFD645', to: '#213346', space: 'oklch' })
    expect(result.space).toBe('oklch')
    expect(result.sampling).toBe('sample')
    expect(result.inGamut).toBe(true)
    expect(result.lightest.hex).toBe('#FFD645')
    expect(result.darkest.hex).toBe('#213346')
  })

  it('色相路径方向可选（longer 绕行）', () => {
    const shorter = sampleGradientContrast({ from: '#0000FF', to: '#FF0000', space: 'oklch' })
    const longer = sampleGradientContrast({ from: '#0000FF', to: '#FF0000', space: 'oklch', hueMethod: 'longer' })
    expect(longer.points.length).toBe(shorter.points.length)
    expect(longer.lightest.hex).not.toBe(shorter.lightest.hex)
  })

  it('极值点带位置与相对亮度，采样点数固定契约', () => {
    const result = sampleGradientContrast({ from: '#FFD645', to: '#213346', space: 'srgb' })
    expect(result.points.length).toBe(65)
    for (const point of result.points) {
      expect(point.relLum).toBe(relLum(point.hex))
      expect(point.position).toBeGreaterThanOrEqual(0)
      expect(point.position).toBeLessThanOrEqual(1)
    }
    expect(result.lightest.relLum).toBe(Math.max(...result.points.map((point) => point.relLum)))
    expect(result.darkest.relLum).toBe(Math.min(...result.points.map((point) => point.relLum)))
  })
})
