# Changelog

## 3.4.0 - 2026-12-29

品牌锁定、中性渗色、单模式 CSS 出口与对比能力导出。全部为 additive：新输入缺省时 `tokens.json` / `tokens.dtcg.json` / `kernel.json` 除 `schemaVersion`（9.0.0 → 10.0.0）外逐字节不变，`tokens.css` 只移除 3 条值为 token 路径的无效裸路径声明。

### Added

- seed 新增可选输入 `color.locks`：锁定 `tone.primary.solid.fill` / `tone.primary.solid.foreground` / `ink.primary` 三个槽位，值为不透明 `#RRGGBB`；锁定值原样输出、跳过求解改写与色相校正，`soft.fill` 按锁定值重算，未锁前景时自动取可读端点。固定槽位的对比偏差只警告不拦截，`tone-fill-unreachable` 不再产生。
- seed 新增可选输入 `color.neutralTint: { hue, chroma }`（彩度上限 0.02）：中性轴 / 墨 / 线 / 面 / 阴影墨同源渗色；纸面、alpha 载体与状态叠墨不染；求解与审计按渗色后的实际值。暗极黑端 8-bit 量化可使深色级比小幅出带，报告如实记录（不阻断）。
- CSS 出口按 `seed.color.modes` 输出：单模式折叠为该侧单值（单值 `color-scheme`、无 `light-dark()` 与模式切换块、无裸路径声明）；`treeToCss` 新增 `reducedMotion` 选项（缺省 `true` 保持现行输出）。
- 配置新增 `tokens.css.reducedMotion`（布尔，缺省 `true`），随全量导出与选择导出传递。
- `@ultime/core/utils` 新增对比度导出面：`contrast` / `relLum` / `composite` / `lstar` / `CONTRAST` 与 `sampleGradientContrast`（与内核审计同一实现，re-export）。
- `sampleGradientContrast({ from, to, space, hueMethod?, samples? })`：按声明的插值空间整段采样渐变，返回相对亮度极值点与越界检查；同色相、两色标、色域内只验两端。
- CLI 新增 `ultime-core contrast`（`--json` 机器可读）：墨档对画布 / 抬升面 / 浮层 / 凹陷的对比行，与 `kernel.json` 审计同源；`inspect --json` 带出启用的锁定槽位与中性偏色。
- Studio 字段新增中性渗色（色相 / 彩度）、三个锁定槽位与减动效块开关。

### Changed

- `SCHEMA_VERSION` 9.0.0 → 10.0.0（seed 输入契约新增字段）。
- `neutralAxisPath(tint?)` 与 `deriveRoleAxes({ tint? })` 支持可选渗色；缺省行为不变。
- `deriveFaces(tintAt?)` 支持面阶梯渗色染色（只染读数，alpha 载体与纸面不染）。

## 3.3.0 - 2026-12-21

发行包新增可选官方应用层 patterns：六个静态 CSS 显式出口，把现有 token 与官方配方组合为可选的文字角色、官方字体栈、静态布局 / 面 / 内容、原生文本映射与普通圆角。token 树、`schemaVersion`、现有 JS 出口与旧行为不变；不引入 patterns 的项目不受影响。

### Added

- `@ultime/core/patterns/{core,layout,surface,content,native-text,radius}.css` 六个可选静态 CSS 文件与对应的包导出；`files` / `sideEffects` / 发布必含文件同步加入 patterns。
- 10 个文字角色、4 个修饰角色、16 个布局 / 面 / 内容 class 与 9 个普通圆角 class；文字角色绑定既有字号 / 行高 / 字距 / 墨 token 与 `400 / 500 / 600` 字重常量。标题角色按字号分层：`hero` / `display` 400，`page` / `card` / `nav` 500，600 只留给强调。
- `layout.css` 新增 `pattern-layout-reading` 居中阅读列与 `--pattern-reader-max` 默认 `45rem`；长文文档用它收窄，文字仍在列内左对齐。
- 新增 `solveAlphaInk(ink, face)` 纯计算 helper：给定中性实色墨与已知中性实色面，反解等价的黑 / 白 alpha 载体并返回合成读数与对比度；不产 token、不进语义表，换面需重算。
- patterns 自己持有官方主字体栈 `--pattern-font` 与 mono 栈 `--pattern-font-mono` 默认值；Core 的 `font.family` / `font.mono` 继续服务 token-only 消费方。
- `native-text.css` 使用 `:where(...)` 零特异性映射内容标签与最小块距；文件显式引入后作用于整页，不覆盖表单与 UA 控件。
- 普通 `border-radius` 基线 `pattern-radius-1..9`；角形（超椭圆 / 连续曲率）应用层不在本版。

### Changed

- patterns 静态引用的 Core token 以完整默认 token 输出为准；使用 `selection` 时要保留 `skeleton` 的 `space` / `radius` / `fs` / `lh` / `ls`、`color` 与 `light.shadow`。patterns 不新增 token、不进入 `tokens.*` / `kernel.json` / `semantics` / `selection`。
- 可选应用层不是内核模型：内核的 model / tree / exporters / tools 数据流保持不变。

## 3.2.0 - 2026-12-08

新增两套中性几何工具（连续曲率 / 超椭圆），并收敛语义表职责；token 产物、公开 API 结构与旧函数行为不变，配置不需要迁移。

### Added

- `@ultime/core/utils` 新增 `curvatureSpan` / `curvaturePath` / `curvatureArc` / `curvatureCorner` / `curvatureRectPath`：按 `κ` / `κ′` 剖面计算任意段数、任意转向的连续曲率弧；圆角是 `inset = 0` 的预设，footprint 恒等于 `radius`，顶点为 `(√2−1−inset)·radius`。
- 新增 `superellipsePath` / `superellipseCorner` / `superellipseRectPath`：指数 `n` 是唯一形状参数，`n = 2` 输出精确椭圆 / 圆弧命令，其余指数按容差拟合并返回 `maxDeviation`。
- 新增类型 `CurvatureEndpoint` / `CurvatureSpanOptions` / `CurvatureSpanResult` / `CurvaturePathOptions` / `CurvatureArcOptions` / `CurvatureArcResult` / `CurvatureCornerPreset` / `CurvatureCornerOptions` / `CurvatureCornerGeometry` / `CurvatureRectOptions` / `SuperellipseOptions` / `SuperellipseCornerOptions` / `SuperellipseCornerGeometry` / `SuperellipseRectOptions`。

### Changed

- 语义表的口径收敛为“派生后 token 体系上的可选薄别名”：只表达用途 → 原料路径，不含 HTML 角色或业务语义；`DEFAULT_SEMANTICS.type` 的 `caption` / `body` / `subtitle` / `title` / `display` 标注为 3.x 兼容别名。默认语义表内容与产物不变。
- 几何拟合改为按容差自适应分段：偏差按真曲线最近点核算，路径段数随容差收敛，不再输出固定密度的近似。

## 3.1.0 - 2026-12-05

颜色模型补缺：默认色值重新基线化，产物槽位与公开 API 结构不变；配置不需要迁移。

### Added

- 新增 `kernel.json.color.audit`：summary / coverage / issues，覆盖对比度、CAM16 色相、色域与轴 / 族彩度差；pass 明细不落盘。
- 新增 CAM16 / CAM16-UCS 内部度量与运行时色相校正；`hue-separation` 的 `ratio` 改为校正后 CAM16 H 差值。
- `ColorFormat` 新增 `rgb` / `hsl`，作用于 CSS 出口；studio 增加 `colorFormat` 字段；`hex` 格式的 alpha 用 `#RRGGBBAA`。

### Changed

- 轴、族、tint 共用 CIE L* 彩度包络；`chromaFloor` 在包络之后生效。
- accent 轴始终按 `AXIS_CHROMA_FACTOR` 校正；`primary` 族在 `chromaRatio = 0` 时保持中性；语义族按 `mid / chromaFactor` 校正。
- 色相校正触发阈值改为 1°（与验收阈值一致）：超过 1° 的可达色差会被校正，不再放行 1–2° 区间。
- 色相校正按原约束复解 tone：轴保持 `AXIS_L`，族 fill / 墨线保持对比目标；`soft.fill` 由 `solid.fill` 合成，只审计不单独校正。
- 色族与中性轴复用已解出的色域上限，去掉重复的 `chromaMax` 求解；产物逐字节不变。
- 默认 seed 的四项审计 summary 均为 0 deviation；contrast 保留 1 条已登记 warn，hue 的 warn 为 `accent.2` 的 8-bit 量化不可达与 `soft.fill` 派生值，chroma 的 warn 为 ≤0.01 的微量差。
- CSS 默认仍为 `oklch()`；JSON 保持 hex，DTCG 保持 OKLCH 分量。

### Schema

- `schemaVersion` 从 `8.0.0` 升到 `9.0.0`：新增 `color.audit`，`hue-separation.ratio` 语义改为 CAM16 H。

## 3.0.0 - 2026-11-30

颜色模型级重建：seed、token 树与产物写法均有破坏性变化；从 2.0.x 升级需按[迁移指南](./MIGRATION.md)操作。

### Breaking

- `schemaVersion` 从 `7.0.0` 升到 `8.0.0`：树与合同字段的兼容面随之改变，下游按新结构读取。
- seed 退役 `color.neutral`、`color.solidTarget`、`color.accent.pull / identityBudget / stateSteps`，以及面层 `canvasLight` / `canvasDark` / `canvasSymmetry` / `faceContrast` / `tintLight` / `tintDark` / `themeMix` 与 `alpha.*.card / float / sunken`；写入旧键直接报错。
- `color.surface.raised / float / inset` 从单色值改为 `alpha`（默认载体）/ `solid`（合成读数）/ `base`（声明底引用）三件；新增 `color.surface.paper`；语义表 `surface.card / overlay` 改绑 `.alpha`，新增 `surface.paper`。
- `color.line.1 / 2 / 3` 改名为 `color.line.structure / control / strong`；`ink.*` / `line.*` 由 alpha 配方改为中性轴上不透明实色。
- `tone.<族>` 改为 `solid { fill, foreground }` / `soft { fill, ink }` / `bare { ink, line }`；状态子档移出色族，统一走 `state.*` 叠墨；实心填充按配对前景目标反解（品牌 / 中性 4.5、语义 3.0）。
- 新增 `color.axis` 五角色各 10 档预生成轴值；seed 色相口径改为 OKLCH hue，默认品牌色相为 265，语义三色默认为 29 / 74 / 142，语义项改为 `{ hue, mid?, chromaFactor? }`。
- 状态拆为材料与统一 alpha：新增 `state.ink`（黑 / 白墨）/ `state.amount` 与四态叠墨，alpha 统一为 disabled 3.5% / hover 6.5% / selected 9.5% / pressed 12.5%；`state-target` 合同移除，报告新增 `state-overlay` 行。
- `ColorValue` 从 sRGB 分量改为 OKLCH 规范值 `{ colorSpace: 'oklch', l, c, h, alpha, hex }`；CSS 颜色默认 `oklch()`，DTCG 输出 OKLCH 字段；`colorFormat: 'hex'` 可编译旧基线，JSON 快照仍为 hex / rgb。
- `INK_TARGETS` / `LINE_TARGETS` 从数值改为 `{ target, gate }`（设计目标与最低门槛分列）；颜色报告移除 `apca` 字段；`SURFACE_TARGETS` / `TONE_TARGETS` / `FOREGROUND_TARGET` / `STATE_TARGETS` 退役。
- 新增导出 `solveInk` / `solveLine` / `neutralAxisPath` / `deriveNeutralAxis` / `deriveState` / `STATE_ALPHA` / `STATE_INK`；`@ultime/core/checks` 新增 `contrastTargetsRule` / `lineRolesRule` / `stateOverlayRule`，前者以 `profile` 区分官方产物与业务自定义产物的破门槛级别。

### Changed

- 面阶由极点阶梯派生：画布 / 平台面两级，级比 1.125，浅端 `#FBFBFB`、深端 `#0B0B0B`，纸面独立；面不再由 seed 的面目标反解。
- `accent.chromaFloor` 作为品牌与语义族彩度下限参与派生；同 seed 现在同时更新色族与色轴，不再保留独立语义色相名单。
- 颜色报告按 `target`（目标）与 `floor`（门槛）分列；`state-overlay` 只报告叠墨后配对前景读数，不阻断构建。
- 默认产物规模随模型重建变化：token 239 → 210 条、对比度合同 121 → 155 条。
- 依赖基线更新到已发布的 `@ultime/cli` 0.5.2 与 `@ultime/studio` 0.4.2；lockfile 同步重建并验证。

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
- 颜色检查规则以子路径导出（规则 ID `core/tokens`），交给独立检查器 0.5.0+ 运行；本包不内置运行器。
- `@ultime/core/utils` 子路径：连续曲率、几何与采样纯函数（`squirclePath` / `squirclePathData` / `cornerGeometry` / `samplePath` / `pathLength` / `pathBounds` / `pathToString`）；零 IO / DOM / Node。
- 单角度光影测试：角度差异、确定性、0 / 360 归一、旧双角度拒绝。

## 0.11.2 - 2026-11-15

### Changed

- `build` / `inspect` 共用同一套配置加载：配置缺失、seed 非法与解析诊断以同一组消息返回 1，不再各自处理。
- 工具出口的 `emitTokens` 补进入口与能力索引：接收已构建的 `CoreResult`，用于高级 / 增量出口。
- 命令行依赖基线更新到已发布版本 0.4.0。

## 0.11.1 - 2026-11-15

### Fixed

- `readSeedFile` 拒绝数组 / null / 非对象，避免误导性的下游错误。
- `ultime-core inspect` 在构建诊断含 error 时返回 1，与 `build` 和 CLI 契约一致。

### Changed

- `emitTokens` 只为启用的平台生成产物，并复用已计算的 manifest，避免多余序列化。

## 0.11.0 - 2026-11-15

### Changed

- 命令行依赖基线升到 `^0.3.0`；`ultime-core` 入口改为 `await runCli(...)`，命令面按命令拆分。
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
- 类型入口指向编译声明文件，包体不再包含源码；安装后类型解析不依赖源码。
- 配置器 `preview()` 生成失败时返回 `core/preview` 诊断，不再静默返回空 CSS。
- DTCG 快照的 `$description` 加「生成物 · 勿手改」标记。

## 0.8.0 - 2026-11-10

- **Breaking**：`./tools` 出口移除 `require` 条件，全包统一 ESM-only；不再承诺 `require('@ultime/core/tools')` 这条 CJS 路径。
- 配置器只为 core 原版配置（`THEME_DEFAULTS`，无 selection / derivation）缓存一份派生，进程内只算一次；用户自定义配置每次独立派生。`inspect` 返回的 manifest / counts / diagnostics 是副本，调用方改动不会污染基线。
- 配置器字段区分**合法域**与**建议区间**：`min` / `max` 越界给 `error` 并阻断导出（API 侧防乱传），新增 `suggested` 越界只给 `warn`；core 字段按安全边界重新分配（alpha 0–1、档数 ≥ 1 等为合法域，常用取值落在建议区间）。
- 合同补齐结构非空校验：`radius` / `duration` / `loop` / `delay` 档数为 0 时判失败并阻断导出。
- 合同诊断不再整体截断：`error` 永不截断，非 error 合同诊断最多展示 12 条，超出追加 `core/contract.truncated` 摘要，避免阻断判定被截掉。
- 收紧 npm 包内容：开发约束文件留仓；AI 入口随包发布，并与产物出口对齐。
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

- 命令行与配置器依赖改为已发布版本，独立 clone 可直接安装。
- 包内补齐格式化与 lint 配置，`pnpm check` 不再依赖元仓根配置。

## 0.4.0 - 2026-11-04

- 字号 seed 化：`fontSize = { base, steps }`，默认派生仍是 9 档，产物值不变。
- 颜色按模式配对：`onSide` 按模式声明；`foreground` 改为 `tone.{族}.solid.foreground` 配对槽位；两端同一 L 配方；实心面目标不达标只警告并写入 manifest。
- 工具层与 `core/studio` 定义同步新字段；`kernel.json` 的 `engineVersion` 升到 0.4.0。
- 命令入口收归本包：命令与配置读写随包提供，通用参数与退出码由已发布依赖提供。

## 0.2.0

- 首次发布：seed → 一棵 DTCG 树 → 快照；工具层与产物编排重写。
