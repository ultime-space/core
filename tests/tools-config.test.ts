import { describe, expect, it } from 'vite-plus/test'

import { buildCore } from '../src/build'
import {
  DEFAULT_SEMANTICS,
  exportArtifacts,
  exportSemantics,
  planProject,
  resolveSemantics,
  validateConfig,
  validateSemantics,
} from '../src/tools'

const tree = buildCore().tree

describe('tools · 项目配置', () => {
  it('空配置合法，且不产生产物', () => {
    expect(validateConfig({})).toEqual([])
    expect(exportArtifacts({})).toEqual([])
  })

  it('未知字段报错，不静默忽略', () => {
    expect(validateConfig({ token: {} } as never).join(' ')).toContain('未知顶层字段')
    expect(validateConfig({ tokens: { seedd: {} } } as never).join(' ')).toContain('tokens 未知字段')
    expect(validateConfig({ tokens: { subset: {} } } as never).join(' ')).toContain('tokens 未知字段')
  })

  it('seed 只接受对象或路径', () => {
    expect(validateConfig({ tokens: { seed: 42 } } as never).join(' ')).toContain('tokens.seed')
    expect(validateConfig({ tokens: { seed: './seed.json' } })).toEqual([])
    expect(validateConfig({ tokens: { seed: { color: { primaryHue: 250 } } } })).toEqual([])
  })

  it('platforms 与 output 的约束', () => {
    expect(validateConfig({ tokens: { platforms: [] } }).join(' ')).toContain('非空数组')
    expect(validateConfig({ tokens: { platforms: ['css', 'svg'] } } as never).join(' ')).toContain('svg')
    expect(validateConfig({ tokens: { output: '  ' } }).join(' ')).toContain('tokens.output')
  })

  it('tokens.css.reducedMotion 接受布尔并作用于 tokens.css', () => {
    expect(validateConfig({ tokens: { css: { reducedMotion: false } } })).toEqual([])
    expect(validateConfig({ tokens: { css: { reducedMotion: true } } })).toEqual([])
    expect(validateConfig({ tokens: { css: { reducedMotion: 'no' } } } as never).join(' ')).toContain(
      'tokens.css.reducedMotion',
    )
    expect(validateConfig({ tokens: { css: { color: 1 } } } as never).join(' ')).toContain('tokens.css 未知字段')

    const css = (config: Record<string, unknown>): string =>
      exportArtifacts(config).find((file) => file.path.endsWith('tokens.css'))!.content
    expect(css({ tokens: { output: 'styles', css: { reducedMotion: false } } })).not.toContain(
      '@media (prefers-reduced-motion',
    )
    expect(css({ tokens: { output: 'styles' } })).toContain('@media (prefers-reduced-motion')
  })

  it('选择导出同样遵守 tokens.css.reducedMotion', () => {
    const config = {
      tokens: { output: 'styles', css: { reducedMotion: false } },
      selection: { categories: ['color'] },
    }
    const css = exportArtifacts(config).find((file) => file.path.endsWith('tokens.css'))!.content
    expect(css).not.toContain('@media (prefers-reduced-motion')
    expect(css).toContain('--color-')
  })

  it('colorFormat 接受 oklch / hex / rgb / hsl，并作用于 tokens.css', () => {
    expect(validateConfig({ tokens: { colorFormat: 'oklch' } })).toEqual([])
    expect(validateConfig({ tokens: { colorFormat: 'hex' } })).toEqual([])
    expect(validateConfig({ tokens: { colorFormat: 'rgb' } })).toEqual([])
    expect(validateConfig({ tokens: { colorFormat: 'hsl' } })).toEqual([])
    expect(validateConfig({ tokens: { colorFormat: 'srgb' } } as never).join(' ')).toContain('tokens.colorFormat')

    const css = (format: 'oklch' | 'hex' | 'rgb' | 'hsl'): string =>
      exportArtifacts({ tokens: { output: 'styles', colorFormat: format } }).find((file) =>
        file.path.endsWith('tokens.css'),
      )!.content
    expect(css('oklch')).toContain('light-dark(oklch(')
    expect(css('hex')).toContain('light-dark(#EEEEEE, #0B0B0B)')
    expect(css('rgb')).toContain('light-dark(rgb(')
    expect(css('hsl')).toContain('light-dark(hsl(')
  })

  it('默认导出四份产物，路径落在 output 目录', () => {
    const files = exportArtifacts({ tokens: { output: 'styles' } })
    expect(files.map((file) => file.path)).toEqual([
      'styles/tokens.css',
      'styles/tokens.json',
      'styles/tokens.dtcg.json',
      'styles/kernel.json',
    ])
  })

  it('seed 用路径时必须由调用方先读成对象', () => {
    expect(() => exportArtifacts({ tokens: { seed: './seed.json' } })).toThrow('文件路径')
    expect(exportArtifacts({ tokens: { seed: './seed.json' } }, { color: { primaryHue: 250 } })).toHaveLength(4)
  })

  it('同输入两次生成逐字节相同', () => {
    const config = { tokens: { semantics: { template: 'default' } } }
    expect(JSON.stringify(exportArtifacts(config))).toBe(JSON.stringify(exportArtifacts(config)))
  })
})

describe('tools · 构建计划', () => {
  it('一次计划给出 core / manifest / artifacts / diagnostics', () => {
    const build = planProject({ tokens: { output: 'styles' } })
    expect(build.artifacts).toHaveLength(4)
    expect(build.manifest.seedHash).toBe(build.manifest.seedHash)
    expect(build.core.counts.total).toBeGreaterThan(0)
    expect(build.diagnostics.filter((item) => item.level === 'error')).toHaveLength(0)
  })

  it('manifest 不再有 themeModes / artifacts 字段', () => {
    const manifest = planProject({ tokens: {} }).manifest
    expect('themeModes' in manifest).toBe(false)
    expect('artifacts' in manifest).toBe(false)
  })

  it('语义表无效时给出 error 诊断，且不写 semantics.json', () => {
    const build = planProject({ tokens: { semantics: { overrides: { 'gap.stack': 'space.99' } } } })
    expect(build.diagnostics.some((item) => item.code === 'semantics.invalid')).toBe(true)
    expect(build.artifacts.some((item) => item.path.endsWith('semantics.json'))).toBe(false)
  })
})

describe('tools · 语义表', () => {
  it('默认表可用，且只写路径', () => {
    expect(validateSemantics(DEFAULT_SEMANTICS, tree)).toEqual([])
    expect(resolveSemantics().gap.stack).toBe('space.4')
  })

  it('未知模板直接报错', () => {
    expect(() => resolveSemantics({ template: 'nope' })).toThrow('未知语义表模板')
    expect(validateConfig({ tokens: { semantics: { template: 'nope' } } }).join(' ')).toContain('未知模板')
  })

  it('路径必须存在于树里', () => {
    const issues = validateSemantics({ gap: { card: 'space.99' } }, tree)
    expect(issues.join(' ')).toContain('space.99')
  })

  it('跨角色引用必须存在且不能成环', () => {
    expect(validateSemantics({ a: { x: '@b.y' }, b: { y: 'space.2' } }, tree)).toEqual([])
    expect(validateSemantics({ a: { x: '@nope.y' } }, tree).join(' ')).toContain('不存在的 @nope.y')
    expect(validateSemantics({ a: { x: '@b.y' }, b: { y: '@a.x' } }, tree).join(' ')).toContain('成环')
  })

  it('局部覆盖只改指定槽位', () => {
    const table = resolveSemantics({ overrides: { 'gap.stack': 'space.6' } })
    expect(table.gap.stack).toBe('space.6')
    expect(table.gap.inline).toBe('space.2')
  })

  it('配置带语义表时额外写 semantics.json', () => {
    const files = exportArtifacts({ tokens: { semantics: {} } })
    const file = files.find((item) => item.path === 'ultime-tokens/semantics.json')
    expect(file).toBeDefined()
    expect(file!.content).toContain('"gap"')
  })

  it('语义表同时写 semantics.css，变量引用原料', () => {
    const files = exportArtifacts({ tokens: { semantics: {} } })
    const css = files.find((item) => item.path === 'ultime-tokens/semantics.css')
    expect(css).toBeDefined()
    expect(css!.content).toContain('--semantics-gap-stack: var(--space-4)')
    expect(css!.content).toContain('--semantics-surface-overlay: var(--color-surface-float-alpha)')
  })

  it('语义表 CSS 的角色引用指向语义变量', () => {
    const files = exportSemantics({ a: { x: '@b.y' }, b: { y: 'space.2' } })
    const css = files.find((item) => item.path.endsWith('semantics.css'))
    expect(css!.content).toContain('--semantics-a-x: var(--semantics-b-y)')
  })
})
