# @ultime/core · 可调用能力

> 定位：AI 可调用的入口、产物与错误语义。字段清单以 `ultime-core schema --json` 为准，本文件不手抄。
> 适用版本：3.4.x
> 同步基线：3.4.0（手写；导出面或 schema 变化时同批更新）

---

## 库入口

| 入口 | 提供 | 形态 |
|---|---|---|
| `@ultime/core` | `buildCore` / `buildManifest` / `bakeLight` / `solveLight` / `planGradient` / `sampleGradientContrast` / `solveInk` / `solveLine` / `solveAlphaInk` / `neutralAxisPath` / `deriveNeutralAxis` / `deriveState` / `STATE_ALPHA` / `STATE_INK` / 树工具 / 合同 / 版本 | 编译 JS；零第三方运行时依赖 |
| `@ultime/core/exporters` | `treeToCss` / `treeToJson` / `treeToDtcg` | 只读树 |
| `@ultime/core/tools` | 统一管线：`resolveThemeConfig` / `exportTheme` / `exportThemeArtifacts`；构建计划 `planProject`；产物出口 `exportTokens` / `emitTokens`；选择 / 派生 `selectBuild` / `selectTree` / `deriveTree`；默认值 `THEME_DEFAULTS`；配置校验 / 语义表模板 / `exportSemantics` / `semanticsToCss` | 无文件 IO |
| `@ultime/core/studio` | 无头配置器定义：字段 / 预设 / 校验 / 预览 / 导出；选择：`selectBuild` / `selectTree`；派生：`deriveTree`；渐变判断：`planGradient` | 依赖 `@ultime/studio` |
| `@ultime/core/seed` | seed 类型 / 默认值 / 深合并 / JSONC / 指纹 | 纯函数 |
| `@ultime/core/checks` | `tokensRule`（`core/tokens`：字号 / 表面 / 阴影消费档位）；`contrastTargetsRule`（`core/contrast-targets`：实测 ≥ WCAG 目标，`profile` 区分官方 / 自定义）；`lineRolesRule`（`core/line-roles`：结构线不承担控件识别）；`stateOverlayRule`（`core/state-overlay`：叠墨后配对前景破门槛出报告） | 规则对象；交给独立运行器执行，core 不内置运行器 |
| `@ultime/core` 的 `patterns/core.css` 等六个显式样式出口 | 可选官方应用层静态 CSS：文字角色 / 官方字体栈 / 修饰，布局、面、内容、原生文本与普通圆角；`core.css` 是其它层变量前置，`radius.css` 可单独用 | 静态 CSS，无 JS；依赖完整 Core token 输出 |
| `@ultime/core/utils` | 连续曲率 / 几何 / 采样：`squirclePath` / `squirclePathData` / `cornerGeometry`（旧「中央弧 + ramp」）；`curvatureSpan` / `curvaturePath` / `curvatureArc` / `curvatureCorner` / `curvatureRectPath`（`κ` / `κ′` 剖面，圆角是 `inset = 0` 的预设）；`superellipsePath` / `superellipseCorner` / `superellipseRectPath`（指数 `n`）；共享 `samplePath` / `pathLength` / `pathBounds` / `pathToString`；对比度导出面：`contrast` / `relLum` / `composite` / `lstar` / `CONTRAST` / `sampleGradientContrast`（与内核审计同一实现） | 纯函数；零 IO / DOM / Node；可在构建脚本与浏览器使用 |
| `@ultime/core/motion` | 动效契约与纯函数：`MOTION_STATES` / `MOTION_PHASES` / `MOTION_EVENTS` / `phasesFor` / `revealRadius` | 纯函数；零 IO / DOM / Node |

## 3.1 模型要点

- **面阶**：画布 / 平台面两级，级比 1.125、极点 `#FBFBFB` / `#0B0B0B`；浮层 = 声明底 × 级比（浅封顶平台面）、凹陷 = 声明底 ÷ 级比（深封底画布）；纸面独立。树里 `surface.raised` / `float` / `inset` 是 `alpha`（默认载体）+ `solid`（合成读数）+ `base`（声明底引用）三件。
- **色轴**：`color.axis.<accent|default|success|warning|danger>.<1..10>` 全量预生成；中性轴缺省无偏色，3.4 起 `seed.color.neutralTint` 可选渗色进入主链（轴 / 墨 / 线 / 面 / 阴影墨同源），独立入口 `deriveNeutralAxis({ tintHue, tintChroma })`（≤0.02）保留。
- **WCAG 解算**：文字墨 / 线 = 中性轴上实色（`solveInk` / `solveLine` ceiling 反解）；target 是设计目标、gate 是最低门槛；墨对最不利面（浅 = 画布 / 深 = 盖纸面浮层），线锚定平台面；描边三档 `line.structure / control / strong`。
- **色族矩阵**：`tone.<族> = solid { fill, foreground } / soft { fill, ink } / bare { ink, line }`；配对前景品牌 / 中性 4.5、语义 3.0；柔和底 = 主色 15% 叠平台面；状态 = 材料（`state.ink` / `state.amount`）+ 官方同侧四态（浅色黑墨 / 深色白墨），下游按底选墨用 `deriveState`（不进族矩阵，不承诺对比度）。
- **颜色审计**：`kernel.json.color.audit` 输出 summary / coverage / issues；`color.report` 行形状不变，`SCHEMA_VERSION` 为 10.0.0。CSS 出口 `colorFormat` 支持 `oklch` / `hex` / `rgb` / `hsl`；按 `modes` 输出，单模式折叠单值；JSON 保持 hex，DTCG 保持 OKLCH 分量。

## 派生入口

- `solveInk({ face, target: { target, gate? }, path, dir, verify?, bestEffort? })` → hex：沿轴取满足目标的第一格；`dir: 'dark'` 向黑极、`'light'` 向白极；`verify` 是复核面的门槛；无解默认报错，`bestEffort` 取轴端值。`solveLine` 同签名。
- `solveAlphaInk(ink, face)` → `{ ink, alpha, reading, face, contrast }`：给定中性实色墨与已知中性实色面，求同面等价的黑 / 白 alpha 载体；只做这一对「墨 + 面」的换算，不产 token、不进语义表，换面重算。
- `neutralAxisPath()` → `{ top, bottom, at(lstar) }`：`top` / `bottom` 是 CIE L* 域，`at` 返回轴上的 hex；官方产物取无偏色轴。
- `deriveNeutralAxis({ tintHue?, tintChroma? })` → 10 档 hex：仅供下游偏色轴使用；官方产物不传 tint。
- `deriveState(base, step)` → `{ ink, alpha, solid, mix }`：按底的实际 CIE L* ≥ 50 选黑墨、否则白墨；alpha 为 disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%。官方同侧四态直接读 `state.*`。

## 统一出口

`resolveThemeConfig(input)` 合并默认值并返回 `{ config, diagnostics }`；`exportTheme(config)` 一次派生，返回 `{ build, selected?, artifacts, diagnostics }`。
CLI、库 API 与 `core/studio` 都走这条路径；`planProject` 只作为引擎执行器，调用方不再直接调它。默认配置与自定义配置没有分支。
`exportTokens` 从 seed 直接编排产物；`emitTokens(result, options)` 接收已构建的 `CoreResult`，不重新派生或诊断，`includeManifest: false` 时不生成 `kernel.json`。

## 渐变规划

`planGradient({ from, to, length?, bitDepth?, rules? })` 给两端色，返回判断而不是样式：建议插值空间（`srgb` / `oklch`）、是否需要中间色标、阶梯纹风险（`low` / `medium` / `high`）、对比度采样方式（端点或整段），以及可直接展示的 `notes`。

- 判据：色相距离决定中段是否穿过低彩度中心；端点色差与过渡长度决定台阶可见度。
- 阈值是经验起点，集中在 `GRADIENT_RULES`；用 `rules` 整体覆盖，不要在各处散落数字。
- 不产 token、不拼 CSS；具体渐变声明由消费侧按返回建议拼装。

## 选择与派生

`selectBuild(build, selection, derivation)` 在已有 `ProjectBuild` 上过滤类别 / 档位并应用参数化派生，产出定制 tokens；不重新派生，产物不含 `kernel.json`。
`selectTree(tree, selection)` 是纯过滤入口；`deriveTree(build, derivation)` 是纯派生入口。

- 类别：`skeleton` / `color` / `light` / `motion`；档位枚举与用法见 [`USAGE`](./USAGE.md) §统一出口 / 选择与定制产物。
- 派生只调用 core 引擎函数：目前支持 `light.form`（`flat` / `convex` / `concave`），按 `solveLight` 重算 `highlight` / `shade`，不支持用户 recipe。
- 未知类别 / 档位、缺失档位、空选择 → `error` 诊断；配置了 `semantics` → `warn`，选择导出不生成 `semantics.json`。
- 配置器把 `selection` / `derivation` 放在配置根上，可序列化保存；CLI、库 API 与 studio 都能读。

## CLI

| 命令 | 输入 | 输出 | 退出码 |
|---|---|---|---|
| `ultime-core init` | 可选 `--force` | `ultime.config.json` | 0 / 1 |
| `ultime-core build` | 配置 + seed | `tokens.*` + `kernel.json` | 0 / 1 |
| `ultime-core build --check` | 同上 | 只比对，不写盘 | 0（一致）/ 1（不一致） |
| `ultime-core inspect` | 可选 `--json` | 产物 / 平台 / 类别 / 合同 / 颜色 / 诊断 | 0 / 1 |
| `ultime-core schema` | 可选 `--json` | seed 字段 / 出口 / 语义表 | 0 / 1 |

通用选项：`--config <path>`、`--cwd <dir>`、`-h / --help`。

参数由命令级 schema 校验：未知参数、布尔参数带值与带值参数缺值退出 2；命令执行失败退出 1。

## 配置形状

```jsonc
{
  "tokens": {
    "seed": "./design/seed.json",
    "platforms": ["css", "json", "dtcg"],
    "output": "src/styles/tokens",
    "colorFormat": "oklch",
    "semantics": { "template": "default" }
  },
  "selection": { "categories": ["skeleton"], "steps": { "space": [1, 2] } },
  "derivation": { "light": { "form": "flat" } }
}
```

`selection` / `derivation` 可选；省略即全量导出（含 `kernel.json`）。

字段全集与取值范围不在此维护：跑 `ultime-core schema --json`。

## 产物

| 文件 | 何时出现 |
|---|---|
| `tokens.css` / `tokens.json` / `tokens.dtcg.json` | 由 `platforms` 决定 |
| `kernel.json` | 恒出 |
| `semantics.json` | 配置了 `semantics` |

## 错误语义

- 配置字段未知、类型错误、平台未知：`validateConfig` 报错，CLI 退出 1；
- 语义表无效、阻断合同失败：`planProject` 给出 `error` 诊断，`build` 退出 1；
- 非阻断合同 / 颜色 `warn` / `deviation`：诊断输出但不阻断；
- 产物与源不一致：`build --check` 退出 1，不写盘。

## 反例

- 从 Markdown 抄 seed 字段：字段会随版本变，必须用 `ultime-core schema --json`。
- 把 `kernel.json` 的时间戳当版本依据：manifest 不含时间戳，结构版本看 `schemaVersion`，实现版本看 core 包版本。
- 给 core 配置加 `subset`：选择走 `selection`，不要另造裁剪字段。
