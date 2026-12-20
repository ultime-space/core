import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build'
import { treeToCss } from '../src/exporters'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const names = ['core', 'layout', 'surface', 'content', 'native-text', 'radius'] as const
type PatternFile = (typeof names)[number]

const read = (name: PatternFile) => fs.readFileSync(path.join(root, 'patterns', `${name}.css`), 'utf8')
const raw = Object.fromEntries(names.map((name) => [name, read(name)])) as Record<PatternFile, string>
const css = Object.fromEntries(names.map((name) => [name, raw[name].replace(/\/\*[\s\S]*?\*\//g, '')])) as Record<
  PatternFile,
  string
>
const allCss = Object.values(css).join('\n')

const classNames = (text: string) =>
  [...new Set([...text.matchAll(/\.(pattern-[a-z0-9-]+)/g)].map((match) => match[1]))].sort()
const customPropertyNames = (text: string) =>
  [...new Set([...text.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]))].sort()

function ruleBody(text: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = text.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`missing ${selector}`)
  return match[1] ?? ''
}

const expectDeclaration = (body: string, declaration: string) => expect(body).toContain(declaration)

describe('patterns · 产物与公开契约', () => {
  it('六个 CSS 文件完整，且不 import、不含 JS / HTML / 字体加载', () => {
    for (const name of names) {
      expect(raw[name].trim().length, name).toBeGreaterThan(0)
      expect(raw[name]).not.toMatch(/@import|@font-face|@supports|<script|<\/style>/i)
      expect(raw[name]).not.toMatch(/font-variation-settings|font-optical-sizing|corner-shape|border-shape/i)
      expect(raw[name]).not.toContain('--semantics-')
    }
  })

  it('公开 class 清单与文件分层一致', () => {
    expect(classNames(css.core)).toEqual(
      [
        'pattern-body',
        'pattern-card',
        'pattern-desc',
        'pattern-display',
        'pattern-hero',
        'pattern-latin-tight',
        'pattern-longread',
        'pattern-meta',
        'pattern-mini',
        'pattern-mono',
        'pattern-nav',
        'pattern-num',
        'pattern-page',
        'pattern-row',
      ].sort(),
    )
    expect(classNames(css.layout)).toEqual(
      [
        'pattern-layout-cluster',
        'pattern-layout-grid',
        'pattern-layout-page',
        'pattern-layout-reading',
        'pattern-layout-section',
        'pattern-layout-stack',
      ].sort(),
    )
    expect(classNames(css.surface)).toEqual(
      ['pattern-surface', 'pattern-surface-card', 'pattern-surface-divider', 'pattern-surface-panel'].sort(),
    )
    expect(classNames(css.content)).toEqual(
      [
        'pattern-content',
        'pattern-content-callout',
        'pattern-content-figure',
        'pattern-content-list',
        'pattern-content-quote',
        'pattern-content-table',
      ].sort(),
    )
    expect(classNames(css['native-text'])).toEqual([])
    expect(classNames(css.radius)).toEqual(
      Array.from({ length: 9 }, (_, index) => `pattern-radius-${index + 1}`).sort(),
    )
  })

  it('变量只有公开的 --pattern-* 定义，不重声明 core token', () => {
    const defined = customPropertyNames(allCss)
    expect(defined).toEqual(
      [
        '--pattern-font',
        '--pattern-font-mono',
        '--pattern-grid-min',
        '--pattern-measure',
        '--pattern-numeric',
        '--pattern-page-gutter',
        '--pattern-page-max',
        '--pattern-reader-max',
      ].sort(),
    )
    for (const name of defined) expect(name.startsWith('--pattern-')).toBe(true)
  })

  it('官方字体栈是 patterns 自己的字面默认值，不跟随 Core font token', () => {
    expect(css.core).toContain('--pattern-font: system-ui, "PingFang SC", sans-serif;')
    expect(css.core).toContain('--pattern-font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;')
    expect(css.core).not.toMatch(/var\(--font-(?:family|mono)\)/)
  })

  it('所有 var() 引用闭合：默认与自定义 seed 的 token 输出都没有缺项', () => {
    const patternDefinitions = new Set(customPropertyNames(css.core))
    const usedVars = [...allCss.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((match) => match[1])
    expect(usedVars.length).toBeGreaterThan(0)
    for (const usedVar of usedVars) {
      if (usedVar.startsWith('--pattern-')) expect(patternDefinitions.has(usedVar), usedVar).toBe(true)
    }
    expect(allCss).not.toMatch(/var\(\s*--[a-z0-9-]+\s*,/)

    for (const tokenCss of [
      fs.readFileSync(path.join(root, 'tokens.css'), 'utf8'),
      treeToCss(buildCore({ color: { chromaRatio: 0.7, primaryHue: 250 } })),
    ]) {
      const tokens = new Set(customPropertyNames(tokenCss))
      for (const usedVar of usedVars) {
        if (usedVar.startsWith('--pattern-')) continue
        expect(tokens.has(usedVar), `${usedVar} missing from token output`).toBe(true)
      }
    }
  })

  it('未登记的色值、字体与长度字面量都被拦截', () => {
    expect(allCss).not.toMatch(/#[0-9a-f]{3,8}\b|(?:oklch|rgba?|hsla?)\s*\(/i)
    expect(allCss).not.toMatch(/\[data-[a-z-]+/)

    const units = [
      ...allCss.matchAll(/(?<![-\w])\d*\.?\d+(?:px|rem|em|vw|vh|vmin|vmax|ch|ex|%|fr|deg|ms|s)(?![-\w])/g),
    ].map((match) => match[0])
    expect(new Set(units)).toEqual(new Set(['90rem', '45rem', '34em', '16rem', '4vw', '1px', '2px', '100%', '1fr']))

    const weights = [...allCss.matchAll(/font-weight:\s*(\d+)/g)].map((match) => match[1])
    expect(new Set(weights)).toEqual(new Set(['400', '500', '600']))

    const families = [...allCss.matchAll(/font-family:\s*([^;]+);/g)].map((match) => match[1]?.trim())
    expect(new Set(families)).toEqual(new Set(['var(--pattern-font)', 'var(--pattern-font-mono)']))
  })
})

describe('patterns · 文字与原生映射', () => {
  const roles: Record<string, [string, string, string, string, string]> = {
    hero: ['fs-9', '400', 'lh-1', 'ls-2', 'color-ink-primary'],
    display: ['fs-8', '400', 'lh-1', 'ls-2', 'color-ink-primary'],
    page: ['fs-7', '500', 'lh-1', 'ls-2', 'color-ink-primary'],
    card: ['fs-5', '500', 'lh-2', 'ls-2', 'color-ink-primary'],
    nav: ['fs-4', '500', 'lh-1', 'ls-2', 'color-ink-primary'],
    row: ['fs-4', '500', 'lh-1', 'ls-2', 'color-ink-primary'],
    body: ['fs-4', '400', 'lh-3', 'ls-2', 'color-ink-secondary'],
    desc: ['fs-3', '400', 'lh-3', 'ls-2', 'color-ink-secondary'],
    meta: ['fs-2', '400', 'lh-2', 'ls-3', 'color-ink-tertiary'],
    mini: ['fs-1', '500', 'lh-1', 'ls-2', 'color-ink-tertiary'],
  }

  it('十个文字角色绑定设计语言档位与官方字体栈', () => {
    for (const [role, [size, weight, height, spacing, ink]] of Object.entries(roles)) {
      const body = ruleBody(css.core, `.pattern-${role}`)
      expectDeclaration(body, 'font-family: var(--pattern-font);')
      expectDeclaration(body, `font-size: var(--${size});`)
      expectDeclaration(body, `font-weight: ${weight};`)
      expectDeclaration(body, `line-height: var(--${height});`)
      expectDeclaration(body, `letter-spacing: var(--${spacing});`)
      expectDeclaration(body, `color: var(--${ink});`)
    }
  })

  it('四个修饰角色只改指定属性', () => {
    expectDeclaration(ruleBody(css.core, '.pattern-num'), 'font-variant-numeric: var(--pattern-numeric);')
    expectDeclaration(ruleBody(css.core, '.pattern-latin-tight'), 'letter-spacing: var(--ls-1);')
    expectDeclaration(ruleBody(css.core, '.pattern-longread'), 'line-height: var(--lh-4);')
    expectDeclaration(ruleBody(css.core, '.pattern-mono'), 'font-family: var(--pattern-font-mono);')
  })

  it('原生文字映射使用 :where 零特异性选择器且不碰表单控件', () => {
    const selectorLines = css['native-text']
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.endsWith('{'))
    expect(selectorLines.length).toBeGreaterThan(0)
    for (const line of selectorLines) expect(line.startsWith(':where('), line).toBe(true)
    expect(css['native-text']).not.toMatch(/\b(?:button|input|select|textarea|dialog|details)\b/)
    expect(css['native-text']).not.toContain('data-')
    expect(css['native-text']).toContain('--pattern-font-mono')
    expect(css['native-text']).toContain('--pattern-font')
  })

  it('h1–h6 / 正文 / 图注 / 行内代码 / 数字与表格映射到对应角色', () => {
    const native = css['native-text']
    const mapping: Record<string, string> = {
      h1: 'display',
      h2: 'page',
      h3: 'card',
      h4: 'nav',
      h5: 'desc',
      h6: 'mini',
    }
    for (const [tag, role] of Object.entries(mapping)) {
      const body = ruleBody(native, `:where(${tag})`)
      for (const declaration of ruleBody(css.core, `.pattern-${role}`).split(';')) {
        if (declaration.trim()) expect(body).toContain(declaration.trim())
      }
    }

    for (const selector of [':where(p, li, td, th, dt, dd, blockquote)', ':where(small, figcaption, caption)']) {
      expect(native).toContain(selector)
    }
    expect(native).toMatch(/:where\(strong, b\)\s*\{[^}]*font-weight:\s*600/)
    expect(native).toMatch(/:where\(code, kbd, samp, pre\)\s*\{[^}]*font-family:\s*var\(--pattern-font-mono\)/)
  })
})

describe('patterns · 布局 / 面 / 内容 / 圆角', () => {
  it('布局 class 使用 core 间距与官方度量', () => {
    expect(ruleBody(css.layout, '.pattern-layout-page')).toContain('max-width: var(--pattern-page-max);')
    expect(ruleBody(css.layout, '.pattern-layout-page')).toContain('padding-inline: var(--pattern-page-gutter);')
    expect(ruleBody(css.layout, '.pattern-layout-reading')).toContain('max-width: var(--pattern-reader-max);')
    expect(ruleBody(css.layout, '.pattern-layout-reading')).toContain('margin-inline: auto;')
    expect(ruleBody(css.layout, '.pattern-layout-stack')).toContain('gap: var(--space-6);')
    expect(ruleBody(css.layout, '.pattern-layout-cluster')).toContain('gap: var(--space-4);')
    expect(ruleBody(css.layout, '.pattern-layout-grid')).toContain('var(--pattern-grid-min)')
  })

  it('surface / content 只引用 core token，不新增面阶', () => {
    expect(css.surface + css.content).not.toMatch(/--color-tone-|--color-surface-[a-z-]+:\s*light-dark/)
    expect(ruleBody(css.surface, '.pattern-surface-card')).toContain(
      'background-color: var(--color-surface-raised-solid);',
    )
    expect(ruleBody(css.surface, '.pattern-surface-divider')).toContain(
      'border-block-start: 1px solid var(--color-line-structure);',
    )
    expect(ruleBody(css.content, '.pattern-content')).toContain('max-width: var(--pattern-measure);')
    expect(ruleBody(css.content, '.pattern-content-callout')).toContain('border-radius: var(--radius-5);')
  })

  it('普通圆角只映射 radius 1..9，没有角形分支', () => {
    for (let index = 1; index <= 9; index += 1) {
      expectDeclaration(ruleBody(css.radius, `.pattern-radius-${index}`), `border-radius: var(--radius-${index});`)
    }
    expect(css.radius).not.toMatch(/corner-shape|border-shape|superellipse|curvature/i)
  })
})

describe('patterns · 包入口', () => {
  it('六个显式 CSS 子路径、files 与 sideEffects 都已登记', () => {
    const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      files: string[]
      sideEffects: string[]
      exports: Record<string, unknown>
    }
    expect(packageJson.files).toContain('patterns')
    expect(packageJson.sideEffects).toEqual(expect.arrayContaining(['*.css', 'patterns/*.css']))
    for (const name of names) {
      expect(packageJson.exports[`./patterns/${name}.css`]).toBe(`./patterns/${name}.css`)
    }
  })
})
