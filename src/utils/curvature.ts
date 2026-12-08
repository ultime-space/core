import { circularArc } from './arc'
import {
  composeRectPath,
  type Cubic,
  cubicCurvature,
  cubicPoint,
  finite,
  nearestOnCurve,
  positive,
  radiusTuple,
  transformCommands,
} from './geometry'
import type {
  CurvatureArcOptions,
  CurvatureArcResult,
  CurvatureCornerGeometry,
  CurvatureCornerOptions,
  CurvatureCornerPreset,
  CurvaturePathOptions,
  CurvatureRectOptions,
  CurvatureSpanOptions,
  CurvatureSpanResult,
  PathCommand,
  Point,
} from './types'

const ROOT2 = Math.SQRT2
const APEX_RATIO = ROOT2 - 1

type Profile = (arc: number) => number
type Vec = [number, number]

const point = (value: Vec): Point => ({ x: value[0], y: value[1] })

interface Samples {
  xs: Float64Array
  ys: Float64Array
  thetas: Float64Array
  count: number
  length: number
}

/** 沿弧长对曲率剖面做中点积分；起点 (0,0)、切向 +x。 */
const sample = (profile: Profile, length: number, count: number): Samples => {
  const dA = length / count
  const xs = new Float64Array(count + 1)
  const ys = new Float64Array(count + 1)
  const thetas = new Float64Array(count + 1)
  let theta = 0
  let x = 0
  let y = 0
  for (let i = 1; i <= count; i++) {
    const k = profile((i - 0.5) * dA)
    const next = theta + k * dA
    x += Math.cos((theta + next) / 2) * dA
    y += Math.sin((theta + next) / 2) * dA
    theta = next
    xs[i] = x
    ys[i] = y
    thetas[i] = theta
  }
  return { xs, ys, thetas, count, length }
}

/** 采样表上的弧长插值：区间端点位置与切向做三次 Hermite，避免最近点测量被采样步长卡住。 */
const traceAt = (samples: Samples, arc: number): Point => {
  const step = samples.length / samples.count
  const raw = Math.min(samples.count, Math.max(0, arc / step))
  const index = Math.min(samples.count - 1, Math.floor(raw))
  const u = raw - index
  const u2 = u * u
  const u3 = u2 * u
  const h00 = 2 * u3 - 3 * u2 + 1
  const h10 = u3 - 2 * u2 + u
  const h01 = -2 * u3 + 3 * u2
  const h11 = u3 - u2
  const m0x = Math.cos(samples.thetas[index]) * step
  const m0y = Math.sin(samples.thetas[index]) * step
  const m1x = Math.cos(samples.thetas[index + 1]) * step
  const m1y = Math.sin(samples.thetas[index + 1]) * step
  return {
    x: h00 * samples.xs[index] + h10 * m0x + h01 * samples.xs[index + 1] + h11 * m1x,
    y: h00 * samples.ys[index] + h10 * m0y + h01 * samples.ys[index + 1] + h11 * m1y,
  }
}

interface SegmentFit {
  c1: Vec
  c2: Vec
}

/**
 * 三次贝塞尔两端切向固定后只剩两个自由度（控制点距离），
 * 只能精确对齐两端曲率；曲率变化率由分段密度逼近，路径因此是 G2。
 */
const fitSegment = (p0: Vec, p1: Vec, t0: Vec, t1: Vec, k0: number, k1: number, arc: number): SegmentFit | null => {
  if (Math.abs(k0) + Math.abs(k1) < 1e-12) return null
  const make = (a: number, b: number): Cubic => ({
    p0: point(p0),
    c1: point([p0[0] + a * t0[0], p0[1] + a * t0[1]]),
    c2: point([p1[0] - b * t1[0], p1[1] - b * t1[1]]),
    p1: point(p1),
  })
  const residual = (a: number, b: number): number[] => {
    const curve = make(a, b)
    return [cubicCurvature(curve, 0) - k0, cubicCurvature(curve, 1) - k1]
  }
  let a = arc / 3
  let b = arc / 3
  let current = residual(a, b)
  if (!Number.isFinite(current[0]) || !Number.isFinite(current[1])) return null
  for (let iteration = 0; iteration < 50 && Math.max(Math.abs(current[0]), Math.abs(current[1])) > 1e-10; iteration++) {
    const step = 1e-6 * Math.max(arc, 1)
    const ra = residual(a + step, b)
    const rb = residual(a, b + step)
    const j00 = (ra[0] - current[0]) / step
    const j10 = (ra[1] - current[1]) / step
    const j01 = (rb[0] - current[0]) / step
    const j11 = (rb[1] - current[1]) / step
    const det = j00 * j11 - j01 * j10
    if (Math.abs(det) < 1e-16) return null
    const da = (-current[0] * j11 + current[1] * j01) / det
    const db = (-current[1] * j00 + current[0] * j10) / det
    let accepted = false
    for (let scale = 1; scale >= 1 / 1024; scale /= 2) {
      const nextA = a + da * scale
      const nextB = b + db * scale
      if (nextA <= 1e-9 || nextB <= 1e-9) continue
      const values = residual(nextA, nextB)
      const score = Math.max(Math.abs(values[0]), Math.abs(values[1]))
      if (Number.isFinite(score) && score < Math.max(Math.abs(current[0]), Math.abs(current[1]))) {
        a = nextA
        b = nextB
        current = values
        accepted = true
        break
      }
    }
    if (!accepted) return null
  }
  if (Math.max(Math.abs(current[0]), Math.abs(current[1])) > 1e-6) return null
  const curve = make(a, b)
  return { c1: [curve.c1.x, curve.c1.y], c2: [curve.c2.x, curve.c2.y] }
}

interface FittedCurve {
  commands: PathCommand[]
  maxDeviation: number
  samples: Samples
}

/** 两端切向固定、控制点距离取弦长 / 3 的兜底拟合；曲率匹配不可解时仍给出三次曲线。 */
const chordCubic = (p0: Vec, p1: Vec, t0: Vec, t1: Vec): Cubic => {
  const distance = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 3
  return {
    p0: point(p0),
    c1: point([p0[0] + t0[0] * distance, p0[1] + t0[1] * distance]),
    c2: point([p1[0] - t1[0] * distance, p1[1] - t1[1] * distance]),
    p1: point(p1),
  }
}

/**
 * 按容差自适应细分：先尝试曲率匹配，不可解或无收益时退回弦长三次曲线；
 * 每段都用真曲线最近点核对，超过容差就在弧长中点一分为二。
 */
const fitCurve = (profile: Profile, length: number, tolerance: number): FittedCurve => {
  const samples = sample(profile, length, 4096)
  const commands: PathCommand[] = [{ type: 'M', to: { x: 0, y: 0 } }]
  let maxDeviation = 0
  const trace = (arc: number): Point => traceAt(samples, arc)
  const thetaAt = (arc: number): number => {
    const step = length / samples.count
    const raw = Math.min(samples.count, Math.max(0, arc / step))
    const index = Math.min(samples.count - 1, Math.floor(raw))
    return samples.thetas[index] + (samples.thetas[index + 1] - samples.thetas[index]) * (raw - index)
  }
  const add = (a0: number, a1: number, depth: number): void => {
    const p0 = trace(a0)
    const p1 = trace(a1)
    const theta0 = thetaAt(a0)
    const theta1 = thetaAt(a1)
    const t0: Vec = [Math.cos(theta0), Math.sin(theta0)]
    const t1: Vec = [Math.cos(theta1), Math.sin(theta1)]
    const fit = fitSegment([p0.x, p0.y], [p1.x, p1.y], t0, t1, profile(a0), profile(a1), a1 - a0)
    const curve = fit
      ? { p0, c1: point(fit.c1), c2: point(fit.c2), p1 }
      : chordCubic([p0.x, p0.y], [p1.x, p1.y], t0, t1)
    let deviation = 0
    for (let step = 1; step < 12; step++) {
      deviation = Math.max(deviation, nearestOnCurve(cubicPoint(curve, step / 12), trace, a0, a1))
    }
    if (deviation <= tolerance || depth >= 10) {
      commands.push({ type: 'C', c1: { ...curve.c1 }, c2: { ...curve.c2 }, to: { ...curve.p1 } })
      maxDeviation = Math.max(maxDeviation, deviation)
      return
    }
    const mid = (a0 + a1) / 2
    add(a0, mid, depth + 1)
    add(mid, a1, depth + 1)
  }
  add(0, length, 0)
  return { commands, maxDeviation, samples }
}

const placeCommands = (commands: PathCommand[], rotate: number, translate: Point): PathCommand[] => {
  const cos = Math.cos(rotate)
  const sin = Math.sin(rotate)
  return transformCommands(commands, (value) => ({
    x: translate.x + value.x * cos - value.y * sin,
    y: translate.y + value.x * sin + value.y * cos,
  }))
}

const hermiteProfile =
  (length: number, k0: number, d0: number, k1: number, d1: number): Profile =>
  (a) => {
    const u = Math.min(1, Math.max(0, a / length))
    const u2 = u * u
    const u3 = u2 * u
    const h00 = 2 * u3 - 3 * u2 + 1
    const h10 = u3 - 2 * u2 + u
    const h01 = -2 * u3 + 3 * u2
    const h11 = u3 - u2
    return h00 * k0 + h10 * length * d0 + h01 * k1 + h11 * length * d1
  }

export const curvatureSpan = (options: CurvatureSpanOptions): CurvatureSpanResult => {
  const length = positive(options.length, 'length')
  const k0 = finite(options.start.curvature, 'start.curvature')
  const k1 = finite(options.end.curvature, 'end.curvature')
  const d0 = finite(options.start.derivative ?? 0, 'start.derivative')
  const d1 = finite(options.end.derivative ?? 0, 'end.derivative')
  const tolerance = positive(options.tolerance ?? 0.01, 'tolerance')
  const startPoint = options.startPoint ?? { x: 0, y: 0 }
  const startTangent = finite(options.startTangent ?? 0, 'startTangent')
  /* 常曲率可直接输出精确圆弧 / 直线，无需拟合。 */
  if (d0 === 0 && d1 === 0 && k0 === k1) {
    if (k0 === 0) {
      const endPoint = {
        x: startPoint.x + length * Math.cos(startTangent),
        y: startPoint.y + length * Math.sin(startTangent),
      }
      return {
        commands: [
          { type: 'M', to: { x: startPoint.x, y: startPoint.y } },
          { type: 'L', to: endPoint },
        ],
        endPoint,
        endTangent: startTangent,
        maxDeviation: 0,
      }
    }
    const arc = circularArc(startPoint, startTangent, 1 / Math.abs(k0), k0 * length)
    return { commands: arc.commands, endPoint: arc.endPoint, endTangent: arc.endTangent, maxDeviation: 0 }
  }
  const profile = hermiteProfile(length, k0, d0, k1, d1)
  const fitted = fitCurve(profile, length, tolerance)
  const last = fitted.samples.count
  return {
    commands: placeCommands(fitted.commands, startTangent, startPoint),
    endPoint: {
      x:
        startPoint.x +
        fitted.samples.xs[last] * Math.cos(startTangent) -
        fitted.samples.ys[last] * Math.sin(startTangent),
      y:
        startPoint.y +
        fitted.samples.xs[last] * Math.sin(startTangent) +
        fitted.samples.ys[last] * Math.cos(startTangent),
    },
    endTangent: startTangent + fitted.samples.thetas[last],
    maxDeviation: fitted.maxDeviation,
  }
}

export const curvaturePath = (options: CurvaturePathOptions): PathCommand[] => {
  if (!Array.isArray(options.spans) || options.spans.length === 0) throw new RangeError('spans 不能为空')
  const commands: PathCommand[] = []
  let startPoint = options.startPoint ?? { x: 0, y: 0 }
  let startTangent = finite(options.startTangent ?? 0, 'startTangent')
  options.spans.forEach((span, index) => {
    const result = curvatureSpan({
      ...span,
      startPoint,
      startTangent,
      tolerance: span.tolerance ?? options.tolerance,
    })
    commands.push(...(index === 0 ? result.commands : result.commands.slice(1)))
    startPoint = result.endPoint
    startTangent = result.endTangent
  })
  return commands
}

export const curvatureArc = (options: CurvatureArcOptions): CurvatureArcResult => {
  const radius = positive(options.radius, 'radius')
  const angle = finite(options.angle, 'angle')
  const startPoint = options.startPoint ?? { x: 0, y: 0 }
  const startTangent = finite(options.startTangent ?? 0, 'startTangent')
  return circularArc(startPoint, startTangent, radius, angle)
}

interface CornerSolution {
  profile: Profile
  length: number
  apex: number
}

const solveCorner = (radius: number, inset: number, preset: CurvatureCornerPreset): CornerSolution => {
  const shape = preset === 'G2' ? (u: number) => u : (u: number) => u * u * (3 - 2 * u)
  const target = (APEX_RATIO - inset) * radius
  const count = 2048
  const build = (length: number, peak: number, width: number) => {
    const ramp = width * length
    const profile = (a: number): number => {
      if (ramp < 1e-12) return peak
      if (a < ramp) return peak * shape(a / ramp)
      if (a > length - ramp) return peak * shape((length - a) / ramp)
      return peak
    }
    return { profile, samples: sample(profile, length, count) }
  }
  let length = (Math.PI / 2) * radius
  let peak = 1 / radius
  let width = 0.08
  for (let iteration = 0; iteration < 80; iteration++) {
    const current = build(length, peak, width)
    const mid = current.samples.ys[count / 2]
    const residual = [
      current.samples.thetas[count] - Math.PI / 2,
      current.samples.xs[count] - radius,
      ROOT2 * mid - target,
    ]
    const norm = Math.max(...residual.map(Math.abs))
    if (!Number.isFinite(norm)) break
    if (norm < 1e-11) break
    const steps = [1e-6 * length, 1e-9, 1e-7]
    const jacobian: number[][] = [[], [], []]
    for (let j = 0; j < 3; j++) {
      const probe = [length, peak, width]
      probe[j] += steps[j]
      const next = build(probe[0], probe[1], probe[2])
      const nextMid = next.samples.ys[count / 2]
      const nextResidual = [
        next.samples.thetas[count] - Math.PI / 2,
        next.samples.xs[count] - radius,
        ROOT2 * nextMid - target,
      ]
      for (let i = 0; i < 3; i++) jacobian[i][j] = (nextResidual[i] - residual[i]) / steps[j]
    }
    const matrix = jacobian.map((row, i) => [...row, -residual[i]])
    for (let col = 0; col < 3; col++) {
      let pivot = col
      for (let row = col + 1; row < 3; row++) if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row
      if (Math.abs(matrix[pivot][col]) < 1e-14) throw new RangeError('连续曲率角求解失败')
      ;[matrix[col], matrix[pivot]] = [matrix[pivot], matrix[col]]
      const divisor = matrix[col][col]
      for (let j = col; j <= 3; j++) matrix[col][j] = matrix[col][j] / divisor
      for (let row = 0; row < 3; row++) {
        if (row === col) continue
        const factor = matrix[row][col]
        for (let j = col; j <= 3; j++) matrix[row][j] = matrix[row][j] - factor * matrix[col][j]
      }
    }
    length += matrix[0][3]
    peak += matrix[1][3]
    width += matrix[2][3]
    if (peak <= 0 || width <= 1e-6 || width >= 0.49) break
  }
  const final = build(length, peak, width)
  const mid = final.samples.ys[count / 2]
  const error = Math.max(
    Math.abs(final.samples.thetas[count] - Math.PI / 2),
    Math.abs(final.samples.xs[count] - radius),
    Math.abs(ROOT2 * mid - target),
  )
  if (error > 1e-6) throw new RangeError('连续曲率角求解失败')
  return { profile: final.profile, length, apex: ROOT2 * mid }
}

export const curvatureCorner = (options: CurvatureCornerOptions): CurvatureCornerGeometry => {
  const radius = positive(options.radius, 'radius')
  const inset = finite(options.inset, 'inset')
  const preset = options.preset ?? 'G3'
  const tolerance = positive(options.tolerance ?? 0.01, 'tolerance')
  if (inset < 0) throw new RangeError('inset 不能为负')
  if (inset >= APEX_RATIO) throw new RangeError('inset 必须小于 √2−1')
  if (preset === 'G1' && inset !== 0) throw new RangeError('preset G1 要求 inset = 0')
  if (inset === 0) {
    return {
      commands: [
        { type: 'M', to: { x: 0, y: 0 } },
        { type: 'A', rx: radius, ry: radius, rotation: 0, largeArc: false, sweep: true, to: { x: radius, y: radius } },
      ],
      apex: radius * APEX_RATIO,
      visualRadius: radius,
      maxDeviation: 0,
    }
  }
  const solution = solveCorner(radius, inset, preset)
  const fitted = fitCurve(solution.profile, solution.length, tolerance)
  return {
    commands: fitted.commands,
    apex: solution.apex,
    visualRadius: solution.apex / APEX_RATIO,
    maxDeviation: fitted.maxDeviation,
  }
}

const insetTuple = (value: number | [number, number, number, number] | undefined): [number, number, number, number] => {
  if (value === undefined) return [0, 0, 0, 0]
  const list = Array.isArray(value) ? value : [value, value, value, value]
  if (list.length !== 4) throw new RangeError('inset 需要 4 个值')
  for (const item of list) {
    finite(item, 'inset')
    if (item < 0 || item >= APEX_RATIO) throw new RangeError('inset 必须在 [0, √2−1) 内')
  }
  return list as [number, number, number, number]
}

export const curvatureRectPath = (options: CurvatureRectOptions): PathCommand[] => {
  const width = positive(options.width, 'width')
  const height = positive(options.height, 'height')
  const radii = radiusTuple(options.radius, 'radius')
  const insets = insetTuple(options.inset)
  const preset = options.preset ?? 'G3'
  const tolerance = options.tolerance ?? 0.01
  const origin = options.origin ?? { x: 0, y: 0 }
  finite(origin.x, 'origin.x')
  finite(origin.y, 'origin.y')
  for (const size of radii) {
    if (size > Math.min(width, height) / 2 + 1e-9) throw new RangeError('radius 超出可用角宽')
  }
  return composeRectPath(width, height, radii, origin, (index) => {
    if (radii[index] === 0) return []
    return curvatureCorner({ radius: radii[index], inset: insets[index], preset, tolerance }).commands.slice(1)
  })
}
