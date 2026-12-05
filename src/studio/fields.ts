/**
 * fields.ts — 配置字段（手写少量旋钮，不从派生结果反推清单）
 * ---------------------------------------------------------------------------
 * 只暴露 seed 的稳定参数与配置器自己的选择 / 派生参数；颜色族、阴影档位、
 * 字阶不在这里逐项列出 —— 它们是派生结果，改 seed 后自动联动。
 */

import type { FieldSpec, GroupSpec } from '@ultime/studio'

export const THEME_GROUPS: GroupSpec[] = [
  { key: 'color', label: '颜色 · seed', description: '主题锚点 / 前景方向', order: 10 },
  { key: 'skeleton', label: '骨架 · 参数', description: '圆角基座、档数与字号基准', order: 20 },
  { key: 'light', label: '光影 · 角度与光色', description: '全局光源角度与光色', order: 30 },
  { key: 'motion', label: '动效 · 步长', description: '时长 / 循环 / 延迟 / 曲线参数', order: 40 },
  { key: 'output', label: '出口', description: '产哪些格式、写到哪个目录', order: 50 },
  { key: 'custom', label: '选择 · 定制', description: '选择类别 / 档位与参数化派生', order: 60 },
]

const seedPaths = {
  primaryHue: '/tokens/seed/color/primaryHue',
  chromaRatio: '/tokens/seed/color/chromaRatio',
  onSideLight: '/tokens/seed/color/onSide/light',
  onSideDark: '/tokens/seed/color/onSide/dark',
  radiusBase: '/tokens/seed/skeleton/radius/base',
  radiusLevels: '/tokens/seed/skeleton/radius/levels',
  fontSizeBase: '/tokens/seed/skeleton/fontSize/base',
  angle: '/tokens/seed/light/angle',
  durationUnit: '/tokens/seed/motion/duration/unit',
  durationCount: '/tokens/seed/motion/duration/count',
  easingT: '/tokens/seed/motion/easing/t',
}

const seedFields: FieldSpec[] = [
  { path: seedPaths.primaryHue, label: '主题色相', type: 'hue', group: 'color', hint: '彩度系数为 0 时只影响中性温' },
  {
    path: seedPaths.chromaRatio,
    label: '彩度系数',
    type: 'slider',
    group: 'color',
    min: 0,
    max: 1,
    step: 0.01,
    hint: '0 = 墨色主色（默认）；1 = 色域上限',
  },
  {
    path: seedPaths.onSideLight,
    label: '浅色模式前景方向',
    type: 'select',
    group: 'color',
    options: [
      { value: 'light', label: '浅字' },
      { value: 'dark', label: '深字' },
    ],
  },
  {
    path: seedPaths.onSideDark,
    label: '深色模式前景方向',
    type: 'select',
    group: 'color',
    options: [
      { value: 'light', label: '浅字' },
      { value: 'dark', label: '深字' },
    ],
  },
  {
    path: '/tokens/seed/color/modes',
    label: '启用模式',
    type: 'multi-select',
    group: 'color',
    options: [
      { value: 'light', label: '浅色' },
      { value: 'dark', label: '深色' },
    ],
    hint: '单侧项目只审启用侧',
  },
  {
    path: seedPaths.radiusBase,
    label: '圆角基座',
    type: 'number',
    group: 'skeleton',
    min: 0,
    suggested: { max: 16 },
    unit: 'px',
  },
  {
    path: seedPaths.radiusLevels,
    label: '圆角档数',
    type: 'number',
    group: 'skeleton',
    min: 1,
    suggested: { min: 3, max: 12 },
  },
  {
    path: seedPaths.fontSizeBase,
    label: '字号基准',
    type: 'number',
    group: 'skeleton',
    min: 1,
    suggested: { min: 8, max: 20 },
    unit: 'px',
    hint: '全档整体平移；阶梯形状由 steps 整体替换',
  },
  {
    path: seedPaths.angle,
    label: '光源角度',
    type: 'slider',
    group: 'light',
    min: 0,
    max: 360,
    suggested: { min: 0, max: 360 },
    step: 1,
    unit: '°',
    hint: '0° 正上，顺时针；一个角度烘焙整套光影',
  },
  {
    path: '/tokens/seed/light/lightColor',
    label: '主光色',
    type: 'color',
    group: 'light',
    optional: true,
    hint: '省略 = 纯白；只染 highlight.key',
  },
  {
    path: '/tokens/seed/light/ambientColor',
    label: '环境色',
    type: 'color',
    group: 'light',
    optional: true,
    hint: '省略 = 中性墨；染 ambient 高光、阴影 / 遮罩 / 暗侧',
  },
  {
    path: '/tokens/seed/light/ambientAlpha',
    label: '环境高光强度',
    type: 'slider',
    group: 'light',
    min: 0,
    max: 1,
    suggested: { max: 0.2 },
    step: 0.002,
    hint: '方向边线的环境底',
  },
  {
    path: '/tokens/seed/light/key/light/highlight',
    label: '浅色受光边 α',
    type: 'slider',
    group: 'light',
    min: 0,
    max: 1,
    suggested: { max: 0.5 },
    step: 0.01,
    advanced: true,
  },
  {
    path: '/tokens/seed/light/key/light/shade',
    label: '浅色暗边 α',
    type: 'slider',
    group: 'light',
    min: 0,
    max: 1,
    suggested: { max: 0.5 },
    step: 0.01,
    advanced: true,
  },
  {
    path: '/tokens/seed/light/key/dark/highlight',
    label: '深色受光边 α',
    type: 'slider',
    group: 'light',
    min: 0,
    max: 1,
    suggested: { max: 0.5 },
    step: 0.01,
    advanced: true,
  },
  {
    path: '/tokens/seed/light/key/dark/shade',
    label: '深色暗边 α',
    type: 'slider',
    group: 'light',
    min: 0,
    max: 1,
    suggested: { max: 0.5 },
    step: 0.01,
    advanced: true,
  },
  {
    path: seedPaths.durationUnit,
    label: '时长步长',
    type: 'number',
    group: 'motion',
    min: 1,
    suggested: { min: 50, max: 200 },
    unit: 'ms',
  },
  {
    path: seedPaths.durationCount,
    label: '时长档数',
    type: 'number',
    group: 'motion',
    min: 1,
    suggested: { min: 3, max: 10 },
  },
  {
    path: seedPaths.easingT,
    label: '曲线参数 t',
    type: 'slider',
    group: 'motion',
    min: 0,
    max: 1,
    suggested: { min: 0.2, max: 0.8 },
    step: 0.01,
    hint: '0.42 = CSS ease-in-out / Apple easeInEaseOut',
  },
]

const outputFields: FieldSpec[] = [
  {
    path: '/tokens/platforms',
    label: '出口格式',
    type: 'multi-select',
    group: 'output',
    options: [
      { value: 'css', label: 'CSS' },
      { value: 'json', label: 'JSON' },
      { value: 'dtcg', label: 'DTCG' },
    ],
  },
  {
    path: '/tokens/colorFormat',
    label: 'CSS 颜色格式',
    type: 'select',
    group: 'output',
    options: [
      { value: 'oklch', label: 'oklch（默认）' },
      { value: 'hex', label: 'hex（含 #RRGGBBAA）' },
      { value: 'rgb', label: 'rgb' },
      { value: 'hsl', label: 'hsl' },
    ],
    hint: '只作用于 CSS 出口；JSON / DTCG 各自保持 hex / OKLCH',
  },
  { path: '/tokens/output', label: '输出目录', type: 'text', group: 'output', hint: '相对项目根；缺省 ultime-tokens' },
]

const customFields: FieldSpec[] = [
  {
    path: '/selection',
    label: '选择',
    type: 'custom',
    group: 'custom',
    optional: true,
    advanced: true,
    hint: '类别 / 档位；省略 = 全量。结构见 SelectionConfig',
  },
  {
    path: '/derivation/light/form',
    label: '光影形态',
    type: 'select',
    group: 'custom',
    optional: true,
    options: [
      { value: 'convex', label: '凸起（静态默认）' },
      { value: 'flat', label: '平面' },
      { value: 'concave', label: '凹陷' },
    ],
    hint: '按 solveLight 重算 highlight / shade；不写回 seed',
  },
]

export const THEME_FIELDS: FieldSpec[] = [...seedFields, ...outputFields, ...customFields]
