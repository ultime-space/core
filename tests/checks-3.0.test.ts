import { describe, expect, it } from 'vite-plus/test'

import { buildCore, buildManifest } from '../src/build'
import { contrastTargetsRule, lineRolesRule, stateOverlayRule } from '../src/checks/index.ts'
import type { ChecksRuleContext } from '../src/checks/types.ts'

const contextWith = (files: Record<string, string>): ChecksRuleContext => ({
  workspaceRoot: '/workspace',
  root: '/workspace',
  files: Object.keys(files),
  read: (file) => files[file] ?? '',
  exists: (file) => file in files,
  glob: () => [],
  match: (pattern, file) => (pattern.endsWith('/**') ? file.startsWith(pattern.slice(0, -2)) : pattern === file),
  resolve: async () => null,
})

/** 正例 manifest：默认构建的报告（全部 pass，soft 强档 warn 属预期读数）。 */
const manifestOf = (): string => JSON.stringify(buildManifest(buildCore()))

const runContrast = async (manifest: string, options: Record<string, unknown> = {}) =>
  contrastTargetsRule.run(contextWith({ 'kernel.json': manifest }), options)
const runOverlay = async (manifest: string) => stateOverlayRule.run(contextWith({ 'kernel.json': manifest }), {})

describe('core/contrast-targets', () => {
  it('正例：默认构建无 error（低于设计目标只 warn）', async () => {
    const findings = await runContrast(manifestOf())
    expect(findings.every((item) => item.level === 'warn')).toBe(true)
  })

  it('反例：破门槛的行升为 error', async () => {
    const manifest = manifestOf()
    const data = JSON.parse(manifest)
    const row = data.color.report.find((item: { id: string }) => item.id === 'line-target')
    row.level = 'deviation'
    row.ratio = 1.1
    const findings = await runContrast(JSON.stringify(data))
    expect(findings.some((item) => item.level === 'error' && item.message.includes(row.token))).toBe(true)
  })

  it('自定义 profile：破门槛只 warn，不阻断', async () => {
    const manifest = manifestOf()
    const data = JSON.parse(manifest)
    const row = data.color.report.find((item: { id: string }) => item.id === 'line-target')
    row.level = 'deviation'
    row.ratio = 1.1
    const findings = await runContrast(JSON.stringify(data), { profile: 'custom' })
    expect(findings.some((item) => item.level === 'warn' && item.message.includes(row.token))).toBe(true)
    expect(findings.every((item) => item.level === 'warn')).toBe(true)
  })

  it('配置错误：缺 color.report 报 CONFIG', async () => {
    await expect(runContrast(JSON.stringify({ tiers: {} }))).rejects.toMatchObject({ code: 'CONFIG' })
  })
})

describe('core/line-roles', () => {
  it('正例：结构线作装饰分隔（分隔线 / 卡片描边）不命中', async () => {
    const findings = await lineRolesRule.run(
      contextWith({
        'a.css': `.divider { border-top: 1px solid var(--color-line-structure); }\n.card { border: 1px solid var(--color-line-structure); }`,
      }),
      {},
    )
    expect(findings).toEqual([])
  })

  it('反例：控件选择器用结构线承担识别', async () => {
    const findings = await lineRolesRule.run(
      contextWith({
        'b.css': `input[type="text"] {\n  border: 1px solid var(--color-line-structure);\n}\nbutton { border-color: var(--color-line-structure); }`,
      }),
      {},
    )
    expect(findings).toHaveLength(2)
    expect(findings.every((item) => item.level === 'error')).toBe(true)
    expect(findings[0].line).toBeGreaterThan(0)
  })

  it('控件线与强边界不受影响', async () => {
    const findings = await lineRolesRule.run(
      contextWith({
        'c.css': `input { border: 1px solid var(--color-line-control); }\n.strong-box { border: 2px solid var(--color-line-strong); }`,
      }),
      {},
    )
    expect(findings).toEqual([])
  })
})

describe('core/state-overlay', () => {
  it('正例：默认构建的叠墨配对全部过门槛（亮品牌边界在模型外，需要人工构造）', async () => {
    const findings = await runOverlay(manifestOf())
    expect(findings).toEqual([])
  })

  it('反例：亮填充叠墨后配对前景破门槛 → warn（报告级，不阻断）', async () => {
    const manifest = manifestOf()
    const data = JSON.parse(manifest)
    data.color.report.push({
      id: 'state-overlay',
      token: 'state.hover',
      against: 'tone.warning.solid.fill',
      ratio: 2.1,
      need: 0,
      target: 0,
      floor: 0,
      level: 'pass',
      mode: 'dark',
      pair: 'state.hover @ tone.warning.solid.fill',
      reason: '叠墨不承诺对比度：仅报告叠墨后配对前景读数',
    })
    const findings = await runOverlay(JSON.stringify(data))
    expect(findings).toHaveLength(1)
    expect(findings[0].level).toBe('warn')
    expect(findings[0].message).toContain('2.10')
    expect(findings[0].hint).toContain('亮品牌')
  })
})
