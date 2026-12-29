/**
 * 缺省基线：新输入（锁定槽位 / 中性偏色 / tokens.css.reducedMotion）缺省时，
 * 产物与 3.3.0 一致——三份 JSON 只允许 schemaVersion 变化，
 * tokens.css 只允许移除 3 条无效裸路径声明。
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'

import { exportTokens } from '../src/tools/tokens.ts'

const fixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/baseline-3.3/${name}`, import.meta.url), 'utf8')

const files = exportTokens({ seed: {}, platforms: ['css', 'json', 'dtcg'], output: 'ultime-tokens' })
const content = (name: string): string => {
  const file = files.find((item) => item.path.endsWith(name))
  if (!file) throw new Error(`产物缺文件：${name}`)
  return file.content
}

/** JSON 产物含 schemaVersion（顶层与 $extensions 扩展）；升版是本版唯一允许的缺省差异。 */
const withoutSchemaVersion = (text: string): string => {
  const parsed = JSON.parse(text) as Record<string, unknown>
  delete parsed['schemaVersion']
  const extensions = parsed['$extensions'] as Record<string, Record<string, unknown>> | undefined
  if (extensions?.['com.ultime.core']) delete extensions['com.ultime.core']['schemaVersion']
  return JSON.stringify(parsed)
}

describe('core · 缺省逐字节基线（3.3.0）', () => {
  it('tokens.json 除 schemaVersion 外逐字节一致', () => {
    expect(withoutSchemaVersion(content('tokens.json'))).toBe(withoutSchemaVersion(fixture('tokens.json')))
  })

  it('tokens.dtcg.json 除 schemaVersion 外逐字节一致', () => {
    expect(withoutSchemaVersion(content('tokens.dtcg.json'))).toBe(withoutSchemaVersion(fixture('tokens.dtcg.json')))
  })

  it('kernel.json 除 schemaVersion 外逐字节一致', () => {
    expect(withoutSchemaVersion(content('kernel.json'))).toBe(withoutSchemaVersion(fixture('kernel.json')))
    expect(JSON.parse(content('kernel.json'))['schemaVersion']).toBe('10.0.0')
  })

  it('tokens.css 只移除 3 条裸路径声明', () => {
    const strip = (text: string): string =>
      text
        .split('\n')
        .filter((line) => !/^  --color-surface-(raised|float|inset)-base: /.test(line))
        .join('\n')
    expect(content('tokens.css')).toBe(strip(fixture('tokens.css')))
  })
})
