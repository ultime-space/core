# 迁移指南

> 定位：跨版本的破坏性变更与操作清单，按版本倒序；1.0 起不提供旧版桥接。
> 适用版本：`@ultime/core` 2.0.x
> 关系：变更摘要见 [CHANGELOG](./CHANGELOG.md)，架构与出口见 [README](./README.md)，机检规则见 [CHECKS](./CHECKS.md)（运行器为 [`@ultime/checks`](https://www.npmjs.com/package/@ultime/checks)）。

## 一、2.0.x → 3.0：面阶模型级重建（进行中）

> 3.0.0 按六步计划逐步落地（面阶 → 色轴 → 解算 → 色族与状态 → 检查 → 发版）；本节随导出面变动同步更新，发版前收口。

### 已落（WCAG-only / 官方无 tint / 状态材料化）

**机制变化**

- 对比度只保留 WCAG 2.x：`apca-w3` 与 `apcaLc` 删除；`INK_TARGETS` / `LINE_TARGETS` 改为 `{ target, gate }`，报告行不再有 `apca`。官方低于 target 记 warn、低于 gate 记 deviation；业务自定义产物低于 gate 只记 warn（`contrastTargetsRule` 的 `profile: 'custom'`）。
- 官方中性轴 / 面 / 墨不带 tint：`color.neutral` 退役，`deriveFaces()` / `neutralAxisPath()` / `deriveRoleAxes()` 不接受 tint。需要偏色轴时在下游调用 `deriveNeutralAxis({ tintHue, tintChroma })`（≤0.02），或在产物里用 `color-mix`。
- 状态拆成材料 + 统一 alpha：`state.ink.dark`（黑墨）/ `state.ink.light`（白墨）/ `state.amount.*`（disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%）+ 官方同侧四态；`deriveState(base, step)` 按底 L* 选墨并返回 `solid` / `mix`。
- `ColorValue` 以 OKLCH 为规范值（`colorSpace: 'oklch'` + `l/c/h/alpha/hex`）；DTCG 颜色输出 OKLCH 字段，CSS 默认 `oklch()`。

**操作清单（3.0 收口）**

1. 删除项目 seed 的 `color.neutral`；旧键会直接报错。偏色需求改到业务侧派生函数或 CSS `color-mix`。
2. 状态消费读取 `state.*` 四态，或改用 `deriveState(base, step)` 处理深浅混合底；不要再假设浅色模式全用黑墨、深色模式全用白墨在任意底上都成立。
3. 消费 DTCG 的代码按 `colorSpace: 'oklch'` 与 `l/c/h` 读取；需要 sRGB 时用 `hex` 字段或自行转换。
4. checks 的 `contrast-targets` 对业务自定义产物传 `profile: 'custom'`，避免破门槛阻断。

### 已落（出口与 tint）

**机制变化**

- CSS 颜色默认 `oklch()`；`hex` 作为旧基线编译目标（`treeToCss` / `emitTokens` 的 `colorFormat`）。同一份产物只写一种；舍入回读超差的色域边缘色自动回退 hex。`tokens.json` 仍是 hex / rgb 快照，DTCG 仍是 sRGB。
- 中性 tint 下沉到面：画布 / 平台面 / 浮层 / 凹陷随 `neutral.tintHue / tintChroma` 偏色，相对亮度与级比保持不变；带 tint 的面 alpha 载体退化为实色（alpha 1），纸面不参与 tint。

**操作清单（追加）**

1. 解析 `tokens.css` 颜色字面量的消费方（正则 / 颜色库）按 `oklch()` 适配；需要旧写法时传 `colorFormat: 'hex'` 重新导出。
2. tint 项目检查 `surface.*.alpha`：带 tint 时它是实色（alpha 1）；需要半透明面时把 tint 关掉或由项目自行合成。

### 已落（第 5 步 · 检查侧）

- `@ultime/core/checks` 新增三条规则（运行器为 @ultime/checks 0.5.0+；正例 / 反例夹具见 `tests/checks-3.0.test.ts`）：
  - `contrastTargetsRule`（`core/contrast-targets`）——「实测 ≥ 目标（ceiling）」：读 kernel.json 的 `color.report`，破门槛的行升为 error、低于感知目标但过门槛的行出 warn；
  - `lineRolesRule`（`core/line-roles`）——「结构线不得承担控件识别」：控件选择器（input / button / select / textarea / option / checkbox / radio / switch 与 `role=...`）把 `--color-line-structure` 用在 border / outline 上即 error；
  - `stateOverlayRule`（`core/state-overlay`）——「状态叠墨后最坏态配对前景不得破门槛」：低于配对门槛（品牌 / 中性 4.5、语义 3.0）出 warn（报告级，不阻断；亮品牌 / 太亮填充叠白墨的边界由此浮出）。
- `state-target` 合同随第 4 步移除（状态不承诺对比度）；亮品牌 / 太亮填充叠白墨的边界由 `state-overlay` 行与指南约束承担。

### 已落（第 4 步 · 色族、语义色与状态）

**机制变化**

- **色族矩阵重造**（color §4.4.2）：`tone.<族>` = `solid { fill, foreground }` / `soft { fill, ink }` / `bare { ink, line }`——状态单元全部移出族矩阵（状态 = 统一叠墨覆盖层，见下），`solid.ink` / `solid.line` / `soft.line` 与 `soft.fill` 的 hover / pressed / selected / disabled / dragged / drop-target 子档删除；彩色实心面用配对前景，柔和底不设边框档（需要时用柔和前景或中性控件线）。
- **实心填充按配对前景目标反解**：品牌 / 中性 4.5、语义 3.0（方向随模式，不随族翻转）；语义锚点 = 浅深切换中点 ±7 L*（danger 52 / warning 64 / success 62）；填充作为图元对画布 ≥3:1 随解算内建。seed `solidTarget` 与 `accent.pull` / `identityBudget` / `stateSteps` 退役（色相不随品牌偏移、状态统一叠墨）。
- **语义 seed 改 `{ hue, mid, chromaFactor? }`**：mid 为浅深切换中点（缺省 60），chromaFactor 为族色彩度系数（缺省与色轴同源 0.8）；数字简写仍可（只给色相）。
- **柔和底两件套**：`soft.fill` = 主色 15% 叠所在表面（平台面，实色合成）；柔和前景 = `soft.ink.base`（保色相 ≥75 Lc ceiling 反解）。hover 90/10 规则退役。
- **族墨三档**：90 / 75 / 60 Lc ceiling 反解、门槛 4.5——`bare.ink`（对中性最不利面）全档可达；`soft.ink` 的强档 90 在浅色 soft 底上物理不可达（APCA 上限 ~81），按轴端值尽力产出并在报告标注（门槛 4.5 复核为准）——已登记为规格发现，待语言层复核强档的声明底。
- **状态 = 统一叠墨**：固定 alpha 梯度（浅 8 / 12 / 10 / 4%、深 6 / 10 / 8 / 3%，hover / pressed / selected / disabled），浅黑墨深白墨；不承诺对比度，`state-target` 合同移除；报告新增 `state-overlay` 行（叠墨后配对前景，仅报告）；selected 身份由框内指示物承担；focus 跟 web 原生（core 不产焦点环 token）。

**操作清单（追加）**

11. `tone.*` 的消费点按新矩阵改绑：状态改用 `state.*` 叠墨覆盖层（不再读 `tone.*.*.fill.hover` 等子档）；彩色实心面文字改用 `tone.*.solid.foreground`；柔和底边界改用 `soft.ink.base` 或 `color.line.control`。
12. seed 清理：删除 `solidTarget` 与 `accent.pull` / `identityBudget` / `stateSteps`；语义族补 `mid`（缺省 60）。

### 已落（第 3 步 · 对比目标与解算）

**机制变化**

- `apca-w3`（0.1.9，内建 loBoWoffset）进 dependencies——感知目标（APCA Lc）的官方实现；这是 core 首个白名单第三方运行时依赖（`model/color/solve.ts`，模型守卫已按定案收窄放行）。
- **感知目标 + 双锁**：`INK_TARGETS` 改为 `{ lc, wcag, floor }`（主 90 Lc ∧ ≥7:1 / 次 75 ∧ ≥7:1 / 辅 60 / 禁用纯比值 2.0；门槛列 4.5 / 4.5 / 3.0 / 2.0），`LINE_TARGETS` 改为 `{ structure: 15, control: 30, strong: 45 }` Lc（强档另 ≥3:1）。
- **文字墨 / 线的规范值 = 中性轴上实色**：新增 `solveInk` / `solveLine` / `neutralAxisPath` / `apcaLc` 导出——沿轴路径按 8-bit 格 ceiling 反解（取不小于目标的第一格）；墨对最不利面（浅 = 画布 / 深 = 盖纸面浮层 `#383838`），线锚定平台面（浅 `#FBFBFB` / 深 `#191919`）；门槛另在实测极值面复核（浅最暗 = 凹陷，按实际面栈取）。树里 `ink.*` / `line.*` 由 alpha 配方改为轴上实色。
- **描边档位改名**：`color.line.1/2/3` → `color.line.structure / control / strong`；语义表 `border.*` 同步改指新路径。
- `faceContrast`（seed，第 2 步已删）、`SURFACE_TARGETS` 退役；`STATE_TARGETS` 降为叠墨梯度的初值参考（第 4 步起状态走固定 alpha 梯度）；`TONE_TARGETS` / `FOREGROUND_TARGET` 随第 4 步色族重造退役。
- 报告行带 APCA 读数（`apca` 字段）；分级口径：最不利面 = Lc ∧ 双锁 pass，复核面过门槛即 warn，破门槛才 deviation。

**操作清单（追加）**

9. 全局搜索 `color.line.1` / `--color-line-1`（及 2 / 3）：按用途改绑 `color.line.structure` / `control` / `strong`。
10. 读 `ink.*` / `line.*` 的消费点确认拿到的是不透明实色（不再有 alpha 配方）；需要半透明墨的项目用 `solveInk` 自行换算等价 alpha。

### 已落（第 2 步 · 色轴与派生函数）

**机制变化**

- 新增**色轴模型**（color §4.2.6）：core 只承载原色值（色相 / 锚点明度 / 彩度系数 / tint 偏色），每族 10 档由派生函数生成（角色轴按 CIE L\* 曲线 96 → 26，中性轴极点之间等 L\* 96 → 黑极 3；彩度 = 色域上限 × 系数 × 包络）。官方产物五轴全量预生成，写进 `tokens.json` / `tokens.dtcg.json` 的 `color.axis` 档位段（`accent` / `default` / `success` / `warning` / `danger`，档名 1 最浅 → 10 最深），生成物不手改。
- **seed 色相口径改为 OKLCH hue**：`primaryHue` 与 `semantics.*` 不再按 HSL 理解；语义三色改为定案整数色相（危险 29 / 警告 74 琥珀 / 成功 142），品牌默认从 222（HSL）改为 265（OKLCH，品牌色草案的解）。
- **中性偏色改 tint 参数**：`color.neutral` 只剩 `tintHue`（null = 真中性）+ `tintChroma`（上限 0.02，两侧同 hue，沿明度包络极点自动收）；旧中性配方 / 温度（`preset` / `temperature` / `hue` / `chroma` / `fromTheme` / `toneCurve`）退役。
- **旧档差模型整体退役**：`STEP_RATIOS`（functional / band-geo / band-geo-3）、`ladderCurve`、`canvasSymmetry` 与 12 档 tone 曲线灰阶不再存在；墨族 / 阴影墨的灰阶输入改由中性轴供值。
- **seed 面层字段退役**：`canvasLight` / `canvasDark` / `canvasSymmetry` / `faceContrast` / `tintLight` / `tintDark` / `themeMix` 与 `alpha.*` 的 `card` / `float` / `sunken` 档删除（面阶载体由极点阶梯派生）；seed 只保留墨块三档 alpha 与 `scrimAlpha`。退役键在构建期报错。
- 文字墨归颜色维度；typography 原料不含颜色（本次为声明性验收，骨架无改动）。

**操作清单（追加）**

5. seed 里的色相值全部换成 OKLCH hue；语义三色改 29 / 74 / 142，品牌色相按 OKLCH 重写（222 HSL ≈ 262 OKLCH，品牌草案定 265）。
6. `color.neutral` 改写为 `{ "tintHue": null, "tintChroma": 0 }`（或偏色取值）；删除 `preset` / `stepRatio` / `fromTheme` / 分模式温度。
7. 删除 `color.surface` 的画布 / tint / faceContrast / 面层 alpha 键；墨块三档保留。
8. 需要色板的项目从 `color.axis.<role>.<1..10>` 取档；不要把轴档当面阶或语义角色。

### 已落（第 1 步 · 面阶与表面栈）

**机制变化**

- 面阶解算改为**极点阶梯**（surface §7.1 定案）：画布 / 平台面两级、级比 1.125，极点余量取可用带一半（白 `#FBFBFB` / 黑 `#0B0B0B`）；浮层 = 声明底 × 级比（浅封顶平台面）、凹陷 = 声明底 ÷ 级比（深封底画布）、平面 = 声明底；纸面独立（浅 `#FFF` / 深 `#303030`），不进 chrome 阶梯。`faceContrast` 比值阶梯与 `SURFACE_TARGETS` 目标不再参与面阶解算（导出随第 3 步目标体系一起删除）。
- 面 = **合成读数（规范值）+ 两种载体**：默认 alpha 叠声明底（半透明保留），语义组合层可改绑实色读数（同一解算的实色形态，不是第二套值）。
- seed 的 `canvasLight` / `canvasDark` / `canvasSymmetry` / `tintLight` / `tintDark` / `themeMix` 与 `alpha.light/dark` 的 `card` / `float` / `sunken` 档不再参与解算（画布改由极点产出）；字段仍在 seed 里接受，退役批次随第 3 步确定。

**树形变化**

| 2.0.x | 3.0 | 处理 |
|---|---|---|
| `color.surface.raised` / `float` / `inset`（单 color token） | `color.surface.<面>.alpha` / `.solid` / `.base` 三件 | 消费点改绑 `.alpha`（默认）或 `.solid`（实色）；`.base` 是声明底引用，不进 tiers |
| `color.surface.canvas` | 不变（仍是不透明单值，值改由极点产出） | 无需改名，核对读数 |
| — | `color.surface.paper`（新增，浅 `#FFF` / 深 `#303030`） | 需要内容层纸面的消费点改用新路径 |
| 语义表 `surface.card → color.surface.raised` | `surface.card → color.surface.raised.alpha`；新增 `surface.paper` | 语义表默认绑定 alpha 载体；玻璃风格改绑 `.solid` 由项目语义表覆盖 |
| `kernel.json.tiers.surface` | 面路径变为 `.alpha` / `.solid` 子路径（`base` 引用不进 tiers） | 机检 allowlist 按 `kernel.json.tiers` 重新生成 |

**操作清单**

1. 全局搜索 `color.surface.raised` / `color.surface.float` / `color.surface.inset`（含 `--color-surface-raised` 等变量）：按用途改绑 `.alpha`（默认载体）或 `.solid`（实色读数）。
2. 需要纸面的消费点改用 `color.surface.paper`。
3. seed 里已无效的面阶字段（`faceContrast`、`alpha.*.card/float/sunken`、`canvasLight` / `canvasDark` / `canvasSymmetry` / `tint*` / `themeMix`）可先移除；3.0.0 收口时这些键将报错或删除。
4. 重跑构建更新产物；机检按新 `tiers` 重跑。

## 二、1.0.x → 2.0：深浅模式与语义色收敛

**机制变化**

- CSS 出口由 `-light` / `-dark` 值位 + `[data-theme="dark"]` 重指块，改为 `light-dark(浅, 深)` + `color-scheme`；根 `color-scheme: light dark` 跟随系统，显式选择写 `data-color-mode`，不重指 token。
- 深色写法从 `<html data-theme="dark">` 改为 `<html data-color-mode="dark">`；auto 状态不写属性。
- 组件不写模式选择器；局部反色声明 `color-scheme: dark`，内部仍消费同一套 token。
- JS 读 `--color-*` 得到 `light-dark(...)` 原文；canvas / 图表 / 导出这类需要具体值的场景须自行解析。
- 非 Web 出口按平台能力映射为双值变量；不支持 `light-dark()` 的目标要么提高基线，要么整个 Web 出口退回值位，不做双份声明兜底。
- 默认 seed 不再产出 `info` 语义色族：`--color-tone-info-*` 共 34 个 token 与对应的 12 条对比度合同消失，语义色只剩 danger / warning / success 三族。语义色族本身是开放扩展，需要 info 的项目自行声明。

**操作清单**

1. 更新 `@ultime/core` 到 `2.0.x`，重新安装并更新 lockfile。
2. 全局搜索 `--color-*-light` / `--color-*-dark`（含 `highlight-key` / `shade-key`）的读取点：改为读无后缀变量。
3. 全局搜索 `data-theme="dark"`：改为 `data-color-mode="dark"`；需要「跟随系统」时不写属性。
4. 需要具体色值的脚本（canvas、图表、导出、内联 SVG）：自己解析 `light-dark(浅, 深)`，不假定 `getPropertyValue` 返回颜色。
5. 局部反色容器（深色卡片 / hero / 设计稿 stage）：声明 `color-scheme`，不要重指 token。
6. 处理 info：需要保留就在 seed 的 `color.semantics` 里加回 `"info": 210` 并重建；不需要则清理 `--color-tone-info-*` 的引用点，信息类提示改用 `primary` 或自定义语义族。
7. 重跑构建更新 `tokens.css` 等产物；跑下游 `check` / `test`，确认没有残留值位读取与 info 引用。

## 二、0.11.x → 1.0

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
7. 跑下游的 `check` / `test`；需要机检 token 消费时，用 `@ultime/core/checks` 的 `tokensRule` + `@ultime/checks` 0.5.0+ 运行器。

### 2.4 不做什么

- 不提供 0.x 桥接版，不保留旧名 / 旧入口双轨。
- 不在 1.0 同时维护两份默认值或两份档位名单。
- 不回填旧 `kernel.json`；需要旧结果就留在 0.11.2。

### 2.5 回退

1.0 是破坏性升级。回退需要恢复 0.11.x 的依赖、lockfile 与产物，并按旧 seed 重建；`kernel.json` 的 `schemaVersion` 会回到 6.0.0。
