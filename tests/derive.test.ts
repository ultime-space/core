import { describe, expect, it } from 'vite-plus/test'

import { okL } from '../src/model/color/axis'
import { contrast, parseHex, relLum, toHex } from '../src/model/color/math'
import { oklchToHex } from '../src/model/color/oklch'
import { neutralAxisPath, solveFill, solveInk } from '../src/model/color/solve'
import { INK_TARGETS } from '../src/model/color/targets'

/*
 * 这些断言锁定派生入口的对外语义：颜色解析 / 格式化、轴取值、ceiling 反解与填充反解。
 * 内部实现可以重写，但同一入参必须得到同一结果；改动实现时先看这里是否仍成立。
 */

describe('颜色数学：解析、格式化与对比度的固定语义', () => {
  it('简写与六位 hex 解析一致，格式化按三位字节处理', () => {
    expect(parseHex('#abc')).toEqual([170, 187, 204])
    expect(parseHex('#AABBCC')).toEqual([170, 187, 204])
    expect(toHex([-1, 255.4, 16])).toBe('#00FF10')
  })

  it('相对亮度与对比度沿用 WCAG 公式', () => {
    expect(relLum('#808080')).toBeCloseTo(0.2158605001138992, 15)
    expect(contrast('#FFFFFF', '#000000')).toBe(21)
  })
})

describe('派生入口：轴取值与反解结果固定', () => {
  const path = neutralAxisPath()

  it('官方中性轴是无彩值，不因内部求色域上限而改变', () => {
    for (const tone of [96, 74.5, 47.5, 26, 3]) {
      expect(path.at(tone)).toBe(oklchToHex(okL(tone), 0, 0))
    }
  })

  it('文字墨按方向取满足目标的第一格', () => {
    expect(solveInk({ face: '#FBFBFB', target: INK_TARGETS.primary, path, dir: 'dark' })).toBe('#565656')
    expect(solveInk({ face: '#0B0B0B', target: INK_TARGETS.primary, path, dir: 'light' })).toBe('#9B9B9B')
  })

  it('填充反解：锚点在可行域内时返回锚点本身', () => {
    expect(
      solveFill({ hue: 265, chromaRatio: 0.8, onSide: 'light', onColor: '#FFFFFF', target: 4.5, preferredTone: 55 }),
    ).toEqual({ tone: 55, hex: '#3665E3', solved: true })
  })

  it('填充反解：轴域内无解时退极点并标记未解', () => {
    expect(solveFill({ hue: 265, chromaRatio: 0.8, onSide: 'light', onColor: '#FFFFFF', target: 100 })).toEqual({
      tone: 0,
      hex: '#000000',
      solved: false,
    })
  })

  it('填充反解：非单调 verify 下锚点不可达时退回首解', () => {
    expect(
      solveFill({
        hue: 265,
        chromaRatio: 0.8,
        onSide: 'light',
        onColor: '#FFFFFF',
        target: 4.5,
        preferredTone: 20,
        verify: [{ face: '#010B46', wcag: 3 }],
      }),
    ).toEqual({ tone: 57.5, hex: '#416FE5', solved: true })
  })
})
