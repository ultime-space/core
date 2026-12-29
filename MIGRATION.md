# 迁移指南

> 定位：跨版本的破坏性变更与操作清单，按版本倒序；1.0 起不提供旧版桥接。
> 适用版本：`@ultime/core` 2.0.x → 3.0

## 3.3.x → 3.4：CSS 输出微调（非破坏）

- `tokens.css` 不再输出 3 条值为 token 路径的无效声明（`--color-surface-raised-base` / `float-base` / `inset-base`）；JSON / DTCG 保留。下游如依赖「跳过这 3 行」的过滤逻辑可以删除。
- 单浅色 / 单深色项目（`color.modes` 只启用一侧）的 `tokens.css` 折叠为单值：单值 `color-scheme`、无 `light-dark()` 与模式切换块；双模式输出不变。
- `SCHEMA_VERSION` 9.0.0 → 10.0.0（seed 新增可选字段 `color.locks` / `color.neutralTint`）；缺省输入的值面不变。

> 关系：变更摘要见 [CHANGELOG](./CHANGELOG.md)，架构与出口见 [README](./README.md)，机检规则见 [CHECKS](./CHECKS.md)。

## 一、2.0.x → 3.0：颜色模型级重建

### 1.1 升级前确认

- 3.0 同时改变 seed 形状、token 树与产物写法；`schemaVersion` 从 `7.0.0` 升到 `8.0.0`，按 manifest 判断兼容性的下游需要同步改读取逻辑。
- 先按当前版本构建一次，保存 `kernel.json`、token 计数与合同摘要，作为升级后的对照。
- 本次没有双轨命名或兼容层；旧 seed 键会在构建期直接报错。

### 1.2 破坏性变化

| 2.0.x | 3.0 | 处理 |
|---|---|---|
| `schemaVersion: 7.0.0` | `8.0.0` | 按新结构读取 manifest，不再沿用旧字段兼容分支 |
| `color.neutral`（中性配方 / 温度 / 偏色） | 移除；官方中性轴不带偏色 | 需要偏色轴时在下游调用 `deriveNeutralAxis(tint)` 或对产物用 `color-mix` |
| `color.solidTarget`、`accent.pull / identityBudget / stateSteps` | 移除 | 从 seed 删除；填充目标按角色固定，状态走统一叠墨 |
| `color.surface.canvasLight / canvasDark / canvasSymmetry / faceContrast / tintLight / tintDark / themeMix`、`alpha.*.card / float / sunken` | 移除，写入即报错 | 面阶由极点阶梯派生，seed 只保留墨块三档 alpha 与 `scrimAlpha` |
| `color.surface.raised / float / inset` 单色值 | `alpha` / `solid` / `base` 三件 | 消费点改绑 `.alpha`（默认载体）或 `.solid`（实色读数）；`.base` 是声明底引用，不进档位名单 |
| — | 新增 `color.surface.paper` | 需要内容层纸面的消费点改用新路径 |
| `color.line.1 / 2 / 3` | `color.line.structure / control / strong` | 全局搜索旧名与对应 CSS 变量，按用途改绑；语义表 `border.*` 同步 |
| `ink.*` / `line.*` 的 alpha 配方 | 中性轴上不透明实色 | 旧消费点确认拿到实色；需要半透明墨时自行换算 |
| `tone.<族>` 的状态子档 | `solid { fill, foreground }` / `soft { fill, ink }` / `bare { ink, line }` | 状态改用 `state.*`；彩色实心面文字改用 `solid.foreground`；柔和底边界改用 `soft.ink.base` 或 `color.line.control` |
| `state-target` 合同 | 移除，报告新增 `state-overlay` 行 | 叠墨不承诺对比度；最坏态只报告，不阻断 |
| — | 新增 `color.axis` 五角色各 10 档 | 需要色板时取轴档；不要把轴档当面阶或语义角色 |
| `ColorValue` 的 sRGB 分量 | OKLCH 规范值 `{ colorSpace, l, c, h, alpha, hex }` | DTCG 按 OKLCH 字段读取；需要 sRGB 时用 `hex`。CSS 默认 `oklch()`，旧写法传 `colorFormat: 'hex'` |
| `INK_TARGETS` / `LINE_TARGETS` 数值 | `{ target, gate }` | 设计目标与最低门槛分列；报告移除 `apca` 字段 |
| seed 色相按 HSL 理解 | OKLCH hue；默认品牌 265，语义 29 / 74 / 142 | 语义项改 `{ hue, mid?, chromaFactor? }`（数字简写仍可用）；色相值按 OKLCH 重写 |
| — | 新增派生与检查导出 | `solveInk` / `solveLine` / `neutralAxisPath` / `deriveNeutralAxis` / `deriveState` / `STATE_ALPHA` / `STATE_INK`，以及三条检查规则 |

其他变化：面阶改由极点阶梯派生（画布 / 平台面两级，级比 1.125，浅端 `#FBFBFB`、深端 `#0B0B0B`，纸面独立）；`accent.chromaFloor` 作为品牌与语义族彩度下限参与派生；官方面与墨不带偏色。

### 1.3 操作清单

1. 升级依赖并更新 lockfile，先跑一次构建，按报错列出项目里用到的退役键。
2. 清理 seed：删除 `color.neutral`、`solidTarget`、已退役的 `accent` 字段与全部面层旧键；只保留墨块三档 alpha 与 `scrimAlpha`。
3. 色相按 OKLCH 重写；语义族需要自定义切换中点或彩度时写 `{ hue, mid, chromaFactor }`，只给色相时可保留数字简写。
4. 面消费点全局搜索 `color.surface.raised / float / inset` 及对应 CSS 变量，按用途改绑 `.alpha` 或 `.solid`；需要纸面时改用 `color.surface.paper`。
5. 描边全局搜索 `color.line.1 / --color-line-1`（及 2 / 3），按用途改绑 `structure / control / strong`，语义表 `border.*` 同步。
6. 读 `ink.*` / `line.*` 的点确认拿到不透明实色；需要半透明墨的项目用 `solveInk` 自行换算。
7. `tone.*` 消费点按新矩阵改绑：状态改 `state.*` 叠墨，彩色实心面文字改 `solid.foreground`，柔和底边界改 `soft.ink.base` 或 `color.line.control`。
8. 偏色需求改到下游 `deriveNeutralAxis(tint)` 或产物 `color-mix`；官方中性轴不再接受 tint。
9. 消费 DTCG 的代码按 `colorSpace: 'oklch'` 与 `l/c/h` 读取；解析 `tokens.css` 颜色字面量的正则 / 颜色库按 `oklch()` 适配，旧基线可通过 `colorFormat: 'hex'` 导出。
10. 检查规则中，业务自定义产物使用 `contrastTargetsRule` 的 `profile: 'custom'`，避免破门槛阻断；控件边框不要用结构线，叠墨边界出 warn 时调整填充或登记例外。
11. 重跑构建更新 `tokens.*` 与 `kernel.json`，按新档位名单重跑机检与下游 `check` / `test`。

### 1.4 验收与排错

- `kernel.json` 的 `schemaVersion` 为 `8.0.0`，`build --check` 通过；旧键、旧描边名与旧面路径的全局搜索无残留。
- 写入退役键报错：按 1.2 表改 seed，不要保留旧字段兜底。
- 对比度报告出现 `warn` / `deviation`：先区分 `target`（设计目标）与 `floor`（门槛）；业务自定义产物用 `profile: 'custom'`。
- 状态叠墨出现 `state-overlay` warn：属报告级边界，按实际填充调整或登记例外，不通过改 contract 掩盖。

## 二、1.0.x → 2.0：深浅模式与语义色收敛

**机制变化**

- CSS 出口由 `-light` / `-dark` 值位 + `[data-theme="dark"]` 重指块，改为 `light-dark(浅, 深)` + `color-scheme`；根 `color-scheme: light dark` 跟随系统，显式选择写 `data-color-mode`，不重指 token。
- 深色写法从 `<html data-theme="dark">` 改为 `<html data-color-mode="dark">`；auto 状态不写属性。
- 组件不写模式选择器；局部反色声明 `color-scheme: dark`，内部仍消费同一套 token。
- JS 读 `--color-*` 得到 `light-dark(...)` 原文；canvas / 图表 / 导出这类需要具体值的场景须自行解析。
- 非 Web 出口按平台能力映射为双值变量；不支持 `light-dark()` 的目标要么提高基线，要么整个 Web 出口退回值位；双份声明兜底归上层。
- 默认 seed 不再产出 `info` 语义色族：`--color-tone-info-*` 共 34 个 token 与对应的 12 条对比度合同消失，语义色只剩 danger / warning / success 三族。语义色族本身是开放扩展，需要 info 的项目自行声明。

**操作清单**

1. 更新 `@ultime/core` 到 `2.0.x`，重新安装并更新 lockfile。
2. 全局搜索 `--color-*-light` / `--color-*-dark`（含 `highlight-key` / `shade-key`）的读取点：改为读无后缀变量。
3. 全局搜索 `data-theme="dark"`：改为 `data-color-mode="dark"`；需要「跟随系统」时不写属性。
4. 需要具体色值的脚本（canvas、图表、导出、内联 SVG）：自己解析 `light-dark(浅, 深)`，不假定 `getPropertyValue` 返回颜色。
5. 局部反色容器（深色卡片 / hero / 设计稿 stage）：声明 `color-scheme`，不要重指 token。
6. 处理 info：需要保留就在 seed 的 `color.semantics` 里加回 `"info": 210` 并重建；不需要则清理 `--color-tone-info-*` 的引用点，信息类提示改用 `primary` 或自定义语义族。
7. 重跑构建更新 `tokens.css` 等产物；跑下游 `check` / `test`，确认没有残留值位读取与 info 引用。

## 三、0.11.x → 1.0

### 2.1 升级前确认

- 0.11.x 可以继续使用；升级到 1.0 是一次性替换，不保留双轨命名或双轨入口。
- 先确认谁在读 core 的产物：`kernel.json`、`tokens.css` / `tokens.json` / `tokens.dtcg.json`、语义表、seed JSON。
- 记录当前 `schemaVersion`、`seedHash` 与合同摘要；升级后用新产物对比差异。

### 2.2 破坏性变更

| 0.11.x | 1.0 | 处理 |
|---|---|---|
| `kernel.json.engineVersion` | 删除 | 派生实现由 `@ultime/core` 包版本表达；删除读取、日志与 UI 展示 |
| `surface.overlay` 原料 / `color.surface.overlay` | `surface.float` / `color.surface.float` | seed、CSS 变量、`kernel.json` 引用全部改名；语义角色 `overlay` 保留并映射到 `color.surface.float` |
| seed `faceContrast.overlay` / `alpha.*.overlay` | `faceContrast.float` / `alpha.*.float` | 旧键在 1.0 构建时报错，按新键重写 seed |
| `light.azimuthAngle` + `light.altitudeAngle` | `light.angle`（单角度） | 只保留一个角度；旧双角度键在构建时报错 |
| `canvasSymmetry` 数字 | `{ light, dark }` 一对 | 配置器改为浅 / 深两个滑块；旧数字写 `{ "light": n, "dark": n }` |
| `schemaVersion` 6.0.0 | 7.0.0 | 结构破坏；按 7.0.0 的字段读取 |
| 无 `tiers` | `kernel.json.tiers` | 需要机检时读 `tiers`；不要手写第二份档位名单 |
| 语义表只出 JSON | `semantics.css` + `semantics.json` | 默认同时产出；CSS 只引用原料变量 |

### 2.3 操作清单

1. 更新 `@ultime/core` 到 `1.0.x`，重新安装并更新 lockfile。
2. 改 seed：`faceContrast.overlay` → `float`，`alpha.*.overlay` → `float`；`light.azimuthAngle` / `altitudeAngle` → `light.angle`；`canvasSymmetry` 数字 → `{ light, dark }`（两端同值就写两遍）。
3. 全局搜索并替换：`surface.overlay`、`surface-overlay`、`--color-surface-overlay`、`engineVersion`、`azimuthAngle`、`altitudeAngle`。
4. 重跑构建，更新 `tokens.css` / `tokens.json` / `tokens.dtcg.json` / `kernel.json` / 语义表；不要手改产物。
5. 消费 `kernel.json` 时：按 `schemaVersion: "7.0.0"` 读取，删除 `engineVersion` 分支，按需读 `tiers`。
6. 消费语义表时：改为读取 `semantics.css` / `semantics.json`；语义角色映射到新的原料名。
7. 跑下游的 `check` / `test`；需要机检 token 消费时，用本包的 `tokensRule` 配合独立检查器 0.5.0+。

### 2.4 边界与归属

- 0.x 兼容层归迁移方：需要旧行为时按 0.11.2 保留；1.0 只提供新入口与单一默认值。
- 默认值与档位名单只有一份，随 1.0 重建。
- 旧 `kernel.json` 不回填；需要旧结果时使用 0.11.2。

### 2.5 回退

1.0 是破坏性升级。回退需要恢复 0.11.x 的依赖、lockfile 与产物，并按旧 seed 重建；`kernel.json` 的 `schemaVersion` 会回到 6.0.0。
