# 使用说明

> 定位：`@ultime/core` 的完整用法：统一出口、选择与定制、模型、Web 消费、CLI、产物与目录。
> 适用版本：3.4.x
> 关系：安装与最小示例见 [README](./README.md)；设计取舍见 [`DESIGN.md`](./DESIGN.md)；迁移见 [`MIGRATION.md`](./MIGRATION.md)；机检见 [`CHECKS.md`](./CHECKS.md)。

## 统一出口

同一次导出只派生一次。CLI、studio 与脚本都走 `resolveThemeConfig` / `exportTheme`：

```js
import { exportTheme, resolveThemeConfig } from '@ultime/core/tools'

const { config, diagnostics } = resolveThemeConfig({ tokens: { output: 'styles' } }, { seed })
const { build, artifacts } = exportTheme(config)

build.core         // CoreResult
build.manifest     // kernel.json 的内容
build.artifacts    // 产物清单（path / content / bytes）
build.diagnostics  // error / warn / info
```

`planProject` 是内部引擎执行器；需要更低层控制时可直接调用，但不要另拼产物清单。

### 选择与定制产物

选择与派生是**导出配置**，可选；默认导出与定制导出走同一条路径。`@ultime/core/tools` 提供统一管线：

```js
import { exportTheme, resolveThemeConfig } from '@ultime/core/tools'

const { config, diagnostics } = resolveThemeConfig({
  tokens: { output: 'styles' },
  selection: { categories: ['skeleton', 'color'], steps: { space: [1, 2, 4, 6], radius: [1, 3, 5] } },
  derivation: { light: { form: 'flat' } },
})
const result = exportTheme(config)

result.build         // ProjectBuild：core / manifest / artifacts / diagnostics
result.artifacts     // 定制产物：tokens.css / tokens.json / tokens.dtcg.json（不含 kernel.json）
result.diagnostics   // 未知类别 / 档位、缺失档位、空选择、semantics 提示
result.selected      // 配置了 selection / derivation 时才存在
```

需要更细的控制时，`selectBuild` / `selectTree` / `deriveTree` 仍可从 `@ultime/core/tools`（或 `/studio` re-export）调用。

- 类别：`skeleton` / `color` / `light` / `motion`；省略 = 全部，空数组 = 不启用。
- 档位：`space` / `size` / `radius` / `fontSize` / `lineHeight` / `letterSpacing` / `shadow` / `occlusion` / `motionDuration` / `motionDelay` / `motionLoop`；省略 = 该组全量，空数组 = 去掉该组数字档位。
- 非档位 token（`shadow.color` / `font` / `motion.easing` 等）跟随所属类别保留。
- 自定义派生只调用 core 引擎函数：目前支持 `light.form` 的 `flat` / `convex` / `concave`，按 `solveLight` 重算 `highlight` / `shade`，不写回 seed，也不支持用户 recipe。
- `kernel.json` 描述完整内核，不属于定制产物；`semantics.json` 也不在定制导出里生成。
- `selection` / `derivation` 可选地写在配置根上，CLI 与 studio 都能读；省略 = 全量 / 静态默认。

---

## 模型

> 为什么是一棵树、为什么派生优先、数值出处怎么定：设计取舍见 [DESIGN.md](./DESIGN.md)，本节只写机制。

```mermaid
flowchart LR
    seed[seed · 少量可编辑输入] --> build[buildCore · schema + derive + check]
    build --> tree[树 · DTCG 形态 · token / group / 模式值]
    tree --> css[CSS 变量]
    tree --> json[原生 JSON]
    tree --> dtcg[DTCG 交换格式 + manifest]
```

读法：A → B 表示 A 产出 B；`buildCore` 是唯一装配点，四类产物同一棵树的翻译。

- **seed 是唯一输入**：品牌色相与锚点 / 彩度系数 / 语义三色（色相 + 中点）/ 前景方向与端点 / 启用模式 / 圆角基座 / 字号基准 / 字体栈 / 光源方向与光色 / 受光边 alpha / 动效步长 / 墨块三档 alpha。3.4 起另有可选输入：`color.neutralTint`（中性轴 / 墨 / 线 / 面 / 阴影墨同源渗色，缺省真中性）与 `color.locks`（锁定 `tone.primary.solid.fill` / `tone.primary.solid.foreground` / `ink.primary`，原样输出、偏差只警告）；两者缺省不启用，值面不变。
- **面阶与色轴不进 seed**：画布 / 平台面两级由极点阶梯派生（级比 1.125），五角色轴 10 档由派生函数生成（`color.axis`）；文字墨 / 线 = 中性轴上实色（WCAG 目标 ceiling 反解，target / gate 分列）。
- **树只有两种节点**：`token`（`$type` / `$value`）与 `group`；组只做分隔，不承载语义。
- **类别不是包**：`skeleton` / `color` / `light` / `motion` 是同一棵树里的类别，可按类别整块裁剪。
- **光影五槽**：`highlight.key` / `highlight.ambient` / `shade.key` / `shadow` / `occlusion`；静态 tokens 只表达 `convex`，`flat` / `concave` 走 `solveLight`。
- **模式是作用域**：颜色与 `highlight.key` / `shade.key` 的值是 `{ light, dark }`；写进 CSS 时变成一条 `light-dark(浅, 深)`（单浅色 / 单深色项目折叠为单值）。颜色默认 `oklch()`，旧基线用 `colorFormat: 'hex'` 编译同一份值。
- **语义不在树里**：`gap.*` / `type.*` / `border.*` 只写路径，归可选的语义表。
- **实心面前景独立**：每个色族有 `tone.{族}.solid.foreground`；`ink` 只用于中性面，彩色实心面必须用 `foreground`。

---

## 在 Web 里消费

```js
import '@ultime/core/tokens.css'
```

```css
padding: var(--space-6);
font-size: var(--fs-4);
line-height: var(--lh-3);
border-radius: var(--radius-5);

background: var(--color-surface-raised-alpha);
color: var(--color-ink-primary);
border-color: var(--color-line-control);

box-shadow: var(--shadow-2);
transition: opacity var(--motion-duration-2) var(--motion-easing-standard);

/* 实心填充：文字必须用该族的 foreground */
background: var(--color-tone-primary-solid-fill);
color: var(--color-tone-primary-solid-foreground);

/* 状态 = 材料 + 统一 alpha；官方四态按同侧统一（浅色黑墨 / 深色白墨） */
.state-hover::after {
  background: var(--color-state-hover);
}

/* 深浅混合的底：按底选墨，与文字同一规则 */
```

```js
import { deriveState } from '@ultime/core/tools'

const { ink, alpha, solid, mix } = deriveState('#707070', 'hover')
// 深底 → 白墨；mix === 'color-mix(in oklab, #FFFFFF 6.5%, transparent)'
```

`deriveState(base, step)` 返回 `{ ink, alpha, solid, mix }`：底的实际 CIE L* ≥ 50 用黑墨、否则白墨；四档 alpha 统一为 disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%。

需要把某个中性实色墨换成同一中性面上的等价 alpha 墨时，用 `solveAlphaInk(ink, face)`：

```js
import { solveAlphaInk } from '@ultime/core'

const { ink, alpha, reading, contrast } = solveAlphaInk('#4F4F4F', '#EEEEEE')
// ink = '#000000'；composite(ink, alpha, face) 的读数 = reading = '#4F4F4F'
```

它只是已知「墨 + 面」的计算 helper：只保证在这个面上合成读数等于传入的实色墨（从而对比度一致）；换面要重算。它不产 token、不进语义表，也不替代按色族反解的 `tone.*.solid.foreground`。彩色背景不能用这个 helper。

颜色模式由 `color-scheme` 解析：缺省跟随系统，显式选择只改语境。

```html
<html data-color-mode="dark">
```

- 颜色读无后缀变量；`light-dark(浅, 深)` 按当前 `color-scheme` 解析，组件不写模式选择器。
- `data-color-mode` 只表达用户意图（`light` / `dark` / 缺省 auto），不重指 token。
- JS 读自定义属性拿到 `light-dark(...)` 原文；canvas / 图表 / 导出这类需要具体值的场景要自行解析。
- 长度类是 `rem`，字距是 `em`，光影是 `px`，行高无单位。
- `prefers-reduced-motion: reduce` 下时长与延迟归零，循环不归零；循环由组件显式停。

## 官方应用层 patterns（3.3）

3.3 起，发行包内另带可选的 `patterns` 静态 CSS 应用层。它消费 Core token 与官方字体栈配方，不进入内核树、`tokens.*`、`kernel.json` 或语义表；不引入就不生效。

```css
@import "@ultime/core/tokens.css";
@import "@ultime/core/patterns/core.css";
@import "@ultime/core/patterns/layout.css";
@import "@ultime/core/patterns/surface.css";
@import "@ultime/core/patterns/content.css";
@import "@ultime/core/patterns/native-text.css";
@import "@ultime/core/patterns/radius.css";
```

- 六个显式出口为 `@ultime/core/patterns/{core,layout,surface,content,native-text,radius}.css`，不互相 import；`core.css` 提供官方字体与布局变量，是其它层的变量前置，`radius.css` 可单独引入。
- 官方字体栈由 patterns 持有字面默认值，v1 为 `system-ui, "PingFang SC", sans-serif` / `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`；改 `--font-family` / `--font-mono` 不会自动改 patterns，覆盖 `--pattern-font*`。
- `native-text.css` 显式引入后作用于整页匹配标签，全部选择器为 `:where(...)` 零特异性；需要局部作用时由消费方限定样式表或作用域。
- 使用选择裁剪（`selectBuild`）时保留 `skeleton` 的 `space` / `radius` / `fs` / `lh` / `ls`、`color` 与 `light.shadow`；patterns 不加入 selection / derivation，裁剪后缺失的变量不作保证。

完整接口与产品边界见 [README](./README.md)。

---

## 出口

| 入口 | 提供 |
|---|---|
| `@ultime/core` | `buildCore` / `buildManifest` / `bakeLight` / `solveLight` / `planGradient` / `solveInk` / `solveLine` / `solveAlphaInk` / `neutralAxisPath` / `deriveNeutralAxis` / `deriveState` / `STATE_ALPHA` / `STATE_INK` / 树工具 / 合同 / 版本 |
| `@ultime/core/exporters` | `treeToCss` / `treeToJson` / `treeToDtcg`；只读树 |
| `@ultime/core/tools` | 统一管线 `resolveThemeConfig` / `exportTheme` / `exportThemeArtifacts`；构建计划 `planProject`；产物出口 `exportTokens` / `emitTokens`；选择 / 派生 `selectBuild` / `selectTree` / `deriveTree`；默认值；配置校验；语义表模板 / `exportSemantics` / `semanticsToCss` |
| `@ultime/core/studio` | 无头配置器定义：字段 / 预设 / 校验映射 / 预览 / 导出；选择 / 派生 API 由 tools 提供并 re-export；渐变判断：`planGradient` |
| `@ultime/core/seed` | seed 类型 / 默认值 / 深合并 / JSONC / 指纹 |
| `@ultime/core/checks` | `tokensRule`（字号 / 表面 / 阴影消费档位）、`contrastTargetsRule`（目标与门槛）、`lineRolesRule`（结构线不承担控件识别）、`stateOverlayRule`（叠墨边界报告）；交给独立运行器执行 |
| `@ultime/core/patterns/*.css` | 可选官方应用层：六个静态 CSS 文件（不新增 token；见上文） |
| `@ultime/core/utils` | 连续曲率 / 几何 / 采样：`squirclePath` / `squirclePathData` / `cornerGeometry`（旧「中央弧 + ramp」）；`curvatureSpan` / `curvaturePath` / `curvatureArc` / `curvatureCorner` / `curvatureRectPath`（`κ` / `κ′` 剖面）；`superellipsePath` / `superellipseCorner` / `superellipseRectPath`（指数 `n`）；共享 `samplePath` / `pathLength` / `pathBounds` / `pathToString`；纯函数，不进内核树 |
| `@ultime/core/motion` | 动效契约与纯函数：`MOTION_STATES` / `MOTION_PHASES` / `MOTION_EVENTS` / `phasesFor` / `revealRadius`；零 DOM / IO / Node |

> `@ultime/core/checks` 只导出规则对象，不内置运行器；用法见 [CHECKS.md](./CHECKS.md)。
> `@ultime/core/utils` 只做设计计算；示例：
>
> ```js
> import { curvatureCorner, squirclePath, superellipsePath } from '@ultime/core/utils'
> const d = squirclePath({ width: 375, height: 812, radius: 52, smoothing: 0.6 })
> const corner = curvatureCorner({ radius: 16, inset: 0.03, preset: 'G3' })
> const box = superellipsePath({ width: 200, height: 120, exponent: 4 })
> ```

`planGradient({ from, to, length?, bitDepth?, rules? })` 只做判断：建议插值空间、是否需要中间色标、阶梯纹风险、对比度采样点；经验阈值集中在 `GRADIENT_RULES`，可整体覆盖。它不产 token、不拼 CSS。

产物编排（选出口、定目录、排序）走工具层，不写盘：

```js
import { exportTokens } from '@ultime/core/tools'

const files = exportTokens({
  seed: { color: { primaryHue: 250 } },
  platforms: ['css', 'json'],
  output: 'src/styles/tokens',
})
```

已有 `CoreResult` 时用 `emitTokens`：派生、选择与诊断由上游完成后传入，它只按平台编排产物；传 `includeManifest: false` 可跳过 `kernel.json`，用于配置器的定制导出。

按类别裁剪 CSS：

```js
treeToCss(result, { include: ['color', 'motion'] })
```

---

## CLI

`ultime-core` 由本包提供（`bin/ultime.js`）；参数 / help / 退出码设施来自 `@ultime/cli`，命令与规则都在 core。

```bash
ultime-core init             # 写一份 ultime.config.json
ultime-core build            # 读配置 + seed → tokens.* / kernel.json
ultime-core build --check    # 只比对，不写盘
ultime-core inspect          # 只读检查：产物 / 平台 / 类别 / 合同 / 颜色 / 诊断
ultime-core contrast --json  # 墨档对比行（与 kernel 审计同源）
ultime-core schema --json    # seed 字段 / 出口 / 语义表
```

配置模型为 `tokens.seed / platforms / output / semantics / colorFormat / css`，可选 `selection` / `derivation`。
`tokens.css.reducedMotion` 是 CSS 出口的减动效块开关（缺省 `true` 保留）。
`semantics` 是可选产物：只有配置了才生成 `semantics.json` / `semantics.css`，它不进树，也不进 `kernel.json`。

参数由 `@ultime/cli` 的命令级 schema 校验：未知参数、布尔参数带值与带值参数缺值会以用法错误退出（2）。

CLI、库 API 与 `core/studio` 都走 `tools/pipeline`：默认配置与自定义配置同一条出口。

仓库内开发也可用 `pnpm ultime`（等价于 `vpx src/cli/index.ts`）。

---

## 产物

| 文件 | 性质 | 说明 |
|---|---|---|
| `tokens.css` | 生成物 | 全量原料：几何 / 排版 / 颜色 / 光影 / 动效；含 reduce 覆盖 |
| `tokens.json` | 生成物 | 树形快照，值与 CSS 同源；模式值输出 `{ light, dark }` |
| `tokens.dtcg.json` | 生成物 | DTCG 2025.10 交换格式；真正嵌套 group，模式值是 `light` / `dark` 两个 token |
| `kernel.json` | 生成物 | manifest：契约版本、seed 与指纹、计数、允许档位 `tiers`、合同摘要、颜色报告 |
| `dist/*.js` | 构建物 | 库出口：`.` / `./exporters` / `./tools` / `./studio` / `./seed` / `./checks` / `./utils` |

> 产物随仓库入库，用于 diff 与离线消费；**禁止手改**，改 seed 后重跑构建。
> `pre-commit` 会重算产物并逐字节比对，拦下「新源码带旧产物」的提交。
> `dist/*.js` 默认压缩；注释与设计说明留在源码、本文件与 `DESIGN.md`，不随产物发布。`dist/*.d.ts` 不压缩。

---

## 目录

```text
@ultime/core/
├── bin/ultime.js               CLI 薄入口（ultime-core → dist/cli.js）
├── src/
│   ├── cli/                    命令：init / build / inspect / schema + 配置读写
│   ├── seed.ts                seed 类型 / 默认值 / 深合并 / JSONC / 指纹
│   ├── tree.ts                token / group / 模式值 / 遍历 / 合成
│   ├── build.ts               seed → 派生 → 一棵树 → 合同 → manifest
│   ├── contracts.ts           几何 / 动效 / 树结构 / 颜色报告
│   ├── version.ts             schemaVersion
│   ├── model/
│   │   ├── skeleton.ts        space / size / radius / fs / lh / ls / font
│   │   ├── color/             颜色数学 + 中性灰 + 画布 / 面阶 / 墨 / 线 / 色族矩阵
│   │   ├── light.ts           shadow / occlusion / highlight / shade
│   │   └── motion.ts          duration / loop / delay / easing
│   ├── exporters/             CSS / JSON / DTCG（只读树）
│   ├── studio/                配置器定义：字段 / 预设 / 校验映射 / 预览 / 导出编排
│   └── tools/                 统一管线 / 构建计划 / 选择与派生 / 项目配置 / 语义表模板
├── scripts/
│   ├── build.ts               唯一构建入口（`--check` 只校验）
│   └── check-model.ts         内核守卫（零依赖 / 方向 / 类别隔离 / 无载体语法）
├── tests/                     回归基线
├── theme.example.json         示例 seed（可改输入）
└── tokens.* / kernel.json     ⚠️ 生成物
```

---
