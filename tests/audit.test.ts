import { describe, expect, it } from 'vite-plus/test'

import { buildCore, buildManifest } from '../src/build.ts'

describe('core 3.1 · color.audit', () => {
  const result = buildCore()
  const audit = result.color.audit

  it('默认 seed 无 deviation，contrast 保留 1 条已登记 warn', () => {
    expect(audit.summary.contrast).toEqual({ pass: 133, warn: 1, deviation: 0 })
    expect(audit.summary.hue).toEqual({ pass: 92, warn: 5, deviation: 0 })
    expect(audit.summary.gamut.deviation).toBe(0)
    expect(audit.summary.chroma.deviation).toBe(0)
  })

  it('hue warn 只来自量化不可达与 soft.fill 派生值', () => {
    const hard = audit.issues.hue.filter((row) => !row.reason)
    expect(hard.map((row) => row.token)).toEqual(['color.axis.accent.2'])
    expect(hard[0]!.deltaH).toBeLessThanOrEqual(1.5)
    expect(audit.issues.hue.filter((row) => row.reason).every((row) => row.token.endsWith('soft.fill'))).toBe(true)
  })

  it('coverage 计数对账', () => {
    for (const metric of ['contrast', 'hue', 'gamut', 'chroma'] as const) {
      const row = audit.coverage[metric]
      expect(row.expected).toBeGreaterThan(0)
      expect(row.actual).toBeLessThanOrEqual(row.expected)
      expect(row.missing).toBe(row.expected - row.actual)
    }
    expect(audit.coverage.gamut.actual).toBe(audit.coverage.gamut.expected)
    expect(audit.coverage.chroma.actual).toBe(audit.coverage.chroma.expected)
  })

  it('hue 明细只含 warn / deviation，字段齐全且排序稳定', () => {
    for (const row of audit.issues.hue) {
      expect(typeof row.targetH).toBe('number')
      expect(typeof row.actualH).toBe('number')
      expect(row.deltaH).toBeGreaterThanOrEqual(1)
      expect(row.deltaE).toBeGreaterThanOrEqual(0)
      expect(typeof row.corrected).toBe('boolean')
    }
    const sorted = [...audit.issues.hue].sort((a, b) => a.token.localeCompare(b.token) || a.mode.localeCompare(b.mode))
    expect(audit.issues.hue).toEqual(sorted)
  })

  it('manifest 带 color.audit，schema 10.0.0，两次构建逐字节相同', () => {
    const first = JSON.stringify(buildManifest(buildCore()))
    const second = JSON.stringify(buildManifest(buildCore()))
    expect(first).toBe(second)
    const manifest = JSON.parse(first)
    expect(manifest.schemaVersion).toBe('10.0.0')
    expect(manifest.color.audit.summary).toBeDefined()
    expect(manifest.color.report).toHaveLength(134)
  })
})
