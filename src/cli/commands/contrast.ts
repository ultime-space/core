/**
 * contrast.ts — `ultime-core contrast`
 * ---------------------------------------------------------------------------
 * 档位对比输出：ink 各档对画布 / 抬升面 / 浮层 / 凹陷的对比行（半透明先合成）。
 * 与 kernel.json 的 color.report 同源：同一构建的 `ink-contrast` 行，不另算。
 */

import path from 'node:path'
import type { CliContext } from '@ultime/cli'
import { exportTheme } from '../../tools/index.ts'
import { loadResolvedConfig } from '../load.ts'

export interface ContrastOptions {
  configPath: string
  json: boolean
}

export function runContrast(ctx: CliContext, options: ContrastOptions): number {
  const loaded = loadResolvedConfig(options.configPath)
  if (!loaded.ok) {
    for (const message of loaded.errors) ctx.err(`✗ ${message}`)
    return 1
  }

  let result
  try {
    result = exportTheme(loaded.config)
  } catch (error) {
    ctx.err(`✗ ${(error as Error).message}`)
    return 1
  }

  const rows = result.build.core.color.report.filter((row) => row.id === 'ink-contrast')

  if (options.json) {
    ctx.out(JSON.stringify({ rows }, null, 2))
    return 0
  }

  ctx.out(`档位对比 · ${path.basename(options.configPath)}（${rows.length} 行）`)
  for (const row of rows) {
    const mark = row.level === 'pass' ? '✓' : row.level === 'warn' ? '!' : '✗'
    ctx.out(`  ${mark} ${row.pair}  ${row.ratio}（目标 ${row.target}）`)
  }
  return 0
}
