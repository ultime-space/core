/**
 * cam16.ts — CAM16 观感度量
 * ---------------------------------------------------------------------------
 * 只做 sRGB → CAM16 的正向度量与 CAM16-UCS 色差，不参与 OKLCH 派生。
 * 观看条件固定为 D65 / sRGB / 2° / La = 64/π / Yb = 20 / average surround，
 * 不开放参数；需要别的条件时另立模块，不在这里加分支。
 */

import { parseHex } from './math'

export interface Cam16 {
  /** 明度 J（0–100）。 */
  J: number
  /** 彩度 C。 */
  C: number
  /** 色相角 h（0–360，CAM16 度）。 */
  h: number
  /** 色彩度 M。 */
  M: number
  /** 饱和度 s。 */
  s: number
  /** 色相积分 H（0–400）。 */
  H: number
}

export interface Cam16Ucs {
  /** CAM16-UCS 明度 J′。 */
  Jp: number
  /** CAM16-UCS a′。 */
  ap: number
  /** CAM16-UCS b′。 */
  bp: number
}

/** sRGB / D65 白点（与 Color.js 同口径）。 */
const D65 = [0.9504559270516716, 1, 1.0890577507598784] as const

/** sRGB 线性值 → XYZ D65；矩阵与 Color.js 一致。 */
const SRGB_TO_XYZ = [
  [0.4123907992659595, 0.35758433938387796, 0.1804807884018343],
  [0.21263900587151036, 0.7151686787677559, 0.07219231536073371],
  [0.0193308187155919, 0.119194779794626, 0.950532152249661],
] as const

/** CAT16 锥响应矩阵。 */
const CAT16 = [
  [0.401288, 0.650173, -0.051461],
  [-0.250268, 1.204414, 0.045854],
  [-0.002079, 0.048952, 0.953127],
] as const

const SURROUND = { F: 1, c: 0.69, Nc: 1 } as const

const LA = 64 / Math.PI
const YB = 20

const multiply = (matrix: readonly (readonly number[])[], vector: readonly number[]): number[] =>
  matrix.map((row) => row.reduce((sum, value, index) => sum + value * vector[index], 0))

const signedPow = (value: number, exponent: number): number => Math.sign(value) * Math.abs(value) ** exponent

const srgbToLinear = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)

/** 观看条件只算一次；所有输入共用同一组常量。 */
const VIEW = (() => {
  const xyzW = D65.map((value) => value * 100)
  const rgbW = multiply(CAT16, xyzW)
  const yw = xyzW[1]
  const k = 1 / (5 * LA + 1)
  const k4 = k ** 4
  const fl = k4 * LA + 0.1 * (1 - k4) ** 2 * Math.cbrt(5 * LA)
  const n = YB / yw
  const nbb = 0.725 * n ** -0.2
  const d = Math.min(1, Math.max(0, SURROUND.F * (1 - (1 / 3.6) * Math.exp((-LA - 42) / 92))))
  const dRgb = rgbW.map((value) => 1 + (yw / value - 1) * d)
  const adapt = (values: number[]): number[] =>
    values.map((value) => {
      const x = ((fl * Math.abs(value)) / 100) ** 0.42
      return (Math.sign(value) * (400 * x)) / (x + 27.13)
    })
  const rgbAW = adapt(rgbW.map((value, index) => value * dRgb[index]))
  return {
    dRgb,
    fl,
    n,
    nbb,
    ncb: nbb,
    z: 1.48 + Math.sqrt(n),
    aW: nbb * (2 * rgbAW[0] + rgbAW[1] + 0.05 * rgbAW[2]),
    adapt,
  }
})()

/** 线性 sRGB（0–1）→ CAM16。 */
export function cam16FromLinearSrgb(r: number, g: number, b: number): Cam16 {
  const xyz = multiply(SRGB_TO_XYZ, [r, g, b]).map((value) => value * 100)
  const rgbA = VIEW.adapt(multiply(CAT16, xyz).map((value, index) => value * VIEW.dRgb[index]))
  const a = rgbA[0] + (-12 * rgbA[1] + rgbA[2]) / 11
  const bValue = (rgbA[0] + rgbA[1] - 2 * rgbA[2]) / 9
  const hRad = ((Math.atan2(bValue, a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  const et = 0.25 * (Math.cos(hRad + 2) + 3.8)
  const t =
    ((5e4 / 13) * SURROUND.Nc * VIEW.ncb * (et * Math.sqrt(a ** 2 + bValue ** 2))) /
    (rgbA[0] + rgbA[1] + 1.05 * rgbA[2] + 0.305)
  const alpha = signedPow(t, 0.9) * (1.64 - 0.29 ** VIEW.n) ** 0.73
  const A = VIEW.nbb * (2 * rgbA[0] + rgbA[1] + 0.05 * rgbA[2])
  const Jroot = signedPow(A / VIEW.aW, 0.5 * SURROUND.c * VIEW.z)
  const J = 100 * Jroot ** 2
  const C = alpha * Jroot
  const M = C * VIEW.fl ** 0.25
  const s = 50 * signedPow((SURROUND.c * alpha) / (VIEW.aW + 4), 0.5)
  const h = (hRad * 180) / Math.PI
  return { J, C, h, M, s, H: hueQuadrature(h) }
}

/** 8-bit sRGB → CAM16；通道先归一化再线性化。 */
export function cam16FromHex(hex: string): Cam16 {
  const [r, g, b] = parseHex(hex).map((value) => srgbToLinear(value / 255))
  return cam16FromLinearSrgb(r, g, b)
}

/** CAM16 → CAM16-UCS。 */
export function cam16Ucs(cam: Cam16): Cam16Ucs {
  const Jp = (1.7 * cam.J) / (1 + 0.007 * cam.J)
  const Mp = Math.log(1 + 0.0228 * cam.M) / 0.0228
  const rad = (cam.h * Math.PI) / 180
  return { Jp, ap: Mp * Math.cos(rad), bp: Mp * Math.sin(rad) }
}

/** CAM16-UCS 色差 ΔE′。 */
export function cam16DeltaE(a: Cam16Ucs, b: Cam16Ucs): number {
  return Math.hypot(a.Jp - b.Jp, a.ap - b.ap, a.bp - b.bp)
}

/** 两个色相角的最短差值（0–180）。 */
export const hueDelta = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180)

/** CAM16 色相积分 H（0–400），与 Color.js 同口径。 */
export function hueQuadrature(h: number): number {
  const hPoints = [20.14, 90, 164.25, 237.53, 380.14] as const
  const ePoints = [0.8, 0.7, 1, 1.2, 0.8] as const
  const HPoints = [0, 100, 200, 300, 400] as const
  let hp = ((h % 360) + 360) % 360
  if (hp <= hPoints[0]) hp += 360
  let index = 0
  while (index < hPoints.length - 1 && hPoints[index + 1] <= hp) index++
  const hi = hPoints[index]
  const hii = hPoints[index + 1]
  const ei = ePoints[index]
  const eii = ePoints[index + 1]
  const t = (hp - hi) / ei
  return HPoints[index] + (100 * t) / (t + (hii - hp) / eii)
}
