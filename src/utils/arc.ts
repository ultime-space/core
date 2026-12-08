import type { PathCommand, Point } from './types'

/** 常曲率圆弧的结果：命令、终点与终点切向。 */
export interface CircularArcResult {
  commands: PathCommand[]
  endPoint: Point
  endTangent: number
}

/**
 * 常曲率圆弧：起点 + 起点切向 + 半径 + 有符号转角。
 * 转角超过 90° 时拆成多条 A 命令，避免 largeArc 的歧义。
 */
export const circularArc = (
  startPoint: Point,
  startTangent: number,
  radius: number,
  angle: number,
): CircularArcResult => {
  if (angle === 0) {
    return {
      commands: [{ type: 'M', to: { x: startPoint.x, y: startPoint.y } }],
      endPoint: startPoint,
      endTangent: startTangent,
    }
  }
  const direction = angle > 0 ? 1 : -1
  const normal = { x: -Math.sin(startTangent) * direction, y: Math.cos(startTangent) * direction }
  const center: Point = { x: startPoint.x + normal.x * radius, y: startPoint.y + normal.y * radius }
  const startAngle = Math.atan2(startPoint.y - center.y, startPoint.x - center.x)
  const pieces = Math.max(1, Math.ceil(Math.abs(angle) / (Math.PI / 2) - 1e-12))
  const step = angle / pieces
  const commands: PathCommand[] = [{ type: 'M', to: { x: startPoint.x, y: startPoint.y } }]
  let end: Point = startPoint
  for (let i = 1; i <= pieces; i++) {
    const theta = startAngle + step * i
    end = { x: center.x + radius * Math.cos(theta), y: center.y + radius * Math.sin(theta) }
    commands.push({
      type: 'A',
      rx: radius,
      ry: radius,
      rotation: 0,
      largeArc: false,
      sweep: direction > 0,
      to: end,
    })
  }
  return { commands, endPoint: end, endTangent: startTangent + angle }
}
