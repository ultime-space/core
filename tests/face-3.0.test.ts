import { describe, expect, it } from 'vite-plus/test'

import { buildCore, type CoreResult } from '../src/build'
import { DEFAULT_SEMANTICS } from '../src/tools/semantics'
import { FACE_LEVEL_RATIO, POLE_DARK, POLE_LIGHT, deriveFaces } from '../src/model/color/face'
import { composite, contrast } from '../src/model/color/math'

/* -------------------------------------------------------------------------- */
/* 读取助手                                                                    */
/* -------------------------------------------------------------------------- */

interface FaceReading {
  alpha: { light: { hex: string; alpha: number }; dark: { hex: string; alpha: number } }
  solid: { light: { hex: string }; dark: { hex: string } }
  base: string
}

function faceOf(result: CoreResult, name: string): FaceReading {
  const group = (result.tree.color as Record<string, any>).surface[name]
  return {
    alpha: group.alpha.$value,
    solid: group.solid.$value,
    base: group.base.$value,
  }
}

/** 声明底引用 → 该底的实色读数（画布 / 平台面）。 */
function baseHex(result: CoreResult, ref: string, mode: 'light' | 'dark'): string {
  if (ref === 'color.surface.canvas') {
    return (result.tree.color as any).surface.canvas.$value[mode].hex as string
  }
  if (ref === 'color.surface.raised.solid') {
    return faceOf(result, 'raised').solid[mode].hex
  }
  throw new Error(`未知声明底引用：${ref}`)
}

const RATIO_BAND = 0.02 // 面间比值的 8-bit 量化带（对比度与描边 §2.2）

describe('core 3.0 · 面阶与表面栈（极点阶梯 + 双载体）', () => {
  const result = buildCore()
  const surface = (result.tree.color as any).surface

  it('极点与级比按定案取值（可用带一半：白 1.5 / 黑 3.0；级比 1.125）', () => {
    expect(POLE_LIGHT).toBe('#FBFBFB')
    expect(POLE_DARK).toBe('#0B0B0B')
    expect(FACE_LEVEL_RATIO).toBe(1.125)
  })

  it('画布与平台面合成读数与 surface §7.1 一致', () => {
    expect(surface.canvas.$value.light.hex).toBe('#EEEEEE')
    expect(surface.canvas.$value.dark.hex).toBe('#0B0B0B')
    const raised = faceOf(result, 'raised')
    expect(raised.solid.light.hex).toBe('#FBFBFB')
    expect(raised.solid.dark.hex).toBe('#191919')
    expect(raised.base).toBe('color.surface.canvas')
  })

  it('画布 / 平台面不透明（surface-canvas 契约前提）', () => {
    expect(surface.canvas.$value.light.alpha).toBe(1)
    expect(surface.canvas.$value.dark.alpha).toBe(1)
  })

  it('浮层：浅封顶平台面，深为平台面 × 级比', () => {
    const floatFace = faceOf(result, 'float')
    expect(floatFace.solid.light.hex).toBe('#FBFBFB')
    expect(floatFace.solid.dark.hex).toBe('#232323')
    expect(floatFace.base).toBe('color.surface.raised.solid')
    const ratio = contrast(floatFace.solid.dark.hex, faceOf(result, 'raised').solid.dark.hex)
    expect(Math.abs(ratio - FACE_LEVEL_RATIO)).toBeLessThanOrEqual(RATIO_BAND)
  })

  it('凹陷：浅为画布 ÷ 级比，深封底画布', () => {
    const inset = faceOf(result, 'inset')
    expect(inset.base).toBe('color.surface.canvas')
    expect(inset.solid.dark.hex).toBe(surface.canvas.$value.dark.hex)
    const ratio = contrast(inset.solid.light.hex, surface.canvas.$value.light.hex)
    expect(Math.abs(ratio - FACE_LEVEL_RATIO)).toBeLessThanOrEqual(RATIO_BAND)
  })

  it('面间比值：画布 ↔ 平台面两端都在 1.125 ± 量化带', () => {
    const raised = faceOf(result, 'raised')
    for (const mode of ['light', 'dark'] as const) {
      const ratio = contrast(raised.solid[mode].hex, surface.canvas.$value[mode].hex)
      expect(Math.abs(ratio - FACE_LEVEL_RATIO)).toBeLessThanOrEqual(RATIO_BAND)
    }
  })

  it('纸面独立：浅 #FFF / 深 #303030，不进 chrome 阶梯', () => {
    expect(surface.paper.$value.light.hex).toBe('#FFFFFF')
    expect(surface.paper.$value.dark.hex).toBe('#303030')
    expect(surface.paper.$value.light.alpha).toBe(1)
  })

  it('同一面的 alpha 绑定与实色绑定读数相等（双载体同源）', () => {
    for (const name of ['raised', 'float', 'inset'] as const) {
      const face = faceOf(result, name)
      for (const mode of ['light', 'dark'] as const) {
        const over = composite(face.alpha[mode].hex, face.alpha[mode].alpha, baseHex(result, face.base, mode))
        expect(over).toBe(face.solid[mode].hex)
      }
    }
  })

  it('alpha 载体叠声明底后落在白 / 黑极封顶内（chrome 面不触纯黑白）', () => {
    for (const name of ['raised', 'float', 'inset'] as const) {
      const face = faceOf(result, name)
      for (const mode of ['light', 'dark'] as const) {
        expect(face.solid[mode].hex).not.toBe('#FFFFFF')
        expect(face.solid[mode].hex).not.toBe('#000000')
      }
    }
  })

  it('旧 faceContrast / 面层 alpha seed 不再参与面阶解算', () => {
    const other = buildCore({
      color: {
        surface: {
          faceContrast: { card: 1.3, float: 1.4, sunken: 1.05 },
          alpha: { light: { card: 0.9, float: 0.95, sunken: 0.2 } },
        },
      } as any,
    })
    expect(faceOf(other, 'raised').solid.light.hex).toBe('#FBFBFB')
    expect(faceOf(other, 'float').solid.dark.hex).toBe('#232323')
    expect(faceOf(other, 'inset').solid.light.hex).toBe(faceOf(result, 'inset').solid.light.hex)
  })

  it('deriveFaces 直接产出与树一致的读数', () => {
    const faces = deriveFaces()
    expect(faces.light.raised.reading).toBe('#FBFBFB')
    expect(faces.dark.raised.reading).toBe('#191919')
    expect(faces.light.float.reading).toBe('#FBFBFB')
    expect(faces.dark.float.reading).toBe('#232323')
    expect(faces.light.paper).toBe('#FFFFFF')
    expect(faces.dark.paper).toBe('#303030')
    // 双载体逐面相等（纯函数层）
    for (const set of [faces.light, faces.dark]) {
      for (const face of [set.raised, set.float, set.inset]) {
        expect(composite(face.ink, face.alpha, face.base)).toBe(face.reading)
      }
    }
  })

  it('语义表默认绑定 alpha 载体，纸面入表', () => {
    expect(DEFAULT_SEMANTICS.surface.card).toBe('color.surface.raised.alpha')
    expect(DEFAULT_SEMANTICS.surface.overlay).toBe('color.surface.float.alpha')
    expect(DEFAULT_SEMANTICS.surface.paper).toBe('color.surface.paper')
  })
})
