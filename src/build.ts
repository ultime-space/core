/**
 * build.ts — 内核唯一构建入口（纯函数）
 * ---------------------------------------------------------------------------
 * seed → 五类派生 → 一棵树 → 合同 → manifest。
 * 构建、配置器、CLI 共用这一份；产物的值不在这里二次加工。
 */

import { deriveColor, type ColorResult, type FaceValue } from './model/color/derive'
import { deriveLight, type LightResult, type LightSolveInput, type LightSolveResult } from './model/light'
import { deriveMotion, type MotionResult } from './model/motion'
import { deriveSkeleton, type SkeletonResult } from './model/skeleton'
import { resolveSeed, seedHash, type CoreSeed, type SeedInput } from './seed'
import { auditContracts, countByCategory, type ContractReport } from './contracts'
import {
  color,
  isModeValue,
  isToken,
  token,
  walk,
  type ColorValue,
  type Group,
  type ModeValue,
  type Node,
} from './tree'
import { SCHEMA_VERSION } from './version'

export interface CoreResult {
  seed: CoreSeed
  tree: Group
  skeleton: SkeletonResult
  color: ColorResult
  light: LightResult
  motion: MotionResult
  contracts: ContractReport
  counts: { total: number; byCategory: Record<string, number> }
}

/** 光色是 hex；省略光色 = 白光。阴影墨的彩度封顶在颜色模型里处理。 */
const resolveLightColor = (value: string | null): string => value ?? '#FFFFFF'

/** 把「颜色值 / 模式值 / 嵌套对象」转成 token 树。 */
function colorNodes(value: unknown): Node {
  if (!value || typeof value !== 'object') throw new Error(`颜色树节点不是对象：${JSON.stringify(value)}`)
  if ('colorSpace' in value) return token('color', value as ColorValue)
  if (isModeValue(value)) return token('color', value as ModeValue<ColorValue>)
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, child]) => [key, colorNodes(child)]),
  )
}

/** 色轴段：五角色 × 10 档，档名 1（最浅）→ 10（最深）。 */
function axisNodes(axes: ColorResult['axes']): Node {
  return Object.fromEntries(
    Object.entries(axes).map(([role, steps]) => [
      role,
      Object.fromEntries(steps.map((hex, i) => [String(i + 1), token('color', color(hex))])),
    ]),
  )
}

/**
 * 表面子树：单值面（画布 / 纸面）直接落 token；半透明面落成
 * `alpha`（默认载体）+ `solid`（实色读数）+ `base`（声明底引用）三件。
 */
function surfaceNodes(surface: ColorResult['tree']['surface']): Node {
  return Object.fromEntries(
    Object.entries(surface).map(([name, value]) => {
      if (
        value &&
        typeof value === 'object' &&
        !isModeValue(value) &&
        'alpha' in value &&
        'solid' in value &&
        'base' in value
      ) {
        const face = value as unknown as FaceValue
        return [
          name,
          {
            alpha: token('color', face.alpha, '默认载体：alpha 叠声明底，半透明保留'),
            solid: token('color', face.solid, '实色读数 = 合成读数（规范值），同一解算的实色形态'),
            base: token('string', face.base, '声明底：alpha 载体的合成基准'),
          },
        ]
      }
      return [name, colorNodes(value)]
    }),
  )
}

/** 状态段：材料（墨 / alpha）+ 官方同侧载体四态。 */
function stateNodes(state: ColorResult['tree']['state']): Node {
  return {
    ink: {
      dark: token('color', state.ink.dark),
      light: token('color', state.ink.light),
    },
    amount: Object.fromEntries(Object.entries(state.amount).map(([key, value]) => [key, token('number', value)])),
    hover: token('color', state.hover),
    selected: token('color', state.selected),
    pressed: token('color', state.pressed),
    disabled: token('color', state.disabled),
  }
}

/** 光影求解所需的上下文：颜色只提供一枚阴影墨，光色在装配点解析。 */
function prepareLight(seed: CoreSeed): { color: ColorResult; light: LightResult } {
  const color = deriveColor(seed.color, seed.light.ambientColor)
  const light = deriveLight(seed.light, color.shadowInk, {
    key: resolveLightColor(seed.light.lightColor),
    ambient: resolveLightColor(seed.light.ambientColor),
  })
  return { color, light }
}

/** 光影烘焙入口：一个角度 + 规则 → 整套光影原料；内核只存结果。 */
export function bakeLight(input: SeedInput = {}): LightResult {
  const seed = resolveSeed(input)
  return prepareLight(seed).light
}

/** 独立求解入口：给上层在构建期按形态 / 深度 / 模式取五槽值。 */
export function solveLight(input: LightSolveInput = {}, seedInput: SeedInput = {}): LightSolveResult {
  const seed = resolveSeed(seedInput)
  return prepareLight(seed).light.solve(input)
}

export function buildCore(input: SeedInput = {}): CoreResult {
  const seed = resolveSeed(input)
  const skeleton = deriveSkeleton(seed.skeleton)
  const { color, light } = prepareLight(seed)
  const motion = deriveMotion(seed.motion)

  const tree: Group = {
    ...skeleton.tree,
    color: {
      surface: surfaceNodes(color.tree.surface),
      axis: axisNodes(color.axes),
      ink: colorNodes(color.tree.ink),
      line: colorNodes(color.tree.line),
      tone: colorNodes(color.tree.tone),
      state: stateNodes(color.tree.state),
      scrim: token('color', color.tree.scrim, '遮罩：半透明背景色，单值、不随模式'),
    },
    shadow: light.tree.shadow,
    occlusion: light.tree.occlusion,
    highlight: light.tree.highlight,
    shade: light.tree.shade,
    motion: motion.tree,
  }

  const contracts = auditContracts({ seed, tree, skeleton, color, light, motion })
  const byCategory = countByCategory(tree)
  const total = Object.values(byCategory).reduce((sum, n) => sum + n, 0)

  return {
    seed,
    tree,
    skeleton,
    color,
    light,
    motion,
    contracts,
    counts: { total, byCategory },
  }
}

/** 允许档位：只列原子路径，不含语义角色、block 子面或组合白名单。 */
function buildTiers(tree: Group): Record<string, string[]> {
  const tiers: Record<string, string[]> = {}
  const add = (category: string, path: string[]) => {
    ;(tiers[category] ??= []).push(path.join('.'))
  }
  walk(tree, (path, node) => {
    if (!path.length || !isToken(node)) return
    const [top, second, third] = path
    if (top === 'space' || top === 'size' || top === 'radius' || top === 'fs' || top === 'lh' || top === 'ls') {
      add(top, path)
      return
    }
    if ((top === 'shadow' || top === 'occlusion') && second && /^\d+$/.test(second)) {
      add(top, path)
      return
    }
    if (top === 'motion') {
      add('motion', path)
      return
    }
    if (top === 'color' && second === 'surface' && third) {
      const fourth = path[3]
      const plain = (third === 'canvas' || third === 'paper') && !fourth
      const face =
        (third === 'raised' || third === 'float' || third === 'inset') && (fourth === 'alpha' || fourth === 'solid')
      if (plain || face) add('surface', path)
    }
    if (top === 'color' && second === 'axis' && third && /^\d+$/.test(path[3] ?? '')) {
      add('axis', path)
    }
  })
  for (const list of Object.values(tiers)) {
    list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }
  return tiers
}

/** manifest：可复现记录 + 计数 + 合同摘要 + 允许档位；不含时间戳。 */
export function buildManifest(result: CoreResult) {
  return {
    name: '@ultime/core',
    schemaVersion: SCHEMA_VERSION,
    unit: {
      scale: 'logical',
      definition: '1 逻辑像素 = 1 iOS pt = 1 Android dp = 1 CSS px@1x',
      stored: 'dimension / duration / number；CSS 出口把可缩放长度转 rem',
    },
    seed: result.seed,
    seedHash: seedHash(result.seed),
    motion: {
      easingSource: result.motion.easingSource,
      easing: result.motion.easing,
    },
    counts: result.counts,
    tiers: buildTiers(result.tree),
    contracts: {
      total: result.contracts.total,
      failed: result.contracts.failed,
      ids: result.contracts.ids,
    },
    color: {
      levels: result.color.report.reduce<Record<string, number>>((acc, item) => {
        acc[item.level] = (acc[item.level] ?? 0) + 1
        return acc
      }, {}),
      report: result.color.report,
      audit: result.color.audit,
    },
  }
}
