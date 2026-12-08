import type { PathCommand, Point } from './types'

/** 有限数字校验；非法输入直接抛 RangeError。 */
export const finite = (value: number, field: string): number => {
  if (!Number.isFinite(value)) throw new RangeError(`${field} 必须是有限数字`)
  return value
}

/** 正数校验。 */
export const positive = (value: number, field: string): number => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${field} 必须是正数`)
  return value
}

/** 非负数校验。 */
export const nonNegative = (value: number, field: string): number => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${field} 不能为负`)
  return value
}

/** 单值或四角值归一为 [左上, 右上, 右下, 左下]。 */
export const radiusTuple = (
  value: number | [number, number, number, number],
  field: string,
): [number, number, number, number] => {
  if (Array.isArray(value)) {
    if (value.length !== 4) throw new RangeError(`${field} 需要 4 个值`)
    for (const item of value) nonNegative(item, field)
    return value
  }
  const size = nonNegative(value, field)
  return [size, size, size, size]
}

/** 三次贝塞尔：四个控制点。 */
export interface Cubic {
  p0: Point
  c1: Point
  c2: Point
  p1: Point
}

export const cubicPoint = (curve: Cubic, t: number): Point => {
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return {
    x: a * curve.p0.x + b * curve.c1.x + c * curve.c2.x + d * curve.p1.x,
    y: a * curve.p0.y + b * curve.c1.y + c * curve.c2.y + d * curve.p1.y,
  }
}

/** 有符号曲率；切向退化时按 0 处理。 */
export const cubicCurvature = (curve: Cubic, t: number): number => {
  const mt = 1 - t
  const d1x =
    3 * mt * mt * (curve.c1.x - curve.p0.x) +
    6 * mt * t * (curve.c2.x - curve.c1.x) +
    3 * t * t * (curve.p1.x - curve.c2.x)
  const d1y =
    3 * mt * mt * (curve.c1.y - curve.p0.y) +
    6 * mt * t * (curve.c2.y - curve.c1.y) +
    3 * t * t * (curve.p1.y - curve.c2.y)
  const d2x = 6 * mt * (curve.c2.x - 2 * curve.c1.x + curve.p0.x) + 6 * t * (curve.p1.x - 2 * curve.c2.x + curve.c1.x)
  const d2y = 6 * mt * (curve.c2.y - 2 * curve.c1.y + curve.p0.y) + 6 * t * (curve.p1.y - 2 * curve.c2.y + curve.c1.y)
  const speed = Math.hypot(d1x, d1y)
  if (speed < 1e-12) return 0
  return (d1x * d2y - d1y * d2x) / speed ** 3
}

const distance2 = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

/**
 * 点到参数曲线段的最近距离：先粗扫定位，再用黄金分割细化参数。
 * 直接取最近采样点会留下半个步长的测量下限，容差在 1e-2 以下就失去意义。
 */
export const nearestOnCurve = (probe: Point, point: (t: number) => Point, t0: number, t1: number): number => {
  const coarse = 16
  let bestT = t0
  let best = distance2(point(t0), probe)
  for (let i = 1; i <= coarse; i++) {
    const t = t0 + ((t1 - t0) * i) / coarse
    const value = distance2(point(t), probe)
    if (value < best) {
      best = value
      bestT = t
    }
  }
  const span = (t1 - t0) / coarse
  let lo = Math.max(t0, bestT - span)
  let hi = Math.min(t1, bestT + span)
  const ratio = (Math.sqrt(5) - 1) / 2
  for (let i = 0; i < 24; i++) {
    const a = hi - (hi - lo) * ratio
    const b = lo + (hi - lo) * ratio
    if (distance2(point(a), probe) < distance2(point(b), probe)) hi = b
    else lo = a
  }
  return Math.sqrt(Math.min(best, distance2(point((lo + hi) / 2), probe)))
}

/** 对路径命令做点映射；圆弧只平移终点，半径与方向不变。 */
export const transformCommands = (commands: PathCommand[], map: (value: Point) => Point): PathCommand[] =>
  commands.map((command): PathCommand => {
    if (command.type === 'M' || command.type === 'L') return { type: command.type, to: map(command.to) }
    if (command.type === 'C') return { type: 'C', c1: map(command.c1), c2: map(command.c2), to: map(command.to) }
    if (command.type === 'A') {
      return {
        type: 'A',
        rx: command.rx,
        ry: command.ry,
        rotation: command.rotation,
        largeArc: command.largeArc,
        sweep: command.sweep,
        to: map(command.to),
      }
    }
    return { type: 'Z' }
  })

/**
 * 组合矩形路径：四个角用同一套局部角几何，直边相连。
 * 角局部坐标：起点 (0,0) 切向 +x，终点 (radius,radius) 切向 +y；直角尖点在 (radius,0)。
 */
export const composeRectPath = (
  width: number,
  height: number,
  radii: [number, number, number, number],
  origin: Point,
  corner: (index: 0 | 1 | 2 | 3) => PathCommand[],
): PathCommand[] => {
  const offset = (value: Point): Point => ({ x: value.x + origin.x, y: value.y + origin.y })
  const [tl, tr, br, bl] = radii
  const path: PathCommand[] = []
  path.push({ type: 'M', to: offset({ x: tl, y: 0 }) })
  path.push({ type: 'L', to: offset({ x: width - tr, y: 0 }) })
  path.push(...transformCommands(corner(1), (value) => offset({ x: width - tr + value.x, y: value.y })))
  path.push({ type: 'L', to: offset({ x: width, y: height - br }) })
  path.push(...transformCommands(corner(2), (value) => offset({ x: width - value.y, y: height - br + value.x })))
  path.push({ type: 'L', to: offset({ x: bl, y: height }) })
  path.push(...transformCommands(corner(3), (value) => offset({ x: bl - value.x, y: height - value.y })))
  path.push({ type: 'L', to: offset({ x: 0, y: tl }) })
  path.push(...transformCommands(corner(0), (value) => offset({ x: value.y, y: tl - value.x })))
  path.push({ type: 'Z' })
  return path
}
