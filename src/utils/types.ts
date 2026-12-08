/** 平面坐标；单位由调用方决定（core 默认逻辑像素）。 */
export interface Point {
  x: number
  y: number
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** 角几何的一段：三次贝塞尔或精确圆弧（圆弧固定 90°、sweep=1）。 */
export type CornerSegment = { type: 'C'; c1: Point; c2: Point; to: Point } | { type: 'A'; radius: number; to: Point }

export interface CornerGeometry {
  /** 角在局部坐标系的边长：起点 (0,0)、终点 (size,size)。 */
  size: number
  /** 不含起点的段序列。 */
  segments: CornerSegment[]
  /** 贝塞尔拟合相对真曲线的最大位置误差（px）。 */
  maxError: number
}

/** 路径命令；圆弧仅支持圆形（`rx === ry` 且 `rotation === 0`）。 */
export type PathCommand =
  | { type: 'M'; to: Point }
  | { type: 'L'; to: Point }
  | { type: 'C'; c1: Point; c2: Point; to: Point }
  | {
      type: 'A'
      rx: number
      ry: number
      rotation: number
      largeArc: boolean
      sweep: boolean
      to: Point
    }
  | { type: 'Z' }

export interface SquircleOptions {
  width: number
  height: number
  /** 圆弧半径；`0` 退化为矩形。 */
  radius?: number
  /** 平滑度 0–1；`0` 退化为精确圆弧，默认 0。 */
  smoothing?: number
  /** 路径原点偏移，默认 (0,0)。 */
  origin?: Point
  /** 仅 `squirclePath` 使用的输出精度（小数位），默认 2。 */
  precision?: number
}

/** 连续曲率弧的一段端点：曲率与曲率对弧长的变化率。 */
export interface CurvatureEndpoint {
  /** 曲率，1/px */
  curvature: number
  /** 曲率对弧长的变化率，1/px²；省略按 0 */
  derivative?: number
}

export interface CurvatureSpanOptions {
  /** 该段弧长，px */
  length: number
  start: CurvatureEndpoint
  end: CurvatureEndpoint
  /** 起点，默认 (0,0) */
  startPoint?: Point
  /** 起点切向（弧度），默认 0 */
  startTangent?: number
  /** 贝塞尔拟合容差，px；默认 0.01 */
  tolerance?: number
}

export interface CurvatureSpanResult {
  commands: PathCommand[]
  endPoint: Point
  endTangent: number
  maxDeviation: number
}

export interface CurvaturePathOptions {
  /** 按顺序拼接；切向由前一段终点自动接续 */
  spans: CurvatureSpanOptions[]
  startPoint?: Point
  startTangent?: number
  tolerance?: number
}

export interface CurvatureArcOptions {
  /** 圆弧半径，px */
  radius: number
  /** 有符号转角（弧度）；正为切向递增方向 */
  angle: number
  /** 起点，默认 (0,0) */
  startPoint?: Point
  /** 起点切向（弧度），默认 0 */
  startTangent?: number
}

export interface CurvatureArcResult {
  commands: PathCommand[]
  endPoint: Point
  endTangent: number
}

/** 连续曲率剖面预设：端点曲率、曲率变化率的三套取值。 */
export type CurvatureCornerPreset = 'G1' | 'G2' | 'G3'

export interface CurvatureCornerOptions {
  /** 角部正方形边长，与 border-radius 同义 */
  radius: number
  /** 顶点内收比例 Δ；0 = 圆角，建议 ≤ 0.06 */
  inset: number
  /** 剖面预设，默认 G3 */
  preset?: CurvatureCornerPreset
  tolerance?: number
}

export interface CurvatureCornerGeometry {
  /** 角局部坐标：起点 (0,0) 切向 +x，终点 (radius,radius) 切向 +y */
  commands: PathCommand[]
  /** 顶点到直角尖点的距离 */
  apex: number
  /** 等效视觉半径 = apex / (√2−1) */
  visualRadius: number
  maxDeviation: number
}

export interface CurvatureRectOptions {
  width: number
  height: number
  /** 与 border-radius 同义，决定 footprint */
  radius: number | [number, number, number, number]
  inset?: number | [number, number, number, number]
  preset?: CurvatureCornerPreset
  origin?: Point
  tolerance?: number
}

export interface SuperellipseOptions {
  /** 包围盒宽 / 高，px */
  width: number
  height: number
  /** 指数 n；n=2 为椭圆，n>2 更接近矩形 */
  exponent: number
  origin?: Point
  tolerance?: number
}

export interface SuperellipseCornerOptions {
  /** 角部正方形边长，与 border-radius 同义 */
  radius: number
  /** 指数 n；建议 ≥ 2 */
  exponent: number
  tolerance?: number
}

export interface SuperellipseCornerGeometry {
  commands: PathCommand[]
  apex: number
  visualRadius: number
  maxDeviation: number
}

export interface SuperellipseRectOptions {
  width: number
  height: number
  radius: number | [number, number, number, number]
  exponent: number
  origin?: Point
  tolerance?: number
}

export interface SampleOptions {
  /** 每段采样区间数，默认 32；至少 1。 */
  steps?: number
}

export interface PathSample {
  point: Point
  /** 累计弧长（按采样折线计算）。 */
  distance: number
  /** 单位切向。 */
  tangent: Point
  /** 单位法向：切向逆时针旋转 90°。 */
  normal: Point
  /** 曲率（1/半径）；直线为 0。 */
  curvature: number
}
