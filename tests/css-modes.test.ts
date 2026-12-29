/**
 * CSS 出口按模式输出：单模式折叠为单值、单值 color-scheme、无 data-color-mode 块；
 * `tokens.css.reducedMotion` 可关减动效块；裸路径元信息槽位不出现在 CSS。
 */

import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build.ts'
import { treeToCss } from '../src/exporters/css.ts'

const single = buildCore({ color: { modes: ['light'] } })
const darkOnly = buildCore({ color: { modes: ['dark'] } })

describe('core · CSS 单浅色出口', () => {
  const css = treeToCss(single, { reducedMotion: false })

  it('不出现 light-dark / color-scheme: light dark / data-color-mode', () => {
    expect(css).not.toContain('light-dark(')
    expect(css).not.toContain('color-scheme: light dark')
    expect(css).not.toContain('[data-color-mode]')
  })

  it('根节点单值 color-scheme: light', () => {
    expect(css).toContain(':root {\n  color-scheme: light;')
  })

  it('reducedMotion: false 不输出减动效块', () => {
    expect(css).not.toContain('@media (prefers-reduced-motion')
  })

  it('模式值折叠为启用侧单值，真实颜色变量保留', () => {
    expect(css).toContain('--color-surface-canvas: oklch(0.9491 0.0000 0.00);')
    expect(css).toContain('--color-surface-block-base: oklch(0.0000 0.0000 0.00 / 0.08);')
    expect(css).toContain('--shadow-color-rgb: ')
  })

  it('阴影颜色分量折叠为单值', () => {
    const shadowLine = css.split('\n').find((line) => line.trim().startsWith('--shadow-1:'))!
    expect(shadowLine).not.toContain('light-dark(')
    expect(shadowLine).toContain('rgb(var(--shadow-color-rgb)')
  })

  it('裸路径元信息槽位不再输出（浅深单双模式一致）', () => {
    expect(css).not.toContain('--color-surface-raised-base:')
    expect(css).not.toContain('--color-surface-float-base:')
    expect(css).not.toContain('--color-surface-inset-base:')
    expect(treeToCss(darkOnly, { reducedMotion: false })).not.toContain('--color-surface-inset-base:')
  })
})

describe('core · CSS 深色单模式与缺省行为', () => {
  it('深色单模式根节点 color-scheme: dark，取深色值', () => {
    const css = treeToCss(darkOnly, { reducedMotion: false })
    expect(css).toContain(':root {\n  color-scheme: dark;')
    expect(css).toContain('--color-surface-canvas: oklch(0.1496 0.0000 0.00);')
    expect(css).not.toContain('--color-surface-canvas: oklch(0.9491')
  })

  it('缺省 reducedMotion 保持减动效块（单模式也不丢）', () => {
    expect(treeToCss(single)).toContain('@media (prefers-reduced-motion')
  })

  it('双模式输出保持现行形态（light-dark 与 data-color-mode）', () => {
    const css = treeToCss(buildCore())
    expect(css).toContain('light-dark(')
    expect(css).toContain('[data-color-mode="light"]')
    expect(css).toContain('[data-color-mode="dark"]')
    expect(css).toContain('color-scheme: light dark;')
  })

  it('文件头模式说明随模式变化', () => {
    expect(treeToCss(single, { reducedMotion: false })).toContain('模式：仅浅色')
    expect(treeToCss(darkOnly, { reducedMotion: false })).toContain('模式：仅深色')
    expect(treeToCss(buildCore())).toContain('模式：颜色与 highlight.key / shade.key 写成 light-dark(浅, 深)')
  })
})
