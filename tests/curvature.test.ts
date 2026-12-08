import { describe, expect, it } from 'vite-plus/test'
import {
  curvatureArc,
  curvatureCorner,
  curvaturePath,
  curvatureRectPath,
  curvatureSpan,
  pathBounds,
  pathLength,
  pathToString,
  samplePath,
} from '../src/utils/index.ts'

const APEX = Math.SQRT2 - 1

/** 取弧长 target 附近 ±0.1 的曲率均值，避开段接缝处的单点跳变。 */
const curvatureNear = (commands: Parameters<typeof samplePath>[0], target: number): number => {
  const samples = samplePath(commands, { steps: 2000 }).filter((sample) => Math.abs(sample.distance - target) < 0.1)
  return samples.reduce((sum, sample) => sum + sample.curvature, 0) / samples.length
}

describe('@ultime/core/utils · 连续曲率', () => {
  it('零曲率退化为直线', () => {
    const span = curvatureSpan({ length: 10, start: { curvature: 0 }, end: { curvature: 0 } })
    expect(span.endPoint.x).toBeCloseTo(10, 9)
    expect(span.endPoint.y).toBeCloseTo(0, 9)
    expect(span.maxDeviation).toBe(0)
    expect(span.commands.map((command) => command.type)).toEqual(['M', 'L'])
  })

  it('常曲率输出精确圆弧', () => {
    const span = curvatureSpan({
      length: Math.PI / 2,
      start: { curvature: 1 },
      end: { curvature: 1 },
    })
    expect(span.commands.map((command) => command.type)).toEqual(['M', 'A'])
    expect(span.endPoint.x).toBeCloseTo(1, 6)
    expect(span.endPoint.y).toBeCloseTo(1, 6)
    expect(span.endTangent).toBeCloseTo(Math.PI / 2, 6)
    expect(span.maxDeviation).toBe(0)
  })

  it('任意 κ / κ′ 满足容差且确定性', () => {
    const options = {
      length: 12,
      start: { curvature: 0.01, derivative: 0.001 },
      end: { curvature: 0.12, derivative: 0.004 },
      tolerance: 0.005,
    }
    const span = curvatureSpan(options)
    expect(Number.isFinite(span.endPoint.x) && Number.isFinite(span.endPoint.y)).toBe(true)
    expect(span.maxDeviation).toBeLessThanOrEqual(0.005)
    expect(curvatureSpan(options).commands).toEqual(span.commands)
  })

  it('组装多段切向连续', () => {
    const path = curvaturePath({
      spans: [
        { length: 8, start: { curvature: 0 }, end: { curvature: 0.1 } },
        { length: 8, start: { curvature: 0.1 }, end: { curvature: 0 } },
      ],
    })
    const samples = samplePath(path, { steps: 48 })
    for (let i = 1; i < samples.length; i++) {
      const dot = samples[i].tangent.x * samples[i - 1].tangent.x + samples[i].tangent.y * samples[i - 1].tangent.y
      expect(dot).toBeGreaterThan(0.999)
    }
  })

  it('圆弧超出 90° 时拆成多条 A 命令', () => {
    const arc = curvatureArc({ radius: 10, angle: Math.PI })
    expect(arc.commands.map((command) => command.type)).toEqual(['M', 'A', 'A'])
    expect(arc.endPoint.x).toBeCloseTo(0, 6)
    expect(arc.endPoint.y).toBeCloseTo(20, 6)
    expect(arc.endTangent).toBeCloseTo(Math.PI, 6)
  })

  it('inset = 0 退化为精确圆弧', () => {
    const corner = curvatureCorner({ radius: 16, inset: 0 })
    expect(corner.apex).toBeCloseTo(16 * APEX, 9)
    expect(corner.visualRadius).toBeCloseTo(16, 9)
    expect(corner.maxDeviation).toBe(0)
    expect(corner.commands.map((command) => command.type)).toEqual(['M', 'A'])
  })

  it('footprint 恒为 radius，曲线不越出角部正方形', () => {
    for (const preset of ['G2', 'G3'] as const) {
      for (const inset of [0.01, 0.03]) {
        const corner = curvatureCorner({ radius: 16, inset, preset })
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
        expect(corner.apex).toBeCloseTo((APEX - inset) * 16, 6)
        expect(corner.visualRadius).toBeCloseTo(((APEX - inset) * 16) / APEX, 6)
        expect(corner.maxDeviation).toBeLessThan(0.02)
      }
    }
  })

  it('非法输入被拒绝', () => {
    expect(() => curvatureCorner({ radius: 0, inset: 0 })).toThrow(/radius/)
    expect(() => curvatureCorner({ radius: 16, inset: -0.01 })).toThrow(/inset/)
    expect(() => curvatureCorner({ radius: 16, inset: 0.5 })).toThrow(/inset/)
    expect(() => curvatureCorner({ radius: 16, inset: 0.02, preset: 'G1' })).toThrow(/G1/)
    expect(() => curvatureSpan({ length: 0, start: { curvature: 0 }, end: { curvature: 0 } })).toThrow(/length/)
    expect(() => curvaturePath({ spans: [] })).toThrow(/spans/)
    expect(() => curvatureArc({ radius: -1, angle: 1 })).toThrow(/radius/)
  })

  it('矩形 bounds 正确、超限报错', () => {
    const bounds = pathBounds(curvatureRectPath({ width: 120, height: 80, radius: 16, inset: 0.03 }))
    expect(bounds.minX).toBeCloseTo(0, 3)
    expect(bounds.minY).toBeCloseTo(0, 3)
    expect(bounds.maxX).toBeCloseTo(120, 3)
    expect(bounds.maxY).toBeCloseTo(80, 3)
    expect(() => curvatureRectPath({ width: 40, height: 40, radius: 21, inset: 0.03 })).toThrow(/角宽/)
  })

  it('矩形支持四角不同半径与原点偏移', () => {
    const path = curvatureRectPath({
      width: 100,
      height: 60,
      radius: [8, 0, 12, 4],
      inset: 0.02,
      origin: { x: 5, y: 7 },
    })
    expect(path[0]).toEqual({ type: 'M', to: { x: 13, y: 7 } })
    const bounds = pathBounds(path)
    expect(bounds.minX).toBeCloseTo(5, 3)
    expect(bounds.minY).toBeCloseTo(7, 3)
    expect(bounds.maxX).toBeCloseTo(105, 3)
    expect(bounds.maxY).toBeCloseTo(67, 3)
  })

  it('转角等于曲率积分：非 90°、两端不镜像', () => {
    const length = 14
    const span = curvatureSpan({
      length,
      startTangent: 0.6,
      start: { curvature: 0.015, derivative: 0.001 },
      end: { curvature: 0.075, derivative: -0.0005 },
    })
    /* 三次 Hermite 剖面：∫κ ds = L(k0+k1)/2 + L²(d0−d1)/12。 */
    const turn = length * ((0.015 + 0.075) / 2 + (length * (0.001 + 0.0005)) / 12)
    expect(span.endTangent).toBeCloseTo(0.6 + turn, 8)
    expect(span.commands[0]).toEqual({ type: 'M', to: { x: 0, y: 0 } })
    expect(span.commands.slice(1).every((command) => command.type === 'C')).toBe(true)
  })

  it('maxDeviation 随容差收敛', () => {
    const options = { length: 24, start: { curvature: 0, derivative: 0.004 }, end: { curvature: 0.1 } }
    const loose = curvatureSpan({ ...options, tolerance: 0.05 })
    const fine = curvatureSpan({ ...options, tolerance: 0.002 })
    expect(loose.maxDeviation).toBeLessThanOrEqual(0.05)
    expect(fine.maxDeviation).toBeLessThanOrEqual(0.002)
    expect(fine.maxDeviation).toBeLessThan(loose.maxDeviation)
    expect(fine.commands.length).toBeGreaterThanOrEqual(loose.commands.length)
  })

  it('G2 / G3 端点曲率连续、G3 更平缓且曲率无过冲', () => {
    const radius = 32
    const inset = 0.04
    const g2 = curvatureCorner({ radius, inset, preset: 'G2', tolerance: 0.002 })
    const g3 = curvatureCorner({ radius, inset, preset: 'G3', tolerance: 0.002 })
    expect(g2.commands.every((command) => command.type !== 'A')).toBe(true)
    expect(g3.commands.every((command) => command.type !== 'A')).toBe(true)
    /* 两端切于直边，端点曲率接 0。 */
    expect(curvatureNear(g2.commands, 0.25)).toBeLessThan(0.05 / radius)
    expect(curvatureNear(g3.commands, 0.25)).toBeLessThan(0.05 / radius)
    /* G3 端点斜率为 0，入弯比 G2 平缓。 */
    expect(curvatureNear(g3.commands, 1)).toBeLessThan(curvatureNear(g2.commands, 1))
    /* G2 剖面近似线性：κ(2s)/κ(s) ≈ 2；G3 二次起步，比值更大。 */
    expect(curvatureNear(g2.commands, 2) / curvatureNear(g2.commands, 1)).toBeCloseTo(2, 0)
    expect(curvatureNear(g3.commands, 2) / curvatureNear(g3.commands, 1)).toBeGreaterThan(2.2)
    /* 峰值在中段，两端回落到接近 0，且没有明显过冲。 */
    const samples = samplePath(g3.commands, { steps: 800 })
    const total = samples[samples.length - 1].distance
    const at = (ratio: number): number => {
      const target = total * ratio
      return samples.reduce((best, sample) =>
        Math.abs(sample.distance - target) < Math.abs(best.distance - target) ? sample : best,
      ).curvature
    }
    const peak = Math.max(...samples.map((sample) => sample.curvature))
    expect(at(0.5)).toBeGreaterThan(at(0.1))
    expect(at(0.5)).toBeGreaterThan(at(0.9))
    expect(at(0.5) / peak).toBeGreaterThan(0.99)
    expect(peak * radius).toBeLessThan(1.6)
    /* 单调：先升后降，中间没有第二个峰（阈值放过接缝处的拟合抖动）。 */
    let rising = true
    let rebounds = 0
    let previous = samples[0].curvature
    for (const sample of samples) {
      if (rising && sample.curvature < previous - 0.02 / radius) rising = false
      else if (!rising && sample.curvature > previous + 0.02 / radius) rebounds++
      previous = sample.curvature
    }
    expect(rebounds).toBeLessThanOrEqual(2)
  })

  it('G1 接缝是曲率跳变：inset = 0 输出精确圆弧', () => {
    const corner = curvatureCorner({ radius: 10, inset: 0, preset: 'G1' })
    expect(corner.commands.map((command) => command.type)).toEqual(['M', 'A'])
    expect(curvatureNear(corner.commands, 1)).toBeCloseTo(0.1, 6)
    expect(pathLength(corner.commands)).toBeCloseTo((Math.PI * 10) / 2, 3)
  })

  it('与共享路径工具一致：pathToString / pathLength / pathBounds', () => {
    const corner = curvatureCorner({ radius: 12, inset: 0.03, preset: 'G2' })
    const text = pathToString(corner.commands)
    expect(text.startsWith('M')).toBe(true)
    expect(text).toContain('C')
    expect(pathLength(corner.commands)).toBeGreaterThan((Math.PI * 12) / 2)
    expect(pathLength(corner.commands)).toBeLessThan(((Math.PI * 12) / 2) * 1.15)
    const bounds = pathBounds(corner.commands)
    expect(bounds.maxX).toBeCloseTo(12, 2)
    expect(bounds.maxY).toBeCloseTo(12, 2)
  })
})
