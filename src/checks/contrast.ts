/**
 * contrast.ts — 对比目标与状态叠墨的检查规则（3.0 第 5 步）
 * ---------------------------------------------------------------------------
 * 三条规则放 checks 层（由 @ultime/checks 运行器执行），不进 core 派生：
 *   · contrast-targets：「实测 ≥ 目标（ceiling）」——manifest 报告里破门槛的行升为 error，
 *     低于感知目标但过门槛的行出 warn（复核面与 soft 强档物理上限的预期读数）；
 *   · line-roles：「结构线不得承担控件识别」——控件选择器把 --color-line-structure
 *     用在 border / outline 上即命中（分层口径：结构线只作装饰分隔）；
 *   · state-overlay：「状态叠墨后最坏态配对前景不得破门槛」——报告级（warn，不阻断），
 *     亮品牌 / 太亮填充叠白墨的边界由此浮出，指南给约束。
 *
 * 报告来源是 kernel.json 的 color.report（3.0 感知行带 APCA 读数）。
 */

import { RuleConfigError } from './errors'
import type { ChecksFinding, ChecksRule } from './types'

interface ReportRow {
  id: string
  token: string
  against: string
  ratio: number
  apca?: number
  need: number
  target: number
  floor: number
  level: string
  mode: string
  reason?: string
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readReport(ctx: { exists(file: string): boolean; read(file: string): string }, manifest: string): ReportRow[] {
  if (!ctx.exists(manifest)) throw new RuleConfigError(`找不到 manifest：${manifest}`)
  let data: unknown
  try {
    data = JSON.parse(ctx.read(manifest))
  } catch {
    throw new RuleConfigError(`manifest 无法解析：${manifest}`)
  }
  const report = isObject(data) && isObject(data.color) ? data.color.report : undefined
  if (!Array.isArray(report)) {
    throw new RuleConfigError('manifest 缺少 color.report；需要 core 3.0 的 kernel.json')
  }
  return report as ReportRow[]
}

/** 感知目标行集合（3.0 报告 ID）。 */
const PERCEPTUAL_IDS = new Set(['ink-contrast', 'line-target', 'tone-ink', 'tone-foreground', 'tone-fill-graphic'])

/** 「实测 ≥ 目标（ceiling）」：破门槛 error、低于感知目标 warn。 */
export const contrastTargetsRule: ChecksRule = {
  name: 'contrast-targets',
  id: 'core/contrast-targets',
  description: '按 manifest 报告校验感知目标（ceiling）：实测不得低于门槛，低于目标出报告',
  optionKeys: ['manifest'],
  run(ctx, rawOptions) {
    const manifest = typeof rawOptions.manifest === 'string' ? rawOptions.manifest : 'kernel.json'
    const rows = readReport(ctx, manifest)
    const findings: ChecksFinding[] = []
    for (const row of rows) {
      if (!PERCEPTUAL_IDS.has(row.id)) continue
      if (row.level === 'deviation') {
        findings.push({
          ruleId: 'core/contrast-targets',
          level: 'error',
          file: manifest,
          message: `${row.token} @ ${row.against}（${row.mode}）实测 ${
            row.apca != null ? `Lc ${row.apca}` : `比值 ${row.ratio}`
          }，低于门槛 ${row.floor}`,
          hint: '目标取「不小于目标的第一格」；破门槛属于构建缺陷，回查派生或 allow 登记',
        })
      } else if (row.level === 'warn') {
        findings.push({
          ruleId: 'core/contrast-targets',
          level: 'warn',
          file: manifest,
          message: `${row.token} @ ${row.against}（${row.mode}）实测 ${
            row.apca != null ? `Lc ${row.apca}` : `比值 ${row.ratio}`
          }，低于目标 ${row.target}（门槛 ${row.floor} 已满足）`,
          hint: row.reason ?? '复核面按门槛复核；低于感知目标的读数需要人判是否登记',
        })
      }
    }
    return findings
  },
}

/** 控件识别的选择器特征（表单控件与控件角色）。 */
const CONTROL_SELECTOR =
  /\b(input|button|select|textarea|option|checkbox|radio|switch)\b|\[role=["']?(?:button|checkbox|radio|switch|option|menuitem|tab)["']?\]/i
const BORDER_PROPERTY = /^(border|border-color|border-top|border-right|border-bottom|border-left|outline)(-color)?$/i
const STRUCTURE_LINE = /--color-line-structure\b/
const DECLARATION_SCAN = /([a-zA-Z][a-zA-Z-]*)\s*:\s*([^;{}]*?)(?=[;}])/g
const RULE_SET_SCAN = /(?:^|(?<=\}))\s*([^{}@]+?)\s*\{([^{}]*)\}/g

/** 「结构线不得承担控件识别」：控件选择器 + 结构线 token 的 border / outline 组合。 */
export const lineRolesRule: ChecksRule = {
  name: 'line-roles',
  id: 'core/line-roles',
  description: '结构线不得承担控件识别：控件选择器上使用 --color-line-structure 的边框即命中',
  optionKeys: ['scope'],
  run(ctx, rawOptions) {
    const scope = Array.isArray(rawOptions.scope) ? (rawOptions.scope as string[]) : ctx.files
    const findings: ChecksFinding[] = []
    for (const file of scope) {
      if (!/\.(css|scss|less)$/i.test(file)) continue
      if (!ctx.exists(file)) continue
      const text = ctx.read(file)
      for (const match of text.matchAll(RULE_SET_SCAN)) {
        const selector = match[1].trim()
        if (!CONTROL_SELECTOR.test(selector)) continue
        const body = match[2]
        for (const decl of body.matchAll(DECLARATION_SCAN)) {
          const property = decl[1].trim()
          const value = decl[2].trim()
          if (!BORDER_PROPERTY.test(property)) continue
          if (!STRUCTURE_LINE.test(value)) continue
          const before = text.slice(0, match.index ?? 0)
          const line = before.split('\n').length
          findings.push({
            ruleId: 'core/line-roles',
            level: 'error',
            file,
            line,
            message: `${selector} 的 ${property} 使用了 --color-line-structure`,
            hint: '结构线只作装饰分隔；控件识别用控件线（--color-line-control），强边界只在平台面 / 纸面内使用',
          })
        }
      }
    }
    return findings
  },
}

/** 配对门槛：品牌 / 中性实心面 4.5，语义三色实心面 3.0。 */
const PAIR_FLOOR = (base: string): number => (/tone\.(danger|warning|success)\./.test(base) ? 3 : 4.5)

/** 「叠墨后最坏态配对前景不得破门槛」：报告级（warn，不阻断）。 */
export const stateOverlayRule: ChecksRule = {
  name: 'state-overlay',
  id: 'core/state-overlay',
  description: '状态叠墨后配对前景低于门槛时出报告（warn，不阻断）；亮品牌 / 太亮填充边界由此浮出',
  optionKeys: ['manifest'],
  run(ctx, rawOptions) {
    const manifest = typeof rawOptions.manifest === 'string' ? rawOptions.manifest : 'kernel.json'
    const rows = readReport(ctx, manifest)
    const findings: ChecksFinding[] = []
    for (const row of rows) {
      if (row.id !== 'state-overlay') continue
      const floor = PAIR_FLOOR(row.against)
      if (row.ratio >= floor) continue
      findings.push({
        ruleId: 'core/state-overlay',
        level: 'warn',
        file: manifest,
        message: `${row.token} @ ${row.against}（${row.mode}）叠墨后配对前景比值 ${row.ratio.toFixed(2)}，低于门槛 ${floor}`,
        hint: '叠墨不承诺对比度；此为最坏态报告。亮品牌 / 太亮填充叠白墨的边界见指南，需要时登记 allow 或调整填充',
      })
    }
    return findings
  },
}
