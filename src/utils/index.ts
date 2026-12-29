/**
 * `@ultime/core/utils`：与引擎无关的纯设计计算。
 * 零 IO、无 DOM / Node 依赖；可在 Node、浏览器与构建脚本中运行。
 */

export { cornerGeometry, pathToString, squirclePath, squirclePathData } from './squircle'
export { pathBounds, pathLength, samplePath } from './path'
export { curvatureArc, curvatureCorner, curvaturePath, curvatureRectPath, curvatureSpan } from './curvature'
export { superellipseCorner, superellipsePath, superellipseRectPath } from './superellipse'
export * from './contrast'
export type {
  Bounds,
  CornerGeometry,
  CornerSegment,
  CurvatureArcOptions,
  CurvatureArcResult,
  CurvatureCornerGeometry,
  CurvatureCornerOptions,
  CurvatureCornerPreset,
  CurvatureEndpoint,
  CurvaturePathOptions,
  CurvatureRectOptions,
  CurvatureSpanOptions,
  CurvatureSpanResult,
  PathCommand,
  PathSample,
  Point,
  SampleOptions,
  SquircleOptions,
  SuperellipseCornerGeometry,
  SuperellipseCornerOptions,
  SuperellipseOptions,
  SuperellipseRectOptions,
} from './types'
