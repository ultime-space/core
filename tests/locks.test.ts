/**
 * 锁定槽位：seed 输入 `color.locks`（tone.primary.solid.fill / foreground / ink.primary）。
 * 锁定值原样输出、跳过求解改写；依赖槽位按实际值重算；固定槽位行只 warn 不拦截。
 */

import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build.ts'
import { resolveSeed } from '../src/seed.ts'

/** 反馈场景：亮黄品牌填充 + 深蓝配对前景 / 主墨。 */
const BRAND_SEED = {
  color: {
    primaryHue: 92.56,
    lightness: 0.887,
    chromaRatio: 1,
    locks: {
      'tone.primary.solid.fill': '#FFD645',
      'tone.primary.solid.foreground': '#213346',
      'ink.primary': '#213346',
    },
  },
} as const

const report = (result: ReturnType<typeof buildCore>, id: string, token?: string) =>
  result.color.report.filter((row) => row.id === id && (token === undefined || row.token === token))

describe('core · 锁定槽位 seed 校验', () => {
  it('缺省与空输入不落 resolved seed', () => {
    expect(resolveSeed({}).color).not.toHaveProperty('locks')
    expect(resolveSeed({}).color).not.toHaveProperty('neutralTint')
    expect(resolveSeed({ color: { locks: {} } }).color).not.toHaveProperty('locks')
    expect(resolveSeed({ color: { neutralTint: null } }).color).not.toHaveProperty('neutralTint')
    expect(resolveSeed({ color: { neutralTint: { hue: 286, chroma: 0 } } }).color).not.toHaveProperty('neutralTint')
  })

  it('hex 规范化为大写', () => {
    const seed = resolveSeed({ color: { locks: { 'ink.primary': '#abcdEF' } } })
    expect(seed.color.locks?.['ink.primary']).toBe('#ABCDEF')
  })

  it('未声明槽位报错并带路径', () => {
    expect(() => resolveSeed({ color: { locks: { 'tone.danger.solid.fill': '#FF0000' } } } as never)).toThrow(
      /color\.locks\["tone\.danger\.solid\.fill"\]/,
    )
  })

  it('非 hex / 带 alpha 报错', () => {
    expect(() => resolveSeed({ color: { locks: { 'ink.primary': 'red' } } } as never)).toThrow(/color\.locks/)
    expect(() => resolveSeed({ color: { locks: { 'ink.primary': '#FFD64580' } } } as never)).toThrow(/color\.locks/)
  })

  it('越界 tint 报错并带路径', () => {
    expect(() => resolveSeed({ color: { neutralTint: { hue: 400, chroma: 0.01 } } })).toThrow(/color\.neutralTint\.hue/)
    expect(() => resolveSeed({ color: { neutralTint: { hue: 286, chroma: 0.03 } } })).toThrow(
      /color\.neutralTint\.chroma/,
    )
  })
})

describe('core · 锁定填充与配对前景', () => {
  const result = buildCore(BRAND_SEED)
  const primary = result.color.families.primary

  it('填充 / 前景 / 主墨原样输出，不被求解器改写', () => {
    expect(primary.light.fill).toBe('#FFD645')
    expect(primary.dark.fill).toBe('#FFD645')
    expect(primary.light.foreground).toBe('#213346')
    expect(primary.dark.foreground).toBe('#213346')
    expect((result.tree.color as Record<string, any>).ink.primary.$value.light.hex).toBe('#213346')
    expect((result.tree.color as Record<string, any>).ink.primary.$value.dark.hex).toBe('#213346')
  })

  it('未锁定时求解器会改写同一填充（锁定确实跳过求解）', () => {
    const unlocked = buildCore({ color: { primaryHue: 92.56, lightness: 0.887, chromaRatio: 1 } })
    expect(unlocked.color.families.primary.light.fill).not.toBe('#FFD645')
  })

  it('soft.fill = 锁定填充 15% 叠实际平台面', () => {
    expect(primary.light.soft).toBe('#FCF5E0')
    expect(primary.dark.soft).toBe('#3C3520')
  })

  it('不产生 tone-fill-unreachable；浅色填充对画布记 warn 并说明固定槽位', () => {
    expect(report(result, 'tone-fill-unreachable', 'tone.primary.solid.fill.rest')).toHaveLength(0)
    const light = report(result, 'tone-fill-graphic', 'tone.primary.solid.fill').filter((row) => row.mode === 'light')
    const dark = report(result, 'tone-fill-graphic', 'tone.primary.solid.fill').filter((row) => row.mode === 'dark')
    expect(light).toHaveLength(1)
    expect(light[0]!.level).toBe('warn')
    expect(light[0]!.ratio).toBeCloseTo(1.21, 1)
    expect(light[0]!.reason).toContain('固定槽位')
    /* 深色画布上品牌黄对比充足，正常 pass。 */
    expect(dark).toHaveLength(1)
    expect(dark[0]!.level).toBe('pass')
    expect(dark[0]!.ratio).toBeGreaterThan(10)
  })

  it('配对前景对填充按实际值审计（9.19:1 通过）', () => {
    const rows = report(result, 'tone-foreground', 'tone.primary.solid.foreground')
    for (const mode of ['light', 'dark'] as const) {
      const row = rows.find((item) => item.mode === mode)!
      expect(row.level).toBe('pass')
      expect(row.ratio).toBeCloseTo(9.19, 1)
    }
  })

  it('soft / bare 墨线仍按 seed 色相派生（不被锁定值替换）', () => {
    const unlocked = buildCore({ color: { primaryHue: 92.56, lightness: 0.887, chromaRatio: 1 } })
    expect(primary.light.bareInk.base).toBe(unlocked.color.families.primary.light.bareInk.base)
    expect(primary.light.bareLine.base).toBe(unlocked.color.families.primary.light.bareLine.base)
  })
})

describe('core · 自动前景与槽位并存', () => {
  it('锁定填充、未锁前景：自动取可读端点，不套 onSide', () => {
    const result = buildCore({
      color: {
        primaryHue: 92.56,
        lightness: 0.887,
        chromaRatio: 1,
        locks: { 'tone.primary.solid.fill': '#FFD645' },
      },
    })
    const primary = result.color.families.primary
    expect(primary.light.foreground).toBe('#000000')
    expect(primary.dark.foreground).toBe('#000000')
    for (const row of report(result, 'tone-foreground', 'tone.primary.solid.foreground')) {
      expect(row.level).toBe('pass')
    }
  })

  it('chromaRatio = 0 且仅锁主墨：中性主色族填充跟随锁定值', () => {
    const result = buildCore({ color: { locks: { 'ink.primary': '#213346' } } })
    expect(result.color.families.primary.light.fill).toBe('#213346')
    expect(result.color.families.primary.dark.fill).toBe('#213346')
    expect((result.tree.color as Record<string, any>).ink.primary.$value.light.hex).toBe('#213346')
  })

  it('chromaRatio = 0 且同时锁填充：锁定填充优先，中性跟随不生效', () => {
    const result = buildCore({
      color: {
        locks: { 'ink.primary': '#213346', 'tone.primary.solid.fill': '#FFD645' },
      },
    })
    expect(result.color.families.primary.light.fill).toBe('#FFD645')
  })

  it('只锁前景：填充仍按 seed 求解，前景原样输出并按实际值审计', () => {
    const result = buildCore({
      color: {
        primaryHue: 92.56,
        lightness: 0.887,
        chromaRatio: 1,
        locks: { 'tone.primary.solid.foreground': '#213346' },
      },
    })
    const primary = result.color.families.primary
    expect(primary.light.foreground).toBe('#213346')
    expect(primary.light.fill).not.toBe('#FFD645')
    expect(
      report(result, 'tone-foreground', 'tone.primary.solid.foreground').every((row) => row.level !== 'deviation'),
    ).toBe(true)
  })

  it('锁定槽位不进入色相校正登记', () => {
    const result = buildCore(BRAND_SEED)
    expect(result.color.report.some((row) => row.id === 'tone-fill-unreachable')).toBe(false)
  })
})
