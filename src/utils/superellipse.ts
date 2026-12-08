import {
  composeRectPath,
  type Cubic,
  cubicPoint,
  finite,
  nearestOnCurve,
  positive,
  radiusTuple,
  transformCommands,
} from './geometry'
import type {
  PathCommand,
  Point,
  SuperellipseCornerGeometry,
  SuperellipseCornerOptions,
  SuperellipseOptions,
  SuperellipseRectOptions,
} from './types'

const ROOT2 = Math.SQRT2
/** 参数曲线密采样数：端点附近参数速度可能趋于无穷，按 t 取点会丢掉几何。 */
const DENSE = 4096
/** 等弧长重采样段数。 */
const TRACE = 512

interface Vec {
  x: number
  y: number
}

const signedPow = (value: number, power: number): number => Math.sign(value) * Math.abs(value) ** power

/* cos(π/2) 不是 0，取分数次幂会把 6e-17 放大成 1e-2；端点必须先归零。 */
const snap = (value: number): number => (Math.abs(value) < 1e-12 ? 0 : value)

/** 等弧长折线：参数曲线在端点处速度可能发散，按弧长取点才稳定。 */
interface Trace {
  xs: Float64Array
  ys: Float64Array
  step: number
  total: number
}

const traceOf = (curve: (t: number) => Vec): Trace => {
  const xs = new Float64Array(DENSE + 1)
  const ys = new Float64Array(DENSE + 1)
  const lengths = new Float64Array(DENSE + 1)
  for (let i = 0; i <= DENSE; i++) {
    const point = curve(i / DENSE)
    xs[i] = point.x
    ys[i] = point.y
    if (i > 0) lengths[i] = lengths[i - 1] + Math.hypot(point.x - xs[i - 1], point.y - ys[i - 1])
  }
  const total = lengths[DENSE]
  const outX = new Float64Array(TRACE + 1)
  const outY = new Float64Array(TRACE + 1)
  let cursor = 0
  for (let i = 0; i <= TRACE; i++) {
    const target = (total * i) / TRACE
    while (cursor < DENSE - 1 && lengths[cursor + 1] < target) cursor++
    const span = lengths[cursor + 1] - lengths[cursor]
    const ratio = span > 1e-12 ? Math.min(1, Math.max(0, (target - lengths[cursor]) / span)) : 0
    outX[i] = xs[cursor] + (xs[cursor + 1] - xs[cursor]) * ratio
    outY[i] = ys[cursor] + (ys[cursor + 1] - ys[cursor]) * ratio
  }
  return { xs: outX, ys: outY, step: total / TRACE, total }
}

const pointAt = (trace: Trace, arc: number): Vec => {
  const raw = Math.min(TRACE, Math.max(0, arc / trace.step))
  const index = Math.min(TRACE - 1, Math.floor(raw))
  const ratio = raw - index
  return {
    x: trace.xs[index] + (trace.xs[index + 1] - trace.xs[index]) * ratio,
    y: trace.ys[index] + (trace.ys[index + 1] - trace.ys[index]) * ratio,
  }
}

const tangentAt = (trace: Trace, arc: number): Vec => {
  const before = pointAt(trace, Math.max(0, arc - trace.step))
  const after = pointAt(trace, Math.min(trace.total, arc + trace.step))
  const dx = after.x - before.x
  const dy = after.y - before.y
  const length = Math.hypot(dx, dy)
  if (length < 1e-12) return { x: 1, y: 0 }
  return { x: dx / length, y: dy / length }
}

const cubicFromTangents = (p0: Vec, p1: Vec, t0: Vec, t1: Vec): Cubic => {
  const distance = Math.hypot(p1.x - p0.x, p1.y - p0.y) / 3
  return {
    p0,
    c1: { x: p0.x + t0.x * distance, y: p0.y + t0.y * distance },
    c2: { x: p1.x - t1.x * distance, y: p1.y - t1.y * distance },
    p1,
  }
}

interface FittedCurve {
  commands: PathCommand[]
  maxDeviation: number
}

/** 按弧长二分递归拟合：每段用真曲线最近点核对，超过容差就对半分。 */
const fitTrace = (trace: Trace, tolerance: number): FittedCurve => {
  const commands: PathCommand[] = [{ type: 'M', to: { x: trace.xs[0], y: trace.ys[0] } }]
  let maxDeviation = 0
  const curve = (arc: number): Point => pointAt(trace, arc)
  const add = (a0: number, a1: number, depth: number): void => {
    const cubic = cubicFromTangents(pointAt(trace, a0), pointAt(trace, a1), tangentAt(trace, a0), tangentAt(trace, a1))
    let deviation = 0
    for (const ratio of [0.25, 0.5, 0.75]) {
      const probe: Point = cubicPoint(cubic, ratio)
      deviation = Math.max(deviation, nearestOnCurve(probe, curve, a0, a1))
    }
    if (deviation <= tolerance || depth >= 12) {
      commands.push({ type: 'C', c1: { ...cubic.c1 }, c2: { ...cubic.c2 }, to: { ...cubic.p1 } })
      maxDeviation = Math.max(maxDeviation, deviation)
      return
    }
    const mid = (a0 + a1) / 2
    add(a0, mid, depth + 1)
    add(mid, a1, depth + 1)
  }
  add(0, trace.total, 0)
  return { commands, maxDeviation }
}

/**
 * 归一化角部：起点 (0,0) 切于 +x，终点 (radius,radius) 切于 +y，直角尖点在 (radius,0)。
 * 曲线是 |x/R|^n + |(R−y)/R|^n = 1 的四分之一，footprint 恒为 radius。
 */
const cornerCurve =
  (radius: number, exponent: number) =>
  (t: number): Vec => {
    const power = 2 / exponent
    const theta = (t * Math.PI) / 2
    return {
      x: radius * signedPow(snap(Math.sin(theta)), power),
      y: radius - radius * signedPow(snap(Math.cos(theta)), power),
    }
  }

/** 顶点比例 a(n) = √2(1 − 2^(−1/n))。 */
const apexRatio = (exponent: number): number => ROOT2 * (1 - 2 ** (-1 / exponent))

export const superellipseCorner = (options: SuperellipseCornerOptions): SuperellipseCornerGeometry => {
  const radius = positive(options.radius, 'radius')
  const exponent = positive(options.exponent, 'exponent')
  const tolerance = positive(options.tolerance ?? 0.01, 'tolerance')
  const apex = radius * apexRatio(exponent)
  const visualRadius = apex / (ROOT2 - 1)
  if (exponent === 2) {
    return {
      commands: [
        { type: 'M', to: { x: 0, y: 0 } },
        { type: 'A', rx: radius, ry: radius, rotation: 0, largeArc: false, sweep: true, to: { x: radius, y: radius } },
      ],
      apex,
      visualRadius,
      maxDeviation: 0,
    }
  }
  const fitted = fitTrace(traceOf(cornerCurve(radius, exponent)), tolerance)
  return { commands: fitted.commands, apex, visualRadius, maxDeviation: fitted.maxDeviation }
}

export const superellipseRectPath = (options: SuperellipseRectOptions): PathCommand[] => {
  const width = positive(options.width, 'width')
  const height = positive(options.height, 'height')
  const exponent = positive(options.exponent, 'exponent')
  const radii = radiusTuple(options.radius, 'radius')
  const tolerance = positive(options.tolerance ?? 0.01, 'tolerance')
  const origin = options.origin ?? { x: 0, y: 0 }
  finite(origin.x, 'origin.x')
  finite(origin.y, 'origin.y')
  for (const size of radii) {
    if (size > Math.min(width, height) / 2 + 1e-9) throw new RangeError('radius 超出可用角宽')
  }
  return composeRectPath(width, height, radii, origin, (index) => {
    if (radii[index] === 0) return []
    return superellipseCorner({ radius: radii[index], exponent, tolerance }).commands.slice(1)
  })
}

export const superellipsePath = (options: SuperellipseOptions): PathCommand[] => {
  const width = positive(options.width, 'width')
  const height = positive(options.height, 'height')
  const exponent = positive(options.exponent, 'exponent')
  const tolerance = positive(options.tolerance ?? 0.01, 'tolerance')
  const origin = options.origin ?? { x: 0, y: 0 }
  finite(origin.x, 'origin.x')
  finite(origin.y, 'origin.y')
  const a = width / 2
  const b = height / 2
  const cx = width / 2
  const cy = height / 2
  const offset = (value: Point): Point => ({ x: value.x + origin.x, y: value.y + origin.y })
  if (exponent === 2) {
    return [
      { type: 'M', to: offset({ x: width, y: cy }) },
      { type: 'A', rx: a, ry: b, rotation: 0, largeArc: false, sweep: true, to: offset({ x: cx, y: height }) },
      { type: 'A', rx: a, ry: b, rotation: 0, largeArc: false, sweep: true, to: offset({ x: 0, y: cy }) },
      { type: 'A', rx: a, ry: b, rotation: 0, largeArc: false, sweep: true, to: offset({ x: cx, y: 0 }) },
      { type: 'A', rx: a, ry: b, rotation: 0, largeArc: false, sweep: true, to: offset({ x: width, y: cy }) },
      { type: 'Z' },
    ]
  }
  /* 右 → 下 → 左 → 上；每象限是完整超椭圆的四分之一，按象限旋转参数而不是旋转坐标。 */
  const power = 2 / exponent
  const quarter =
    (index: number) =>
    (t: number): Vec => {
      const theta = ((index + t) * Math.PI) / 2
      return { x: a * signedPow(snap(Math.cos(theta)), power), y: b * signedPow(snap(Math.sin(theta)), power) }
    }
  const path: PathCommand[] = [{ type: 'M', to: offset({ x: width, y: cy }) }]
  for (let index = 0; index < 4; index++) {
    const fitted = fitTrace(traceOf(quarter(index)), tolerance)
    path.push(...transformCommands(fitted.commands.slice(1), (value) => offset({ x: cx + value.x, y: cy + value.y })))
  }
  path.push({ type: 'Z' })
  return path
}
