# Changelog

## 未发布（3.0.0 进行中）

模型级重建第 1–5 步（面阶 · 色轴 · 对比解算 · 色族与状态 · 检查侧）+ 收口（WCAG-only / 官方无 tint / 状态材料化 / OKLCH 规范值）；发版随六步计划收口。

### Breaking（3.0 收口）

- **对比度收敛为 WCAG-only**：删除 `apca-w3` 依赖与 `apcaLc` 导出；`INK_TARGETS` / `LINE_TARGETS` 改为 `{ target, gate }`（墨 7 / 4.5 / 3 / 2，线 1.16 / 1.45 / 3，族墨 7 / 4.5 / 3），报告行删除 `apca` 字段；`contrastTargetsRule` 增 `profile`（官方破门槛 error、自定义 warn）。
- **官方中性轴 / 面 / 墨不带 tint**：`DEFAULT_SEED` 删除 `color.neutral`，`deriveFaces()` / `neutralAxisPath()` / `deriveRoleAxes()` 不再接收 tint；保留 `deriveNeutralAxis(tint?)` 作为下游扩展，Studio 删除 tint 字段与预设。旧配置写 `color.neutral` 直接报错。
- **状态 = 材料 + 统一 alpha**：`state` 拆成 `ink`（黑 / 白墨）、`amount`（disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%）与官方同侧四态（浅色黑墨 / 深色白墨）；新增 `deriveState(base, step)` 按底 L* 选墨并输出 `solid` / `mix`。
- **`ColorValue` 以 OKLCH 为规范值**：`{ colorSpace: 'oklch', l, c, h, alpha, hex }`；CSS 用 `l/c/h` 输出 `oklch()`（回读超差回退 hex），DTCG 输出 OKLCH 字段，JSON 仍是 hex / rgb 快照。

### Added（第 5 步 · 检查侧）

- `@ultime/core/checks` 新增三条规则：`contrastTargetsRule`（实测 ≥ 目标，破门槛 error）、`lineRolesRule`（控件不得用结构线承担识别）、`stateOverlayRule`（叠墨后配对前景破门槛出报告，不阻断）。

### Fixed（3.0 正确性收口）

- 语义色相改为单一真源：`deriveRoleAxes` 从 `seed.color.semantics` 取色相，删掉 `SEMANTIC_HUES` 常量；改 seed 语义色相会同时更新色族与色轴。
- `color.accent.chromaFloor` 不再是死参数：作为品牌与语义族的彩度下限参与派生（默认 seed 下不改变产物）。
- 角色轴与语义实心面锚点按实际 CIE L* 定位（`toneForLstar`）：轴档与中点 ±7 的实测 CIE L* 误差从最多约 2.5 降到量化误差内。
- `solveFill` 对锚点做终值复核，锚点不可行时退回可行边界，不输出未复核的值。
- 清理 2.x 遗留的反解工具（HSL 明度反解 / alpha 反解 / 覆盖度等无引用函数）。

### Changed（3.0 出口与 tint）

- CSS 出口颜色默认 `oklch()`（`treeToCss` / `emitTokens` 的 `colorFormat`，默认 `oklch`）；旧基线用 `'hex'` 编译同一份值，同一份产物只写一种。舍入后回读超 1 个通道的色域边缘色自动回退 hex；JSON 仍为 hex / rgb 快照。
- 中性 tint 下沉到面：`deriveFaces(seed.neutral)` 先按对比度空间解无彩灰，再在 OKLCH 补 tint，保持相对亮度与级比；带 tint 的面 alpha 载体退化为实色（alpha 1），纸面不参与 tint。

### Breaking（第 4 步 · 色族、语义色与状态）

- 色族矩阵重造：`tone.<族>` = `solid { fill, foreground }` / `soft { fill, ink }` / `bare { ink, line }`；状态单元移出族矩阵，统一走 `state.*` 叠墨覆盖层。
- 实心填充按配对前景目标反解（品牌 / 中性 4.5、语义 3.0，方向随模式）；语义锚点 = 浅深切换中点 ±7 L*；seed `solidTarget`、`accent.pull / identityBudget / stateSteps` 退役。
- 语义 seed 改 `{ hue, mid, chromaFactor? }`；柔和底 = 主色 15% 叠平台面、柔和前景 ≥75 Lc；hover 90/10 规则退役。
- 状态 = 固定 alpha 梯度（浅 8/12/10/4%、深 6/10/8/3%），不承诺对比度；`state-target` 合同移除，报告新增 `state-overlay` 行；focus 跟 web 原生。

### Breaking（第 3 步 · 对比目标与解算）

- `apca-w3` 进 dependencies（感知目标官方实现，白名单放行）；新增 `solveInk` / `solveLine` / `neutralAxisPath` / `apcaLc` 导出：感知目标 ceiling 反解（8-bit 取格），双锁内建。
- `INK_TARGETS` / `LINE_TARGETS` 换形为感知目标（Lc + WCAG 双锁 + 复核门槛）；`SURFACE_TARGETS` 退役；`STATE_TARGETS` 降为叠墨梯度初值参考。
- `ink.*` / `line.*` 由 alpha 配方改为中性轴上实色；描边档位改名 `line.1/2/3` → `line.structure / control / strong`；语义表 `border.*` 同步。
- 墨的复核面取实际面栈的极值面（浅最暗 = 凹陷 #E1E1E1）；正文目标仍钉在画布，凹陷按门槛复核、warn 属预期（§4.3.2）。

### Breaking（第 2 步 · 色轴）

- 新增色轴模型：原色值 + 10 档派生函数（角色轴 CIE L\* 曲线、中性轴极点之间等 L\*、彩度 = 色域上限 × 系数 × 包络）；官方产物五轴全量预生成进 `color.axis` 档位段（`accent` / `default` / `success` / `warning` / `danger` × 1–10）。
- seed 色相口径改为 OKLCH hue；语义三色定案为 29 / 74 / 142（警告从纯橙改琥珀），品牌默认 265。
- 中性偏色改 tint 参数（`tintHue` + `tintChroma`，上限 0.02、两侧同 hue、极点自动收）；旧中性配方 / 温度 / 档差模型（`STEP_RATIOS`、`ladderCurve`、`canvasSymmetry`、12 档 tone 曲线）整体退役，墨族与阴影墨改由中性轴供值。
- seed 面层字段退役：`canvasLight` / `canvasDark` / `canvasSymmetry` / `faceContrast` / `tint*` / `themeMix` / `alpha.*.card|float|sunken`；退役键构建期报错。

### Breaking（第 1 步 · 面阶）

- 面阶解算改为极点阶梯：画布 / 平台面两级、级比 1.125、极点余量取可用带一半（白 `#FBFBFB` / 黑 `#0B0B0B`）；浮层 = 声明底 × 级比（浅封顶平台面）、凹陷 = 声明底 ÷ 级比（深封底画布）；纸面独立（浅 `#FFF` / 深 `#303030`）。`faceContrast` / `SURFACE_TARGETS` 不再参与面阶解算（导出随第 3 步目标体系退役）。
- `color.surface.raised` / `float` / `inset` 从单 color token 变为 `alpha`（默认载体）+ `solid`（实色读数）+ `base`（声明底引用）三件；面 = 合成读数（规范值）+ 双载体，实色是同一解算的实色形态，不是第二套值。
- 新增 `color.surface.paper`（浅 `#FFF` / 深 `#303030`）；语义表 `surface.card` / `surface.overlay` 默认绑定 `.alpha`，新增 `surface.paper`。
- seed 的 `canvasLight` / `canvasDark` / `canvasSymmetry` / `tint*` / `themeMix` 与 `alpha.*` 的面层档不再参与解算（画布改由极点产出）；字段暂仍接受，退役批次随第 3 步确定。

### Changed

- 墨 / 线 / 状态的声明底换成新面读数，反解 alpha 与 tone 控件面读数随之更新（求解机制未动，随第 3 / 4 步重构）。

## 2.0.0 - 2026-11-28

破坏性升级：CSS 出口改为 `light-dark()`，默认 seed 移除 `info` 语义色族。两处都是消费侧可见的断裂，走 major。

### Breaking

- CSS 出口从 `-light` / `-dark` 值位 + `[data-theme="dark"]` 重指块，改为 `light-dark(浅, 深)` 一条 + `color-scheme` 开关；`data-color-mode` 只表达用户意图，不重指 token。
- 深色写法改为 `<html data-color-mode="dark">`；auto 不写属性，根 `color-scheme: light dark` 跟随系统。
- 默认 seed 移除 `info` 语义色族：`color.semantics.info`、34 个 `--color-tone-info-*` token 与 `kernel.json` 中 related 的 12 条对比度合同一并消失；语义色由四族（danger / warning / success / info）收敛为三族。需要保留 info 的项目在 seed 里自行声明 `"info": 210`，语义色族本就开放扩展。
- 光影模式值只在颜色分量成对；深浅阴影几何不同会在构建期报错。

### Added

- 新增 `@ultime/core/motion` 出口：契约常量 `MOTION_ATTRS` / `MOTION_STATES` / `MOTION_PHASES` / `MOTION_DIRECTIONS` / `MOTION_EVENTS`，纯函数 `targetState` / `phasesFor` / `phaseDirection` / `equivalentVisual` / `revealRadius` / `interruptDecision` / `isStale`，以及驱动与判定类型。零 DOM / IO / Node，可在构建脚本、Node 与浏览器运行。

### Changed

- JS 读自定义属性得到 `light-dark(...)` 原文；需要具体值的消费方须自行解析。
- 非 Web 出口按平台能力映射为双值变量；不提供双份声明兜底。
- 默认产物规模：token 274 → 239 条、对比度合同 133 → 121 条；`kernel.json` 的 `schemaVersion` 仍为 `7.0.0`，结构未变。

## 1.0.2 - 2026-11-27

### Changed

- 包内脚本改为 `vp run` 入口，`prepublishOnly` 与循环检查不再硬依赖 pnpm 二进制；开发者可用任意包管理器通过脚本入口调用。
- `minimumReleaseAgeExclude` 改用作用域通配（`@ultime/*`、`@voidzero-dev/*`、`vite-plus`），避免 pnpm 逐版本追加放行条目。树、产物与运行时不变。

## 1.0.1 - 2026-11-27

### Changed

- README 改为入口卡：安装、最小示例、边界与版本留在入口；统一出口、定制、模型、Web 消费、CLI 与产物目录下沉到 `USAGE.md`。树、产物与运行时不变。

## 1.0.0 - 2026-11-19

### Breaking

- 光影 seed 收敛为单角度 `light.angle`；`azimuthAngle` / `altitudeAngle` 移除并在构建时明确报错；内核只存角度与烘焙结果。
- 表面原料 `surface.overlay` 改名为 `surface.float`；语义角色 `overlay` 保留并映射到 `color.surface.float`。
- seed 的 `faceContrast.overlay` / `alpha.*.overlay` 改为 `float`；旧键在 1.0 报错。
- `theme.example.json`、studio 字段与文档同步到单角度输入。
- 迁移指南见 [`MIGRATION.md`](./MIGRATION.md)；不提供 0.x 桥接版。

### Changed

- 画布默认从对称比 `1.20` 改为有极性的 `1.12 / 1.28`：浅色画布 `#F2F2F2`、深色画布 `#202020`；两端算术平均仍为 `1.20`，浅色浮层封顶为纯白，`state-target` 按「至少目标 − 0.01」判定。配置器拆成浅 / 深两个滑块；旧数字配置需迁移为 `{ light, dark }`。

### Added

- `bakeLight`：单角度烘焙整套光影原料的引擎能力。
- 语义表默认同时产出 `semantics.css` 与 `semantics.json`；新增 `semanticsToCss`，CSS 只引用原料变量。
- `kernel.json` 新增 `tiers`：按类别列出允许的原子档位路径，不导出语义角色或组合白名单。
- `schemaVersion` 升到 7.0.0；移除 `engineVersion`，派生实现由 core 包版本表达。
- `@ultime/core/checks` 子路径导出 `tokensRule`（规则 ID `core/tokens`），交给 `@ultime/checks` 0.5.0+ 运行；core 不内置运行器。
- `@ultime/core/utils` 子路径：连续曲率、几何与采样纯函数（`squirclePath` / `squirclePathData` / `cornerGeometry` / `samplePath` / `pathLength` / `pathBounds` / `pathToString`）；零 IO / DOM / Node。
- 单角度光影测试：角度差异、确定性、0 / 360 归一、旧双角度拒绝。

## 0.11.2 - 2026-11-15

### Changed

- `build` / `inspect` 共用 `src/cli/load.ts` 的配置加载：配置缺失、seed 非法与解析诊断以同一组消息返回 1，不再各自处理。
- `@ultime/core/tools` 的 `emitTokens` 补进 README / SKILLS：接收已构建的 `CoreResult`，用于高级 / 增量出口。
- 依赖基线更新到已发布的 `@ultime/cli` 0.4.0。

## 0.11.1 - 2026-11-15

### Fixed

- `readSeedFile` 拒绝数组 / null / 非对象，避免误导性的下游错误。
- `ultime-core inspect` 在构建诊断含 error 时返回 1，与 `build` 和 CLI 契约一致。

### Changed

- `emitTokens` 只为启用的平台生成产物，并复用已计算的 manifest，避免多余序列化。

## 0.11.0 - 2026-11-15

### Changed

- 升级 `@ultime/cli` 到 `^0.3.0`；`ultime-core` 入口改为 `await runCli(...)`，命令面拆到 `src/cli/spec.ts`。
- CLI 声明命令级 flag：`--check` / `--force` 不再吞后面的 positional；未知参数、布尔参数带值与带值参数缺值报用法错误，退出码 2。
- 库 API、token 树、合同与产物不变。

## 0.10.0 - 2026-11-12

### Added

- `@ultime/core/tools` 新增统一出口：`resolveThemeConfig` / `exportTheme` / `exportThemeArtifacts`；CLI、库 API 与 `core/studio` 都走同一条路径。
- `UltimeConfig` 支持可选 `selection` / `derivation`，CLI 可直接读取，不再只限配置器。
- 新增 parity 测试：同一份配置在 CLI / 库 API / `core/studio` 下产物逐字节一致；`theme.example.json` 解析后与默认 seed 等价。

### Changed

- `selection` / `derivation` / 默认值从 `core/studio` 下沉到 `tools`；`@ultime/core/studio` 继续 re-export，公开名字不变。
- CLI 的 bin 改为 `ultime-core`；旧 `ultime` bin 移除（破坏性变更，0.x minor）。
- CLI 默认 seed 统一用代码默认值，不再单独读 `theme.example.json`。

## 0.9.1 - 2026-11-11

- 发布产物默认压缩：`dist/*.js` 开启 `minify`，去掉格式与注释；`dist/*.d.ts` 保持可读，`sourcemap` 仍不随包发布。
- `README` 同步产物说明；API、树与合同不变。

## 0.9.0 - 2026-11-11

- 新增 `planGradient`，可从 `@ultime/core` 与 `@ultime/core/studio` 调用：给两端色，返回插值空间建议、是否需要中间色标、阶梯纹风险与对比度采样点；经验阈值集中在 `GRADIENT_RULES`，可用 `rules` 整体覆盖。
- 它是计算能力：不产 token、不拼 CSS，不改动现有树与快照，`ENGINE_VERSION` 不变。
- `README` 与 `SKILLS.md` 增加渐变规划入口与能力说明。

## 0.8.1 - 2026-11-11

- 构建改用 `vp pack`，为全部公开出口生成 `dist/*.d.ts`。
- `exports.types` 指向 `dist/*.d.ts`，包体不再包含 `src/`；安装后类型解析不依赖源码。
- 配置器 `preview()` 生成失败时返回 `core/preview` 诊断，不再静默返回空 CSS。
- DTCG 快照的 `$description` 加「生成物 · 勿手改」标记。

## 0.8.0 - 2026-11-10

- **Breaking**：`./tools` 出口移除 `require` 条件，全包统一 ESM-only；不再承诺 `require('@ultime/core/tools')` 这条 CJS 路径。
- 配置器只为 core 原版配置（`THEME_DEFAULTS`，无 selection / derivation）缓存一份派生，进程内只算一次；用户自定义配置每次独立派生。`inspect` 返回的 manifest / counts / diagnostics 是副本，调用方改动不会污染基线。
- 配置器字段区分**合法域**与**建议区间**：`min` / `max` 越界给 `error` 并阻断导出（API 侧防乱传），新增 `suggested` 越界只给 `warn`；core 字段按安全边界重新分配（alpha 0–1、档数 ≥ 1 等为合法域，常用取值落在建议区间）。
- 合同补齐结构非空校验：`radius` / `duration` / `loop` / `delay` 档数为 0 时判失败并阻断导出。
- 合同诊断不再整体截断：`error` 永不截断，非 error 合同诊断最多展示 12 条，超出追加 `core/contract.truncated` 摘要，避免阻断判定被截掉。
- 收紧 npm 包内容：`AGENTS.md`（含可写 / 只读与操作约束）/ `rules/` 留仓；`llms.txt` / `SKILLS.md` 作为消费侧 AI 入口随包发布，并与 `exports` 对齐。
- `README` 补 AI 入口与 ESM-only 说明；`DESIGN.md` 的玻璃条目改为只描述归属，不带实现状态。
- `engineVersion` 保持 0.7.0（派生结果未变）。

## 0.7.0 - 2026-11-09

- 新增 `@ultime/core/studio` 无头选择 API：`selectBuild` / `selectTree`，按类别与档位从完整树导出定制 tokens。
- 新增 `deriveTree`：参数化引擎函数（目前支持 `light.form`），按 `solveLight` 重算 `highlight` / `shade`；不支持用户 recipe。
- `ThemeStudioConfig` 增加可选 `selection` / `derivation`；`validate` / `inspect` / `preview` / `export` 接入，定制导出不含 `kernel.json`，改选择不重新派生 core。
- 选择导出不生成 `kernel.json`；`emitTokens` 新增 `includeManifest` 选项（默认 `true`）。
- 选择 / 派生只过滤或重算 `ProjectBuild` 的结果，不重新派生；未知类别 / 档位、缺失档位、空选择给 `error` 诊断，`semantics` 不参与选择导出并给 `warn`。
- `engineVersion` 升到 0.7.0；`schemaVersion` 保持 6.0.0（树与合同未变）。

## 0.6.0 - 2026-11-09

- **Breaking**：core 只产完整 token 集，删除 `tokens.subset`、`SUBSET_DIMENSIONS` / `SUBSET_DEFAULTS` / `validateSubset`、`tokens.config.json`；选择与裁剪归配置器。
- **Breaking**：`kernel.json` 删除 `themeModes`（读 `seed.color.modes`）与 `artifacts`（产物清单由 `ProjectBuild.artifacts` 提供）。
- 新增 `planProject` / `ProjectBuild`：一次派生返回 `core` / `manifest` / `artifacts` / `diagnostics`；CLI、studio、`scripts/build.ts` 共用。
- 新增 `ultime inspect`：只读渲染 `ProjectBuild` 的产物、平台、类别、合同、颜色与诊断。
- `exportArtifacts` / `exportTokens` 保留为兼容入口，内部走同一次构建；`tokenPaths` / `validateSemantics` 不再隐式构建默认 seed。
- `engineVersion` 升到 0.6.0；`schemaVersion` 保持 6.0.0（树与合同未变）。

## 0.5.1 - 2026-11-07

- README 补 `solveLight` 示例、光影五槽与 seed 光色说明；无派生 / 契约变化，`engineVersion` 保持 0.5.0。

## 0.5.0 - 2026-11-07

- 光影契约刷新：五槽 `highlight.key` / `highlight.ambient` / `shade.key` / `shadow` / `occlusion`；`rim` → `highlight.ambient`，`bevel.highlight/shade` → `highlight.key` / `shade.key`，删除 `bevel.raised/sunken`。
- seed：`lightTint` / `ambientTint` → `lightColor` / `ambientColor`（hex），`rimAlpha` → `ambientAlpha`，`bevel` → `key`。
- 新增 `solveLight({ form, depth, mode })`；静态 tokens 只表达 `convex`，`flat` / `concave` 在构建期求解。
- 单墨：`shadow` / `occlusion` / `scrim` / `shade.key` 共用 `shadowInk`；状态叠墨 alpha 由目标反解。
- `schemaVersion` 升到 6.0.0，`engineVersion` 升到 0.5.0。

## 0.4.2 - 2026-11-04

- 仓库自带 `pnpm-lock.yaml` 并声明 `packageManager`，CI 用 `--frozen-lockfile`。
- `prepare` 只在 git 仓库内启用钩子；从 git 或目录安装的消费者不会因缺 devDependencies 失败。

## 0.4.1 - 2026-11-04

- 依赖改为已发布版本（`@ultime/cli@^0.1.0` / `@ultime/studio@^0.1.0`），独立 clone 可直接安装。
- 包内补齐格式化与 lint 配置，`pnpm check` 不再依赖元仓根配置。

## 0.4.0 - 2026-11-04

- 字号 seed 化：`fontSize = { base, steps }`，默认派生仍是 9 档，产物值不变。
- 颜色按模式配对：`onSide` 按模式声明；`foreground` 改为 `tone.{族}.solid.foreground` 配对槽位；两端同一 L 配方；实心面目标不达标只警告并写入 manifest。
- 工具层与 `core/studio` 定义同步新字段；`kernel.json` 的 `engineVersion` 升到 0.4.0。
- `ultime` bin 收归 core：命令与配置读写移到 `src/cli/`，通用参数 / 退出码设施依赖 `@ultime/cli`。

## 0.2.0

- 首次发布：seed → 一棵 DTCG 树 → 快照；工具层与产物编排重写。
