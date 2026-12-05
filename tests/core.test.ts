import { describe, expect, it } from 'vite-plus/test'

import { buildCore, buildManifest, solveLight } from '../src/build'
import { classifyContrast } from '../src/model/color/derive'
import { treeToCss, treeToDtcg, treeToJson } from '../src/exporters'
import { DEFAULT_SEED, resolveSeed, seedHash } from '../src/seed'
import { cssValue } from '../src/exporters/css'
import { flatten } from '../src/exporters/css'
import { color, isToken } from '../src/tree'

const result = buildCore()

describe('core · seed 与派生', () => {
  it('同输入逐字节相同', () => {
    const again = buildCore()
    expect(JSON.stringify(again.tree)).toBe(JSON.stringify(result.tree))
    expect(seedHash(again.seed)).toBe(seedHash(result.seed))
  })

  it('几何族档位与序号一致', () => {
    const space = result.tree.space as Record<string, ReturnType<typeof isToken> extends never ? never : any>
    expect(isToken(space['1'])).toBe(true)
    expect(space['1'].$value).toEqual({ value: 2, unit: 'px' })
    expect(space['18'].$value).toEqual({ value: 160, unit: 'px' })

    const size = result.tree.size as Record<string, any>
    expect(Object.keys(size)).toHaveLength(5)
    expect(size['1'].$value.value).toBe(24)
    expect(size['5'].$value.value).toBe(56)

    const radius = result.tree.radius as Record<string, any>
    expect(Object.keys(radius)).toHaveLength(9)
    expect(radius['1'].$value.value).toBe(0)
    expect(radius['9'].$value.value).toBe(32)
  })

  it('排版 9 / 4 / 5 档', () => {
    expect(Object.keys(result.tree.fs as object)).toHaveLength(9)
    expect(Object.keys(result.tree.lh as object)).toHaveLength(4)
    expect(Object.keys(result.tree.ls as object)).toHaveLength(5)
    expect((result.tree.ls as Record<string, any>)['1'].$value).toEqual({ value: -0.02, unit: 'em' })
  })

  it('字号由 base + steps 派生', () => {
    expect(result.skeleton.primitives.fontSize).toEqual([10, 12, 14, 16, 18, 20, 24, 32, 40])

    const shifted = buildCore({ skeleton: { fontSize: { base: 12 } } })
    expect(shifted.skeleton.primitives.fontSize).toEqual([12, 14, 16, 18, 20, 22, 26, 34, 42])
    expect(shifted.contracts.failed).toBe(0)

    const restyled = buildCore({ skeleton: { fontSize: { steps: [0, 2, 4, 6, 8, 10, 12, 14, 16] } } })
    expect(restyled.skeleton.primitives.fontSize).toEqual([10, 12, 14, 16, 18, 20, 22, 24, 26])
    expect(restyled.contracts.failed).toBe(0)
  })

  it('字号阶梯非法时合同失败', () => {
    const invalid = buildCore({ skeleton: { fontSize: { steps: [0, 2, 4] } } })
    expect(invalid.contracts.rows.find((row) => row.id === 'type-steps')?.pass).toBe(false)
  })

  it('动效四轴按 seed 派生', () => {
    expect(result.motion.duration).toEqual([100, 200, 300, 400, 500, 600])
    expect(result.motion.loop).toEqual([1000, 2000, 4000])
    expect(result.motion.delay).toEqual([50, 100, 200])
    expect(result.motion.easing.standard).toEqual([0.42, 0, 0.58, 1])
    expect(result.motion.easing.decelerate).toEqual([0, 0, 0.58, 1])
    expect(result.motion.easing.accelerate).toEqual([0.42, 0, 1, 1])
  })

  it('自定义档数只改 seed', () => {
    const custom = buildCore({ motion: { duration: { unit: 120, count: 4 } } })
    expect(custom.motion.duration).toEqual([120, 240, 360, 480])
  })
})

describe('core · 颜色与光影', () => {
  it('画布不透明，面阶是双载体模式值', () => {
    const canvas = result.color.tree.surface.canvas
    expect(canvas.light.alpha).toBe(1)
    expect(canvas.dark.alpha).toBe(1)
    expect(canvas.light.hex).toMatch(/^#[0-9A-F]{6}$/)

    const raised = result.color.tree.surface.raised
    expect(raised.alpha.light.alpha).toBeLessThan(1)
    expect(raised.alpha.dark.alpha).toBeLessThan(1)
    expect(raised.solid.light.alpha).toBe(1)
    expect(raised.solid.dark.alpha).toBe(1)
  })

  it('画布由极点阶梯产出：浅 = 白极 ÷ 级比，深 = 黑极', () => {
    expect(result.color.tree.surface.canvas.light.hex).toBe('#EEEEEE')
    expect(result.color.tree.surface.canvas.dark.hex).toBe('#0B0B0B')

    const surfaces = result.contracts.rows.filter((row) => row.id === 'color/surface-target')
    expect(surfaces).toHaveLength(6)
    expect(surfaces.every((row) => row.pass)).toBe(true)
  })

  it('墨分四档，线分三档，状态带材料与四项', () => {
    expect(Object.keys(result.color.tree.ink)).toEqual(['primary', 'secondary', 'tertiary', 'disabled'])
    expect(Object.keys(result.color.tree.line)).toEqual(['structure', 'control', 'strong'])
    expect(Object.keys(result.color.tree.state)).toEqual(['ink', 'amount', 'hover', 'selected', 'pressed', 'disabled'])
  })

  it('色族矩阵按 底 × 用途 × 强度 展开，状态走统一叠墨', () => {
    const primary = result.color.tree.tone.primary as Record<string, any>
    expect(Object.keys(primary)).toEqual(['solid', 'soft', 'bare'])
    expect(Object.keys(primary.solid)).toEqual(['fill', 'foreground'])
    expect(Object.keys(primary.soft)).toEqual(['fill', 'ink'])
    expect(Object.keys(primary.soft.ink)).toEqual(['weak', 'base', 'strong'])
    expect(Object.keys(primary.bare)).toEqual(['ink', 'line'])
    expect(Object.keys(primary.bare.line)).toEqual(['weak', 'base', 'strong'])
    /* 状态 = 材料 + 统一 alpha（浅色黑墨 / 深色白墨），不进族矩阵。 */
    const state = result.color.tree.state
    expect(state.ink.dark.hex).toBe('#000000')
    expect(state.ink.light.hex).toBe('#FFFFFF')
    expect(state.amount).toEqual({ disabled: 0.035, hover: 0.065, selected: 0.095, pressed: 0.125 })
    expect(state.hover.light.hex).toBe('#000000')
    expect(state.hover.light.alpha).toBeCloseTo(0.065, 3)
    expect(state.hover.dark.hex).toBe('#FFFFFF')
    expect(state.hover.dark.alpha).toBeCloseTo(0.065, 3)
    expect(state.pressed.light.alpha).toBeCloseTo(0.125, 3)
    expect(state.selected.dark.alpha).toBeCloseTo(0.095, 3)
    expect(state.disabled.light.alpha).toBeCloseTo(0.035, 3)
  })
  it('foreground 方向按模式声明，可单侧启用', () => {
    const flipped = buildCore({ color: { onSide: { light: 'dark', dark: 'light' } } })
    const primary = flipped.color.tree.tone.primary as Record<string, any>
    expect(primary.solid.foreground.light.hex).toBe('#000000')
    expect(primary.solid.foreground.dark.hex).toBe('#FFFFFF')

    const lightOnly = buildCore({ color: { modes: ['light'] } })
    expect(lightOnly.color.report.every((row) => row.mode !== 'dark')).toBe(true)
    expect(lightOnly.contracts.failed).toBe(0)
  })

  it('颜色项只报告、不阻断；端点偏离只 warn', () => {
    const drifted = buildCore({ color: { onColors: { light: '#FFFFFF', dark: '#111113' } } })
    const endpoint = drifted.color.report.find((row) => row.id === 'foreground-endpoint' && row.mode === 'dark')
    expect(endpoint?.level).toBe('warn')
    expect(drifted.contracts.failed).toBe(0)
  })

  it('对比度分级与填充目标行', () => {
    expect(classifyContrast(7, 6, 4.5)).toBe('pass')
    expect(classifyContrast(5, 6, 4.5)).toBe('warn')
    expect(classifyContrast(3, 6, 4.5)).toBe('deviation')

    /* 配对前景按角色定档（品牌 / 中性 4.5、语义 3.0），填充作为图元对画布 ≥3:1。 */
    const rows = result.color.report
    expect(rows.filter((row) => row.id === 'tone-foreground').every((row) => row.level === 'pass')).toBe(true)
    expect(rows.filter((row) => row.id === 'tone-fill-graphic').every((row) => row.level !== 'deviation')).toBe(true)
    expect(result.contracts.failed).toBe(0)
  })
  it('旧 onSide 字符串给出明确迁移错误', () => {
    expect(() => buildCore({ color: { onSide: 'light' as never } })).toThrow('onSide')
  })

  it('阴影 4 档三槽位，level 1 的 inner 是空槽', () => {
    const shadow = result.tree.shadow as Record<string, any>
    expect(shadow['1'].$value).toHaveLength(2)
    expect(shadow['2'].$value).toHaveLength(3)
    expect(shadow['4'].$value).toHaveLength(3)
    expect(shadow.color.$value.hex).toMatch(/^#[0-9A-F]{6}$/)
  })

  it('highlight.ambient 是独立高光环，occlusion 4 档', () => {
    const highlight = result.tree.highlight as any
    expect(highlight.ambient.$type).toBe('shadow')
    expect(highlight.ambient.$value[0].spread.value).toBe(1)
    expect(Object.keys(result.tree.occlusion as object)).toHaveLength(4)
  })

  it('0.5.0 产物不再出现旧光影名', () => {
    const paths = flatten(result.tree).map(({ path }) => path.join('.'))
    expect(paths).not.toContain('rim')
    expect(paths.some((path) => path.startsWith('bevel.'))).toBe(false)
    expect(JSON.stringify(result.seed.light)).not.toMatch(/rimAlpha|lightTint|ambientTint|bevel/)
  })

  it('方向边线按角度投影：0° / 45° / 315°', () => {
    const at = (angle: number) => buildCore({ light: { angle } }).tree.highlight as any
    const offsets = (token: any) => token.$value.light.map((layer: any) => [layer.offsetX.value, layer.offsetY.value])
    expect(offsets(at(0).key)).toEqual([[0, 1]])
    expect(offsets(at(45).key)).toEqual([
      [0, 1],
      [-1, 0],
    ])
    expect(offsets(at(315).key)).toEqual([
      [0, 1],
      [1, 0],
    ])
  })

  it('solveLight：flat 为空，concave 亮暗反转', () => {
    const convex = solveLight()
    expect(convex.highlight.key).toHaveLength(1)
    expect(convex.shade.key).toHaveLength(1)
    expect(solveLight({ form: 'flat' }).highlight.key).toEqual([])
    expect(solveLight({ form: 'flat' }).shade.key).toEqual([])
    expect(solveLight({ form: 'flat' }).highlight.ambient).toEqual([])

    const concave = solveLight({ form: 'concave' })
    expect(concave.highlight.key[0].offsetY.value).toBe(-1)
    expect(concave.shade.key[0].offsetY.value).toBe(1)
  })

  it('solveLight 无参与静态 tokens 一致，并覆盖 4 深度 × 2 模式', () => {
    const solved = solveLight()
    expect(solved.highlight.key).toEqual((result.tree.highlight as any).key.$value.light)
    expect(solved.shade.key).toEqual((result.tree.shade as any).key.$value.light)
    expect(solveLight({ mode: 'dark' }).highlight.key).toEqual((result.tree.highlight as any).key.$value.dark)
    expect(solveLight({ mode: 'dark' }).shade.key).toEqual((result.tree.shade as any).key.$value.dark)
    expect(solved.shadow).toEqual((result.tree.shadow as any)['2'].$value)
    expect(solved.occlusion).toEqual((result.tree.occlusion as any)['2'].$value)

    for (const depth of [1, 2, 3, 4] as const) {
      for (const mode of ['light', 'dark'] as const) {
        const value = solveLight({ depth, mode })
        expect(value.shadow).toHaveLength(depth === 1 ? 2 : 3)
        expect(value.occlusion).toHaveLength(1)
      }
    }
  })

  it('光色进入高光与阴影墨', () => {
    const base = buildCore()
    const tinted = buildCore({
      light: { ambientColor: '#F0E6D8', lightColor: '#F0E6D8' },
    })
    expect((tinted.tree.shadow as any).color.$value.hex).not.toBe((base.tree.shadow as any).color.$value.hex)
    expect((tinted.tree.highlight as any).ambient.$value[0].color.hex).not.toBe(
      (base.tree.highlight as any).ambient.$value[0].color.hex,
    )
    expect((tinted.tree.shade as any).key.$value.light[0].color.hex).toBe((tinted.tree.shadow as any).color.$value.hex)
  })
})

describe('core · 合同与出口', () => {
  it('默认 seed 的合同全部通过', () => {
    const failed = result.contracts.rows.filter((row) => !row.pass)
    expect(failed, JSON.stringify(failed, null, 2)).toHaveLength(0)
  })

  it('manifest 无时间戳且记录 seed 指纹', () => {
    const manifest = buildManifest(result)
    expect(manifest.seedHash).toMatch(/^fnv1a-/)
    expect(JSON.stringify(manifest)).not.toMatch(/20\d\d-\d\d-\d\dT/)
    expect(manifest.counts.total).toBeGreaterThan(0)
  })

  it('CSS 出口：light-dark 一条 + color-scheme 开关 + reduce 覆盖', () => {
    const css = treeToCss(result)
    expect(css).toContain('--color-surface-canvas: light-dark(oklch(')
    expect(treeToCss(result, { colorFormat: 'hex' })).toContain('--color-surface-canvas: light-dark(#EEEEEE, #0B0B0B);')
    expect(treeToCss(result, { colorFormat: 'hex' })).toContain(
      '--color-surface-raised-alpha: light-dark(#FFFFFFC3, #FFFFFF0F);',
    )
    expect(css).toContain('color-scheme: light dark;')
    expect(css).toContain('[data-color-mode="light"]')
    expect(css).toContain('[data-color-mode="dark"]')
    expect(css).not.toContain('--color-surface-canvas-light:')
    expect(css).not.toContain('--color-surface-canvas-dark:')
    expect(css).not.toContain('[data-theme="dark"]')
    const lit = treeToCss(buildCore({ light: { angle: 0 } }))
    expect(lit).toMatch(/--highlight-key:[^\n]*light-dark\(/)
    expect(lit).toMatch(/--shade-key:[^\n]*light-dark\(/)
    expect(css).toContain('--motion-duration-1: 0.01ms;')
    expect(css).toContain('--motion-delay-1: 0s;')
    expect(css).not.toContain('--dur-')
    expect(css).not.toContain('--ease-')
    expect(css).toContain('--motion-easing-standard: cubic-bezier(0.42, 0, 0.58, 1);')
  })

  it('CSS 出口：不含角色节点', () => {
    const css = treeToCss(result)
    expect(css).not.toMatch(/--(enter|exit|press|stagger)-/)
  })

  it('JSON 出口保留树形与模式值', () => {
    const json = treeToJson(result) as any
    expect(json.tokens.space['1']).toBe('0.125rem')
    expect(json.tokens.color.surface.canvas).toEqual({
      light: expect.stringMatching(/^#[0-9A-F]{6}$/),
      dark: expect.stringMatching(/^#[0-9A-F]{6}$/),
    })
    expect(json.tokens.color.surface.raised.alpha).toEqual({
      light: 'rgb(255 255 255 / 0.7647)',
      dark: 'rgb(255 255 255 / 0.0574)',
    })
  })

  it('DTCG 出口使用嵌套 group，键里不含点', () => {
    const dtcg = treeToDtcg(result) as any
    expect(dtcg.color.surface.canvas.light.$type).toBe('color')
    expect(dtcg.color.surface.canvas.light.$value.colorSpace).toBe('oklch')
    expect(typeof dtcg.color.surface.canvas.light.$value.l).toBe('number')
    expect(typeof dtcg.color.surface.canvas.light.$value.c).toBe('number')
    expect(typeof dtcg.color.surface.canvas.light.$value.h).toBe('number')
    expect(dtcg.motion.duration['1'].$value).toEqual({ value: 100, unit: 'ms' })
    expect(dtcg.space['1'].$value).toEqual({ value: 2, unit: 'px' })
    const dotted = flatten(result.tree).filter(({ path }) => path.some((part) => part.includes('.')))
    expect(dotted).toHaveLength(0)
  })

  it('oklch 出口：普通色输出 oklch，色域边缘自动回退 hex', () => {
    const flat = flatten(result.tree)
    const find = (path: string) => flat.find((item) => item.path.join('.') === path)!
    expect(cssValue(find('color.scrim').path, find('color.scrim').token)).toMatch(/^oklch\(/)
    const edge = { path: ['color', 'edge'], token: { $type: 'color' as const, $value: color('#0000F8') } }
    expect(cssValue(edge.path, edge.token)).toBe('#0000F8')
  })

  it('cssValue 的单位口径固定', () => {
    const flat = flatten(result.tree)
    const find = (path: string) => flat.find((item) => item.path.join('.') === path)!
    expect(cssValue(find('space.6').path, find('space.6').token)).toBe('1rem')
    expect(cssValue(find('shadow.1').path, find('shadow.1').token)).toContain('px')
    expect(cssValue(find('motion.easing.linear').path, find('motion.easing.linear').token)).toBe('linear')
  })

  it('seed 合并允许只写局部字段', () => {
    const seed = resolveSeed({ color: { primaryHue: 300 } })
    expect(seed.color.primaryHue).toBe(300)
    expect(seed.color.accent.hueSeparation).toBe(DEFAULT_SEED.color.accent.hueSeparation)
    expect(seed.motion.duration.unit).toBe(100)
  })
})
