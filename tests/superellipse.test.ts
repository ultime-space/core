import { describe, expect, it } from 'vite-plus/test'
import {
  pathBounds,
  pathLength,
  pathToString,
  samplePath,
  superellipseCorner,
  superellipsePath,
  superellipseRectPath,
} from '../src/utils/index.ts'

const APEX = Math.SQRT2 - 1

describe('@ultime/core/utils · 超椭圆', () => {
  it('exponent = 2 退化为精确圆弧', () => {
    const corner = superellipseCorner({ radius: 16, exponent: 2 })
    expect(corner.apex).toBeCloseTo(16 * APEX, 9)
    expect(corner.visualRadius).toBeCloseTo(16, 9)
    expect(corner.maxDeviation).toBe(0)
    expect(corner.commands.map((command) => command.type)).toEqual(['M', 'A'])
  })

  it('指数越大顶点越靠近直角尖点', () => {
    const corner2 = superellipseCorner({ radius: 20, exponent: 2 })
    const corner4 = superellipseCorner({ radius: 20, exponent: 4 })
    const corner8 = superellipseCorner({ radius: 20, exponent: 8 })
    expect(corner4.apex).toBeLessThan(corner2.apex)
    expect(corner8.apex).toBeLessThan(corner4.apex)
    expect(corner4.apex).toBeCloseTo(20 * Math.SQRT2 * (1 - 2 ** -0.25), 9)
    expect(corner4.visualRadius).toBeCloseTo(corner4.apex / APEX, 9)
  })

  it('角端点落在 (radius, radius)，曲线不越出角部正方形', () => {
    for (const exponent of [3, 4, 8]) {
      const corner = superellipseCorner({ radius: 16, exponent })
      const samples = samplePath(corner.commands, { steps: 96 })
      expect(samples[0].point.x).toBeCloseTo(0, 3)
      expect(samples[0].point.y).toBeCloseTo(0, 3)
      const last = samples[samples.length - 1]
      expect(last.point.x).toBeCloseTo(16, 2)
      expect(last.point.y).toBeCloseTo(16, 2)
      for (const sample of samples) {
        expect(sample.point.x).toBeGreaterThanOrEqual(-0.01)
        expect(sample.point.x).toBeLessThanOrEqual(16.01)
        expect(sample.point.y).toBeGreaterThanOrEqual(-0.01)
        expect(sample.point.y).toBeLessThanOrEqual(16.01)
      }
      expect(corner.maxDeviation).toBeLessThan(0.05)
    }
  })

  it('完整超椭圆：exponent = 2 用四段椭圆弧闭合', () => {
    const path = superellipsePath({ width: 200, height: 200, exponent: 2 })
    expect(path.map((command) => command.type)).toEqual(['M', 'A', 'A', 'A', 'A', 'Z'])
    expect(path[0]).toEqual({ type: 'M', to: { x: 200, y: 100 } })
    const bounds = pathBounds(path)
    expect(bounds.minX).toBeCloseTo(0, 3)
    expect(bounds.minY).toBeCloseTo(0, 3)
    expect(bounds.maxX).toBeCloseTo(200, 3)
    expect(bounds.maxY).toBeCloseTo(200, 3)
  })

  it('完整超椭圆：exponent > 2 为拟合曲线并闭合', () => {
    const path = superellipsePath({ width: 200, height: 200, exponent: 4 })
    expect(path.every((command) => command.type === 'C' || command.type === 'M' || command.type === 'Z')).toBe(true)
    expect(path[path.length - 1]).toEqual({ type: 'Z' })
    const bounds = pathBounds(path)
    expect(bounds.minX).toBeCloseTo(0, 2)
    expect(bounds.maxX).toBeCloseTo(200, 2)
    expect(bounds.minY).toBeCloseTo(0, 2)
    expect(bounds.maxY).toBeCloseTo(200, 2)
    const perimeter = pathLength(path)
    expect(perimeter).toBeGreaterThan(600)
    expect(perimeter).toBeLessThan(800)
  })

  it('矩形：bounds 正确、超限报错', () => {
    const bounds = pathBounds(superellipseRectPath({ width: 120, height: 80, radius: 16, exponent: 4 }))
    expect(bounds.minX).toBeCloseTo(0, 2)
    expect(bounds.minY).toBeCloseTo(0, 2)
    expect(bounds.maxX).toBeCloseTo(120, 2)
    expect(bounds.maxY).toBeCloseTo(80, 2)
    expect(() => superellipseRectPath({ width: 40, height: 40, radius: 21, exponent: 4 })).toThrow(/角宽/)
  })

  it('rectangle=0 退化为矩形', () => {
    const path = superellipseRectPath({ width: 100, height: 50, radius: 0, exponent: 4 })
    expect(path).toEqual([
      { type: 'M', to: { x: 0, y: 0 } },
      { type: 'L', to: { x: 100, y: 0 } },
      { type: 'L', to: { x: 100, y: 50 } },
      { type: 'L', to: { x: 0, y: 50 } },
      { type: 'L', to: { x: 0, y: 0 } },
      { type: 'Z' },
    ])
  })

  it('非法输入被拒绝', () => {
    expect(() => superellipseCorner({ radius: 0, exponent: 4 })).toThrow(/radius/)
    expect(() => superellipseCorner({ radius: 16, exponent: 0 })).toThrow(/exponent/)
    expect(() => superellipsePath({ width: 100, height: 100, exponent: -1 })).toThrow(/exponent/)
    expect(() => superellipsePath({ width: 0, height: 100, exponent: 4 })).toThrow(/width/)
  })

  it('确定性：同输入同输出', () => {
    const options = { width: 200, height: 200, exponent: 4 }
    expect(superellipsePath(options)).toEqual(superellipsePath(options))
  })

  it('maxDeviation 随容差收敛，大指数也成立', () => {
    for (const exponent of [3, 4, 8, 32]) {
      const loose = superellipseCorner({ radius: 40, exponent, tolerance: 0.05 })
      const fine = superellipseCorner({ radius: 40, exponent, tolerance: 0.002 })
      expect(loose.maxDeviation).toBeLessThanOrEqual(0.05)
      expect(fine.maxDeviation).toBeLessThanOrEqual(0.002)
      expect(fine.maxDeviation).toBeLessThanOrEqual(loose.maxDeviation)
      expect(fine.commands.length).toBeGreaterThanOrEqual(loose.commands.length)
    }
  })

  it('端点精确落在角部正方形的两个切点', () => {
    /* 参数化端点的 trig 归零，否则分数次幂会把 6e-17 放大成可见误差。 */
    for (const exponent of [3, 8, 32]) {
      const corner = superellipseCorner({ radius: 24, exponent })
      const samples = samplePath(corner.commands, { steps: 200 })
      expect(samples[0].point.x).toBeCloseTo(0, 9)
      expect(samples[0].point.y).toBeCloseTo(0, 9)
      const last = samples[samples.length - 1]
      expect(last.point.x).toBeCloseTo(24, 9)
      expect(last.point.y).toBeCloseTo(24, 9)
      expect(corner.apex).toBeCloseTo(24 * Math.SQRT2 * (1 - 2 ** (-1 / exponent)), 9)
    }
  })

  it('完整超椭圆：非等比宽高按包围盒贴合', () => {
    for (const exponent of [3, 5, 32]) {
      const path = superellipsePath({ width: 300, height: 180, exponent, tolerance: 0.01 })
      const bounds = pathBounds(path)
      /* 拟合控制点可能略微越出包围盒，量级不超过容差。 */
      expect(Math.abs(bounds.minX)).toBeLessThanOrEqual(0.02)
      expect(Math.abs(bounds.minY)).toBeLessThanOrEqual(0.02)
      expect(bounds.maxX).toBeCloseTo(300, 1)
      expect(bounds.maxY).toBeCloseTo(180, 1)
      expect(path[path.length - 1]).toEqual({ type: 'Z' })
    }
  })

  it('与共享路径工具一致：pathToString / pathLength / pathBounds', () => {
    const corner = superellipseCorner({ radius: 16, exponent: 4 })
    expect(pathToString(corner.commands).startsWith('M')).toBe(true)
    expect(pathToString(corner.commands)).toContain('C')
    expect(pathLength(corner.commands)).toBeGreaterThan(16)
    expect(pathLength(corner.commands)).toBeLessThan(30)
    const path = superellipsePath({ width: 200, height: 200, exponent: 3 })
    expect(pathToString(path)).toContain('C')
    expect(pathLength(path)).toBeGreaterThan(620)
    expect(pathLength(path)).toBeLessThan(800)
  })
})
